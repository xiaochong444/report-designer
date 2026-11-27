import type { TextComponent } from '../template-model/types';
import { resolveTextInsets } from './units';
import { resolveTextMetrics, type TextMetricsFont, type TextMetricsRequest } from './text-metrics';

export interface MeasuredBox {
  width: number;
  height: number;
  lineCount: number;
  overflow: boolean;
  lineHeightMm: number;
  ascentMm: number;
}

export interface MeasuredTextLines {
  lineCount: number;
  height: number;
}

export function measureTextLines(
  content: string,
  widthMm: number,
  fontSizePt = 10,
  font?: TextMetricsFont,
): MeasuredTextLines {
  const metrics = resolveTextMetrics(toMetricsRequest(content, widthMm, fontSizePt, font));
  return { lineCount: metrics.lineCount, height: roundMm(metrics.heightMm) };
}

export function measureTextBox(component: TextComponent, content: string): MeasuredBox {
  const fontSizePt = component.font?.size ?? 10;
  const insets = resolveTextInsets(component.padding, component.border);
  const contentWidth = Math.max(0.1, component.width - insets.left - insets.right);
  const metrics = resolveTextMetrics(toMetricsRequest(content, contentWidth, fontSizePt, component.font));
  const measuredHeight = roundMm(metrics.heightMm + insets.top + insets.bottom);
  const measured = {
    width: component.width,
    lineCount: metrics.lineCount,
    lineHeightMm: roundMm(metrics.lineHeightMm),
    ascentMm: roundMm(metrics.ascentMm),
  };

  if (measuredHeight > component.height) {
    return {
      ...measured,
      height: component.canGrow ? measuredHeight : component.height,
      overflow: !component.canGrow,
    };
  }

  if (component.canShrink && measuredHeight < component.height) {
    return { ...measured, height: measuredHeight, overflow: false };
  }

  return { ...measured, height: component.height, overflow: false };
}

function toMetricsRequest(
  content: string,
  widthMm: number,
  fontSizePt: number,
  font?: TextMetricsFont,
): TextMetricsRequest {
  return {
    content,
    widthMm,
    fontSizePt,
    fontFamily: font?.family,
    fontWeight: font?.bold ? 700 : 400,
    fontStyle: font?.italic ? 'italic' : 'normal',
  };
}

export function roundMm(value: number): number {
  return Math.round(value * 1000) / 1000;
}
