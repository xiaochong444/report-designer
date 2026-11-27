import type { BorderConfig, Padding } from '../template-model/types';

export const MM_PER_PT = 0.3528;
export const MM_TO_PT = 72 / 25.4;
export const MM_TO_PX = 96 / 25.4;
export const MIN_PRINTABLE_BORDER_WIDTH_MM = 0.3;

export function printableBorderWidthMm(widthMm: number): number {
  if (!Number.isFinite(widthMm) || widthMm <= 0) return 0;
  return Math.max(MIN_PRINTABLE_BORDER_WIDTH_MM, widthMm);
}

export function printableBorderWidthPx(widthMm: number, scale: number): number {
  return printableBorderWidthMm(widthMm) * MM_TO_PX * scale;
}

export function printableBorderWidthPt(widthMm: number): number {
  return printableBorderWidthMm(widthMm) * MM_TO_PT;
}

export interface TextInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const ZERO_INSETS: TextInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * 文本盒四边内缩量 = padding + 该边生效的边框宽度，与渲染端 border-box 的占位一致。
 */
export function resolveTextInsets(padding?: Padding, border?: BorderConfig): TextInsets {
  if (!padding && !border) return ZERO_INSETS;
  const hasBorder = Boolean(border && border.style !== 'none' && border.width > 0);
  const side = (edge: keyof BorderConfig['sides'], pad: number): number => (
    (pad || 0) + (hasBorder && border!.sides[edge] ? printableBorderWidthMm(border!.width) : 0)
  );
  return {
    top: side('top', padding?.top ?? 0),
    right: side('right', padding?.right ?? 0),
    bottom: side('bottom', padding?.bottom ?? 0),
    left: side('left', padding?.left ?? 0),
  };
}
