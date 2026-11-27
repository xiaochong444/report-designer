/* @vitest-environment jsdom */
import { fireEvent, screen } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { renderReport, type ReportTemplate } from '@report-designer/core';
import {
  exportToCsv,
  exportToDocx,
  exportToExcel,
  exportToHtml,
  exportToPDF,
  exportToSvg,
} from '../export';
import { mountViewerForTest } from './dom-test-helpers';

function createProTemplate(): ReportTemplate {
  return {
    id: 'tpl_pro_viewer',
    name: '销售分析看板',
    version: '2.0',
    parameters: [
      { id: 'p_region', name: 'Region', label: '区域', type: 'string', defaultValue: '全国', requestFromUser: true },
    ],
    dataSources: [{ id: 'Sales', name: 'Sales', type: 'json' }],
    styles: [],
    conditionalFormats: [],
    pages: [
      {
        id: 'page_1',
        width: 210,
        height: 297,
        margins: { top: 10, right: 10, bottom: 10, left: 10 },
        orientation: 'portrait',
        bands: [
          {
            id: 'b_title',
            type: 'reportTitle',
            height: 75,
            components: [
              {
                id: 'c_title',
                type: 'text',
                x: 0,
                y: 0,
                width: 120,
                height: 10,
                text: '销售报表 - {Region}',
                interaction: { bookmarkExpression: '"总览"' },
                font: { family: 'Microsoft YaHei', size: 14, bold: true, color: '#0f172a' },
                textAlign: 'left',
                verticalAlign: 'middle',
                border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                canGrow: false,
                canShrink: false,
              } as any,
              {
                id: 'c_ct',
                type: 'crosstab',
                x: 0,
                y: 12,
                width: 130,
                height: 28,
                dataSourceId: 'Sales',
                rowFields: [{ field: 'region', label: '区域' }],
                columnFields: [{ field: 'quarter', label: '季度' }],
                summaries: [{ field: 'amount', label: '金额', aggregation: 'sum' }],
              } as any,
              {
                id: 'c_sp',
                type: 'sparkline',
                x: 0,
                y: 44,
                width: 60,
                height: 16,
                sparklineType: 'area',
                values: [12, 28, 22, 46, 39],
              } as any,
              {
                id: 'c_gg',
                type: 'gauge',
                x: 70,
                y: 44,
                width: 50,
                height: 26,
                gaugeType: 'semicircle',
                value: 86,
                min: 0,
                max: 100,
                label: '达成率',
                unit: '%',
              } as any,
            ],
          },
        ],
      },
    ],
  };
}

const SAMPLE_DATA = {
  Sales: [
    { region: '华东', quarter: 'Q1', amount: 120 },
    { region: '华东', quarter: 'Q2', amount: 180 },
    { region: '华南', quarter: 'Q1', amount: 90 },
  ],
};

describe('Stimulsoft Pro Viewer & Multi-Format Exporters', () => {
  it('exports valid OOXML Excel (.xlsx), Word (.docx), HTML, CSV, SVG, and PDF', async () => {
    const doc = renderReport(createProTemplate(), SAMPLE_DATA);

    const xlsx = exportToExcel(doc, { sheetName: '销售' });
    expect(xlsx).toBeInstanceOf(Uint8Array);
    // ZIP magic bytes PK\x03\x04
    expect(xlsx[0]).toBe(0x50);
    expect(xlsx[1]).toBe(0x4b);
    expect(xlsx.byteLength).toBeGreaterThan(500);

    const docx = exportToDocx(doc);
    expect(docx[0]).toBe(0x50);
    expect(docx[1]).toBe(0x4b);
    expect(docx.byteLength).toBeGreaterThan(500);

    const html = exportToHtml(doc);
    expect(html).toContain('销售报表 - 全国');
    expect(html).toContain('390');

    const csv = exportToCsv(doc);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('华东');
    expect(csv).toContain('390');

    const svg = exportToSvg(doc);
    expect(svg).toContain('<svg');
    expect(svg).toContain('销售报表 - 全国');

    const pdf = await exportToPDF(doc);
    expect(pdf.byteLength).toBeGreaterThan(500);
  });

  it('renders Cross-Tab, Sparkline, Gauge, Interactive Parameter Bar, Search Bar, and Sidebar in Viewer', () => {
    mountViewerForTest({ template: createProTemplate(), data: SAMPLE_DATA, locale: 'zh-CN' });

    expect(screen.getByTestId('render-component-crosstab')).toBeTruthy();
    expect(screen.getByTestId('render-component-sparkline')).toBeTruthy();
    expect(screen.getByTestId('render-component-gauge')).toBeTruthy();
    expect(screen.getByText('销售报表 - 全国')).toBeTruthy();

    // Interactive parameter bar updates report live
    const regionInput = screen.getByLabelText('区域') as HTMLInputElement;
    fireEvent.input(regionInput, { target: { value: '华东大区' } });
    fireEvent.click(screen.getByTestId('viewer-param-apply'));
    expect(screen.getByText('销售报表 - 华东大区')).toBeTruthy();

    // Full-text search highlights matches
    fireEvent.click(screen.getByRole('button', { name: '查找文本' }));
    const searchInput = screen.getByTestId('viewer-search-input') as HTMLInputElement;
    fireEvent.input(searchInput, { target: { value: '华东' } });
    expect(document.querySelectorAll('.rd-viewer-search-hit').length).toBeGreaterThan(0);

    // Thumbnails & Bookmarks sidebar toggles cleanly
    fireEvent.click(screen.getByRole('button', { name: '页面与书签' }));
    expect(screen.getByTestId('viewer-sidebar').hidden).toBe(false);
    fireEvent.click(screen.getByText('书签目录'));
    expect(screen.getByText(/总览/)).toBeTruthy();
  });
});
