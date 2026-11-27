import { MM_PER_PT } from './units';

const LINE_HEIGHT_RATIO = 1.2;
const BASELINE_OFFSET_EM = 1;
const AVERAGE_CHAR_WIDTH_RATIO = 0.52;
const WIDE_CHAR_RATIO = 1;
const WIDE_CHAR_PATTERN = /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/;

export interface TextMetricsFont {
  family?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
}

export interface TextMetricsRequest {
  content: string;
  /** 已扣除 padding 与边框的可用宽度 */
  widthMm: number;
  fontSizePt: number;
  fontFamily?: string;
  fontWeight?: number;
  fontStyle?: string;
}

export interface TextMetrics {
  lineCount: number;
  /** 行盒顶部到基线的距离（em），缺省 1em */
  baselineOffsetEm?: number;
}

export interface ResolvedTextMetrics {
  lineCount: number;
  /** 单个行盒高度，渲染端必须用同一值钉住 line-height */
  lineHeightMm: number;
  /** 行盒顶部到基线的距离 */
  ascentMm: number;
  heightMm: number;
}

/**
 * 宿主环境注入真实字体度量（浏览器）；未注入时用启发式，保证 node/jsdom 下结果确定可测。
 */
export type TextMetricsProvider = (request: TextMetricsRequest) => TextMetrics | undefined;

let metricsProvider: TextMetricsProvider | undefined;

export function setTextMetricsProvider(provider: TextMetricsProvider | undefined): void {
  metricsProvider = provider;
}

export function resolveTextMetrics(request: TextMetricsRequest): ResolvedTextMetrics {
  const fontSizePt = request.fontSizePt > 0 ? request.fontSizePt : 10;
  const fontSizeMm = fontSizePt * MM_PER_PT;
  const lineHeightMm = fontSizeMm * LINE_HEIGHT_RATIO;
  const measured = metricsProvider?.(request);
  const lineCount = measured && measured.lineCount > 0
    ? measured.lineCount
    : countWrappedLines(request.content, Math.max(0.1, request.widthMm), fontSizeMm);
  const ascentMm = clampBaselineOffset(measured?.baselineOffsetEm, fontSizeMm, lineHeightMm);

  return { lineCount, lineHeightMm, ascentMm, heightMm: lineCount * lineHeightMm };
}

function clampBaselineOffset(offsetEm: number | undefined, fontSizeMm: number, lineHeightMm: number): number {
  const ratio = Number.isFinite(offsetEm) && (offsetEm as number) > 0 ? offsetEm as number : BASELINE_OFFSET_EM;
  return Math.min(lineHeightMm, Math.max(0, ratio * fontSizeMm));
}

function countWrappedLines(content: string, widthMm: number, fontSizeMm: number): number {
  const availableEm = Math.max(0.1, widthMm / fontSizeMm);
  const normalized = content.length > 0 ? content : ' ';
  return normalized
    .split(/\r?\n/)
    .reduce((count, line) => count + countTextLines(line, availableEm), 0);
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
