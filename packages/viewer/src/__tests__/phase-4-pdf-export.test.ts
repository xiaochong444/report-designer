import { describe, expect, it } from 'vitest';
import { PDFFont, PDFDocument, PDFPage, StandardFonts } from 'pdf-lib';
import { vi } from 'vitest';
import { exportRenderDocumentToPDF } from '../export/pdf/export-render-document';
import { dataUrlToUint8Array, safePdfText, stripHtmlToPdfText } from '../export/pdf/pdf-component-rendering';
import { BARCODE_FORMATS, QR_CODE_FORMATS, renderCodeSymbolSvg } from '../code-symbols';
import { makeRenderDocument } from './phase-4-helpers';

describe('Phase 4 PDF export', () => {
  it('keeps Chinese text when the selected PDF font can encode it', () => {
    const font = { encodeText: vi.fn() };

    expect(safePdfText('销售订单', font)).toBe('销售订单');
  });

  it('falls back for Chinese text when the selected PDF font cannot encode it', () => {
    const font = { encodeText: vi.fn(() => { throw new Error('WinAnsi cannot encode'); }) };

    expect(safePdfText('销售订单', font)).toBe('????');
  });

  it('exports a RenderDocument PDF byte array', async () => {
    const bytes = await exportRenderDocumentToPDF(makeRenderDocument());

    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it('draws the page background before page content when exporting PDF', async () => {
    const document = makeRenderDocument();
    document.pages[0].backgroundColor = '#fff7e6';
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');

    await exportRenderDocumentToPDF(document);

    expect(drawRectangle).toHaveBeenNthCalledWith(1, expect.objectContaining({
      x: 0,
      y: 0,
      width: expect.closeTo(595.275, 2),
      height: expect.closeTo(841.89, 2),
    }));
    drawRectangle.mockRestore();
  });

  it('does not draw a black fill for transparent component backgrounds when exporting PDF', async () => {
    const document = makeRenderDocument();
    const text = document.pages[0].items[0].components[0];
    text.style = {
      font: { family: 'Arial', size: 11, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
      border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
      backgroundColor: 'transparent',
      textAlign: 'left',
    };
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');

    await exportRenderDocumentToPDF(document);

    expect(drawRectangle).not.toHaveBeenCalled();

    drawRectangle.mockRestore();
  });

  it('draws text component borders by enabled side and aligns text like preview', async () => {
    const document = makeRenderDocument();
    const text = document.pages[0].items[0].components[0];
    if (text.type !== 'text') throw new Error('Expected text component');
    text.x = 30;
    text.y = 40;
    text.width = 60;
    text.height = 12;
    text.content = 'Centered';
    text.style = {
      font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
      border: { style: 'solid', width: 0.2, color: '#1677ff', sides: { top: false, right: false, bottom: true, left: false } },
      padding: { top: 1, right: 2, bottom: 1, left: 2 },
      textAlign: 'center',
      verticalAlign: 'middle',
    };
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');

    await exportRenderDocumentToPDF(document);

    const borderLines = drawLine.mock.calls.filter(([options]) => (
      options.color?.red === 22 / 255
      && options.color?.green === 119 / 255
      && options.color?.blue === 255 / 255
    ));
    expect(borderLines).toHaveLength(1);
    expect(borderLines[0]?.[0]).toEqual(expect.objectContaining({
      start: { x: expect.closeTo(30 * 72 / 25.4, 2), y: expect.closeTo((297 - 40 - 12) * 72 / 25.4, 2) },
      end: { x: expect.closeTo((30 + 60) * 72 / 25.4, 2), y: expect.closeTo((297 - 40 - 12) * 72 / 25.4, 2) },
      thickness: expect.closeTo(0.3 * 72 / 25.4, 2),
    }));
    expect(drawRectangle.mock.calls.some(([options]) => options.borderColor?.red === 22 / 255)).toBe(false);

    const textCall = drawText.mock.calls.find(([value]) => value === 'Centered');
    const textOptions = textCall?.[1];
    const mmToPt = 72 / 25.4;
    const maxWidth = (60 - 4) * mmToPt;
    const expectedTextX = 30 * mmToPt + 2 * mmToPt + Math.max(0, maxWidth - textOptions!.font.widthOfTextAtSize('Centered', 10)) / 2;
    // 与预览同一套模型：内容区 = 盒高 - padding - 生效边框（0.2mm 按最小可打印 0.3mm 计），
    // 单行行盒高 1.2em，基线在行盒顶部下方 1em 处，整体按 middle 居中。
    const boxBottom = (297 - 40 - 12) * mmToPt;
    const contentBottom = boxBottom + (1 + 0.3) * mmToPt;
    const contentTop = boxBottom + (12 - 1) * mmToPt;
    const lineHeight = 10 * 1.2;
    const ascent = 10;
    const expectedTextY = contentBottom + (contentTop - contentBottom - lineHeight) / 2 + lineHeight - ascent;
    expect(textOptions?.x).toBeCloseTo(expectedTextX, 1);
    expect(textOptions?.y).toBeCloseTo(expectedTextY, 1);
    expect(textOptions?.maxWidth).toBeCloseTo(maxWidth, 1);

    drawRectangle.mockRestore();
    drawText.mockRestore();
    drawLine.mockRestore();
  });

  it('centers rasterized Chinese text by its measured visual width when exporting PDF', async () => {
    const restoreCanvas = mockCanvasTextMeasurement((text) => text.length * 13 * 3);
    const document = makeRenderDocument();
    const text = document.pages[0].items[0].components[0];
    if (text.type !== 'text') throw new Error('Expected text component');
    text.x = 151;
    text.y = 1;
    text.width = 28;
    text.height = 8;
    text.content = '已审核';
    text.style = {
      font: { family: 'Microsoft YaHei', size: 13, bold: true, italic: false, underline: false, strikethrough: false, color: '#ff0000' },
      textAlign: 'center',
      verticalAlign: 'middle',
    };
    const drawImage = vi.spyOn(PDFPage.prototype, 'drawImage');

    try {
      await exportRenderDocumentToPDF(document);

      const imageOptions = drawImage.mock.calls[0]?.[1];
      const mmToPt = 72 / 25.4;
      const expectedTextWidth = 39;
      expect(imageOptions?.x).toBeCloseTo(151 * mmToPt + (28 * mmToPt - expectedTextWidth) / 2, 1);
      expect(imageOptions?.width).toBeCloseTo(expectedTextWidth, 1);
      // 栅格图高 1.35em、基线在顶部下方 1em，图片底边要落在 基线 - 0.35em 处，
      // 否则中文会比预览整体上移。
      const boxBottom = (297 - 1 - 8) * mmToPt;
      const lineHeight = 13 * 1.2;
      const baselineY = boxBottom + (8 * mmToPt - lineHeight) / 2 + lineHeight - 13;
      expect(imageOptions?.height).toBeCloseTo(13 * 1.35, 1);
      expect(imageOptions?.y).toBeCloseTo(baselineY - 13 * 0.35, 1);
    } finally {
      drawImage.mockRestore();
      restoreCanvas();
    }
  });

  it('wraps rasterized Chinese text to multiple PDF lines like the preview text box', async () => {
    const restoreCanvas = mockCanvasTextMeasurement((text) => text.length * 10 * 3);
    const document = makeRenderDocument();
    const text = document.pages[0].items[0].components[0];
    if (text.type !== 'text') throw new Error('Expected text component');
    text.x = 166;
    text.y = 23;
    text.width = 28;
    text.height = 10;
    text.content = '江苏省南京市雨花台区';
    text.style = {
      font: { family: 'Microsoft YaHei', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
      textAlign: 'left',
      verticalAlign: 'top',
    };
    const drawImage = vi.spyOn(PDFPage.prototype, 'drawImage');

    try {
      await exportRenderDocumentToPDF(document);

      const textImages = drawImage.mock.calls.map(([, options]) => options);
      expect(textImages).toHaveLength(2);
      expect(textImages[0]?.width).toBeLessThanOrEqual(28 * 72 / 25.4);
      expect(textImages[1]?.y).toBeLessThan(textImages[0]?.y ?? 0);
    } finally {
      drawImage.mockRestore();
      restoreCanvas();
    }
  });

  it('falls back from invalid page appearance PDF colors without NaN channels', async () => {
    const document = makeRenderDocument();
    document.pages[0].backgroundColor = '#zzzzzz';
    document.pages[0].watermark = {
      enabled: true,
      text: 'Internal',
      fontFamily: 'Arial',
      fontSize: 18,
      color: 'javascript:alert(1)',
      opacity: 0.2,
      angle: 0,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      showBehind: true,
    };
    document.pages[0].pageBorder = {
      enabled: true,
      style: 'solid',
      width: 0.4,
      color: '#zzzzzz',
      sides: { top: true, right: true, bottom: true, left: true },
      offset: 5,
    };
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');
    const expectFiniteColor = (color: any) => {
      expect(Number.isFinite(color?.red)).toBe(true);
      expect(Number.isFinite(color?.green)).toBe(true);
      expect(Number.isFinite(color?.blue)).toBe(true);
    };

    await expect(exportRenderDocumentToPDF(document)).resolves.toBeInstanceOf(Uint8Array);

    expectFiniteColor(drawRectangle.mock.calls[0]?.[0].color);
    const watermarkCall = drawText.mock.calls.find(([text]) => text === 'Internal');
    expectFiniteColor(watermarkCall?.[1]?.color);
    const borderCalls = drawLine.mock.calls.filter(([options]) => Math.abs((options.thickness ?? 0) - 1.134) < 0.01);
    expect(borderCalls.length).toBeGreaterThan(0);
    for (const [options] of borderCalls) {
      expectFiniteColor(options.color);
    }

    drawRectangle.mockRestore();
    drawText.mockRestore();
    drawLine.mockRestore();
  });

  it('draws behind watermark after background and before page content when exporting PDF', async () => {
    const document = makeRenderDocument();
    document.pages[0].backgroundColor = '#fff7e6';
    document.pages[0].watermark = {
      enabled: true,
      text: 'Internal',
      fontFamily: 'SimSun',
      fontSize: 36,
      color: '#ff4d4f',
      opacity: 0.25,
      angle: -30,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      showBehind: true,
    };
    document.pages[0].pageBorder = {
      enabled: true,
      style: 'dashed',
      width: 0.4,
      color: '#1677ff',
      sides: { top: true, right: false, bottom: true, left: true },
      offset: 5,
    };
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');

    await exportRenderDocumentToPDF(document);

    expect(drawRectangle.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
      x: 0,
      y: 0,
      width: expect.closeTo(595.275, 2),
      height: expect.closeTo(841.89, 2),
    }));
    const watermarkCallIndex = drawText.mock.calls.findIndex(([text]) => text === 'Internal');
    const itemCallIndex = drawText.mock.calls.findIndex(([text]) => text === 'Hello PDF');
    expect(watermarkCallIndex).toBeGreaterThanOrEqual(0);
    expect(itemCallIndex).toBeGreaterThanOrEqual(0);
    expect(drawText.mock.calls[watermarkCallIndex]?.[1]).toEqual(expect.objectContaining({
      size: expect.closeTo(102.047, 2),
      opacity: 0.25,
      rotate: expect.any(Object),
    }));
    const backgroundOrder = drawRectangle.mock.invocationCallOrder[0];
    const watermarkOrder = drawText.mock.invocationCallOrder[watermarkCallIndex];
    const itemOrder = drawText.mock.invocationCallOrder[itemCallIndex];
    const borderLineCalls = drawLine.mock.calls.filter(([options]) => Math.abs((options.thickness ?? 0) - 1.134) < 0.01);
    expect(borderLineCalls).toHaveLength(3);
    const firstBorderLineOrder = drawLine.mock.invocationCallOrder.find((_, index) => Math.abs((drawLine.mock.calls[index]?.[0].thickness ?? 0) - 1.134) < 0.01);
    expect(backgroundOrder).toBeLessThan(watermarkOrder);
    expect(watermarkOrder).toBeLessThan(itemOrder);
    expect(itemOrder).toBeLessThan(firstBorderLineOrder ?? 0);

    drawRectangle.mockRestore();
    drawText.mockRestore();
    drawLine.mockRestore();
  });

  it('draws foreground watermark after page content and before page border when exporting PDF', async () => {
    const document = makeRenderDocument();
    document.pages[0].backgroundColor = '#fff7e6';
    document.pages[0].watermark = {
      enabled: true,
      text: 'Internal',
      fontFamily: 'SimSun',
      fontSize: 36,
      color: '#ff4d4f',
      opacity: 0.25,
      angle: -30,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      showBehind: false,
    };
    document.pages[0].pageBorder = {
      enabled: true,
      style: 'dashed',
      width: 0.4,
      color: '#1677ff',
      sides: { top: true, right: false, bottom: true, left: true },
      offset: 5,
    };
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');

    await exportRenderDocumentToPDF(document);

    const watermarkCallIndex = drawText.mock.calls.findIndex(([text]) => text === 'Internal');
    const itemCallIndex = drawText.mock.calls.findIndex(([text]) => text === 'Hello PDF');
    expect(watermarkCallIndex).toBeGreaterThanOrEqual(0);
    expect(itemCallIndex).toBeGreaterThanOrEqual(0);
    const backgroundOrder = drawRectangle.mock.invocationCallOrder[0];
    const itemOrder = drawText.mock.invocationCallOrder[itemCallIndex];
    const watermarkOrder = drawText.mock.invocationCallOrder[watermarkCallIndex];
    const firstBorderLineOrder = drawLine.mock.invocationCallOrder.find((_, index) => Math.abs((drawLine.mock.calls[index]?.[0].thickness ?? 0) - 1.134) < 0.01);
    expect(backgroundOrder).toBeLessThan(itemOrder);
    expect(itemOrder).toBeLessThan(watermarkOrder);
    expect(watermarkOrder).toBeLessThan(firstBorderLineOrder ?? 0);

    drawRectangle.mockRestore();
    drawText.mockRestore();
    drawLine.mockRestore();
  });

  it('draws double page borders as two PDF lines per enabled side', async () => {
    const document = makeRenderDocument();
    document.pages[0].pageBorder = {
      enabled: true,
      style: 'double',
      width: 0.4,
      color: '#1677ff',
      sides: { top: true, right: true, bottom: true, left: true },
      offset: 5,
    };
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');

    await exportRenderDocumentToPDF(document);

    const totalBorderWidth = 0.4 * 72 / 25.4;
    const expectedLineThickness = totalBorderWidth / 3;
    const borderLines = drawLine.mock.calls
      .map(([options]) => options)
      .filter((options) => Math.abs((options.thickness ?? 0) - expectedLineThickness) < 0.01);
    expect(borderLines).toHaveLength(8);

    const pageHeight = 297 * 72 / 25.4;
    const topLines = borderLines.filter((options) => (
      Math.abs(options.start.y - options.end.y) < 0.01
      && options.start.y > pageHeight / 2
    ));
    const topYs = topLines.map((options) => options.start.y).sort((a, b) => b - a);
    expect(topYs).toHaveLength(2);
    expect(topYs[0] - topYs[1] + expectedLineThickness).toBeCloseTo(totalBorderWidth, 2);

    drawLine.mockRestore();
  });

  it('uses safe PDF text when exporting a Chinese page watermark', async () => {
    const document = makeRenderDocument();
    document.pages[0].watermark = {
      enabled: true,
      text: '内部',
      fontFamily: 'SimSun',
      fontSize: 18,
      color: '#000000',
      opacity: 0.2,
      angle: 0,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      showBehind: true,
    };
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    await expect(exportRenderDocumentToPDF(document)).resolves.toBeInstanceOf(Uint8Array);

    expect(drawText.mock.calls.some(([text]) => text === '??')).toBe(true);

    drawText.mockRestore();
  });

  it('centers the PDF watermark draw position around the text box for middle alignment', async () => {
    const document = makeRenderDocument();
    document.pages[0].watermark = {
      enabled: true,
      text: 'Internal',
      fontFamily: 'Arial',
      fontSize: 18,
      color: '#000000',
      opacity: 0.2,
      angle: 0,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      showBehind: true,
    };
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const widthOfTextAtSize = vi.spyOn(PDFFont.prototype, 'widthOfTextAtSize').mockReturnValue(120);
    const heightAtSize = vi.spyOn(PDFFont.prototype, 'heightAtSize').mockReturnValue(40);

    await exportRenderDocumentToPDF(document);

    const watermarkCall = drawText.mock.calls.find(([text]) => text === 'Internal');
    expect(watermarkCall?.[1]).toEqual(expect.objectContaining({
      x: expect.closeTo((210 * 72 / 25.4) / 2 - 60, 2),
      y: expect.closeTo((297 * 72 / 25.4) / 2 - 20, 2),
    }));

    drawText.mockRestore();
    widthOfTextAtSize.mockRestore();
    heightAtSize.mockRestore();
  });

  it('keeps the rotated PDF watermark visual center on the target anchor', async () => {
    const document = makeRenderDocument();
    document.pages[0].watermark = {
      enabled: true,
      text: 'Internal',
      fontFamily: 'Arial',
      fontSize: 18,
      color: '#000000',
      opacity: 0.2,
      angle: 90,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      showBehind: true,
    };
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const widthOfTextAtSize = vi.spyOn(PDFFont.prototype, 'widthOfTextAtSize').mockReturnValue(120);
    const heightAtSize = vi.spyOn(PDFFont.prototype, 'heightAtSize').mockReturnValue(40);

    await exportRenderDocumentToPDF(document);

    const watermarkCall = drawText.mock.calls.find(([text]) => text === 'Internal');
    expect(watermarkCall?.[1]).toEqual(expect.objectContaining({
      x: expect.closeTo((210 * 72 / 25.4) / 2 + 20, 2),
      y: expect.closeTo((297 * 72 / 25.4) / 2 - 60, 2),
    }));

    drawText.mockRestore();
    widthOfTextAtSize.mockRestore();
    heightAtSize.mockRestore();
  });

  it('keeps a non-centered rotated PDF watermark anchored by the text center', async () => {
    const document = makeRenderDocument();
    document.pages[0].watermark = {
      enabled: true,
      text: 'Draft',
      fontFamily: 'Arial',
      fontSize: 18,
      color: '#000000',
      opacity: 0.2,
      angle: 90,
      horizontalAlign: 'left',
      verticalAlign: 'top',
      showBehind: true,
    };
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const widthOfTextAtSize = vi.spyOn(PDFFont.prototype, 'widthOfTextAtSize').mockReturnValue(120);
    const heightAtSize = vi.spyOn(PDFFont.prototype, 'heightAtSize').mockReturnValue(40);

    await exportRenderDocumentToPDF(document);

    const watermarkCall = drawText.mock.calls.find(([text]) => text === 'Draft');
    expect(watermarkCall?.[1]).toEqual(expect.objectContaining({
      x: expect.closeTo(80, 2),
      y: expect.closeTo((297 * 72 / 25.4) - 80, 2),
      rotate: expect.any(Object),
    }));

    drawText.mockRestore();
    widthOfTextAtSize.mockRestore();
    heightAtSize.mockRestore();
  });

  it('keeps PDF double page border strokes within the configured total border width', async () => {
    const document = makeRenderDocument();
    document.pages[0].pageBorder = {
      enabled: true,
      style: 'double',
      width: 0.9,
      color: '#1677ff',
      sides: { top: true, right: false, bottom: false, left: false },
      offset: 5,
    };
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');

    await exportRenderDocumentToPDF(document);

    const pageHeight = 297 * 72 / 25.4;
    const totalBorderWidth = 0.9 * 72 / 25.4;
    const topLines = drawLine.mock.calls
      .map(([options]) => options)
      .filter((options) => (
        Math.abs(options.start.y - options.end.y) < 0.01
        && options.start.y > pageHeight / 2
        && options.color?.red === 22 / 255
        && options.color?.green === 119 / 255
        && options.color?.blue === 255 / 255
      ))
      .sort((a, b) => b.start.y - a.start.y);
    expect(topLines).toHaveLength(2);
    expect(topLines[0].thickness).toBeCloseTo(totalBorderWidth / 3, 2);
    expect(topLines[1].thickness).toBeCloseTo(totalBorderWidth / 3, 2);
    const occupiedWidth = topLines[0].start.y - topLines[1].start.y + (topLines[0].thickness ?? 0);
    expect(occupiedWidth).toBeLessThanOrEqual(totalBorderWidth + 0.01);

    drawLine.mockRestore();
  });

  it('provides deterministic browser-compatible helpers for component PDF rendering', () => {
    const bytes = dataUrlToUint8Array('data:image/png;base64,iVBORw0KGgo=');

    expect(Array.from(bytes.slice(0, 4))).toEqual([137, 80, 78, 71]);
    expect(stripHtmlToPdfText('<p>Hello <strong>PDF</strong></p><script>alert(1)</script>')).toBe('Hello PDF');
  });

  it('generates standards-based SVG symbols for one-dimensional barcodes and QR codes', () => {
    expect(BARCODE_FORMATS).toEqual(['CODE128', 'EAN13', 'EAN8', 'UPC', 'CODE39', 'ITF14', 'CODE93', 'CODABAR', 'GS1_128', 'DATA_MATRIX', 'PDF417']);
    expect(QR_CODE_FORMATS).toEqual(['QR_CODE']);

    const barcode = renderCodeSymbolSvg({ type: 'barcode', value: 'ORD-1001', format: 'CODE128', foregroundColor: '#111111' });
    const qrcode = renderCodeSymbolSvg({ type: 'qrcode', value: 'https://example.test/order/ORD-1001', format: 'QR_CODE', foregroundColor: '#111111' });

    expect(barcode.ok).toBe(true);
    expect(barcode.svg).toContain('<svg');
    expect(barcode.svg).not.toContain('ORD-1001');
    expect(qrcode.ok).toBe(true);
    expect(qrcode.svg).toContain('<svg');
    expect(qrcode.svg).toContain('viewBox');
  });

  it('lets the barcode generator quantize one-dimensional symbols for the target PDF size', () => {
    const narrow = renderCodeSymbolSvg({ type: 'barcode', value: 'ORD-1001', format: 'CODE128', foregroundColor: '#111111', widthMm: 40, heightMm: 10 });
    const wide = renderCodeSymbolSvg({ type: 'barcode', value: 'ORD-1001', format: 'CODE128', foregroundColor: '#111111', widthMm: 80, heightMm: 10 });
    const viewBoxWidth = (svg: string) => Number(/\bviewBox="0 0 ([\d.]+)/.exec(svg)?.[1] ?? 0);

    expect(narrow.ok).toBe(true);
    expect(wide.ok).toBe(true);
    expect(viewBoxWidth(wide.svg)).toBeGreaterThan(viewBoxWidth(narrow.svg));
  });

  it('centers barcode human-readable text when exporting PDF', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components = [{
      id: 'barcode-centered',
      type: 'barcode',
      x: 30,
      y: 40,
      width: 50,
      height: 16,
      value: 'ORD-1001',
      format: 'CODE128',
      showText: true,
      style: {},
    }];
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    await exportRenderDocumentToPDF(document);

    const textCall = drawText.mock.calls.find(([text]) => text === 'ORD-1001');
    expect(textCall).toBeDefined();
    const [, options] = textCall!;
    const componentLeft = 30 * (72 / 25.4);
    const componentWidth = 50 * (72 / 25.4);
    const textWidth = options?.font?.widthOfTextAtSize('ORD-1001', Number(options?.size)) ?? 0;
    expect(Number(options?.x)).toBeCloseTo(componentLeft + (componentWidth - textWidth) / 2, 1);

    drawText.mockRestore();
  });

  it('exports one-dimensional barcode bars with generator-provided module widths', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components = [{
      id: 'barcode-bars',
      type: 'barcode',
      x: 30,
      y: 40,
      width: 60,
      height: 16,
      value: 'ORD-1001',
      format: 'CODE128',
      showText: false,
      style: {},
    }];
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');

    await exportRenderDocumentToPDF(document);

    const componentWidth = 60 * (72 / 25.4);
    const barWidths = drawRectangle.mock.calls
      .map(([options]) => Number(options?.width))
      .filter(width => Number.isFinite(width) && width > 0 && width < componentWidth / 8);
    const uniqueWidths = new Set(barWidths.map(width => width.toFixed(3)));
    expect(uniqueWidths.size).toBeGreaterThan(1);
    expect(Math.min(...barWidths)).toBeGreaterThan(0);

    drawRectangle.mockRestore();
  });

  it('anchors PDF QR code paths to the component top edge', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components = [{
      id: 'qrcode-position',
      type: 'qrcode',
      x: 30,
      y: 40,
      width: 15,
      height: 15,
      value: 'https://example.test/order/ORD-1001',
      format: 'QR_CODE',
      style: {},
    } as any];
    const drawSvgPath = vi.spyOn(PDFPage.prototype, 'drawSvgPath');

    await exportRenderDocumentToPDF(document);

    const qrcodeCall = drawSvgPath.mock.calls.find(([, options]) => Number(options?.scale) > 0);
    expect(qrcodeCall).toBeDefined();
    const [, options] = qrcodeCall!;
    const mmToPt = 72 / 25.4;
    expect(Number(options?.x)).toBeCloseTo(30 * mmToPt, 1);
    expect(Number(options?.y)).toBeCloseTo((297 - 40) * mmToPt, 1);

    drawSvgPath.mockRestore();
  });

  it('exports containers and common components from the render document', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components.push({
      id: 'panel-1',
      type: 'panel',
      x: 30,
      y: 30,
      width: 120,
      height: 80,
      style: { backgroundColor: '#ffffff' },
      children: [
        { id: 'image-1', type: 'image', x: 35, y: 35, width: 20, height: 20, src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lxwQ2wAAAABJRU5ErkJggg==', style: {} },
        { id: 'rich-1', type: 'richtext', x: 60, y: 35, width: 40, height: 10, html: '<strong>Rich</strong> PDF', style: {} },
        { id: 'barcode-1', type: 'barcode', x: 35, y: 60, width: 40, height: 15, value: 'ORD-1001', showText: true, style: {} },
        { id: 'qrcode-1', type: 'qrcode', x: 35, y: 78, width: 15, height: 15, value: 'https://example.test/order/ORD-1001', format: 'QR_CODE', style: {} } as any,
        { id: 'checkbox-1', type: 'checkbox', x: 80, y: 60, width: 30, height: 8, checked: true, label: 'Paid', style: {} },
        { id: 'line-1', type: 'line', x: 35, y: 82, width: 40, height: 5, lineColor: '#ff0000', lineWidth: 0.3, lineStyle: 'dashed', style: {} },
        { id: 'shape-1', type: 'shape', x: 80, y: 80, width: 20, height: 12, shapeType: 'ellipse', fillColor: '#eeeeee', borderColor: '#333333', borderWidth: 0.4, style: {} },
      ],
    });
    document.pages[0].items[0].components.push({
      id: 'subreport-1',
      type: 'subreport',
      x: 30,
      y: 120,
      width: 60,
      height: 30,
      templateUrl: 'child-report.json',
      missing: false,
      style: {},
      children: [
        { id: 'sub-text-1', type: 'text', x: 35, y: 125, width: 30, height: 8, content: 'Nested', style: {} },
      ],
    });

    const bytes = await exportRenderDocumentToPDF(document);

    expect(bytes.byteLength).toBeGreaterThan(900);
  });

  it('draws table cells, content, and cell borders when exporting PDF', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components.push({
      id: 'table-1',
      type: 'table',
      x: 30,
      y: 45,
      width: 90,
      height: 30,
      columns: [
        { id: 'col-1', title: 'Name', width: 45, field: 'name' },
        { id: 'col-2', title: 'Amount', width: 45, field: 'amount' },
      ],
      rows: [
        [
          { row: 0, column: 0, content: 'Name', rowSpan: 1, colSpan: 1, height: 8, style: { backgroundColor: '#f0f5ff', textAlign: 'center', verticalAlign: 'middle' } },
          { row: 0, column: 1, content: 'Amount', rowSpan: 1, colSpan: 1, height: 8, style: { backgroundColor: '#f0f5ff', textAlign: 'center', verticalAlign: 'middle' } },
        ],
        [
          {
            row: 1,
            column: 0,
            content: 'Alice',
            rowSpan: 1,
            colSpan: 1,
            height: 8,
            style: {
              backgroundColor: '#ffffff',
              padding: { top: 2, right: 3, bottom: 1, left: 4 },
              textAlign: 'left',
              verticalAlign: 'top',
              font: {
                family: 'Arial',
                size: 11,
                bold: true,
                italic: true,
                underline: true,
                strikethrough: true,
                color: '#1677ff',
              },
              border: { style: 'dashed', width: 0.4, color: '#ff4d4f', sides: { top: true, right: true, bottom: true, left: true } },
            },
          },
          { row: 1, column: 1, content: '$12.30', rowSpan: 1, colSpan: 1, height: 8, style: { textAlign: 'right', verticalAlign: 'bottom' } },
        ],
        [
          { row: 2, column: 0, content: 'Total', rowSpan: 1, colSpan: 1, height: 8, style: { backgroundColor: '#fff7e6' } },
          { row: 2, column: 1, content: '$12.30', rowSpan: 1, colSpan: 1, height: 8, style: { backgroundColor: '#fff7e6', textAlign: 'right' } },
        ],
      ],
      showBorder: true,
      style: {},
    });
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');

    await exportRenderDocumentToPDF(document);

    expect(drawText.mock.calls.some(([text]) => text === 'Name')).toBe(true);
    expect(drawText.mock.calls.some(([text]) => text === 'Alice')).toBe(true);
    expect(drawText.mock.calls.some(([text]) => text === 'Total')).toBe(true);
    const aliceCall = drawText.mock.calls.find(([text]) => text === 'Alice');
    expect(aliceCall?.[1]).toEqual(expect.objectContaining({
      size: 11,
      font: expect.objectContaining({ name: 'Helvetica-BoldOblique' }),
      color: expect.objectContaining({ red: 22 / 255, green: 119 / 255, blue: 255 / 255 }),
    }));
    expect(drawRectangle.mock.calls.some(([options]) => options.color?.red === 240 / 255 && options.color?.green === 245 / 255 && options.color?.blue === 255 / 255)).toBe(true);
    expect(drawRectangle.mock.calls.some(([options]) => options.color?.red === 255 / 255 && options.color?.green === 247 / 255 && options.color?.blue === 230 / 255)).toBe(true);
    expect(drawLine.mock.calls.some(([options]) => (
      options.color?.red === 255 / 255
      && options.color?.green === 77 / 255
      && options.color?.blue === 79 / 255
      && Math.abs((options.thickness ?? 0) - 0.4 * 72 / 25.4) < 0.01
      && JSON.stringify(options.dashArray) === '[6,4]'
    ))).toBe(true);
    expect(drawLine.mock.calls.filter(([options]) => (
      options.color?.red === 22 / 255
      && options.color?.green === 119 / 255
      && options.color?.blue === 255 / 255
      && Math.abs((options.thickness ?? 0) - 0.5) < 0.01
    ))).toHaveLength(2);

    drawRectangle.mockRestore();
    drawText.mockRestore();
    drawLine.mockRestore();
  });

  it('resolves PDF table fonts by registered font family', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components.push({
      id: 'family-table',
      type: 'table',
      x: 30,
      y: 45,
      width: 90,
      height: 16,
      columns: [
        { id: 'standard', title: 'Standard', width: 45, field: 'standard' },
        { id: 'custom', title: 'Custom', width: 45, field: 'custom' },
      ],
      rows: [[
        {
          row: 0,
          column: 0,
          content: 'Times cell',
          rowSpan: 1,
          colSpan: 1,
          height: 8,
          style: { font: { family: 'Times New Roman', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#111111' } },
        },
        {
          row: 0,
          column: 1,
          content: 'Brand cell',
          rowSpan: 1,
          colSpan: 1,
          height: 8,
          style: { font: { family: 'Brand Song', size: 10, bold: true, italic: true, underline: false, strikethrough: false, color: '#111111' } },
        },
      ]],
      showBorder: true,
      style: {},
    });
    const brandRegular = new Uint8Array([1, 2, 3]);
    const brandBoldItalic = new Uint8Array([4, 5, 6]);
    const originalEmbedFont = PDFDocument.prototype.embedFont;
    const embedFont = vi.spyOn(PDFDocument.prototype, 'embedFont').mockImplementation(function mockEmbedFont(this: PDFDocument, input: Parameters<PDFDocument['embedFont']>[0], options?: Parameters<PDFDocument['embedFont']>[1]) {
      if (input === brandRegular) {
        return originalEmbedFont.call(this, StandardFonts.Courier, options);
      }
      if (input === brandBoldItalic) {
        return originalEmbedFont.call(this, StandardFonts.CourierBoldOblique, options);
      }
      return originalEmbedFont.call(this, input, options);
    });
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    await exportRenderDocumentToPDF(document, {
      fontBytesByFamily: {
        'Brand Song': {
          regular: brandRegular,
          boldItalic: brandBoldItalic,
        },
      },
    });

    expect(drawText.mock.calls.find(([text]) => text === 'Times cell')?.[1]?.font).toEqual(expect.objectContaining({ name: 'Times-Roman' }));
    expect(drawText.mock.calls.find(([text]) => text === 'Brand cell')?.[1]?.font).toEqual(expect.objectContaining({ name: 'Courier-BoldOblique' }));
    expect(embedFont.mock.calls.some(([input]) => input === brandBoldItalic)).toBe(true);

    drawText.mockRestore();
    embedFont.mockRestore();
  });

  it('lays out PDF table rows from the table top when rows do not fill the component height', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components.push({
      id: 'table-top-layout',
      type: 'table',
      x: 30,
      y: 90,
      width: 60,
      height: 40,
      columns: [{ id: 'col-1', title: 'Name', width: 60, field: 'name' }],
      rows: [
        [{ row: 0, column: 0, content: 'Top row', rowSpan: 1, colSpan: 1, height: 8, style: { padding: { top: 1, right: 1, bottom: 1, left: 1 } } }],
        [{ row: 1, column: 0, content: 'Second row', rowSpan: 1, colSpan: 1, height: 8 }],
      ],
      showBorder: true,
      style: {},
    });
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    await exportRenderDocumentToPDF(document);

    const tableBottomY = (297 - 90 - 40) * 72 / 25.4;
    const expectedTopRowTextY = tableBottomY + 40 * 72 / 25.4 - 1 * 72 / 25.4 - 10;
    const topRowCall = drawText.mock.calls.find(([text]) => text === 'Top row');
    expect(topRowCall?.[1]?.y).toBeCloseTo(expectedTopRowTextY, 2);

    drawText.mockRestore();
  });

  it('does not draw fallback PDF table lines from showBorder', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components.push({
      id: 'table-disabled-border',
      type: 'table',
      x: 30,
      y: 90,
      width: 60,
      height: 16,
      columns: [{ id: 'col-1', title: 'Name', width: 60, field: 'name' }],
      rows: [
        [{ row: 0, column: 0, content: 'No border', rowSpan: 1, colSpan: 1, height: 8 }],
      ],
      showBorder: false,
      style: { border: { style: 'solid', width: 0.2, color: '#8c8c8c', sides: { top: true, right: true, bottom: true, left: true } } },
    });
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');
    const drawLine = vi.spyOn(PDFPage.prototype, 'drawLine');

    await exportRenderDocumentToPDF(document);

    expect(drawRectangle.mock.calls.some(([options]) => (
      options.borderColor?.red === 217 / 255
      && options.borderColor?.green === 217 / 255
      && options.borderColor?.blue === 217 / 255
      && JSON.stringify(options.borderDashArray) === '[6,4]'
    ))).toBe(false);
    expect(drawRectangle.mock.calls.some(([options]) => (
      options.borderColor?.red === 140 / 255
      && options.borderColor?.green === 140 / 255
      && options.borderColor?.blue === 140 / 255
    ))).toBe(false);
    expect(drawLine.mock.calls.some(([options]) => (
      options.color?.red === 217 / 255
      && options.color?.green === 217 / 255
      && options.color?.blue === 217 / 255
      && JSON.stringify(options.dashArray) === '[6,4]'
    ))).toBe(false);

    drawRectangle.mockRestore();
    drawLine.mockRestore();
  });

  it('draws PDF shape variants with matching fill and border styles', async () => {
    const document = makeRenderDocument();
    document.pages[0].items[0].components.push(
      {
        id: 'shape-triangle',
        type: 'shape',
        x: 30,
        y: 30,
        width: 24,
        height: 18,
        shapeType: 'triangle',
        fillColor: 'transparent',
        borderColor: '#1677ff',
        borderWidth: 0.4,
        borderStyle: 'dashed',
        style: {},
      },
      {
        id: 'shape-round',
        type: 'shape',
        x: 60,
        y: 30,
        width: 24,
        height: 18,
        shapeType: 'roundRect',
        fillColor: '#fff1b8',
        borderColor: '#fa8c16',
        borderWidth: 0.4,
        borderStyle: 'dotted',
        style: {},
      },
    );
    const drawSvgPath = vi.spyOn(PDFPage.prototype, 'drawSvgPath');
    const drawRectangle = vi.spyOn(PDFPage.prototype, 'drawRectangle');

    await exportRenderDocumentToPDF(document);

    const triangleCall = drawSvgPath.mock.calls.find(([, options]) => JSON.stringify(options?.borderDashArray) === '[6,4]');
    expect(triangleCall?.[1]).toEqual(expect.objectContaining({
      color: undefined,
      borderDashArray: [6, 4],
    }));
    const roundRectCall = drawSvgPath.mock.calls.find(([path, options]) => path.includes('C') && JSON.stringify(options?.borderDashArray) === '[1,3]');
    expect(roundRectCall?.[1]).toEqual(expect.objectContaining({
      borderDashArray: [1, 3],
    }));
    expect(drawRectangle.mock.calls.some(([options]) => options?.color?.red === 0 && options?.color?.green === 0 && options?.color?.blue === 0)).toBe(false);

    drawSvgPath.mockRestore();
    drawRectangle.mockRestore();
  });

  it('draws wrapped table cell text across multiple lines', async () => {
    const document = makeRenderDocument();
    const content = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    document.pages[0].items[0].components.push({
      id: 'table-wrap',
      type: 'table',
      x: 30,
      y: 60,
      width: 30,
      height: 12,
      columns: [{ id: 'col-1', title: 'Name', width: 30, field: 'name' }],
      rows: [[{ row: 0, column: 0, content, rowSpan: 1, colSpan: 1, height: 12, style: { wrap: true } }]],
      showBorder: false,
    });
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    await exportRenderDocumentToPDF(document);

    const cellLines = drawText.mock.calls
      .map(([text]) => text)
      .filter(text => text !== 'Hello PDF');
    expect(cellLines.length).toBeGreaterThan(1);
    expect(cellLines.join('')).toBe(content);
    drawText.mockRestore();
  });

  it('truncates long table cell text when the cell does not wrap', async () => {
    const document = makeRenderDocument();
    const content = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    document.pages[0].items[0].components.push({
      id: 'table-no-wrap',
      type: 'table',
      x: 30,
      y: 60,
      width: 30,
      height: 8,
      columns: [{ id: 'col-1', title: 'Name', width: 30, field: 'name' }],
      rows: [[{ row: 0, column: 0, content, rowSpan: 1, colSpan: 1, height: 8 }]],
      showBorder: false,
    });
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    await exportRenderDocumentToPDF(document);

    const cellLines = drawText.mock.calls
      .map(([text]) => text)
      .filter(text => text.startsWith('ABCDEF'));
    expect(cellLines).toHaveLength(1);
    expect(cellLines[0]).toMatch(/\.\.\.$/);
    expect(cellLines[0].length).toBeLessThan(content.length);
    drawText.mockRestore();
  });
});

function mockCanvasTextMeasurement(measure: (text: string) => number): () => void {
  const originalCreateElement = document.createElement.bind(document);
  const context = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textBaseline: 'alphabetic',
    beginPath: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    lineTo: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: measure(text) })),
    moveTo: vi.fn(),
    scale: vi.fn(),
    stroke: vi.fn(),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => context),
    toDataURL: vi.fn(() => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lxwQ2wAAAABJRU5ErkJggg=='),
  };
  const createElement = vi.spyOn(document, 'createElement').mockImplementation(((tagName: string, options?: ElementCreationOptions) => {
    if (tagName.toLowerCase() === 'canvas') return canvas as unknown as HTMLCanvasElement;
    return originalCreateElement(tagName, options);
  }) as typeof document.createElement);

  return () => createElement.mockRestore();
}
