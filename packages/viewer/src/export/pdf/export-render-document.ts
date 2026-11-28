import type { PDFDocument, StandardFonts as StandardFontsType } from 'pdf-lib';
import { DEFAULT_REPORT_FONT_FAMILY, type PageBorder, type PageWatermark, type RenderDocument } from '@report-designer/core';
import { drawRenderComponent, normalizeFontFamilyKey, type PdfFontSet, type PdfFontVariants } from './pdf-draw-component';
import { configurePdfRgbFactory, dataUrlToUint8Array, safePdfText } from './pdf-component-rendering';
import { resolveChartSnapshots } from '../../renderers/chart-registry';
import { printableBorderWidthPt } from '../../renderers/border-width';
import { installBrowserTextMetrics } from '../../renderers/text-metrics';

const MM_TO_PT = 72 / 25.4;

type PdfLibModule = typeof import('pdf-lib');

const pdfFontBytesCache = new Map<string, Promise<Uint8Array | undefined>>();

/**
 * Fetch and cache binary font bytes (TTF/OTF/WOFF2) from a URL or data URL
 * so vector CJK fonts can be embedded cleanly into exported PDFs.
 */
export async function loadPdfFontBytes(url: string): Promise<Uint8Array | undefined> {
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:')) {
    const bytes = dataUrlToUint8Array(trimmed);
    return bytes.byteLength > 0 ? bytes : undefined;
  }
  const existing = pdfFontBytesCache.get(trimmed);
  if (existing) return existing;
  const pending = (async () => {
    try {
      if (typeof fetch !== 'function') return undefined;
      const res = await fetch(trimmed);
      if (!res.ok) return undefined;
      const buf = await res.arrayBuffer();
      return buf.byteLength > 0 ? new Uint8Array(buf) : undefined;
    } catch {
      return undefined;
    }
  })();
  pdfFontBytesCache.set(trimmed, pending);
  return pending;
}

export function clearPdfFontCache(): void {
  pdfFontBytesCache.clear();
}

export interface PdfExportOptions {
  fontBytes?: Uint8Array;
  fontBytesByFamily?: Record<string, Uint8Array | PdfFontFamilyBytes>;
  fallbackFontName?: string;
  /** Automatically fetch & embed vector fonts declared in `document.fonts` (default: true). */
  autoEmbedDocumentFonts?: boolean;
}

export interface PdfFontFamilyBytes {
  regular?: Uint8Array;
  bold?: Uint8Array;
  italic?: Uint8Array;
  boldItalic?: Uint8Array;
}

async function resolveDocumentFontBytes(
  document: RenderDocument,
  options: PdfExportOptions,
): Promise<Record<string, Uint8Array | PdfFontFamilyBytes>> {
  const merged: Record<string, Uint8Array | PdfFontFamilyBytes> = {
    ...(options.fontBytesByFamily ?? {}),
  };
  if (options.autoEmbedDocumentFonts === false || !document.fonts?.length) {
    return merged;
  }

  const existingKeys = new Set(Object.keys(merged).map(normalizeFontFamilyKey));
  await Promise.all(
    document.fonts.map(async (font) => {
      const source = font.source?.dataUrl || font.source?.url;
      if (!source) return;
      const key = normalizeFontFamilyKey(font.family);
      if (!key || existingKeys.has(key)) return;
      const bytes = await loadPdfFontBytes(source);
      if (bytes && bytes.byteLength > 0) {
        merged[font.family] = bytes;
        existingKeys.add(key);
      }
    }),
  );
  return merged;
}

export async function exportRenderDocumentToPDF(
  document: RenderDocument,
  options: PdfExportOptions = {},
): Promise<Uint8Array> {
  installBrowserTextMetrics();
  const [pdfLib, resolvedDocument, resolvedFontFamilies] = await Promise.all([
    import('pdf-lib'),
    resolveChartSnapshots(document),
    resolveDocumentFontBytes(document, options),
  ]);
  const { degrees, PDFDocument: PDFDoc, rgb } = pdfLib;
  configurePdfRgbFactory(rgb);

  const effectiveOptions: PdfExportOptions = {
    ...options,
    fontBytesByFamily: resolvedFontFamilies,
  };

  const pdfDoc = await PDFDoc.create();
  if (effectiveOptions.fontBytes || hasFamilyFontBytes(effectiveOptions.fontBytesByFamily)) {
    const { default: fontkit } = await import('@pdf-lib/fontkit');
    pdfDoc.registerFontkit(fontkit);
  }
  const fonts = await createPdfFontSet(pdfDoc, effectiveOptions, pdfLib);

  for (const renderPage of resolvedDocument.pages) {
    const page = pdfDoc.addPage([renderPage.width * MM_TO_PT, renderPage.height * MM_TO_PT]);
    if (renderPage.backgroundColor) {
      page.drawRectangle({
        x: 0,
        y: 0,
        width: renderPage.width * MM_TO_PT,
        height: renderPage.height * MM_TO_PT,
        color: parsePdfColor(renderPage.backgroundColor, rgb),
      });
    }
    if (renderPage.watermark?.showBehind !== false) {
      await drawPageWatermark(pdfDoc, page, renderPage.width, renderPage.height, renderPage.watermark, fonts.regular, degrees, rgb);
    }
    for (const band of renderPage.items) {
      if (band.backgroundColor) {
        page.drawRectangle({
          x: band.x * MM_TO_PT,
          y: (renderPage.height - band.y - band.height) * MM_TO_PT,
          width: band.width * MM_TO_PT,
          height: band.height * MM_TO_PT,
          color: parsePdfColor(band.backgroundColor, rgb),
        });
      }
      for (const component of band.components) {
        await drawRenderComponent(pdfDoc, page, component, renderPage.height, fonts);
      }
    }
    if (renderPage.watermark?.showBehind === false) {
      await drawPageWatermark(pdfDoc, page, renderPage.width, renderPage.height, renderPage.watermark, fonts.regular, degrees, rgb);
    }
    drawPageBorder(page, renderPage.width, renderPage.height, renderPage.pageBorder, rgb);
  }

  return pdfDoc.save();
}

async function createPdfFontSet(pdfDoc: PDFDocument, options: PdfExportOptions, pdfLib: PdfLibModule): Promise<PdfFontSet> {
  const { StandardFonts } = pdfLib;
  const base = options.fontBytes
    ? await embedSingleFontForAllStyles(pdfDoc, options.fontBytes)
    : await embedStandardFontFamily(pdfDoc, StandardFonts.Helvetica, StandardFonts);
  const families = await embedFamilyFonts(pdfDoc, options.fontBytesByFamily);

  for (const [family, standardFont] of standardFontFamilies(StandardFonts)) {
    if (!families.has(family)) {
      families.set(family, await embedStandardFontFamily(pdfDoc, standardFont, StandardFonts));
    }
  }

  return { ...base, families };
}

async function embedFamilyFonts(
  pdfDoc: PDFDocument,
  sources: PdfExportOptions['fontBytesByFamily'],
): Promise<Map<string, Partial<PdfFontVariants>>> {
  const families = new Map<string, Partial<PdfFontVariants>>();
  for (const [family, source] of Object.entries(sources ?? {})) {
    const key = normalizeFontFamilyKey(family);
    if (!key) continue;
    families.set(key, await embedFontFamilyBytes(pdfDoc, source));
  }
  return families;
}

async function embedFontFamilyBytes(
  pdfDoc: PDFDocument,
  source: Uint8Array | PdfFontFamilyBytes,
): Promise<Partial<PdfFontVariants>> {
  if (source instanceof Uint8Array) {
    return { regular: await pdfDoc.embedFont(source) };
  }
  return {
    ...(source.regular ? { regular: await pdfDoc.embedFont(source.regular) } : {}),
    ...(source.bold ? { bold: await pdfDoc.embedFont(source.bold) } : {}),
    ...(source.italic ? { italic: await pdfDoc.embedFont(source.italic) } : {}),
    ...(source.boldItalic ? { boldItalic: await pdfDoc.embedFont(source.boldItalic) } : {}),
  };
}

async function embedSingleFontForAllStyles(pdfDoc: PDFDocument, bytes: Uint8Array): Promise<PdfFontVariants> {
  const font = await pdfDoc.embedFont(bytes);
  return { regular: font, bold: font, italic: font, boldItalic: font };
}

async function embedStandardFontFamily(
  pdfDoc: PDFDocument,
  regular: StandardFontsType,
  StandardFonts: PdfLibModule['StandardFonts'],
): Promise<PdfFontVariants> {
  const variants = standardFontFamilyVariants(regular, StandardFonts);
  return {
    regular: await pdfDoc.embedFont(variants.regular),
    bold: await pdfDoc.embedFont(variants.bold),
    italic: await pdfDoc.embedFont(variants.italic),
    boldItalic: await pdfDoc.embedFont(variants.boldItalic),
  };
}

function standardFontFamilies(StandardFonts: PdfLibModule['StandardFonts']): Array<[string, StandardFontsType]> {
  return [
    ['arial', StandardFonts.Helvetica],
    ['helvetica', StandardFonts.Helvetica],
    ['times new roman', StandardFonts.TimesRoman],
    ['times', StandardFonts.TimesRoman],
    ['times-roman', StandardFonts.TimesRoman],
    ['courier new', StandardFonts.Courier],
    ['courier', StandardFonts.Courier],
  ];
}

function standardFontFamilyVariants(
  regular: StandardFontsType,
  StandardFonts: PdfLibModule['StandardFonts'],
): Record<keyof PdfFontVariants, StandardFontsType> {
  if (regular === StandardFonts.TimesRoman) {
    return {
      regular: StandardFonts.TimesRoman,
      bold: StandardFonts.TimesRomanBold,
      italic: StandardFonts.TimesRomanItalic,
      boldItalic: StandardFonts.TimesRomanBoldItalic,
    };
  }
  if (regular === StandardFonts.Courier) {
    return {
      regular: StandardFonts.Courier,
      bold: StandardFonts.CourierBold,
      italic: StandardFonts.CourierOblique,
      boldItalic: StandardFonts.CourierBoldOblique,
    };
  }
  return {
    regular: StandardFonts.Helvetica,
    bold: StandardFonts.HelveticaBold,
    italic: StandardFonts.HelveticaOblique,
    boldItalic: StandardFonts.HelveticaBoldOblique,
  };
}

function hasFamilyFontBytes(sources: PdfExportOptions['fontBytesByFamily']): boolean {
  return Object.keys(sources ?? {}).length > 0;
}

async function drawPageWatermark(
  pdfDoc: PDFDocument,
  page: ReturnType<PDFDocument['addPage']>,
  pageWidthMm: number,
  pageHeightMm: number,
  watermark: PageWatermark | undefined,
  font: Awaited<ReturnType<PDFDocument['embedFont']>> | undefined,
  degrees: PdfLibModule['degrees'],
  rgb: PdfLibModule['rgb'],
): Promise<void> {
  if (!watermark?.enabled || !watermark.text || !font) return;
  const text = safePdfText(watermark.text, font);
  const fontSize = watermark.fontSize * MM_TO_PT;
  if (text !== watermark.text && typeof globalThis.document?.createElement === 'function') {
    const rasterized = rasterizeWatermarkText(watermark.text, fontSize, watermark.color, watermark.fontFamily);
    if (rasterized) {
      const image = await pdfDoc.embedPng(rasterized.bytes);
      const centerX = watermarkTextCenterX(pageWidthMm * MM_TO_PT, rasterized.width, watermark.horizontalAlign);
      const centerY = watermarkTextCenterY(pageHeightMm * MM_TO_PT, rasterized.height, watermark.verticalAlign);
      const { x, y } = rotatedWatermarkOrigin(centerX, centerY, rasterized.width, rasterized.height, watermark.angle);
      page.drawImage(image, {
        x,
        y,
        width: rasterized.width,
        height: rasterized.height,
        opacity: watermark.opacity,
        rotate: degrees(watermark.angle),
      });
      return;
    }
  }
  const textWidth = font.widthOfTextAtSize(text, fontSize);
  const textHeight = font.heightAtSize(fontSize, { descender: false });
  const centerX = watermarkTextCenterX(pageWidthMm * MM_TO_PT, textWidth, watermark.horizontalAlign);
  const centerY = watermarkTextCenterY(pageHeightMm * MM_TO_PT, textHeight, watermark.verticalAlign);
  const { x, y } = rotatedWatermarkOrigin(centerX, centerY, textWidth, textHeight, watermark.angle);

  page.drawText(text, {
    x,
    y,
    size: fontSize,
    font,
    color: parsePdfColor(watermark.color, rgb),
    opacity: watermark.opacity,
    rotate: degrees(watermark.angle),
  });
}

function rasterizeWatermarkText(
  text: string,
  fontSize: number,
  color: string,
  fontFamily?: string,
): { bytes: Uint8Array; width: number; height: number } | undefined {
  const canvas = globalThis.document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  const scale = 2;
  const family = fontFamily?.trim() || DEFAULT_REPORT_FONT_FAMILY;
  context.font = `600 ${fontSize * scale}px ${family}`;
  const width = Math.max(1, context.measureText(text).width / scale);
  const height = Math.max(1, fontSize * 1.3);
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  context.scale(scale, scale);
  context.clearRect(0, 0, width, height);
  context.font = `600 ${fontSize}px ${family}`;
  context.fillStyle = color || '#000000';
  context.textBaseline = 'middle';
  context.fillText(text, 0, height / 2);
  const bytes = dataUrlToUint8Array(canvas.toDataURL('image/png'));
  return bytes.byteLength > 0 ? { bytes, width, height } : undefined;
}

function drawPageBorder(
  page: ReturnType<PDFDocument['addPage']>,
  pageWidthMm: number,
  pageHeightMm: number,
  pageBorder: PageBorder | undefined,
  rgb: PdfLibModule['rgb'],
): void {
  if (!pageBorder?.enabled || pageBorder.style === 'none' || pageBorder.width <= 0) return;

  const offset = pageBorder.offset * MM_TO_PT;
  const width = pageWidthMm * MM_TO_PT;
  const height = pageHeightMm * MM_TO_PT;
  const thickness = printableBorderWidthPt(pageBorder.width);
  const color = parsePdfColor(pageBorder.color, rgb);
  const dashArray = pageBorder.style === 'dashed'
    ? [6, 4]
    : pageBorder.style === 'dotted'
      ? [1, 3]
      : undefined;
  if (pageBorder.style === 'double') {
    drawDoublePageBorder(page, width, height, offset, printableBorderWidthPt(pageBorder.width), color, pageBorder);
    return;
  }
  const insets = [offset];

  for (const inset of insets) {
    if (inset < 0 || inset * 2 > width || inset * 2 > height) continue;
    if (pageBorder.sides.top) {
      page.drawLine({ start: { x: inset, y: height - inset }, end: { x: width - inset, y: height - inset }, thickness, color, dashArray });
    }
    if (pageBorder.sides.right) {
      page.drawLine({ start: { x: width - inset, y: height - inset }, end: { x: width - inset, y: inset }, thickness, color, dashArray });
    }
    if (pageBorder.sides.bottom) {
      page.drawLine({ start: { x: inset, y: inset }, end: { x: width - inset, y: inset }, thickness, color, dashArray });
    }
    if (pageBorder.sides.left) {
      page.drawLine({ start: { x: inset, y: height - inset }, end: { x: inset, y: inset }, thickness, color, dashArray });
    }
  }
}

function drawDoublePageBorder(
  page: ReturnType<PDFDocument['addPage']>,
  width: number,
  height: number,
  offset: number,
  totalThickness: number,
  color: ReturnType<typeof parsePdfColor>,
  pageBorder: PageBorder,
): void {
  if (totalThickness <= 0) return;
  const lineThickness = totalThickness / 3;
  const outerInset = offset + lineThickness / 2;
  const innerInset = offset + totalThickness - lineThickness / 2;
  const insets = [outerInset, innerInset];

  for (const inset of insets) {
    if (inset < 0 || inset * 2 > width || inset * 2 > height) continue;
    if (pageBorder.sides.top) {
      page.drawLine({ start: { x: inset, y: height - inset }, end: { x: width - inset, y: height - inset }, thickness: lineThickness, color });
    }
    if (pageBorder.sides.right) {
      page.drawLine({ start: { x: width - inset, y: height - inset }, end: { x: width - inset, y: inset }, thickness: lineThickness, color });
    }
    if (pageBorder.sides.bottom) {
      page.drawLine({ start: { x: inset, y: inset }, end: { x: width - inset, y: inset }, thickness: lineThickness, color });
    }
    if (pageBorder.sides.left) {
      page.drawLine({ start: { x: inset, y: height - inset }, end: { x: inset, y: inset }, thickness: lineThickness, color });
    }
  }
}

function rotatedWatermarkOrigin(centerX: number, centerY: number, textWidth: number, textHeight: number, angleDegrees: number): { x: number; y: number } {
  const angle = angleDegrees * Math.PI / 180;
  const halfWidth = textWidth / 2;
  const halfHeight = textHeight / 2;
  return {
    x: centerX - (Math.cos(angle) * halfWidth - Math.sin(angle) * halfHeight),
    y: centerY - (Math.sin(angle) * halfWidth + Math.cos(angle) * halfHeight),
  };
}

function watermarkTextCenterX(pageWidth: number, textWidth: number, align: PageWatermark['horizontalAlign']): number {
  if (align === 'center') return pageWidth / 2;
  if (align === 'right') return pageWidth - textWidth / 2;
  return textWidth / 2;
}

function watermarkTextCenterY(pageHeight: number, textHeight: number, align: PageWatermark['verticalAlign']): number {
  if (align === 'middle') return pageHeight / 2;
  if (align === 'bottom') return textHeight / 2;
  return pageHeight - textHeight / 2;
}

function parsePdfColor(color: unknown, rgb: PdfLibModule['rgb']) {
  if (typeof color !== 'string') {
    return rgb(1, 1, 1);
  }
  const trimmed = color.trim();
  if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return rgb(1, 1, 1);
  }

  const normalized = trimmed.length === 4
    ? `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`
    : trimmed;
  const red = Number.parseInt(normalized.slice(1, 3), 16) / 255;
  const green = Number.parseInt(normalized.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(normalized.slice(5, 7), 16) / 255;
  return rgb(red, green, blue);
}
