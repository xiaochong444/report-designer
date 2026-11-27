/* @vitest-environment jsdom */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { measureTextBox, type TextComponent } from '@report-designer/core';
import { installBrowserTextMetrics } from '../renderers/text-metrics';
import { ensureReportFontsLoaded } from '../renderers/font-loading';

const MM_PER_PT = 0.3528;
const PT_TO_PX = 96 / 72;
const CHAR_WIDTH_PX = 8;
const FONT_ASCENT_PX = 15;
const FONT_DESCENT_PX = 5;
const FONT_SIZE_PT = 12;

function mockCanvasTextMetrics(): void {
  const original = document.createElement.bind(document);
  const context = {
    font: '',
    measureText: (text: string) => ({
      width: text.length * CHAR_WIDTH_PX,
      fontBoundingBoxAscent: FONT_ASCENT_PX,
      fontBoundingBoxDescent: FONT_DESCENT_PX,
    }),
  };
  vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => (
    tagName === 'canvas' ? { getContext: () => context } : original(tagName)
  )) as typeof document.createElement);
}

function textBox(overrides: Partial<TextComponent> = {}): TextComponent {
  return {
    id: 'title',
    type: 'text',
    x: 0,
    y: 0,
    width: 40,
    height: 8,
    text: '',
    font: { family: 'Microsoft YaHei', size: FONT_SIZE_PT, bold: true, italic: false, underline: false, strikethrough: false, color: '#000000' },
    textAlign: 'left',
    verticalAlign: 'top',
    canGrow: true,
    canShrink: true,
    ...overrides,
  } as TextComponent;
}

describe('Phase 49 browser text metrics', () => {
  beforeAll(() => {
    mockCanvasTextMetrics();
    installBrowserTextMetrics();
  });

  it('counts wrapped lines with real glyph widths instead of the heuristic', () => {
    // 40mm 内容宽 = 151.18px，每字 8px → 每行 18 字，40 字断成 18/18/4
    const measured = measureTextBox(textBox(), 'A'.repeat(40));

    expect(measured.lineCount).toBe(3);
    expect(measured.height).toBeCloseTo(3 * measured.lineHeightMm, 2);
  });

  it('derives the baseline offset from the font bounding box', () => {
    const measured = measureTextBox(textBox(), 'A'.repeat(40));

    const fontSizePx = FONT_SIZE_PT * PT_TO_PX;
    const halfLeadingPx = (fontSizePx * 1.2 - FONT_ASCENT_PX - FONT_DESCENT_PX) / 2;
    const expectedAscentMm = ((halfLeadingPx + FONT_ASCENT_PX) / fontSizePx) * FONT_SIZE_PT * MM_PER_PT;

    expect(measured.ascentMm).toBeCloseTo(expectedAscentMm, 3);
    expect(measured.ascentMm).toBeLessThanOrEqual(measured.lineHeightMm);
  });
});

describe('Phase 49 report font loading', () => {
  it('waits only for fonts the report actually declares', async () => {
    const original = Object.getOwnPropertyDescriptor(document, 'fonts');
    const load = vi.fn(() => Promise.resolve([]));
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load, ready: Promise.resolve() } });

    try {
      expect(await ensureReportFontsLoaded([])).toBe(false);
      expect(await ensureReportFontsLoaded([
        { id: 'yahei', name: 'Microsoft YaHei', family: 'Microsoft YaHei' },
        { id: 'custom', name: 'Custom', family: 'Custom Font', source: { url: 'https://example.com/custom.woff2' } },
      ])).toBe(true);
      expect(load).toHaveBeenCalledTimes(1);
      expect(load).toHaveBeenCalledWith('12px "Custom Font"');
    } finally {
      if (original) Object.defineProperty(document, 'fonts', original);
      else delete (document as { fonts?: unknown }).fonts;
    }
  });
});
