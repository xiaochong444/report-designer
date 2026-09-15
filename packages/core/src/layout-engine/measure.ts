import type { TextComponent } from '../template-model/types';

export interface MeasuredBox {
  width: number;
  height: number;
  lineCount: number;
  overflow: boolean;
}

export interface MeasuredTextLines {
  lineCount: number;
  height: number;
}

const MM_PER_PT = 0.3528;
const AVERAGE_CHAR_WIDTH_RATIO = 0.52;
const WIDE_CHAR_RATIO = 1;
const LINE_HEIGHT_RATIO = 1.2;
const WIDE_CHAR_PATTERN = /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/;

export function measureTextLines(content: string, widthMm: number, fontSizePt = 10): MeasuredTextLines {
  const lineHeightMm = fontSizePt * MM_PER_PT * LINE_HEIGHT_RATIO;
  const availableEm = Math.max(0.1, widthMm / (fontSizePt * MM_PER_PT));
  const normalized = content.length > 0 ? content : ' ';
  const lineCount = normalized
    .split(/\r?\n/)
    .reduce((count, line) => count + countTextLines(line, availableEm), 0);
  return { lineCount, height: roundMm(lineCount * lineHeightMm) };
}

function countTextLines(text: string, availableEm: number): number {
  let lines = 0;
  let usedEm = 0;
  let hasContent = false;

  for (const char of Array.from(text)) {
    const charEm = WIDE_CHAR_PATTERN.test(char) ? WIDE_CHAR_RATIO : AVERAGE_CHAR_WIDTH_RATIO;
    if (hasContent && usedEm + charEm > availableEm) {
      lines += 1;
      usedEm = 0;
      hasContent = false;
    }
    usedEm += charEm;
    hasContent = true;
  }

  return lines + (hasContent ? 1 : 0);
}

export function measureTextBox(component: TextComponent, content: string): MeasuredBox {
  const fontSizePt = component.font?.size ?? 10;
  const lineHeightMm = fontSizePt * MM_PER_PT * LINE_HEIGHT_RATIO;
  const { lineCount } = measureTextLines(content, component.width, fontSizePt);
  const measuredHeight = roundMm(lineCount * lineHeightMm);

  if (measuredHeight > component.height) {
    return {
      width: component.width,
      height: component.canGrow ? measuredHeight : component.height,
      lineCount,
      overflow: !component.canGrow,
    };
  }

  if (component.canShrink && measuredHeight < component.height) {
    return {
      width: component.width,
      height: measuredHeight,
      lineCount,
      overflow: false,
    };
  }

  return {
    width: component.width,
    height: component.height,
    lineCount,
    overflow: false,
  };
}

export function roundMm(value: number): number {
  return Math.round(value * 1000) / 1000;
}
