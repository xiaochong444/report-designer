import { checkReportTemplate, type ReportCheckIssue, type ReportTemplate } from '@report-designer/core';

const checkerCache = new WeakMap<ReportTemplate, ReportCheckIssue[]>();

/**
 * Memoizes `checkReportTemplate` by template object reference so Ribbon,
 * StatusBar, and Report Checker avoid re-running static analysis redundantly.
 */
export function checkReportTemplateCached(template: ReportTemplate): ReportCheckIssue[] {
  const cached = checkerCache.get(template);
  if (cached) return cached;
  const result = checkReportTemplate(template);
  checkerCache.set(template, result);
  return result;
}
