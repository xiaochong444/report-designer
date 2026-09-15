import { renderReport } from '../src/pagination/paginate';
import { createDefaultTemplate } from '../src/template-model/template';
import type { Band, TableComponent } from '../src/template-model/types';

describe('phase 34 table rendering', () => {
  it('uses selected top-level table style for table and inherited cell rendering', () => {
    const template = createDefaultTemplate('Styled Table Rendering');
    template.styles = [{
      id: 'table-style',
      name: 'Table Style',
      backgroundColor: '#ffeecc',
      border: { style: 'solid', width: 0.3, color: '#aa5500', sides: { top: true, right: true, bottom: true, left: true } },
      font: { color: '#663300', size: 11 },
      padding: { top: 1, right: 2, bottom: 3, left: 4 },
      textAlign: 'center',
      verticalAlign: 'middle',
    }];
    const reportTitleBand = template.pages[0].bands.find(band => band.type === 'reportTitle');
    if (!reportTitleBand) throw new Error('Missing report title band');
    reportTitleBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 90,
      height: 8,
      style: 'table-style',
      backgroundColor: '#ffffff',
      padding: { top: 9, right: 9, bottom: 9, left: 9 },
      textAlign: 'right',
      verticalAlign: 'bottom',
      rows: [{
        id: 'row-1',
        height: 8,
        cells: [
          { id: 'cell-1', text: 'Inherited' },
          { id: 'cell-2', text: 'Override', backgroundColor: '#e6f4ff', textAlign: 'right', font: { size: 14 } as never },
        ],
      }],
    } as TableComponent];

    const document = renderReport(template, {});
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      style: { backgroundColor: '#ffeecc' },
      rows: [[
        {
          content: 'Inherited',
          style: {
            backgroundColor: '#ffeecc',
            padding: { top: 1, right: 2, bottom: 3, left: 4 },
            textAlign: 'center',
            verticalAlign: 'middle',
            border: { color: '#aa5500' },
          },
        },
        {
          content: 'Override',
          style: {
            backgroundColor: '#e6f4ff',
            font: { color: '#663300', size: 14 },
            textAlign: 'right',
            verticalAlign: 'middle',
          },
        },
      ]],
    });
  });

  it('renders row-cell tables with inherited styles and current band fields', () => {
    const template = createDefaultTemplate('Row Cell Table Rendering');
    template.dataSources = [{
      id: 'items',
      name: 'items',
      type: 'json',
      schema: [{ name: 'product.name', type: 'string' }, { name: 'qty', type: 'number' }],
    }];
    const dataBand = template.pages[0].bands.find(band => band.type === 'data');
    if (!dataBand) throw new Error('Missing data band');
    dataBand.dataBand = { dataSourceId: 'items' };
    dataBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 90,
      height: 16,
      showBorder: true,
      border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
      rows: [{
        id: 'row-1',
        height: 8,
        textAlign: 'center',
        cells: [
          { id: 'cell-1', text: '{items.product.name}', width: 30 },
          { id: 'cell-2', text: '{items.qty}', textAlign: 'right' },
          { id: 'cell-3', text: 'pcs' },
        ],
      }],
    } as TableComponent];

    const document = renderReport(template, {
      items: [{ product: { name: 'Widget' }, qty: 2 }],
    });
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      columns: [{ width: 30 }, { width: 30 }, { width: 30 }],
      rows: [[
        {
          content: 'Widget',
          style: { textAlign: 'center', border: { sides: { top: true, left: true, right: true, bottom: true } } },
        },
        {
          content: '2',
          style: { textAlign: 'right', border: { sides: { top: true, left: false, right: true, bottom: true } } },
        },
        {
          content: 'pcs',
          style: { textAlign: 'center', border: { sides: { top: true, left: false, right: true, bottom: true } } },
        },
      ]],
    });
    expect(table?.type === 'table' ? table.style?.border : undefined).toBeUndefined();
  });

  it('lets an explicit cell no-border override an inherited table border', () => {
    const template = createDefaultTemplate('Table Cell No Border Override');
    const reportTitleBand = template.pages[0].bands.find(band => band.type === 'reportTitle');
    if (!reportTitleBand) throw new Error('Missing report title band');
    reportTitleBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 80,
      height: 16,
      border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
      rows: [{
        id: 'row-1',
        height: 8,
        cells: [
          { id: 'cell-1', text: 'Inherited', width: 40 },
          {
            id: 'cell-2',
            text: 'No border',
            width: 40,
            border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
          },
        ],
      }],
    } as TableComponent];

    const document = renderReport(template, {});
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      rows: [[
        { content: 'Inherited', style: { border: { style: 'solid' } } },
        { content: 'No border', style: undefined },
      ]],
    });
  });

  it('carries table cell expression, format, and style into the render document', () => {
    const template = createDefaultTemplate('Table Cell Rendering');
    template.dataSources = [{
      id: 'orders',
      name: 'orders',
      type: 'json',
      schema: [{ name: 'amount', type: 'number' }],
    }];
    const dataBand = template.pages[0].bands.find(band => band.type === 'data');
    if (!dataBand) throw new Error('Missing data band');
    dataBand.dataBand = { dataSourceId: 'orders' };
    dataBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 80,
      height: 20,
      dataSource: 'orders',
      columns: [{ id: 'amount', header: 'Amount', field: 'amount', width: 80, cellType: 'text' }],
      rowCount: 2,
      columnCount: 1,
      rowHeight: 8,
      showBorder: true,
      cells: [{
        row: 1,
        column: 0,
        text: '{orders.amount}',
        backgroundColor: '#fffbe6',
        padding: { top: 1, right: 2, bottom: 1, left: 2 },
        textAlign: 'right',
        verticalAlign: 'middle',
        border: { style: 'solid', width: 0.2, color: '#1677ff', sides: { top: true, right: true, bottom: true, left: true } },
        format: { type: 'currency', currencySymbol: '$', decimalDigits: 2 },
      }],
    } as TableComponent];

    const document = renderReport(template, { orders: [{ amount: 1234.5 }] });
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      rows: [
        [{ content: '1234.5' }],
        [{
          content: '$1,234.50',
          style: {
            backgroundColor: '#fffbe6',
            padding: { top: 1, right: 2, bottom: 1, left: 2 },
            textAlign: 'right',
            verticalAlign: 'middle',
            border: { style: 'solid', width: 0.2, color: '#1677ff', sides: { top: false, right: true, bottom: true, left: true } },
          },
        }],
      ],
    });
  });

  it('uses the current DataBand row for a table bound to the same data source', () => {
    const template = createDefaultTemplate('Table In DataBand Current Row');
    template.dataSources = [{
      id: 'orders',
      name: 'orders',
      type: 'json',
      schema: [{ name: 'amount', type: 'number' }],
    }];
    const dataBand = template.pages[0].bands.find(band => band.type === 'data');
    if (!dataBand) throw new Error('Missing data band');
    dataBand.dataBand = { dataSourceId: 'orders' };
    dataBand.height = 20;
    dataBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 80,
      height: 16,
      dataSource: 'orders',
      columns: [{ id: 'amount', header: 'Amount', field: 'amount', width: 80, cellType: 'text' }],
      rowCount: 2,
      columnCount: 1,
      rowHeight: 8,
      showBorder: true,
      cells: [{ row: 1, column: 0, text: '{orders.amount}' }],
    } as TableComponent];

    const document = renderReport(template, { orders: [{ amount: 10 }, { amount: 20 }] });
    const tableContents = document.pages[0].items
      .filter(item => item.bandId === dataBand.id)
      .map(item => item.components.find(component => component.id === 'table-1'))
      .map(table => table?.type === 'table' ? table.rows[1]?.[0]?.content : undefined);

    expect(tableContents).toEqual(['10', '20']);
  });

  it('honors explicit sparse cell columns when merged footer rows contain expressions', () => {
    const template = createDefaultTemplate('Sparse Table Footer Columns');
    template.dataSources = [{
      id: 'items',
      name: 'items',
      type: 'json',
      schema: [{ name: 'amount', type: 'number' }],
    }];
    const dataBand = template.pages[0].bands.find(band => band.type === 'data');
    if (!dataBand) throw new Error('Missing data band');
    dataBand.dataBand = { dataSourceId: 'items' };
    dataBand.components = [];

    const footerBand: Band = {
      id: 'sparse-footer',
      type: 'footer',
      height: 8,
      behavior: { enabled: true, printOn: 'allPages', printIfEmpty: true, printOnAllPages: false, keepTogether: false, canBreak: false, printAtBottom: false },
      components: [],
    };
    const dataBandIndex = template.pages[0].bands.findIndex(band => band.type === 'data');
    template.pages[0].bands.splice(dataBandIndex + 1, 0, footerBand);
    footerBand.components = [{
      id: 'footer-table',
      type: 'table',
      x: 0,
      y: 0,
      width: 90,
      height: 8,
      columnCount: 3,
      rows: [{
        id: 'total-row',
        height: 8,
        cells: [
          { id: 'total-label', column: 0, text: '合计', colSpan: 2 },
          { id: 'total-value', column: 2, text: 'FORMAT("N2", SUM({items.amount}))' },
        ],
      }],
    } as TableComponent];

    const document = renderReport(template, { items: [{ amount: 10 }, { amount: 20 }] });
    const table = document.pages[0].items
      .flatMap(item => item.components)
      .find(component => component.id === 'footer-table');

    expect(table).toMatchObject({
      type: 'table',
      rows: [[
        { column: 0, colSpan: 2, content: '合计' },
        { column: 2, colSpan: 1, content: '30.00' },
      ]],
    });
  });

  it('splits tall tables across pages without repeating internal table rows', () => {
    const template = createDefaultTemplate('Table Header Repeat');
    const page = template.pages[0];
    page.height = 70;
    page.margins = { top: 5, right: 5, bottom: 5, left: 5 };
    page.bands = [{
      id: 'report-table-band',
      type: 'reportTitle',
      height: 68,
      components: [{
        id: 'table-1',
        type: 'table',
        x: 0,
        y: 0,
        width: 80,
        height: 60,
        dataSource: '',
        columns: [{ id: 'name', header: 'Name', field: 'name', width: 80, cellType: 'text' }],
        rowCount: 7,
        columnCount: 1,
        rowHeight: 10,
        showBorder: true,
        canBreak: true,
        cells: [
          { row: 0, column: 0, text: 'Name' },
          ...Array.from({ length: 6 }, (_, index) => ({
            row: index + 1,
            column: 0,
            text: `Row ${index + 1}`,
          })),
        ],
      } as TableComponent],
    }];

    const document = renderReport(template, {});
    const firstPageTable = document.pages[0].items[0].components.find(component => component.id === 'table-1');
    const secondPageTable = document.pages[1].items[0].components.find(component => component.id === 'table-1');

    expect(document.pages.length).toBe(2);
    expect(firstPageTable).toMatchObject({
      type: 'table',
      rows: [
        [{ content: 'Name' }],
        [{ content: 'Row 1' }],
        [{ content: 'Row 2' }],
        [{ content: 'Row 3' }],
        [{ content: 'Row 4' }],
        [{ content: 'Row 5' }],
      ],
      height: 60,
    });
    expect(secondPageTable).toMatchObject({
      type: 'table',
      rows: [
        [{ content: 'Row 6', row: 0 }],
      ],
      height: 10,
    });
  });

  it('splits former footer rows as normal table rows', () => {
    const template = createDefaultTemplate('Table Footer Split');
    const page = template.pages[0];
    page.height = 70;
    page.margins = { top: 5, right: 5, bottom: 5, left: 5 };
    page.bands = [{
      id: 'report-table-band',
      type: 'reportTitle',
      height: 68,
      components: [{
        id: 'table-1',
        type: 'table',
        x: 0,
        y: 0,
        width: 80,
        height: 60,
        dataSource: '',
        columns: [{ id: 'name', header: 'Name', field: 'name', width: 80, cellType: 'text' }],
        rowCount: 8,
        columnCount: 1,
        rowHeight: 10,
        showBorder: true,
        canBreak: true,
        cells: [
          ...Array.from({ length: 6 }, (_, index) => ({
            row: index + 1,
            column: 0,
            text: `Row ${index + 1}`,
          })),
          { row: 7, column: 0, text: 'Grand Total' },
        ],
      } as TableComponent],
    }];

    const document = renderReport(template, {});
    const firstPageRows = document.pages[0].items[0].components
      .find(component => component.id === 'table-1' && component.type === 'table')?.rows;
    const lastPageRows = document.pages[document.pages.length - 1].items[0].components
      .find(component => component.id === 'table-1' && component.type === 'table')?.rows;

    expect(firstPageRows?.flat().map(cell => cell.content)).not.toContain('Grand Total');
    expect(lastPageRows?.flat().map(cell => cell.content)).toContain('Grand Total');
    expect(lastPageRows?.flat().map(cell => cell.row)).toEqual([0, 1]);
  });

  it('places split table chunks after repeated page headers', () => {
    const template = createDefaultTemplate('Table With Page Header');
    const page = template.pages[0];
    page.height = 70;
    page.margins = { top: 5, right: 5, bottom: 5, left: 5 };
    page.bands = [
      {
        id: 'page-header',
        type: 'pageHeader',
        height: 10,
        components: [{ id: 'header-text', type: 'text', x: 0, y: 0, width: 50, height: 6, text: 'Header', font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' }, textAlign: 'left', verticalAlign: 'top', border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } }, canGrow: false, canShrink: false }],
        behavior: { enabled: true, printOn: 'allPages', printIfEmpty: true, printOnAllPages: true, keepTogether: false, canBreak: false, printAtBottom: false },
      },
      {
        id: 'report-table-band',
        type: 'reportTitle',
        height: 60,
        components: [{
          id: 'table-1',
          type: 'table',
          x: 0,
          y: 0,
          width: 80,
          height: 60,
          dataSource: '',
          columns: [{ id: 'name', header: 'Name', field: 'name', width: 80, cellType: 'text' }],
          rowCount: 7,
          columnCount: 1,
          rowHeight: 10,
          showBorder: true,
          canBreak: true,
          cells: Array.from({ length: 6 }, (_, index) => ({
            row: index + 1,
            column: 0,
            text: `Row ${index + 1}`,
          })),
        } as TableComponent],
      },
    ];

    const document = renderReport(template, {});
    const secondPageTableBand = document.pages[1].items.find(item => item.bandId === 'report-table-band');

    expect(document.pages[1].items[0]).toMatchObject({ bandId: 'page-header', y: 5, height: 10 });
    expect(secondPageTableBand).toMatchObject({ y: 15 });
    expect((secondPageTableBand?.y ?? 0) + (secondPageTableBand?.height ?? 0)).toBeLessThanOrEqual(65);
  });

  it('preserves table top offset when splitting chunks across pages', () => {
    const template = createDefaultTemplate('Offset Table Split');
    const page = template.pages[0];
    page.height = 70;
    page.margins = { top: 5, right: 5, bottom: 5, left: 5 };
    page.bands = [{
      id: 'report-table-band',
      type: 'reportTitle',
      height: 64,
      components: [{
        id: 'table-1',
        type: 'table',
        x: 0,
        y: 6,
        width: 80,
        height: 58,
        dataSource: '',
        columns: [{ id: 'name', header: 'Name', field: 'name', width: 80, cellType: 'text' }],
        rowCount: 7,
        columnCount: 1,
        rowHeight: 10,
        showBorder: true,
        canBreak: true,
        cells: Array.from({ length: 6 }, (_, index) => ({
          row: index + 1,
          column: 0,
          text: `Row ${index + 1}`,
        })),
      } as TableComponent],
    }];

    const document = renderReport(template, {});
    const firstBand = document.pages[0].items.find(item => item.bandId === 'report-table-band');
    const secondBand = document.pages[1].items.find(item => item.bandId === 'report-table-band');
    const firstTable = firstBand?.components.find(component => component.id === 'table-1');
    const secondTable = secondBand?.components.find(component => component.id === 'table-1');

    expect(firstBand).toMatchObject({ y: 5 });
    expect(secondBand).toMatchObject({ y: 5 });
    expect(firstTable).toMatchObject({ y: 11 });
    expect(secondTable).toMatchObject({ y: 11 });
  });

  it('keeps a tall table together when table breaking is disabled', () => {
    const template = createDefaultTemplate('Table No Break');
    const page = template.pages[0];
    page.height = 70;
    page.margins = { top: 5, right: 5, bottom: 5, left: 5 };
    page.bands = [{
      id: 'report-table-band',
      type: 'reportTitle',
      height: 60,
      components: [{
        id: 'table-1',
        type: 'table',
        x: 0,
        y: 0,
        width: 80,
        height: 60,
        dataSource: '',
        columns: [{ id: 'name', header: 'Name', field: 'name', width: 80, cellType: 'text' }],
        rowCount: 7,
        columnCount: 1,
        rowHeight: 10,
        showBorder: true,
        canBreak: false,
        cells: [
          { row: 0, column: 0, text: 'Name' },
          ...Array.from({ length: 6 }, (_, index) => ({
            row: index + 1,
            column: 0,
            text: `Row ${index + 1}`,
          })),
        ],
      } as TableComponent],
    }];

    const document = renderReport(template, {});
    const table = document.pages[0].items[0].components.find(component => component.id === 'table-1');

    expect(document.pages.length).toBe(1);
    expect(table).toMatchObject({
      type: 'table',
      rows: [
        [{ content: 'Name' }],
        [{ content: 'Row 1' }],
        [{ content: 'Row 2' }],
        [{ content: 'Row 3' }],
        [{ content: 'Row 4' }],
        [{ content: 'Row 5' }],
        [{ content: 'Row 6' }],
      ],
      height: 70,
    });
  });

  it('grows a table row when a cell wraps long content', () => {
    const template = createDefaultTemplate('Table Cell Wrap');
    const reportTitleBand = template.pages[0].bands.find(band => band.type === 'reportTitle');
    if (!reportTitleBand) throw new Error('Missing report title band');
    reportTitleBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 30,
      height: 8,
      rows: [{
        id: 'row-1',
        height: 8,
        cells: [{
          id: 'cell-1',
          text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
          width: 30,
          wrap: true,
        }],
      }],
    } as TableComponent];

    const document = renderReport(template, {});
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      height: 12.7,
      rows: [[{ content: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', height: 12.7, style: { wrap: true } }]],
    });
  });

  it('keeps the declared row height when cells do not wrap', () => {
    const template = createDefaultTemplate('Table Cell No Wrap');
    const reportTitleBand = template.pages[0].bands.find(band => band.type === 'reportTitle');
    if (!reportTitleBand) throw new Error('Missing report title band');
    reportTitleBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 30,
      height: 8,
      rows: [{
        id: 'row-1',
        height: 8,
        cells: [{ id: 'cell-1', text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', width: 30 }],
      }],
    } as TableComponent];

    const document = renderReport(template, {});
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      height: 8,
      rows: [[{ content: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', height: 8, style: undefined }]],
    });
  });

  it('applies the table-level wrap flag to cells and grows only the rows that need it', () => {
    const template = createDefaultTemplate('Table Level Wrap');
    const reportTitleBand = template.pages[0].bands.find(band => band.type === 'reportTitle');
    if (!reportTitleBand) throw new Error('Missing report title band');
    reportTitleBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 30,
      height: 8,
      wrap: true,
      rows: [
        { id: 'row-1', height: 8, cells: [{ id: 'cell-1', text: 'short', width: 30 }] },
        { id: 'row-2', height: 8, cells: [{ id: 'cell-2', text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', width: 30 }] },
      ],
    } as TableComponent];

    const document = renderReport(template, {});
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      height: 20.7,
      rows: [
        [{ content: 'short', height: 8, style: { wrap: true } }],
        [{ content: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', height: 12.7, style: { wrap: true } }],
      ],
    });
  });

  it('measures a wrapped row-spanning cell against its own row only', () => {
    const template = createDefaultTemplate('Table Wrapped Row Span');
    const reportTitleBand = template.pages[0].bands.find(band => band.type === 'reportTitle');
    if (!reportTitleBand) throw new Error('Missing report title band');
    const longText = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.repeat(3);
    reportTitleBand.components = [{
      id: 'table-1',
      type: 'table',
      x: 0,
      y: 0,
      width: 30,
      height: 8,
      rows: [
        { id: 'row-1', height: 8, cells: [{ id: 'cell-1', text: longText, width: 30, rowSpan: 2, wrap: true }] },
        { id: 'row-2', height: 8, cells: [] },
      ],
    } as TableComponent];

    const document = renderReport(template, {});
    const table = document.pages[0].items.flatMap(item => item.components).find(component => component.id === 'table-1');

    expect(table).toMatchObject({
      type: 'table',
      height: 37.6,
      rows: [
        [{ content: longText, height: 29.6, rowSpan: 2 }],
        [],
      ],
    });
  });

  it('splits a wrapped table across pages using the grown row heights', () => {
    const template = createDefaultTemplate('Wrapped Table Split');
    const page = template.pages[0];
    page.height = 70;
    page.margins = { top: 5, right: 5, bottom: 5, left: 5 };
    page.bands = [{
      id: 'report-table-band',
      type: 'reportTitle',
      height: 60,
      components: [{
        id: 'table-1',
        type: 'table',
        x: 0,
        y: 0,
        width: 30,
        height: 48,
        canBreak: true,
        rows: Array.from({ length: 6 }, (_, index) => ({
          id: `row-${index + 1}`,
          height: 8,
          cells: [{ id: `cell-${index + 1}`, text: `ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-${index}`, width: 30, wrap: true }],
        })),
      } as TableComponent],
    }];

    const document = renderReport(template, {});
    const firstPageTable = document.pages[0].items[0].components.find(component => component.id === 'table-1');
    const secondPageTable = document.pages[1].items[0].components.find(component => component.id === 'table-1');

    expect(document.pages.length).toBe(2);
    expect(firstPageTable).toMatchObject({ type: 'table', height: 50.8 });
    expect(firstPageTable?.type === 'table' ? firstPageTable.rows.length : 0).toBe(4);
    expect(secondPageTable).toMatchObject({ type: 'table', height: 25.4 });
    expect(secondPageTable?.type === 'table' ? secondPageTable.rows.flat().map(cell => cell.row) : []).toEqual([0, 1]);
  });
});
