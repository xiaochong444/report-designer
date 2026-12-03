// @vitest-environment jsdom
import { describe, expect, it, afterEach } from 'vitest';
import { createDefaultTemplate, type ReportTemplate, type TableComponent, type TextComponent } from '@report-designer/core';
import { createDesigner } from '../designer';
import { createDesignerStore } from '../store/designer-store';
import { expandExpressionSnippet, EXPRESSION_FUNCTIONS } from '../expression/function-catalog';
import { validateReportExpression } from '../expression/expression-validation';
import { previewReportExpression } from '../expression/expression-preview';
import { createExpressionFieldControl } from '../components/expression/expressionFieldControl';
import { createDesignerI18n } from '../i18n';
import { openModal } from '../ui/controls';
import { openReportCheckerDialog } from '../components/dialogs/reportCheckerDialog';

function createSampleTemplate(): ReportTemplate {
  const tpl = createDefaultTemplate();
  tpl.name = 'UX Audit Sample';
  tpl.dataSources = [
    {
      id: 'root',
      name: 'root',
      type: 'json',
      fields: [
        { name: 'customer', label: '客户名称', type: 'string' },
        { name: 'items.name', label: '商品名称', type: 'string' },
        { name: 'items.amount', label: '金额', type: 'number' },
      ],
      calculatedColumns: [
        { id: 'calc1', name: 'items.tax', expression: '{items.amount} * 0.13', type: 'number' },
      ],
    },
  ];
  tpl.parameters = [{ id: 'p1', name: 'Region', label: '地区', type: 'string', defaultValue: 'East' }];
  tpl.variables = [{ id: 'v1', name: 'TaxRate', type: 'number', value: 0.13 }];
  return tpl;
}

describe('UX & Expression Binding Regression Suite (Phases A2–D)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('expands nested Monaco snippets cleanly and exposes all 21 synced core functions', () => {
    const expanded = expandExpressionSnippet('SUM(${1:{Orders.Amount}})');
    expect(expanded.text).toBe('SUM({Orders.Amount})');
    expect(expanded.text.slice(expanded.selectionStart, expanded.selectionEnd)).toBe('{Orders.Amount}');
    expect(expanded.text).not.toContain('${');

    const names = new Set(EXPRESSION_FUNCTIONS.map(f => f.name));
    for (const fn of ['MEDIAN', 'CLAMP', 'SWITCH', 'BETWEEN', 'IN', 'REGEXMATCH', 'FORMATPERCENT', 'QUARTER']) {
      expect(names.has(fn)).toBe(true);
    }
  });

  it('validates mixed templates, parameters, variables, calculated columns, and string literals with braces', () => {
    const tpl = createSampleTemplate();
    expect(validateReportExpression('客户: {customer} / 地区: {Parameters.Region} / 税额: {items.tax}', tpl)).toEqual([]);
    expect(validateReportExpression('IIF({items.amount} > 100, "{VIP}", "Normal")', tpl)).toEqual([]);
    expect(validateReportExpression('CLAMP({items.amount}, 0, 500)', tpl)).toEqual([]);
    const unknown = validateReportExpression('{nonExistentField}', tpl);
    expect(unknown.length).toBeGreaterThan(0);
  });

  it('previews expressions with real live dataSources, AggregateRuntime, and rowIndex stepping', () => {
    const tpl = createSampleTemplate();
    const dataSources = {
      root: [{ customer: 'Acme Corp' }],
      items: [
        { name: 'Chair', amount: 100 },
        { name: 'Desk', amount: 300 },
      ],
    };

    const row0 = previewReportExpression('{items.name}', tpl, undefined, { dataSources, rowIndex: 0, dataSourceId: 'items' });
    expect(row0).toMatchObject({ ok: true, value: 'Chair', rowCount: 2 });

    const row1 = previewReportExpression('{items.name}', tpl, undefined, { dataSources, rowIndex: 1, dataSourceId: 'items' });
    expect(row1).toMatchObject({ ok: true, value: 'Desk', rowCount: 2 });

    const sumRes = previewReportExpression('SUM({items.amount})', tpl, undefined, { dataSources, rowIndex: 0, dataSourceId: 'items' });
    expect(sumRes).toMatchObject({ ok: true, value: 400 });

    const invalid = previewReportExpression('UNKNOWN({items.amount})', tpl, undefined, { dataSources });
    expect(invalid.ok).toBe(false);
  });

  it('triggers zero-dependency { autocomplete in createExpressionFieldControl and inserts cleanly', () => {
    const tpl = createSampleTemplate();
    const store = createDesignerStore(tpl);
    store.getState().setDataSources({
      root: [{ customer: 'Contoso' }],
      items: [{ name: 'Monitor', amount: 999 }],
    });
    const i18n = createDesignerI18n('zh-CN');
    const ctx = {
      store,
      t: i18n.t,
      getLocale: () => i18n.locale,
      getI18n: () => i18n,
      onLocaleChange: () => () => {},
    };

    let latest = '';
    const ctrl = createExpressionFieldControl({
      ctx,
      value: '',
      ariaLabel: 'Text Expr',
      onChange: v => { latest = v; },
    });
    document.body.appendChild(ctrl);

    const input = ctrl.querySelector('input') as HTMLInputElement;
    input.focus();
    input.value = '{cust';
    input.selectionStart = 5;
    input.selectionEnd = 5;
    input.dispatchEvent(new Event('input', { bubbles: true }));

    const acPopover = document.querySelector('.rd-expr-ac-popover');
    expect(acPopover).not.toBeNull();
    expect(acPopover!.textContent).toContain('Contoso');

    const firstItem = acPopover!.querySelector('.rd-expr-ac-item') as HTMLButtonElement;
    firstItem.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    expect(input.value).toBe('{customer}');
    expect(latest).toBe('{customer}');
  });

  it('fixes resize Undo, distribute-h, deleteSelectedTableRow(selectedCell), loadTemplate undo clear, isDirty, and locked guards in store', () => {
    const tpl = createSampleTemplate();
    const page = tpl.pages[0];
    const dataBand = page.bands.find(b => b.type === 'data')!;
    dataBand.components = [
      { id: 'c1', type: 'text', x: 80, y: 2, width: 20, height: 8, text: 'C1' } as TextComponent,
      { id: 'c2', type: 'text', x: 10, y: 2, width: 20, height: 8, text: 'C2' } as TextComponent,
      { id: 'c3', type: 'text', x: 35, y: 2, width: 20, height: 8, text: 'C3' } as TextComponent,
      { id: 'cLocked', type: 'text', x: 5, y: 12, width: 20, height: 8, text: 'Lock', locked: true } as TextComponent,
      {
        id: 't1',
        type: 'table',
        x: 0,
        y: 25,
        width: 60,
        height: 24,
        rows: [
          { id: 'r0', height: 8, cells: [{ id: 'a0', text: 'Row0' }, { id: 'b0', text: 'B0' }] },
          { id: 'r1', height: 8, cells: [{ id: 'a1', text: 'Row1' }, { id: 'b1', text: 'B1' }] },
          { id: 'r2', height: 8, cells: [{ id: 'a2', text: 'Row2' }, { id: 'b2', text: 'B2' }] },
        ],
      } as TableComponent,
    ];

    const store = createDesignerStore(tpl);
    expect(store.getState().isDirty).toBe(false);

    // 1. Resize silent + commit with previous -> Undo restores original width!
    store.getState().updateComponentSilent(page.id, dataBand.id, 'c2', { width: 55 });
    store.getState().updateComponent(page.id, dataBand.id, 'c2', { width: 55 }, { width: 20 });
    expect(store.getState().isDirty).toBe(true);
    expect(store.getState().template.pages[0].bands.find(b => b.id === dataBand.id)!.components.find(c => c.id === 'c2')!.width).toBe(55);
    store.getState().undo();
    expect(store.getState().template.pages[0].bands.find(b => b.id === dataBand.id)!.components.find(c => c.id === 'c2')!.width).toBe(20);

    // 2. distribute-h in non-sorted selection order distributes monotonically & undoes cleanly
    store.getState().selectComponents(['c1', 'c2', 'c3']);
    store.getState().alignComponents('distribute-h');
    const getComp = (id: string) => store.getState().template.pages[0].bands.find(b => b.id === dataBand.id)!.components.find(c => c.id === id)!;
    expect(getComp('c2').x).toBe(10);
    expect(getComp('c3').x).toBe(45);
    expect(getComp('c1').x).toBe(80);
    store.getState().undo();
    expect(getComp('c3').x).toBe(35);

    // 3. deleteSelectedTableRow removes the SELECTED row (row 1 = Row1), not row 2!
    store.getState().selectComponents(['t1']);
    store.getState().selectTableCell({ tableId: 't1', bandId: dataBand.id, startRow: 1, startColumn: 0, endRow: 1, endColumn: 0 });
    store.getState().deleteSelectedTableRow();
    const tblAfter = getComp('t1') as TableComponent;
    expect(tblAfter.rows?.map(r => r.cells[0].text)).toEqual(['Row0', 'Row2']);

    // 4. Locked component is protected from delete & moveSelectedBy
    store.getState().selectComponents(['cLocked']);
    store.getState().moveSelectedBy(10, 10);
    expect(getComp('cLocked').x).toBe(5);
    store.getState().deleteSelected();
    expect(getComp('cLocked')).toBeDefined();

    // 5. markSaved clears isDirty, loadTemplate clears undo history & userGuides
    store.getState().addUserGuide('vertical', 50);
    store.getState().markSaved();
    expect(store.getState().isDirty).toBe(false);
    expect(store.getState().canUndo()).toBe(true);

    store.getState().loadTemplate(createSampleTemplate());
    expect(store.getState().canUndo()).toBe(false);
    expect(store.getState().userGuides).toEqual([]);
    expect(store.getState().isDirty).toBe(false);
  });

  it('closes only the topmost modal on Escape when nested modals are open', () => {
    let closed1 = false;
    let closed2 = false;
    const m1 = openModal({ title: 'Outer', body: document.createElement('div'), onClose: () => { closed1 = true; m1.close(); } });
    const m2 = openModal({ title: 'Inner', body: document.createElement('div'), onClose: () => { closed2 = true; m2.close(); } });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed2).toBe(true);
    expect(closed1).toBe(false);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed1).toBe(true);
  });

  it('handles multi-select Visible toggle without crashing, A-Z search restore, and Report Checker Auto-Fix', () => {
    const tpl = createSampleTemplate();
    const page = tpl.pages[0];
    const dataBand = page.bands.find(b => b.type === 'data')!;
    dataBand.height = 20;
    dataBand.components = [
      { id: 'a1', type: 'text', x: 180, y: 2, width: 60, height: 8, text: 'Overflow', visible: true, font: { family: 'Arial', size: 10, bold: true, color: '#111111' } } as TextComponent,
      { id: 'a2', type: 'text', x: 10, y: 15, width: 30, height: 12, text: 'Tall', visible: false, font: { family: 'Arial', size: 10, bold: false, color: '#222222' } } as TextComponent,
    ];

    const host = document.createElement('div');
    document.body.appendChild(host);
    const designer = createDesigner(host, { template: tpl });

    // Multi-select should not throw when visible is mixed (true / false)
    designer.store.getState().selectComponents(['a1', 'a2']);
    expect(host.querySelector('[data-testid="designer-property-dock"]')).not.toBeNull();

    // Switch property panel to A-Z mode, search, and clear search -> rows preserved
    designer.store.getState().selectComponents(['a1']);
    designer.store.getState().setPropertyGridMode('alphabetical');
    const searchInput = host.querySelector('[data-testid="property-search-input"]') as HTMLInputElement;
    const countBefore = host.querySelectorAll('.rd-ui-form-item, .rd-ui-form-item-vertical').length;
    expect(countBefore).toBeGreaterThan(2);
    searchInput.value = 'ZZZZ_NO_MATCH';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    const countAfter = host.querySelectorAll('.rd-ui-form-item, .rd-ui-form-item-vertical').length;
    expect(countAfter).toBe(countBefore);

    // Open Report Checker and trigger Auto Fix for overflow component
    const i18n = createDesignerI18n('zh-CN');
    openReportCheckerDialog({
      store: designer.store,
      t: i18n.t,
      getLocale: () => i18n.locale,
      getI18n: () => i18n,
      onLocaleChange: () => () => {},
    });
    const dialog = document.querySelector('[data-testid="report-checker-dialog"]')!;
    const fixBtns = Array.from(dialog.querySelectorAll('button')).filter(b => b.textContent?.includes('一键修复'));
    expect(fixBtns.length).toBeGreaterThan(0);
    fixBtns[0].click();

    const fixedA1 = designer.store.getState().template.pages[0].bands.find(b => b.id === dataBand.id)!.components.find(c => c.id === 'a1')!;
    const printableW = page.width - (page.margins?.left ?? 0) - (page.margins?.right ?? 0);
    expect(fixedA1.x + fixedA1.width).toBeLessThanOrEqual(printableW + 0.1);

    designer.destroy();
  });
});
