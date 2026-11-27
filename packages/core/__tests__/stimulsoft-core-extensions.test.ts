import { describe, expect, it } from 'vitest';
import {
  checkReportTemplate,
  evalExpression,
  renderReport,
  type ReportTemplate,
} from '../src';

describe('Stimulsoft Core Extensions (Master-Detail, CalcCols, Duplicates, CrossTab, Sparkline, Gauge, Checker, UnlimitedHeight)', () => {
  it('evaluates extended Stimulsoft expression functions', () => {
    const resolve = () => undefined;
    expect(evalExpression('SWITCH("B", "A", 1, "B", 2, 9)', resolve)).toBe(2);
    expect(evalExpression('SWITCH("Z", "A", 1, "B", 2, 9)', resolve)).toBe(9);
    expect(evalExpression('DEFAULT("", "Fallback")', resolve)).toBe('Fallback');
    expect(evalExpression('IN(2, 1, 2, 3)', resolve)).toBe(true);
    expect(evalExpression('BETWEEN(5, 1, 10)', resolve)).toBe(true);
    expect(evalExpression('CLAMP(15, 0, 10)', resolve)).toBe(10);
    expect(evalExpression('PADLEFT("7", 3, "0")', resolve)).toBe('007');
    expect(evalExpression('FORMATNUMBER(12345.6, 2)', resolve)).toBe('12,345.60');
    expect(evalExpression('FORMATPERCENT(0.256, 1)', resolve)).toBe('25.6%');
    expect(evalExpression('QUARTER("2026-08-15")', resolve)).toBe(3);
    expect(evalExpression('MEDIAN(10, 2, 8)', resolve)).toBe(8);
  });

  it('supports Master-Detail relations, calculated columns, parameters, variables, child/emptyData bands, and duplicate merging', () => {
    const template: ReportTemplate = {
      id: 'tpl_md',
      name: 'Master Detail',
      version: '2.0',
      twoPass: true,
      parameters: [
        { id: 'p1', name: 'ReportTitle', label: '标题', type: 'string', defaultValue: '默认标题', requestFromUser: true },
      ],
      variables: [
        { id: 'v1', name: 'TaxRate', value: 0.1 },
      ],
      dataSources: [
        {
          id: 'Orders',
          name: 'Orders',
          type: 'json',
          fields: [{ name: 'id', type: 'string' }, { name: 'customer', type: 'string' }],
        },
        {
          id: 'Items',
          name: 'Items',
          type: 'json',
          fields: [
            { name: 'orderId', type: 'string' },
            { name: 'category', type: 'string' },
            { name: 'qty', type: 'number' },
            { name: 'price', type: 'number' },
          ],
          calculatedColumns: [
            { id: 'cc1', name: 'lineTotal', expression: 'ROUND({qty} * {price} * (1 + {TaxRate}), 2)', type: 'number' },
          ],
        },
      ],
      relations: [
        {
          id: 'rel_order_items',
          name: 'OrderItems',
          parentDataSourceId: 'Orders',
          childDataSourceId: 'Items',
          parentField: 'id',
          childField: 'orderId',
        },
      ],
      styles: [],
      conditionalFormats: [],
      pages: [
        {
          id: 'p1',
          width: 210,
          height: 297,
          margins: { top: 10, right: 10, bottom: 10, left: 10 },
          orientation: 'portrait',
          bands: [
            {
              id: 'b_title',
              type: 'reportTitle',
              height: 12,
              components: [
                {
                  id: 'c_title',
                  type: 'text',
                  x: 0,
                  y: 0,
                  width: 100,
                  height: 10,
                  text: '{ReportTitle}',
                  font: { family: 'Arial', size: 12 },
                  textAlign: 'left',
                  verticalAlign: 'middle',
                  border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                  canGrow: false,
                  canShrink: false,
                } as any,
              ],
            },
            {
              id: 'b_orders',
              type: 'data',
              height: 10,
              dataBand: { dataSourceId: 'Orders' },
              components: [
                {
                  id: 'c_order',
                  type: 'text',
                  x: 0,
                  y: 0,
                  width: 80,
                  height: 10,
                  text: 'Order: {customer}',
                  font: { family: 'Arial', size: 10 },
                  textAlign: 'left',
                  verticalAlign: 'middle',
                  border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                  canGrow: false,
                  canShrink: false,
                } as any,
              ],
            },
            {
              id: 'b_items',
              type: 'data',
              height: 8,
              dataBand: { dataSourceId: 'Items', masterBandId: 'b_orders', relationId: 'rel_order_items' },
              components: [
                {
                  id: 'c_cat',
                  type: 'text',
                  x: 0,
                  y: 0,
                  width: 40,
                  height: 8,
                  text: '{category}',
                  processingDuplicates: 'merge',
                  font: { family: 'Arial', size: 9 },
                  textAlign: 'left',
                  verticalAlign: 'middle',
                  border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                  canGrow: false,
                  canShrink: false,
                } as any,
                {
                  id: 'c_total',
                  type: 'text',
                  x: 45,
                  y: 0,
                  width: 40,
                  height: 8,
                  text: '{lineTotal}',
                  font: { family: 'Arial', size: 9 },
                  textAlign: 'right',
                  verticalAlign: 'middle',
                  border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                  canGrow: false,
                  canShrink: false,
                } as any,
              ],
            },
            {
              id: 'b_items_empty',
              type: 'emptyData',
              height: 8,
              components: [
                {
                  id: 'c_empty',
                  type: 'text',
                  x: 0,
                  y: 0,
                  width: 80,
                  height: 8,
                  text: '无明细数据',
                  font: { family: 'Arial', size: 9 },
                  textAlign: 'left',
                  verticalAlign: 'middle',
                  border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                  canGrow: false,
                  canShrink: false,
                } as any,
              ],
            },
          ],
        },
      ],
    };

    const doc = renderReport(
      template,
      {
        Orders: [
          { id: 'O1', customer: 'Acme' },
          { id: 'O2', customer: 'Beta' },
        ],
        Items: [
          { orderId: 'O1', category: '办公', qty: 2, price: 50 },
          { orderId: 'O1', category: '办公', qty: 1, price: 100 },
        ],
      },
      { parameters: { ReportTitle: '主从销售单' } },
    );

    const texts = doc.pages[0].items.flatMap(b => b.components).filter(c => c.type === 'text') as any[];
    expect(texts.some(t => t.content === '主从销售单')).toBe(true);
    expect(texts.some(t => t.content === 'Order: Acme')).toBe(true);
    expect(texts.some(t => t.content === '110')).toBe(true);
    expect(texts.some(t => t.content === '无明细数据')).toBe(true);

    // Duplicate "办公" across consecutive rows in O1 merged into a single 16mm tall text box!
    const mergedCats = texts.filter(t => t.content === '办公');
    expect(mergedCats).toHaveLength(1);
    expect(mergedCats[0].height).toBeCloseTo(16, 1);
  });

  it('renders Cross-Tab, Sparkline, Gauge, and UnlimitedHeight page cleanly', () => {
    const template: ReportTemplate = {
      id: 'tpl_bi',
      name: 'BI Report',
      version: '2.0',
      dataSources: [{ id: 'Sales', name: 'Sales', type: 'json' }],
      styles: [],
      conditionalFormats: [],
      parameters: [],
      pages: [
        {
          id: 'p1',
          width: 210,
          height: 60,
          unlimitedHeight: true,
          margins: { top: 5, right: 5, bottom: 5, left: 5 },
          orientation: 'portrait',
          bands: [
            {
              id: 'b_title',
              type: 'reportTitle',
              height: 80,
              components: [
                {
                  id: 'ct1',
                  type: 'crosstab',
                  x: 0,
                  y: 0,
                  width: 140,
                  height: 30,
                  dataSourceId: 'Sales',
                  rowFields: [{ field: 'region', label: '区域' }],
                  columnFields: [{ field: 'quarter', label: '季度' }],
                  summaries: [{ field: 'amount', label: '销售额', aggregation: 'sum' }],
                  showRowTotals: true,
                  showColumnTotals: true,
                  showGrandTotal: true,
                } as any,
                {
                  id: 'sp1',
                  type: 'sparkline',
                  x: 0,
                  y: 40,
                  width: 60,
                  height: 15,
                  sparklineType: 'line',
                  values: [10, 25, 18, 42, 36],
                } as any,
                {
                  id: 'gg1',
                  type: 'gauge',
                  x: 70,
                  y: 40,
                  width: 50,
                  height: 30,
                  gaugeType: 'semicircle',
                  value: 82,
                  min: 0,
                  max: 100,
                  label: '完成率',
                  unit: '%',
                } as any,
              ],
            },
          ],
        },
      ],
    };

    const doc = renderReport(template, {
      Sales: [
        { region: '华东', quarter: 'Q1', amount: 100 },
        { region: '华东', quarter: 'Q2', amount: 150 },
        { region: '华南', quarter: 'Q1', amount: 80 },
      ],
    });

    expect(doc.pages).toHaveLength(1);
    expect(doc.pages[0].height).toBeGreaterThanOrEqual(85);
    const comps = doc.pages[0].items.flatMap(b => b.components);
    const ct = comps.find(c => c.type === 'crosstab') as any;
    expect(ct).toBeTruthy();
    // Header + 2 regions + Total row = 4 rows; RowHeader + Q1 + Q2 + RowTotal = 4 cols
    expect(ct.rows).toHaveLength(4);
    expect(ct.rows[0]).toHaveLength(4);
    expect(ct.rows[3][3].content).toBe('330'); // Grand total

    const sp = comps.find(c => c.type === 'sparkline') as any;
    expect(sp.values).toEqual([10, 25, 18, 42, 36]);

    const gg = comps.find(c => c.type === 'gauge') as any;
    expect(gg.value).toBe(82);
  });

  it('detects out-of-bounds, overlapping, broken references, and invalid expressions via checkReportTemplate', () => {
    const template: ReportTemplate = {
      id: 'tpl_chk',
      name: 'Broken Report',
      version: '2.0',
      dataSources: [{ id: 'Orders', name: 'Orders', type: 'json' }],
      styles: [],
      conditionalFormats: [],
      parameters: [],
      pages: [
        {
          id: 'p1',
          width: 210,
          height: 297,
          margins: { top: 10, right: 10, bottom: 10, left: 10 },
          orientation: 'portrait',
          bands: [
            {
              id: 'b1',
              type: 'data',
              height: 15,
              dataBand: { dataSourceId: 'MissingSource' },
              components: [
                {
                  id: 'c1',
                  name: 'DupName',
                  type: 'text',
                  x: 160,
                  y: 0,
                  width: 50, // exceeds 190mm printable width!
                  height: 20, // exceeds 15mm band height!
                  text: '{Unclosed',
                  font: { family: 'Arial', size: 10 },
                  textAlign: 'left',
                  verticalAlign: 'top',
                  border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                  canGrow: false,
                  canShrink: false,
                } as any,
                {
                  id: 'c2',
                  name: 'DupName',
                  type: 'text',
                  x: 165,
                  y: 2,
                  width: 20,
                  height: 10,
                  text: 'Overlap',
                  font: { family: 'Arial', size: 10 },
                  textAlign: 'left',
                  verticalAlign: 'top',
                  border: { style: 'none', width: 0, color: '#000', sides: { top: false, right: false, bottom: false, left: false } },
                  canGrow: false,
                  canShrink: false,
                } as any,
              ],
            },
          ],
        },
      ],
    };

    const issues = checkReportTemplate(template);
    const codes = issues.map(i => i.code);
    expect(codes).toContain('DATABAND_UNKNOWN_SOURCE');
    expect(codes).toContain('DUPLICATE_COMPONENT_NAME');
    expect(codes).toContain('COMPONENT_OUT_OF_WIDTH');
    expect(codes).toContain('COMPONENT_OUT_OF_BAND');
    expect(codes).toContain('TEXT_INVALID_EXPRESSION');
    expect(codes).toContain('COMPONENT_OVERLAP');
  });
});
