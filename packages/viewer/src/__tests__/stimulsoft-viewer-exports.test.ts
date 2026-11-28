/* @vitest-environment jsdom */
import { fireEvent, screen } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import { renderReport, type RenderDocument, type ReportTemplate } from '@report-designer/core';
import {
  exportToCsv,
  exportToDocx,
  exportToExcel,
  exportToHtml,
  exportToHtmlAsync,
  exportToPDF,
  exportToSvg,
  exportToSvgAsync,
} from '../export';
import { registerChartRenderer } from '../renderers/chart-registry';
import { renderDocumentToDom } from '../renderers/dom/renderDocumentView';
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

  it('exports styled Excel with currency/percent numFmts, colored borders, freeze pane, and async HTML/SVG chart snapshots', async () => {
    const styledDoc: RenderDocument = {
      pages: [
        {
          id: 'p1',
          pageNumber: 1,
          totalPages: 1,
          width: 210,
          height: 297,
          items: [
            {
              id: 'b1',
              bandId: 'b1',
              bandType: 'data',
              x: 10,
              y: 10,
              width: 190,
              height: 80,
              components: [
                {
                  id: 't1',
                  type: 'table',
                  x: 10,
                  y: 10,
                  width: 120,
                  height: 24,
                  showBorder: true,
                  columns: [{ id: 'c1', width: 40 }, { id: 'c2', width: 40 }, { id: 'c3', width: 40 }],
                  rows: [
                    [
                      { row: 0, column: 0, content: '项目名称', rowSpan: 1, colSpan: 1, height: 8, style: { font: { bold: true, color: '#ffffff' }, backgroundColor: '#1e40af', border: { style: 'solid', width: 0.4, color: '#1e3a8a', sides: { top: true, right: true, bottom: true, left: true } } } },
                      { row: 0, column: 1, content: '金额', rowSpan: 1, colSpan: 1, height: 8, style: { font: { bold: true } } },
                      { row: 0, column: 2, content: '占比', rowSpan: 1, colSpan: 1, height: 8, style: { font: { bold: true } } },
                    ],
                    [
                      { row: 1, column: 0, content: '硬件设备', rowSpan: 1, colSpan: 1, height: 8 },
                      { row: 1, column: 1, content: '¥1,250.50', rowSpan: 1, colSpan: 1, height: 8 },
                      { row: 1, column: 2, content: '45.5%', rowSpan: 1, colSpan: 1, height: 8 },
                    ],
                  ],
                },
                {
                  id: 'ch1',
                  type: 'chart',
                  x: 10,
                  y: 40,
                  width: 100,
                  height: 40,
                  chartType: 'column',
                  data: [{ category: 'Q1', value: 100, raw: { category: 'Q1', value: 100 } }],
                  rawData: [{ category: 'Q1', value: 100 }],
                  binding: { dimensions: [{ field: 'category' }], measures: [{ field: 'value' }] },
                  showLegend: true,
                  legendPosition: 'bottom',
                  showAxes: true,
                  showGrid: true,
                  showLabels: false,
                  aggregate: 'sum',
                },
              ],
            },
          ],
        },
      ],
    };

    const xlsx = exportToExcel(styledDoc, { sheetName: '财务', freezeRows: 1 });
    const rawXml = new TextDecoder().decode(xlsx);
    expect(rawXml).toContain('numFmtId="164"');
    expect(rawXml).toContain('1250.5');
    expect(rawXml).toContain('0.455');
    expect(rawXml).toContain('FF1E3A8A');
    expect(rawXml).toContain('ySplit="1"');

    // Async HTML & SVG capture chart snapshot via registered chart renderer
    const fakeChartPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const disposeChart = registerChartRenderer({
      name: 'mock-snapshot-chart',
      mountChart: (_chart, opts) => ({
        container: opts.ownerDocument.createElement('div'),
        update: () => undefined,
        destroy: () => undefined,
      }),
      renderChartSnapshot: async () => fakeChartPng,
    });
    try {
      const html = await exportToHtmlAsync(styledDoc);
      expect(html).toContain('<img');
      expect(html).toContain(fakeChartPng);

      const svg = await exportToSvgAsync(styledDoc, 0);
      expect(svg).toContain('<image');
      expect(svg).toContain(fakeChartPng);
    } finally {
      disposeChart();
    }
  });

  it('supports interactive table column sorting, collapsible group headers, and drill-down callbacks', () => {
    const onDrillDown = vi.fn();
    const interactiveDoc: RenderDocument = {
      pages: [
        {
          id: 'p_inter',
          pageNumber: 1,
          totalPages: 1,
          width: 210,
          height: 297,
          items: [
            {
              id: 'b_gh',
              bandId: 'gh_1',
              bandType: 'groupHeader',
              x: 10,
              y: 10,
              width: 190,
              height: 10,
              components: [
                { id: 'c_gh', type: 'text', x: 10, y: 10, width: 80, height: 10, content: '华东分组' },
              ],
            },
            {
              id: 'b_data',
              bandId: 'd_1',
              bandType: 'data',
              x: 10,
              y: 20,
              width: 190,
              height: 36,
              components: [
                {
                  id: 'c_drill',
                  type: 'text',
                  x: 10,
                  y: 20,
                  width: 50,
                  height: 8,
                  content: '查看明细',
                  interaction: { drillDownPageId: 'page_detail', drillDownParameters: { region: '华东' } },
                },
                {
                  id: 'c_tbl',
                  type: 'table',
                  x: 10,
                  y: 30,
                  width: 120,
                  height: 24,
                  showBorder: true,
                  columns: [{ id: 'col_name', width: 60 }, { id: 'col_amt', width: 60 }],
                  rows: [
                    [
                      { row: 0, column: 0, content: '品类', rowSpan: 1, colSpan: 1, height: 6 },
                      { row: 0, column: 1, content: '金额', rowSpan: 1, colSpan: 1, height: 6 },
                    ],
                    [
                      { row: 1, column: 0, content: '办公', rowSpan: 1, colSpan: 1, height: 6 },
                      { row: 1, column: 1, content: '¥250', rowSpan: 1, colSpan: 1, height: 6 },
                    ],
                    [
                      { row: 2, column: 0, content: '耗材', rowSpan: 1, colSpan: 1, height: 6 },
                      { row: 2, column: 1, content: '¥80', rowSpan: 1, colSpan: 1, height: 6 },
                    ],
                    [
                      { row: 3, column: 0, content: '设备', rowSpan: 1, colSpan: 1, height: 6 },
                      { row: 3, column: 1, content: '¥1,200', rowSpan: 1, colSpan: 1, height: 6 },
                    ],
                  ],
                },
              ],
            },
            {
              id: 'b_sum',
              bandId: 's_1',
              bandType: 'reportSummary',
              x: 10,
              y: 56,
              width: 190,
              height: 10,
              components: [
                { id: 'c_sum', type: 'text', x: 10, y: 56, width: 80, height: 10, content: '总计' },
              ],
            },
          ],
        },
      ],
    };

    const rendered = renderDocumentToDom(interactiveDoc, { interactive: true, onDrillDown });
    document.body.appendChild(rendered.element);

    try {
      // 1. Drill-down click fires callback with pageId & parameters
      const drillEl = rendered.element.querySelector('[data-report-component="c_drill"]') as HTMLElement;
      expect(drillEl.getAttribute('data-interactive')).toBe('true');
      fireEvent.click(drillEl);
      expect(onDrillDown).toHaveBeenCalledWith({
        pageId: 'page_detail',
        parameters: { region: '华东' },
        componentId: 'c_drill',
        sortField: undefined,
      });

      // 2. Client-side table sorting cycles asc -> desc -> none numerically
      const tableEl = rendered.element.querySelector('[data-testid="render-component-table"]') as HTMLElement;
      const getAmountValues = () => Array.from(tableEl.children).slice(2).filter((_, i) => i % 2 === 1).map(n => n.textContent);
      expect(getAmountValues()).toEqual(['¥250', '¥80', '¥1,200']);

      fireEvent.click(tableEl.querySelector('[data-sortable-col="1"]')!);
      expect(tableEl.querySelector('[data-sortable-col="1"]')?.getAttribute('data-sort-dir')).toBe('asc');
      expect(getAmountValues()).toEqual(['¥80', '¥250', '¥1,200']);

      fireEvent.click(tableEl.querySelector('[data-sortable-col="1"]')!);
      expect(tableEl.querySelector('[data-sortable-col="1"]')?.getAttribute('data-sort-dir')).toBe('desc');
      expect(getAmountValues()).toEqual(['¥1,200', '¥250', '¥80']);

      fireEvent.click(tableEl.querySelector('[data-sortable-col="1"]')!);
      expect(tableEl.querySelector('[data-sortable-col="1"]')?.getAttribute('data-sort-dir')).toBe('none');
      expect(getAmountValues()).toEqual(['¥250', '¥80', '¥1,200']);

      // 3. Collapsible groupHeader hides child data band and shifts summary up
      const toggleBtn = rendered.element.querySelector('[data-testid="viewer-group-toggle"]') as HTMLButtonElement;
      const ghBand = rendered.element.querySelector('[data-band-type="groupHeader"]') as HTMLElement;
      const dataBand = rendered.element.querySelector('[data-band-type="data"]') as HTMLElement;
      const sumBand = rendered.element.querySelector('[data-band-type="reportSummary"]') as HTMLElement;

      fireEvent.click(toggleBtn);
      expect(ghBand.getAttribute('data-collapsed')).toBe('true');
      expect(dataBand.style.display).toBe('none');
      expect(sumBand.style.display).toBe('');
      expect(sumBand.style.transform).toContain('translateY(-');

      fireEvent.click(toggleBtn);
      expect(ghBand.getAttribute('data-collapsed')).toBe('false');
      expect(dataBand.style.display).toBe('');
      expect(sumBand.style.transform).toBe('');
    } finally {
      rendered.destroy();
    }
  });
});
