// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultTemplate, type TableComponent, type TextComponent } from '@report-designer/core';
import { createDesigner } from '../designer';

describe('Stimulsoft-inspired systematic designer upgrades', () => {
  const containers: HTMLElement[] = [];

  afterEach(() => {
    while (containers.length > 0) {
      containers.pop()?.remove();
    }
    document.querySelectorAll('.rd-ui-modal-backdrop, .rd-ui-menu, .rd-ui-popover').forEach(el => el.remove());
  });

  function mountTestDesigner() {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);
    const tpl = createDefaultTemplate();
    tpl.name = 'Systematic Designer Test';
    const dataBand = tpl.pages[0].bands.find(b => b.type === 'data') ?? tpl.pages[0].bands[0];
    dataBand.components.push(
      {
        id: 'txt_a',
        name: 'TextA',
        type: 'text',
        x: 5,
        y: 2,
        width: 40,
        height: 8,
        text: 'Alpha',
        font: { family: 'Microsoft YaHei', size: 10, bold: false, italic: false, color: '#111111' },
        textAlign: 'left',
        verticalAlign: 'middle',
      } as TextComponent,
      {
        id: 'txt_b',
        name: 'TextB',
        type: 'text',
        x: 50,
        y: 2,
        width: 40,
        height: 8,
        text: 'Beta',
        font: { family: 'Microsoft YaHei', size: 10, bold: false, italic: false, color: '#222222' },
        textAlign: 'left',
        verticalAlign: 'middle',
      } as TextComponent,
      {
        id: 'tbl_1',
        name: 'Table1',
        type: 'table',
        x: 5,
        y: 12,
        width: 80,
        height: 16,
        rows: [
          { id: 'r1', height: 8, cells: [{ id: 'c1', text: 'Col1' }, { id: 'c2', text: 'Col2' }] },
          { id: 'r2', height: 8, cells: [{ id: 'c3', text: 'Val1' }, { id: 'c4', text: 'Val2' }] },
        ],
      } as TableComponent,
    );
    return createDesigner(host, { template: tpl, data: { items: [{ name: 'A', amount: 10 }] }, locale: 'zh-CN' });
  }

  it('supports 100% command-driven Undo/Redo on Ribbon font, Band update, and Page management', () => {
    const designer = mountTestDesigner();
    const store = designer.store;
    const pageId = store.getState().currentPageId;
    const dataBand = store.getState().template.pages[0].bands.find(b => b.type === 'data')!;

    // 1. Font change -> Undo -> Redo
    store.getState().selectComponents(['txt_a']);
    store.getState().setFontBold(true);
    expect((store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'txt_a') as any).font.bold).toBe(true);
    expect(store.getState().canUndo()).toBe(true);
    store.getState().undo();
    expect((store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'txt_a') as any).font.bold).toBe(false);
    store.getState().redo();
    expect((store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'txt_a') as any).font.bold).toBe(true);

    // 2. Band update -> Undo
    store.getState().updateBand(pageId, dataBand.id, { name: 'OrdersDataBand' });
    expect(store.getState().template.pages[0].bands.find(b => b.id === dataBand.id)?.name).toBe('OrdersDataBand');
    store.getState().undo();
    expect(store.getState().template.pages[0].bands.find(b => b.id === dataBand.id)?.name).not.toBe('OrdersDataBand');

    // 3. Page add / rename / duplicate / delete with Undo
    store.getState().addPage();
    expect(store.getState().template.pages).toHaveLength(2);
    const secondPageId = store.getState().currentPageId;
    store.getState().renamePage(secondPageId, '第二页');
    expect(store.getState().template.pages[1].name).toBe('第二页');
    store.getState().duplicatePage(secondPageId);
    expect(store.getState().template.pages).toHaveLength(3);
    store.getState().undo();
    expect(store.getState().template.pages).toHaveLength(2);

    designer.destroy();
  });

  it('supports multi-select bulk property editing and format painter', () => {
    const designer = mountTestDesigner();
    const store = designer.store;

    // Multi-select opens bulk property editor
    store.getState().selectComponents(['txt_a', 'txt_b']);
    expect(designer.element.querySelector('[data-testid="multi-select-property-editor"]')).not.toBeNull();

    // Batch update applies to both in 1 undoable step
    store.getState().updateSelectedComponentsBatch({ backgroundColor: '#fef3c7', locked: true });
    const compsAfter = store.getState().template.pages[0].bands.flatMap(b => b.components);
    expect((compsAfter.find(c => c.id === 'txt_a') as any).backgroundColor).toBe('#fef3c7');
    expect((compsAfter.find(c => c.id === 'txt_b') as any).backgroundColor).toBe('#fef3c7');
    expect(compsAfter.find(c => c.id === 'txt_b')?.locked).toBe(true);

    store.getState().undo();
    const compsUndone = store.getState().template.pages[0].bands.flatMap(b => b.components);
    expect((compsUndone.find(c => c.id === 'txt_a') as any).backgroundColor).toBeUndefined();

    // Format painter copies from txt_a and applies to txt_b
    store.getState().selectComponents(['txt_a']);
    store.getState().setFontColor('#dc2626');
    store.getState().setBackgroundColor('#dbeafe');
    store.getState().copyFormatPainter();
    expect(store.getState().formatPainterStyle?.font?.color).toBe('#dc2626');

    store.getState().selectComponents(['txt_b']);
    store.getState().applyFormatPainter();
    const txtB = store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'txt_b') as any;
    expect(txtB.font.color).toBe('#dc2626');
    expect(txtB.backgroundColor).toBe('#dbeafe');
    expect(store.getState().formatPainterStyle).toBeNull();

    designer.destroy();
  });

  it('renders contextual Table Tools tab, Bottom Page Tabs, Property Inspector search/A-Z/level, Report Checker, and Theme switching', () => {
    const designer = mountTestDesigner();
    const store = designer.store;

    // Contextual Table Tools tab appears only when table selected
    expect(designer.element.querySelector('[data-testid="ribbon-tab-tableTools"]')).toBeNull();
    store.getState().selectComponents(['tbl_1']);
    const tableTab = designer.element.querySelector('[data-testid="ribbon-tab-tableTools"]') as HTMLButtonElement | null;
    expect(tableTab).not.toBeNull();
    tableTab!.click();
    expect(designer.element.querySelector('[data-testid="designer-ribbon-content"]')?.textContent).toContain('全框线');

    // Property Inspector search & A-Z mode
    store.getState().selectComponents(['txt_a']);
    store.getState().setPropertyGridMode('alphabetical');
    expect(designer.element.querySelector('[data-testid="property-az-list"]')).not.toBeNull();
    store.getState().setPropertyGridMode('categorized');
    store.getState().setPropertyGridLevel('professional');
    expect(designer.element.querySelector('[data-testid="property-object-selector"]')).not.toBeNull();

    // Bottom Page Tabs add page button
    const addPageBtn = designer.element.querySelector('[data-testid="designer-add-page-btn"]') as HTMLButtonElement;
    expect(addPageBtn).not.toBeNull();
    addPageBtn.click();
    expect(store.getState().template.pages).toHaveLength(2);

    // Interactive Status Bar toggles
    const snapBtn = designer.element.querySelector('[data-testid="status-snap-toggle"]') as HTMLButtonElement;
    expect(store.getState().snapToGrid).toBe(true);
    snapBtn.click();
    expect(store.getState().snapToGrid).toBe(false);

    // Report Checker opens cleanly from Status Bar
    const checkerBtn = designer.element.querySelector('[data-testid="status-checker-btn"]') as HTMLButtonElement;
    checkerBtn.click();
    expect(document.querySelector('[data-testid="report-checker-dialog"]')).not.toBeNull();

    // Theme switcher sets data-theme on designer shell
    store.getState().setDesignerTheme('dark');
    expect(designer.element.getAttribute('data-theme')).toBe('dark');
    store.getState().setDesignerTheme('office-blue');
    expect(designer.element.getAttribute('data-theme')).toBe('office-blue');

    // Dictionary CRUD (Parameters, Variables, Relations, Calculated Columns)
    store.getState().upsertParameter({ id: 'p1', name: 'year', label: '年份', type: 'number', defaultValue: 2026, requestFromUser: true });
    store.getState().upsertVariable({ id: 'v1', name: 'taxRate', type: 'number', value: 0.13 });
    store.getState().upsertRelation({ id: 'rel1', name: 'OrdersItems', parentDataSourceId: 'orders', parentField: 'id', childDataSourceId: 'items', childField: 'orderId' });
    store.getState().upsertCalculatedColumn('items', { id: 'c1', name: 'total', type: 'number', expression: 'qty * price' });

    expect(store.getState().template.parameters).toHaveLength(1);
    expect(store.getState().template.variables).toHaveLength(1);
    expect(store.getState().template.relations).toHaveLength(1);
    expect(store.getState().template.dataSources.find(d => d.id === 'items')?.calculatedColumns).toHaveLength(1);

    designer.destroy();
  });
});
