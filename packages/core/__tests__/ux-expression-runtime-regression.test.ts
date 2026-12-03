import { describe, expect, it } from 'vitest';
import {
  checkReportTemplate,
  createDefaultTemplate,
  evalExpression,
  insertTableRow,
  renderReport,
  setTableColumnWidth,
  type RenderPanel,
  type RenderRichText,
  type RenderTable,
  type RenderText,
  type TableComponent,
} from '../src';

describe('UX & Expression Runtime Regression Suite (Phase A1)', () => {
  it('formats zero decimals with FORMAT("N0", value) instead of falling back to 2 decimals', () => {
    const out = evalExpression('FORMAT("N0", 12.6)', () => undefined);
    expect(out).toBe('13');
    expect(evalExpression('FORMAT("N0", 1234.4)', () => undefined)).toBe('1234');
    expect(evalExpression('FORMATNUMBER(1234.4, 0)', () => undefined)).toBe('1,234');
  });

  it('resolves system variables, mixed page tokens, table cells, richtext, panel children, watermarks, and hyperlinkExpression', () => {
    const template = createDefaultTemplate();
    template.name = 'Quarterly Report';
    template.dataSources = [
      {
        id: 'root',
        name: 'root',
        type: 'json',
        fields: [
          { name: 'orderNo', type: 'string' },
          { name: 'items.name', type: 'string' },
          { name: 'items.qty', type: 'number' },
          { name: 'items.price', type: 'number' },
        ],
        calculatedColumns: [
          {
            id: 'calc_line',
            name: 'lineTotal',
            dataSourceId: 'items',
            expression: '{items.qty} * {items.price}',
            type: 'number',
          },
        ],
      },
    ];
    template.conditionalFormats = [
      {
        id: 'cf_high',
        name: 'Highlight High',
        applyTo: ['txt_cond'],
        rules: [
          {
            id: 'r1',
            conditionType: 'value',
            field: 'items.qty',
            operator: 'greaterThan',
            value: 5,
            enabled: true,
            overrides: {
              textExpression: '"BULK: " + {items.name}',
              fontColor: '#dc2626',
            },
          },
        ],
      },
    ];

    const page = template.pages[0];
    page.watermark = {
      enabled: true,
      text: '{ReportName} P{PageNumber}/{TotalPages}',
      fontFamily: 'Arial',
      fontSize: 18,
      color: '#cccccc',
      opacity: 0.2,
      angle: -30,
      horizontalAlign: 'center',
      verticalAlign: 'middle',
      showBehind: true,
    };

    const dataBand = page.bands.find(b => b.type === 'data')!;
    dataBand.dataBand = { dataSourceId: 'items' };
    dataBand.components = [
      {
        id: 'txt_sys',
        type: 'text',
        x: 0,
        y: 0,
        width: 80,
        height: 6,
        text: '{ReportName}|R{RowNumber}|I{RowIndex}|P{PageNumber}/{TotalPages}|{Today}',
        visible: true,
        interaction: {
          hyperlinkExpression: '"https://example.com/order/" + {orderNo}',
        },
      } as any,
      {
        id: 'txt_calc',
        type: 'text',
        x: 82,
        y: 0,
        width: 40,
        height: 6,
        text: '{items.lineTotal}',
      } as any,
      {
        id: 'txt_cond',
        type: 'text',
        x: 124,
        y: 0,
        width: 40,
        height: 6,
        text: '{items.name}',
        conditionalFormat: 'cf_high',
      } as any,
      {
        id: 'tbl_pg',
        type: 'table',
        x: 0,
        y: 8,
        width: 100,
        height: 8,
        rows: [
          {
            id: 'r0',
            height: 8,
            cells: [{ id: 'c0', text: 'Page {PageNumber} of {TotalPageCount} ({orderNo})' }],
          },
        ],
      } as any,
      {
        id: 'rt_pg',
        type: 'richtext',
        x: 0,
        y: 17,
        width: 80,
        height: 6,
        html: '<p>Page {PageNumber}/{TotalPages}</p>',
      } as any,
      {
        id: 'pnl_pg',
        type: 'panel',
        x: 82,
        y: 17,
        width: 60,
        height: 8,
        components: [
          {
            id: 'pnl_txt',
            type: 'text',
            x: 0,
            y: 0,
            width: 55,
            height: 6,
            text: 'Panel P{PageNumber}/{TotalPages}',
          } as any,
        ],
      } as any,
    ];

    const issues = checkReportTemplate(template);
    expect(issues.some(i => i.code === 'DATABAND_UNKNOWN_SOURCE')).toBe(false);

    const doc = renderReport(template, {
      orderNo: 'SO-99',
      items: [
        { name: 'Widget', qty: 3, price: 10 },
        { name: 'BulkBox', qty: 10, price: 25 },
      ],
    });

    expect(doc.pages.length).toBeGreaterThanOrEqual(1);
    const firstPage = doc.pages[0];
    expect(firstPage.watermark?.text).toBe(`Quarterly Report P1/${doc.pages.length}`);

    const dataBands = firstPage.items.filter(b => b.bandType === 'data');
    expect(dataBands).toHaveLength(2);

    const row1Sys = dataBands[0].components.find(c => c.id === 'txt_sys') as RenderText;
    expect(row1Sys.content).toContain(`Quarterly Report|R1|I0|P1/${doc.pages.length}|`);
    expect(row1Sys.content).toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(row1Sys.interaction?.hyperlink).toBe('https://example.com/order/SO-99');

    const row1Calc = dataBands[0].components.find(c => c.id === 'txt_calc') as RenderText;
    expect(row1Calc.content).toBe('30');
    const row2Calc = dataBands[1].components.find(c => c.id === 'txt_calc') as RenderText;
    expect(row2Calc.content).toBe('250');

    const row1Cond = dataBands[0].components.find(c => c.id === 'txt_cond') as RenderText;
    const row2Cond = dataBands[1].components.find(c => c.id === 'txt_cond') as RenderText;
    expect(row1Cond.content).toBe('Widget');
    expect(row2Cond.content).toBe('BULK: BulkBox');
    expect(row2Cond.style?.font?.color).toBe('#dc2626');

    const tbl = dataBands[0].components.find(c => c.id === 'tbl_pg') as RenderTable;
    expect(tbl.rows[0][0].content).toBe(`Page 1 of ${doc.pages.length} (SO-99)`);

    const rt = dataBands[0].components.find(c => c.id === 'rt_pg') as RenderRichText;
    expect(rt.html).toContain(`Page 1/${doc.pages.length}`);

    const pnl = dataBands[0].components.find(c => c.id === 'pnl_pg') as RenderPanel;
    expect((pnl.children[0] as RenderText).content).toBe(`Panel P1/${doc.pages.length}`);
  });

  it('grows table height on insertTableRow and resizes whole column via setTableColumnWidth', () => {
    const table: TableComponent = {
      id: 't1',
      type: 'table',
      x: 0,
      y: 0,
      width: 90,
      height: 16,
      columns: [
        { id: 'c0', header: 'A', field: '', width: 30, cellType: 'text' },
        { id: 'c1', header: 'B', field: '', width: 30, cellType: 'text' },
        { id: 'c2', header: 'C', field: '', width: 30, cellType: 'text' },
      ],
      rows: [
        { id: 'r0', height: 8, cells: [{ id: 'a0', text: 'A0', width: 30 }, { id: 'b0', text: 'B0', width: 30 }, { id: 'c0', text: 'C0', width: 30 }] },
        { id: 'r1', height: 8, cells: [{ id: 'a1', text: 'A1', width: 30 }, { id: 'b1', text: 'B1', width: 30 }, { id: 'c1', text: 'C1', width: 30 }] },
      ],
    };

    const withRow = insertTableRow(table, 1);
    expect(withRow.rows).toHaveLength(3);
    expect(withRow.height).toBeGreaterThanOrEqual(24);

    const resized = setTableColumnWidth(withRow, 1, 45);
    expect(resized.rows?.every(r => r.cells[1].width === 45)).toBe(true);
    expect(resized.rows?.every(r => r.cells[0].width === 30)).toBe(true);
  });
});
