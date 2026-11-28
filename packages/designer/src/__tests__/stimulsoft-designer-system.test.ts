// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultTemplate, type TableComponent, type TextComponent } from '@report-designer/core';
import { registerChartRenderer, unregisterChartRenderer } from '@report-designer/viewer';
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

  it('renders clean Dictionary field names without raw braces, live sample previews, and supports double-click smart insert', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);
    const tpl = createDefaultTemplate();
    tpl.dataSources = [
      {
        id: 'order',
        name: '订单主表',
        type: 'json',
        fields: [
          { name: 'orderNo', type: 'string', label: '订单编号' },
          { name: 'totalAmount', type: 'number', label: '订单总额' },
        ],
        calculatedColumns: [
          { id: 'cc1', name: 'taxAmount', label: '税额', type: 'number', expression: 'totalAmount * 0.13' },
        ],
      },
    ];
    const dataBand = tpl.pages[0].bands.find(b => b.type === 'data') ?? tpl.pages[0].bands[0];
    dataBand.components.push({
      id: 'txt_target',
      name: 'TargetText',
      type: 'text',
      x: 5,
      y: 2,
      width: 45,
      height: 8,
      text: 'OldText',
    } as TextComponent);

    const designer = createDesigner(host, {
      template: tpl,
      data: {
        orderNo: 'SO-2026-001',
        totalAmount: 1280,
        items: [{ sku: 'SKU-01', qty: 4 }],
      },
      locale: 'zh-CN',
    });

    // Switch left panel to Dictionary tab
    const dictTab = Array.from(designer.element.querySelectorAll('[role="tab"]'))
      .find(el => el.textContent?.includes('字典')) as HTMLButtonElement | undefined;
    expect(dictTab).toBeDefined();
    dictTab!.click();

    const fieldNodes = Array.from(designer.element.querySelectorAll('.rd-dictionary-node-field')) as HTMLElement[];
    expect(fieldNodes.length).toBeGreaterThan(0);

    // Every rendered field name must be clean without raw {…} braces
    const visibleNames = fieldNodes.map(n => n.querySelector('.rd-dict-field-name')?.textContent?.trim() ?? '');
    expect(visibleNames.some(v => v.includes('{') || v.includes('}'))).toBe(false);
    // Preserved Chinese label & live sample preview
    expect(visibleNames).toContain('订单编号');
    const samples = fieldNodes.map(n => n.querySelector('.rd-dict-field-sample')?.textContent?.trim() ?? '');
    expect(samples).toContain('SO-2026-001');
    // Type badges should be rendered
    const badges = fieldNodes.map(n => n.querySelector('.rd-dict-badge')?.textContent?.trim() ?? '');
    expect(badges).toContain('Abc');
    expect(badges).toContain('123');

    // Double-click a field while TargetText is selected -> replaces text with clean expression
    designer.store.getState().selectComponents(['txt_target']);
    const orderNoNode = fieldNodes.find(n => n.querySelector('.rd-dict-field-name')?.textContent?.trim() === '订单编号');
    expect(orderNoNode).toBeDefined();
    orderNoNode!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const updated = designer.store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'txt_target') as TextComponent;
    expect(updated.text).toBe('{orderNo}');

    designer.destroy();
  });

  it('provides commercial context menus, localized object selector, and dynamic property help footer', () => {
    const designer = mountTestDesigner();
    const store = designer.store;

    // Select component -> localized object selector & property help footer
    store.getState().selectComponents(['txt_a']);
    const selectorText = designer.element.querySelector('[data-testid="property-object-selector"]')?.textContent ?? '';
    expect(selectorText).toContain('文本框 · TextA');

    const helpBar = designer.element.querySelector('[data-testid="property-help-bar"]') as HTMLElement | null;
    expect(helpBar).not.toBeNull();
    // Hover over a property form item to trigger dynamic help bar update
    const formItems = Array.from(designer.element.querySelectorAll('.rd-property-grid-body .rd-ui-form-item')) as HTMLElement[];
    const coordItem = formItems.find(el => el.querySelector('.rd-ui-form-label')?.textContent?.includes('坐标'));
    expect(coordItem).toBeDefined();
    coordItem!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(helpBar!.textContent).toContain('坐标');

    // Right-click a canvas component -> rich commercial context menu
    const compEl = designer.element.querySelector('[data-component-id="txt_a"]') as HTMLElement | null;
    expect(compEl).not.toBeNull();
    compEl!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 120 }));
    const compMenu = document.querySelector('.rd-ui-menu') as HTMLElement | null;
    expect(compMenu).not.toBeNull();
    expect(compMenu!.textContent).toContain('编辑表达式...');
    expect(compMenu!.textContent).toContain('复制格式');
    expect(compMenu!.textContent).toContain('快速外观');
    expect(compMenu!.textContent).toContain('锁定组件位置');
    expect(compMenu!.textContent).toContain('编辑脚本事件...');
    compMenu!.remove();

    // Right-click band header -> band context menu
    const bandHeader = designer.element.querySelector('[data-band-sort-handle]') as HTMLElement | null;
    expect(bandHeader).not.toBeNull();
    bandHeader!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 140, clientY: 140 }));
    const bandMenu = document.querySelector('.rd-ui-menu') as HTMLElement | null;
    expect(bandMenu).not.toBeNull();
    expect(bandMenu!.textContent).toContain('自适应内容高度');
    expect(bandMenu!.textContent).toContain('编辑带区事件...');
    bandMenu!.remove();

    // Right-click empty band/page area -> insert-at-cursor & grid/page setup menu
    const emptyBandEl = designer.element.querySelector('[data-band-id]:not([data-band-sort-handle])') as HTMLElement | null;
    expect(emptyBandEl).not.toBeNull();
    emptyBandEl!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 150, clientY: 150 }));
    const pageMenu = document.querySelector('.rd-ui-menu') as HTMLElement | null;
    expect(pageMenu).not.toBeNull();
    expect(pageMenu!.textContent).toContain('在此处插入组件');
    expect(pageMenu!.textContent).toContain('页面设置...');
    pageMenu!.remove();

    designer.destroy();
  });

  it('auto-hides chart entry in palette when chart plugin is unregistered and shows it reactively on registration', () => {
    unregisterChartRenderer();
    const designer = mountTestDesigner();
    const paletteTab = Array.from(designer.element.querySelectorAll('[role="tab"]'))
      .find(el => el.textContent?.includes('组件')) as HTMLButtonElement | undefined;
    expect(paletteTab).toBeDefined();
    paletteTab!.click();

    // Without @report-designer/chart registered, chart tool is hidden by default
    expect(designer.element.querySelector('[data-testid="palette-item-chart"]')).toBeNull();

    // Registering a chart renderer reactively enables the chart palette item
    const dispose = registerChartRenderer({
      name: 'test-chart-plugin',
      mountChart: (_chart, opts) => ({
        container: opts.ownerDocument.createElement('div'),
        update: () => undefined,
        destroy: () => undefined,
      }),
    });
    expect(designer.element.querySelector('[data-testid="palette-item-chart"]')).not.toBeNull();

    // Unregistering hides it again unless explicitly overridden via enableCharts: true
    dispose();
    expect(designer.element.querySelector('[data-testid="palette-item-chart"]')).toBeNull();

    designer.update({ enableCharts: true });
    expect(designer.element.querySelector('[data-testid="palette-item-chart"]')).not.toBeNull();

    designer.destroy();
  });

  it('supports Live Data Preview on canvas, History Timeline jumpToHistory, User Guides, Table row resize, and One-Click Report Wizard with dark-theme portal sync', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);
    const tpl = createDefaultTemplate();
    tpl.name = 'Original Report';
    const dataBand = tpl.pages[0].bands.find(b => b.type === 'data') ?? tpl.pages[0].bands[0];
    dataBand.components.push(
      {
        id: 'txt_live',
        name: 'OrderNoText',
        type: 'text',
        x: 5,
        y: 2,
        width: 50,
        height: 8,
        text: '{orderNo}',
      } as TextComponent,
      {
        id: 'tbl_resize',
        name: 'ResizeTable',
        type: 'table',
        x: 5,
        y: 12,
        width: 80,
        height: 16,
        rows: [
          { id: 'r1', height: 8, cells: [{ id: 'c1', text: '商品' }, { id: 'c2', text: '金额' }] },
          { id: 'r2', height: 8, cells: [{ id: 'c3', text: '{items.name}' }, { id: 'c4', text: '{items.amount}' }] },
        ],
      } as TableComponent,
    );

    const designer = createDesigner(host, {
      template: tpl,
      data: {
        orderNo: 'SO-2026-888',
        customer: '星辰科技',
        items: [
          { name: '云服务器', amount: 3200 },
          { name: '对象存储', amount: 800 },
        ],
      },
      locale: 'zh-CN',
    });
    const store = designer.store;

    // 1. Live Data Preview toggle evaluates bound expressions on design canvas
    expect(designer.element.querySelector('[data-component-id="txt_live"]')?.textContent).toContain('{orderNo}');
    store.getState().setLiveDataPreview(true);
    expect(designer.element.querySelector('[data-component-id="txt_live"]')?.textContent).toContain('SO-2026-888');
    store.getState().setLiveDataPreview(false);
    expect(designer.element.querySelector('[data-component-id="txt_live"]')?.textContent).toContain('{orderNo}');

    // 2. History Timeline jumpToHistory & Table row height resize
    store.getState().selectComponents(['txt_live']);
    store.getState().setFontBold(true);
    store.getState().setFontColor('#dc2626');
    store.getState().setTableRowHeight('tbl_resize', dataBand.id, 0, 14);
    const tblAfterResize = store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'tbl_resize') as TableComponent;
    expect(tblAfterResize.rows[0].height).toBe(14);

    const timeline = store.getState().getHistoryTimeline();
    expect(timeline.past.length).toBe(3);
    store.getState().jumpToHistory(1);
    expect(store.getState().getHistoryTimeline().past.length).toBe(1);
    expect(store.getState().getHistoryTimeline().future.length).toBe(2);
    const tblAfterJump = store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'tbl_resize') as TableComponent;
    expect(tblAfterJump.rows[0].height).toBe(8);
    store.getState().jumpToHistory(3);
    expect((store.getState().template.pages[0].bands.flatMap(b => b.components).find(c => c.id === 'tbl_resize') as TableComponent).rows[0].height).toBe(14);

    // 3. Persistent User Guides CRUD
    store.getState().addUserGuide('vertical', 42.5);
    store.getState().addUserGuide('horizontal', 60);
    expect(store.getState().userGuides).toHaveLength(2);
    store.getState().removeUserGuide(store.getState().userGuides[0].id);
    expect(store.getState().userGuides).toHaveLength(1);
    store.getState().clearUserGuides();
    expect(store.getState().userGuides).toHaveLength(0);

    // 4. Dark theme propagates to floating modal portals (Report Wizard) & wizard generation is 100% undoable
    store.getState().setDesignerTheme('dark');
    const wizardBtn = designer.element.querySelector('[data-testid="open-report-wizard-btn"]') as HTMLButtonElement | null;
    expect(wizardBtn).not.toBeNull();
    wizardBtn!.click();

    const modalBackdrop = document.querySelector('.rd-ui-modal-backdrop') as HTMLElement | null;
    expect(modalBackdrop?.getAttribute('data-theme')).toBe('dark');
    expect(document.querySelector('[data-testid="report-wizard-dialog"]')).not.toBeNull();

    const generateBtn = document.querySelector('[data-testid="report-wizard-generate-btn"]') as HTMLButtonElement | null;
    expect(generateBtn).not.toBeNull();
    generateBtn!.click();

    expect(store.getState().template.pages[0].bands.some(b => b.type === 'reportTitle')).toBe(true);
    expect(store.getState().template.pages[0].bands.flatMap(b => b.components).some(c => c.type === 'table')).toBe(true);

    // Undo restores the pre-wizard template cleanly
    store.getState().undo();
    expect(store.getState().template.name).toBe('Original Report');

    designer.destroy();
  });
});
