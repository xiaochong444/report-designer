import bwipjs from 'bwip-js';
import {
  BARCODE_FORMATS,
  registerCodeSymbolRenderer,
  unregisterCodeSymbolRenderer,
  type BarcodeFormat,
  type CodeSymbolOptions,
  type CodeSymbolRenderer,
  type QRCodeFormat,
  type RenderedCodeSymbolSvg,
} from '@report-designer/viewer';

const BWIP_BCID: Record<BarcodeFormat | QRCodeFormat, string> = {
  CODE128: 'code128',
  EAN13: 'ean13',
  EAN8: 'ean8',
  UPC: 'upca',
  CODE39: 'code39',
  ITF14: 'itf14',
  CODE93: 'code93',
  CODABAR: 'rationalizedCodabar',
  GS1_128: 'gs1-128',
  DATA_MATRIX: 'datamatrix',
  PDF417: 'pdf417',
  QR_CODE: 'qrcode',
};

function normalizeFormat(type: CodeSymbolOptions['type'], format?: string): BarcodeFormat | QRCodeFormat | null {
  if (type === 'qrcode') return 'QR_CODE';
  const candidate = (format || 'CODE128') as BarcodeFormat;
  return (BARCODE_FORMATS as readonly string[]).includes(candidate) ? candidate : null;
}

function normalizeHexColor(value?: string): string {
  const match = /^#?([a-f\d]{6})$/i.exec(value ?? '');
  return match ? match[1].toUpperCase() : '000000';
}

function positiveNumber(value?: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function fitCodeSymbolSvg(svg: string, type: CodeSymbolOptions['type']): string {
  const preserveAspectRatio = type === 'barcode' ? 'none' : 'xMidYMid meet';
  return svg.replace('<svg ', `<svg width="100%" height="100%" preserveAspectRatio="${preserveAspectRatio}" `);
}

function emptyCodeSymbolSvg(type: CodeSymbolOptions['type']): string {
  const viewBox = type === 'qrcode' ? '0 0 100 100' : '0 0 200 80';
  return `<svg width="100%" height="100%" preserveAspectRatio="${type === 'qrcode' ? 'xMidYMid meet' : 'none'}" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#FFFFFF" /></svg>`;
}

export function renderBwipCodeSymbolSvg(options: CodeSymbolOptions): RenderedCodeSymbolSvg {
  const value = String(options.value ?? '');
  if (!value) {
    return { ok: false, svg: emptyCodeSymbolSvg(options.type), error: 'Code value is empty.' };
  }

  const format = normalizeFormat(options.type, options.format);
  if (!format) {
    return { ok: false, svg: emptyCodeSymbolSvg(options.type), error: 'Unsupported code format.' };
  }

  try {
    const width = positiveNumber(options.widthMm);
    const height = positiveNumber(options.heightMm);
    const svg = bwipjs.toSVG({
      bcid: BWIP_BCID[format],
      text: value,
      scale: 2,
      includetext: false,
      backgroundcolor: 'FFFFFF',
      barcolor: normalizeHexColor(options.foregroundColor),
      paddingwidth: options.type === 'qrcode' ? 8 : 6,
      paddingheight: options.type === 'qrcode' ? 8 : 4,
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
    });
    return { ok: true, svg: fitCodeSymbolSvg(svg, options.type) };
  } catch (error) {
    return {
      ok: false,
      svg: emptyCodeSymbolSvg(options.type),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export const bwipCodeSymbolRenderer: CodeSymbolRenderer = {
  name: '@report-designer/barcode/bwip-js',
  renderSvg: renderBwipCodeSymbolSvg,
};

export function createBwipBarcodeRenderer(): CodeSymbolRenderer {
  return {
    name: '@report-designer/barcode/bwip-js',
    renderSvg: renderBwipCodeSymbolSvg,
  };
}

export function registerBwipBarcodeRenderer(): () => void {
  return registerCodeSymbolRenderer(bwipCodeSymbolRenderer);
}

export function unregisterBwipBarcodeRenderer(): void {
  unregisterCodeSymbolRenderer(bwipCodeSymbolRenderer);
}
