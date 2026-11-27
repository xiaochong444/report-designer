import { describe, expect, it } from 'vitest';
import { renderReport } from '@report-designer/core';
import {
  crosstabKpiDashboardData,
  crosstabKpiDashboardTemplate,
  masterDetailOrdersData,
  masterDetailOrdersTemplate,
} from '../templates';

function allComponents(doc: ReturnType<typeof renderReport>) {
  return doc.pages.flatMap(p => p.items).flatMap(item => item.components);
}

describe('New Stimulsoft-style Showcase Templates', () => {
  it('renders Cross-Tab + KPI Gauge + Sparkline + Interactive Parameter filtering cleanly', () => {
    const docAll = renderReport(crosstabKpiDashboardTemplate, crosstabKpiDashboardData);
    expect(docAll.pages.length).toBeGreaterThanOrEqual(1);
    const comps = allComponents(docAll);
    const ct = comps.find(c => c.type === 'crosstab') as any;
    expect(ct?.rows?.length).toBeGreaterThanOrEqual(4);
    expect(comps.filter(c => c.type === 'gauge')).toHaveLength(2);
    expect(comps.filter(c => c.type === 'sparkline')).toHaveLength(1);
    expect(docAll.bookmarks?.length).toBeGreaterThanOrEqual(2);

    // Filter with parameter regionFilter = '华东区'
    const docFiltered = renderReport(crosstabKpiDashboardTemplate, crosstabKpiDashboardData, {
      parameters: { regionFilter: '华东区', minRevenue: 0 },
    });
    const texts = allComponents(docFiltered)
      .filter((c): c is Extract<typeof c, { type: 'text' }> => c.type === 'text')
      .map(c => c.content ?? '');
    expect(texts.some(t => t.includes('林晓雯'))).toBe(true);
    expect(texts.some(t => t.includes('陈俊杰'))).toBe(false);

    // EmptyData band triggers when minRevenue is impossibly high
    const docEmpty = renderReport(crosstabKpiDashboardTemplate, crosstabKpiDashboardData, {
      parameters: { regionFilter: '全部', minRevenue: 9999999 },
    });
    const emptyTexts = allComponents(docEmpty)
      .filter((c): c is Extract<typeof c, { type: 'text' }> => c.type === 'text')
      .map(c => c.content ?? '');
    expect(emptyTexts.some(t => t.includes('暂无符合要求'))).toBe(true);
  });

  it('renders Master-Detail Orders with calculated column lineSubtotal and processingDuplicates merge', () => {
    const doc = renderReport(masterDetailOrdersTemplate, masterDetailOrdersData);
    expect(doc.pages.length).toBeGreaterThanOrEqual(1);
    const texts = allComponents(doc).filter((c): c is Extract<typeof c, { type: 'text' }> => c.type === 'text');
    const joined = texts.map(t => t.content ?? '').join('\n');
    expect(joined).toContain('SO-20260101');
    expect(joined).toContain('SO-20260102');
    // Calculated column: 12 * 1280 = 15,360
    expect(joined).toContain('15,360');
    // Processing duplicates merged '智能终端' (2 consecutive rows -> 1 taller merged cell)
    const smartCatBoxes = texts.filter(t => t.content === '智能终端');
    expect(smartCatBoxes).toHaveLength(1);
    expect(smartCatBoxes[0].height).toBeCloseTo(16, 1);
  });
});
