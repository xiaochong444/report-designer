import { afterEach, describe, expect, it } from 'vitest';
import { hasCodeSymbolRenderer, renderCodeSymbolSvg } from '@report-designer/viewer';
import { registerBwipBarcodeRenderer, unregisterBwipBarcodeRenderer } from '../bwip-adapter';

describe('@report-designer/barcode bwip-js plugin', () => {
  afterEach(() => {
    unregisterBwipBarcodeRenderer();
  });

  it('registers bwip-js renderer for industrial barcode & QR formats and supports width quantization', () => {
    expect(hasCodeSymbolRenderer()).toBe(false);

    const dispose = registerBwipBarcodeRenderer();
    expect(hasCodeSymbolRenderer()).toBe(true);

    const code128 = renderCodeSymbolSvg({ type: 'barcode', value: 'ORD-2026-001', format: 'CODE128', foregroundColor: '#111111' });
    const ean13 = renderCodeSymbolSvg({ type: 'barcode', value: '5901234123457', format: 'EAN13', foregroundColor: '#111111' });
    const qr = renderCodeSymbolSvg({ type: 'qrcode', value: 'https://example.test/order/1001', format: 'QR_CODE', foregroundColor: '#111111' });
    const pdf417 = renderCodeSymbolSvg({ type: 'barcode', value: 'PDF417-DATA', format: 'PDF417', foregroundColor: '#111111' });

    expect(code128.ok).toBe(true);
    expect(ean13.ok).toBe(true);
    expect(qr.ok).toBe(true);
    expect(pdf417.ok).toBe(true);

    const narrow = renderCodeSymbolSvg({ type: 'barcode', value: 'ORD-1001', format: 'CODE128', widthMm: 40, heightMm: 10 });
    const wide = renderCodeSymbolSvg({ type: 'barcode', value: 'ORD-1001', format: 'CODE128', widthMm: 80, heightMm: 10 });
    const vw = (svg: string) => Number(/\bviewBox="0 0 ([\d.]+)/.exec(svg)?.[1] ?? 0);
    expect(vw(wide.svg)).toBeGreaterThan(vw(narrow.svg));

    dispose();
    expect(hasCodeSymbolRenderer()).toBe(false);
  });
});
