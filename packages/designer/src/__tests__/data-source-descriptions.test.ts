import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultTemplate, type DataFieldDescriptions } from '@report-designer/core';
import { createDesigner } from '../designer';
import { buildFieldPathTree, formatGroupDisplayLabel } from '../data-source-fields';
import { createArrayPathOptions } from '../data-source-paths';
import { collectExpressionSuggestions } from '../components/expression/expressionFieldControl';
import { buildExpressionCompletions } from '../components/expression/expression-monaco';

const sampleData = {
  receiptNo: 'RK-202606-0088',
  supplier: { name: '杭州织造商贸有限公司', phone: '13912345678' },
  items: [
    { productName: '特种绣花针织裤', qty: 120, amount: 2388 },
  ],
};

const sampleDescriptions: DataFieldDescriptions = {
  root: { label: '采购入库单', description: '采购入库主单据数据' },
  receiptNo: { label: '入库单号', description: '采购入库唯一编号' },
  supplier: { label: '供应商信息', description: '供货单位档案' },
  'supplier.name': '供应商名称',
  items: { label: '入库明细', description: '商品入库行列表' },
  'items.productName': { label: '商品名称', description: 'SKU 对应中文品名' },
  'items.amount': { label: '行金额', description: '含税小计金额（元）' },
};

const containers: HTMLElement[] = [];

afterEach(() => {
  while (containers.length > 0) {
    containers.pop()?.remove();
  }
  document.querySelectorAll('.rd-ui-modal-backdrop, .rd-ui-menu, .rd-expr-ac-popover').forEach(el => el.remove());
});

describe('data source & field Chinese descriptions in designer', () => {
  it('displays Chinese source, nested group, and field names in Dictionary, Canvas DataBand header, and supports Chinese search', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);

    const tpl = createDefaultTemplate();
    const dataBand = tpl.pages[0].bands.find(b => b.type === 'data') ?? tpl.pages[0].bands[0];
    dataBand.dataBand = { dataSourceId: 'items' };

    const designer = createDesigner(host, {
      template: tpl,
      data: sampleData,
      dataDescriptions: sampleDescriptions,
      locale: 'zh-CN',
    });

    // DataBand header on canvas should display Chinese group label
    const bandHeader = designer.element.querySelector(`[data-testid="designer-band-header-${dataBand.id}"]`);
    expect(bandHeader?.textContent).toContain('数据源: 入库明细 (items)');

    // Switch left panel to Dictionary tab
    const dictTab = Array.from(designer.element.querySelectorAll('[role="tab"]'))
      .find(el => el.textContent?.includes('字典')) as HTMLButtonElement | undefined;
    expect(dictTab).toBeDefined();
    dictTab!.click();

    const treeText = designer.element.querySelector('.rd-dictionary-tree')?.textContent ?? '';
    expect(treeText).toContain('采购入库单');
    expect(treeText).toContain('供应商信息');
    expect(treeText).toContain('入库明细');
    expect(treeText).toContain('入库单号');

    // Expand nested array group "入库明细" to inspect child fields
    const itemsGroupRow = Array.from(designer.element.querySelectorAll<HTMLElement>('.rd-dictionary-tree .rd-ui-tree-row'))
      .find(row => row.textContent?.includes('入库明细'));
    expect(itemsGroupRow).toBeDefined();
    itemsGroupRow!.querySelector<HTMLButtonElement>('.rd-ui-tree-switcher')?.click();

    const expandedTreeText = designer.element.querySelector('.rd-dictionary-tree')?.textContent ?? '';
    expect(expandedTreeText).toContain('商品名称');

    // Tooltip on field includes Chinese label & detailed description
    const productFieldNode = Array.from(designer.element.querySelectorAll<HTMLElement>('.rd-dictionary-node-field'))
      .find(el => el.querySelector('.rd-dict-field-name')?.textContent?.trim() === '商品名称');
    expect(productFieldNode).toBeDefined();
    expect(productFieldNode!.getAttribute('title')).toContain('SKU 对应中文品名');
    expect(productFieldNode!.querySelector('.rd-dict-field-code')?.textContent?.trim()).toBe('productName');

    // Search Dictionary by Chinese description ("供货单位")
    const searchInput = designer.element.querySelector('.rd-dictionary-panel input') as HTMLInputElement | null;
    expect(searchInput).not.toBeNull();
    searchInput!.value = '含税小计';
    searchInput!.dispatchEvent(new Event('input', { bubbles: true }));
    const filteredNames = Array.from(designer.element.querySelectorAll('.rd-dict-field-name')).map(el => el.textContent?.trim());
    expect(filteredNames).toContain('行金额');
    expect(filteredNames).not.toContain('入库单号');

    designer.destroy();
  });

  it('supports store meta actions with Undo/Redo and bulk Descriptions Manager dialog', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);

    const designer = createDesigner(host, {
      template: createDefaultTemplate(),
      data: sampleData,
      locale: 'zh-CN',
    });

    // Update field & group metadata via store actions
    designer.store.getState().updateDataFieldMeta('root', 'receiptNo', {
      label: '入库单号',
      description: '单据编号说明',
    });
    designer.store.getState().updateDataGroupMeta('root', 'items', {
      label: '商品明细',
      description: '明细表',
    });

    let rootDs = designer.store.getState().template.dataSources[0];
    expect(rootDs.fields?.find(f => f.name === 'receiptNo')?.label).toBe('入库单号');
    expect(rootDs.fields?.find(f => f.name === 'receiptNo')?.description).toBe('单据编号说明');
    expect(rootDs.groupDescriptions?.items?.label).toBe('商品明细');

    // Undo reverts group meta update
    designer.undo();
    rootDs = designer.store.getState().template.dataSources[0];
    expect(rootDs.groupDescriptions?.items).toBeUndefined();

    // Redo restores group meta update
    designer.redo();
    rootDs = designer.store.getState().template.dataSources[0];
    expect(rootDs.groupDescriptions?.items?.label).toBe('商品明细');

    // Open bulk Field Descriptions Manager dialog from Dictionary toolbar
    const dictTab = Array.from(designer.element.querySelectorAll('[role="tab"]'))
      .find(el => el.textContent?.includes('字典')) as HTMLButtonElement | undefined;
    dictTab!.click();
    const manageBtn = designer.element.querySelector('[data-testid="dict-manage-descriptions"]') as HTMLButtonElement | null;
    expect(manageBtn).not.toBeNull();
    manageBtn!.click();

    const dialog = document.querySelector('[data-testid="data-source-descriptions-dialog"]') as HTMLElement | null;
    expect(dialog).not.toBeNull();

    const qtyLabelInput = dialog!.querySelector<HTMLInputElement>('input[data-field-label="items.qty"]');
    const qtyDescInput = dialog!.querySelector<HTMLInputElement>('input[data-field-desc="items.qty"]');
    expect(qtyLabelInput).not.toBeNull();
    qtyLabelInput!.value = '实收数量';
    qtyLabelInput!.dispatchEvent(new Event('input', { bubbles: true }));
    qtyDescInput!.value = '实际验收件数';
    qtyDescInput!.dispatchEvent(new Event('input', { bubbles: true }));

    const saveBtn = document.querySelector('[data-testid="ds-desc-save-btn"]') as HTMLButtonElement | null;
    expect(saveBtn).not.toBeNull();
    saveBtn!.click();

    const updatedQty = designer.store.getState().template.dataSources[0].fields?.find(f => f.name === 'items.qty');
    expect(updatedQty?.label).toBe('实收数量');
    expect(updatedQty?.description).toBe('实际验收件数');

    designer.destroy();
  });

  it('surfaces Chinese labels & descriptions in field tree, array path options, expression autocomplete, and Monaco completions', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);

    const designer = createDesigner(host, {
      template: createDefaultTemplate(),
      data: sampleData,
      dataDescriptions: sampleDescriptions,
      locale: 'zh-CN',
    });

    const st = designer.store.getState();
    const tree = buildFieldPathTree(st.template.dataSources[0]);
    const itemsFolder = tree.find(n => n.path === 'items');
    expect(itemsFolder?.label).toBe('入库明细');
    expect(itemsFolder?.hasCustomLabel).toBe(true);
    expect(itemsFolder?.description).toBe('商品入库行列表');

    const arrayOpts = createArrayPathOptions(st.template.dataSources, st.dataSources);
    expect(arrayOpts.find(o => o.value === 'items')?.label).toBe('入库明细 (items)');
    expect(formatGroupDisplayLabel(st.template.dataSources, 'supplier')).toBe('供应商信息 (supplier)');

    const suggestions = collectExpressionSuggestions(st.template, st.dataSources, 'zh-CN', undefined, 'items');
    const productSuggestion = suggestions.find(s => s.insertText === '{items.productName}');
    expect(productSuggestion?.label).toBe('商品名称 (items.productName)');
    expect(productSuggestion?.detail).toContain('SKU 对应中文品名');
    expect(productSuggestion?.searchText).toContain('入库明细');
    expect(productSuggestion?.searchText).toContain('商品名称');

    const monacoCompletions = buildExpressionCompletions(st.template, 'zh-CN', {
      CompletionItemKind: { Function: 1, Field: 4, Variable: 5, Snippet: 15 },
      CompletionItemInsertTextRule: { InsertAsSnippet: 4 },
    });
    const monacoProduct = monacoCompletions.find(c => c.insertText === '{items.productName}');
    expect(monacoProduct?.detail).toBe('商品名称');
    expect(monacoProduct?.documentation).toContain('SKU 对应中文品名');
    expect(monacoProduct?.filterText).toContain('商品名称');

    // Dynamic update via setDataDescriptions
    designer.setDataDescriptions({
      receiptNo: '新入库单号',
    });
    expect(designer.store.getState().template.dataSources[0].fields?.find(f => f.name === 'receiptNo')?.label).toBe('新入库单号');

    designer.destroy();
  });

  it('edits and persists Chinese field & group descriptions inside JSON Data Source Dialog', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);

    const designer = createDesigner(host, {
      template: createDefaultTemplate(),
      data: sampleData,
      dataDescriptions: sampleDescriptions,
      locale: 'zh-CN',
    });

    const dictTab = Array.from(designer.element.querySelectorAll('[role="tab"]'))
      .find(el => el.textContent?.includes('字典')) as HTMLButtonElement | undefined;
    dictTab!.click();

    const addJsonBtn = designer.element.querySelector('.rd-dictionary-panel button[aria-label*="JSON"]') as HTMLButtonElement | null;
    expect(addJsonBtn).not.toBeNull();
    addJsonBtn!.click();

    const descTabBtn = document.querySelector('[data-testid="json-ds-tab-descriptions"]') as HTMLButtonElement | null;
    expect(descTabBtn).not.toBeNull();
    descTabBtn!.click();

    const supplierLabelInput = document.querySelector<HTMLInputElement>('input[data-json-group-label="supplier"]');
    const phoneLabelInput = document.querySelector<HTMLInputElement>('input[data-json-field-label="supplier.phone"]');
    const phoneDescInput = document.querySelector<HTMLInputElement>('input[data-json-field-desc="supplier.phone"]');
    expect(supplierLabelInput?.value).toBe('供应商信息');
    expect(phoneLabelInput).not.toBeNull();
    phoneLabelInput!.value = '供应商电话';
    phoneLabelInput!.dispatchEvent(new Event('input', { bubbles: true }));
    phoneDescInput!.value = '联系人手机号或座机';
    phoneDescInput!.dispatchEvent(new Event('input', { bubbles: true }));

    const saveBtn = document.querySelector('[data-testid="json-ds-save-btn"]') as HTMLButtonElement | null;
    expect(saveBtn).not.toBeNull();
    saveBtn!.click();

    const updatedRoot = designer.store.getState().template.dataSources[0];
    expect(updatedRoot.label).toBe('采购入库单');
    expect(updatedRoot.groupDescriptions?.supplier?.label).toBe('供应商信息');
    const phoneField = updatedRoot.fields?.find(f => f.name === 'supplier.phone');
    expect(phoneField?.label).toBe('供应商电话');
    expect(phoneField?.description).toBe('联系人手机号或座机');

    designer.destroy();
  });
});
