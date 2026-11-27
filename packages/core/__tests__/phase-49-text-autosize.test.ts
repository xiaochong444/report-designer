import { afterEach, describe, expect, it } from 'vitest';
import { measureTextBox, renderReport, setTextMetricsProvider, type Band } from '../src';
import { band, makeTemplate } from './phase-2-helpers';
import { textComponent } from './render-helpers';

const TITLE = '2026年度全国服装订单汇总统计报表（含各省份分组小计与合计）';
const PADDING = { top: 1.5, right: 2, bottom: 1.5, left: 2 };
const EPSILON_MM = 0.001;

function titleText(overrides: Parameters<typeof textComponent>[0] = {}) {
  return textComponent({
    width: 60,
    height: 8,
    text: TITLE,
    font: { family: 'Microsoft YaHei', size: 12, bold: true },
    padding: PADDING,
    canGrow: true,
    canShrink: true,
    ...overrides,
  });
}

function titleBand(components: ReturnType<typeof titleText>[], height: number, behavior: Partial<Band['behavior']> = {}) {
  return band('title', 'reportTitle', {
    height,
    components,
    behavior: {
      enabled: true,
      printOn: 'allPages',
      printIfEmpty: true,
      printOnAllPages: false,
      keepTogether: false,
      canBreak: false,
      printAtBottom: false,
      autoGrow: true,
      autoShrink: true,
      ...behavior,
    },
  });
}

function renderTitleBand(components: ReturnType<typeof titleText>[], height: number, behavior: Partial<Band['behavior']> = {}) {
  const document = renderReport(makeTemplate([titleBand(components, height, behavior)]), {});
  const box = document.pages[0].items[0];
  if (!box) throw new Error('expected a title band');
  return box;
}

afterEach(() => {
  setTextMetricsProvider(undefined);
});

describe('Phase 49 text auto size', () => {
  it('measures the text box with padding and border insets', () => {
    const plain = measureTextBox(titleText({ padding: undefined }), TITLE);
    const padded = measureTextBox(titleText(), TITLE);
    const bordered = measureTextBox(titleText({
      border: { style: 'solid', width: 0.2, color: '#000', sides: { top: true, right: true, bottom: true, left: true } },
    }), TITLE);

    expect(padded.height).toBeCloseTo(plain.height + PADDING.top + PADDING.bottom, 3);
    // 0.2mm 边框按最小可打印宽度 0.3mm 计入占位
    expect(bordered.height).toBeCloseTo(padded.height + 0.6, 3);
  });

  it('keeps the measured height equal to line boxes plus insets', () => {
    const measured = measureTextBox(titleText(), TITLE);

    expect(measured.lineCount).toBeGreaterThan(1);
    expect(measured.height).toBeCloseTo(
      measured.lineCount * measured.lineHeightMm + PADDING.top + PADDING.bottom,
      2,
    );
    expect(measured.ascentMm).toBeGreaterThan(0);
    expect(measured.ascentMm).toBeLessThanOrEqual(measured.lineHeightMm);
  });

  it('never shrinks below the insets of an empty text box', () => {
    const measured = measureTextBox(titleText({ height: 30, text: '' }), '');

    expect(measured.height).toBeCloseTo(measured.lineHeightMm + PADDING.top + PADDING.bottom, 3);
  });

  it('pushes the components below a grown text box down and keeps them inside the band', () => {
    const measured = measureTextBox(titleText(), TITLE);
    const box = renderTitleBand([
      titleText({ id: 'title' }),
      { ...titleText({ id: 'subtitle', y: 10, height: 4, text: '副标题', canGrow: false, canShrink: false }) },
    ], 12);

    const title = box.components.find((component) => component.id === 'title');
    const subtitle = box.components.find((component) => component.id === 'subtitle');
    expect(title?.height).toBeCloseTo(measured.height, 3);
    expect(subtitle?.y - box.y).toBeCloseTo(10 + (measured.height - 8), 3);
    expect(box.height).toBeCloseTo(10 + (measured.height - 8) + 4, 3);
    for (const component of box.components) {
      expect(component.y - box.y + component.height).toBeLessThanOrEqual(box.height + EPSILON_MM);
    }
  });

  it('pulls the components below a shrunk text box up', () => {
    const box = renderTitleBand([
      titleText({ id: 'note', height: 30, text: '备注', canGrow: false }),
      { ...titleText({ id: 'rule', y: 32, height: 0.5, text: '', canGrow: false, canShrink: false }) },
    ], 40);

    const note = box.components.find((component) => component.id === 'note');
    const rule = box.components.find((component) => component.id === 'rule');
    expect(note?.height).toBeLessThan(30);
    expect(rule?.y - box.y).toBeCloseTo(32 + ((note?.height ?? 0) - 30), 3);
    expect(box.height).toBeCloseTo((rule?.y ?? 0) - box.y + 0.5, 3);
  });

  it('keeps side by side components on their own row', () => {
    const box = renderTitleBand([
      titleText({ id: 'left', x: 0 }),
      titleText({ id: 'right', x: 70 }),
      { ...titleText({ id: 'rule', y: 10, height: 0.5, text: '', canGrow: false, canShrink: false }) },
    ], 12);

    const left = box.components.find((component) => component.id === 'left');
    const right = box.components.find((component) => component.id === 'right');
    const rule = box.components.find((component) => component.id === 'rule');
    expect(right?.y).toBeCloseTo(left?.y ?? 0, 3);
    expect(rule?.y - box.y).toBeCloseTo(10 + ((left?.height ?? 0) - 8), 3);
  });

  it('keeps a fixed height band flagged as overflow while components follow measured geometry', () => {
    const measured = measureTextBox(titleText(), TITLE);
    const box = renderTitleBand([
      titleText({ id: 'title' }),
      { ...titleText({ id: 'subtitle', y: 10, height: 4, text: '副标题', canGrow: false, canShrink: false }) },
    ], 12, { autoGrow: false, autoShrink: false });

    const subtitle = box.components.find((component) => component.id === 'subtitle');
    expect(box.height).toBe(12);
    expect(box.overflow).toBe(true);
    expect(subtitle?.y - box.y).toBeCloseTo(10 + (measured.height - 8), 3);
  });

  it('publishes the measured line metrics on the rendered text style', () => {
    const box = renderTitleBand([titleText({ id: 'title' })], 12);
    const title = box.components.find((component) => component.id === 'title');

    expect(title?.style?.lineHeightMm).toBeGreaterThan(0);
    expect(title?.style?.ascentMm).toBeGreaterThan(0);
    expect(title?.height).toBeCloseTo(
      (title?.style?.lineHeightMm ?? 0) * 3 + PADDING.top + PADDING.bottom,
      2,
    );
  });

  it('uses the host text metrics provider when one is installed', () => {
    const fallback = measureTextBox(titleText(), TITLE);
    setTextMetricsProvider((request) => (request.content === TITLE ? { lineCount: 5, baselineOffsetEm: 0.9 } : undefined));
    const measured = measureTextBox(titleText(), TITLE);

    expect(measured.lineCount).toBe(5);
    expect(measured.height).toBeCloseTo(5 * measured.lineHeightMm + PADDING.top + PADDING.bottom, 2);
    expect(measured.ascentMm).toBeCloseTo(0.9 * 12 * 0.3528, 3);
    expect(fallback.lineCount).not.toBe(5);
  });
});
