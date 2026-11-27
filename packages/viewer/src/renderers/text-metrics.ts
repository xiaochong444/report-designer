import { setTextMetricsProvider, type TextMetrics, type TextMetricsRequest } from '@report-designer/core';
import { MM_TO_PX } from './border-width';
import { wrapTextToLines } from './text-wrap';

const PT_TO_PX = 96 / 72;
const LINE_HEIGHT_RATIO = 1.2;

let installed = false;
let measureContext: CanvasRenderingContext2D | null | undefined;

/**
 * 浏览器里用真实字体度量替换 core 的启发式换行，保证预览/PDF 的行数与实际排版一致。
 * node/jsdom 下拿不到 2d context，core 自动回退到启发式，测试结果仍然确定。
 */
export function installBrowserTextMetrics(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  setTextMetricsProvider(measureWithCanvas);
}

function measureWithCanvas(request: TextMetricsRequest): TextMetrics | undefined {
  const context = canvasContext();
  if (!context) return undefined;
  const fontSizePx = request.fontSizePt * PT_TO_PX;
  const maxWidthPx = request.widthMm * MM_TO_PX;
  if (!(fontSizePx > 0) || !(maxWidthPx > 0)) return undefined;

  context.font = canvasFont(request, fontSizePx);
  const content = request.content.length > 0 ? request.content : ' ';
  const lineCount = wrapTextToLines(content, maxWidthPx, (text) => context.measureText(text).width).length;

  return { lineCount, baselineOffsetEm: baselineOffsetEm(context, fontSizePx) };
}

function canvasFont(request: TextMetricsRequest, fontSizePx: number): string {
  const family = request.fontFamily?.trim() || 'sans-serif';
  return `${request.fontStyle ?? 'normal'} ${request.fontWeight ?? 400} ${fontSizePx}px ${family}`;
}

/**
 * 行盒顶部到基线的距离（em）：把字体 em 盒按 half-leading 居中放进 1.2em 的行盒。
 * 渲染端把 line-height 钉成同一值，PDF 才能画在与预览一致的基线上。
 */
function baselineOffsetEm(context: CanvasRenderingContext2D, fontSizePx: number): number {
  const metrics = context.measureText('M');
  const ascent = metrics.fontBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent;
  if (!(ascent > 0) || !(descent >= 0)) return 1;
  const halfLeading = (fontSizePx * LINE_HEIGHT_RATIO - ascent - descent) / 2;
  return (halfLeading + ascent) / fontSizePx;
}

function canvasContext(): CanvasRenderingContext2D | null {
  if (measureContext !== undefined) return measureContext;
  try {
    measureContext = document.createElement('canvas').getContext('2d');
  } catch {
    measureContext = null;
  }
  return measureContext ?? null;
}
