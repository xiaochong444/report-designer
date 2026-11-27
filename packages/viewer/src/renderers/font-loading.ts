import type { ReportFont } from '@report-designer/core';

/**
 * 报表声明 webfont 时，字体到位前量到的宽度是回退字体的，必须等加载完再重新度量。
 * 返回是否真的等待过，调用方据此决定要不要重算。
 */
export async function ensureReportFontsLoaded(fonts?: ReportFont[]): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const fontSet = document.fonts;
  if (!fontSet) return false;

  const families = (fonts ?? [])
    .filter((font) => font.source?.url || font.source?.dataUrl)
    .map((font) => font.family)
    .filter((family): family is string => Boolean(family));
  if (families.length === 0) return false;

  await Promise.all(families.map((family) => fontSet.load(`12px "${family}"`).catch(() => undefined)));
  await fontSet.ready.catch(() => undefined);
  return true;
}
