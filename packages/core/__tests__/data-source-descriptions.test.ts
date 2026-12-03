import { describe, expect, it } from 'vitest';
import {
  applyDataFieldDescriptions,
  extractDataFieldDescriptions,
  inferJsonDictionary,
  mergeInferredDataSources,
  normalizeTemplate,
  createDefaultTemplate,
} from '../src';

describe('data source & field descriptions', () => {
  const sampleData = {
    receiptNo: 'RK-001',
    supplier: { code: 'S01', name: '杭州织造' },
    items: [{ productName: '针织裤', qty: 10, amount: 199 }],
  };

  it('applies string and object descriptions to data sources, nested groups, and leaf fields', () => {
    const inferred = inferJsonDictionary(sampleData).dataSources;
    const described = applyDataFieldDescriptions(inferred, {
      root: { label: '采购入库单', description: '入库单主数据' },
      receiptNo: '入库单号',
      supplier: { label: '供应商信息', description: '供货单位档案' },
      'supplier.name': '供应商名称',
      items: '入库明细',
      'items.productName': { label: '商品名称', description: 'SKU 对应品名' },
      'items.amount': { label: '行金额', description: '含税小计', type: 'number' },
    });

    expect(described).toHaveLength(1);
    const root = described[0];
    expect(root.label).toBe('采购入库单');
    expect(root.description).toBe('入库单主数据');
    expect(root.groupDescriptions).toEqual({
      supplier: { label: '供应商信息', description: '供货单位档案' },
      items: { label: '入库明细' },
    });

    const byName = new Map((root.fields ?? []).map(f => [f.name, f]));
    expect(byName.get('receiptNo')?.label).toBe('入库单号');
    expect(byName.get('supplier.name')?.label).toBe('供应商名称');
    expect(byName.get('items.productName')?.label).toBe('商品名称');
    expect(byName.get('items.productName')?.description).toBe('SKU 对应品名');
    expect(byName.get('items.amount')?.label).toBe('行金额');
    expect(byName.get('items.amount')?.description).toBe('含税小计');
  });

  it('respects overwrite=false so existing user-edited labels/descriptions are preserved', () => {
    const inferred = inferJsonDictionary(sampleData).dataSources;
    const edited = applyDataFieldDescriptions(inferred, {
      receiptNo: { label: '自定义单号', description: '用户编辑说明' },
      items: '自定义明细',
    });

    const merged = applyDataFieldDescriptions(
      edited,
      {
        receiptNo: { label: '默认单号', description: '默认说明' },
        items: '默认明细',
        'items.qty': '入库数量',
      },
      { overwrite: false },
    );

    const root = merged[0];
    const byName = new Map((root.fields ?? []).map(f => [f.name, f]));
    expect(byName.get('receiptNo')?.label).toBe('自定义单号');
    expect(byName.get('receiptNo')?.description).toBe('用户编辑说明');
    expect(root.groupDescriptions?.items?.label).toBe('自定义明细');
    // Unset field still gets filled in
    expect(byName.get('items.qty')?.label).toBe('入库数量');
  });

  it('preserves dataSource label, description, groupDescriptions, and field descriptions across mergeInferredDataSources & normalizeTemplate', () => {
    const tpl = createDefaultTemplate();
    tpl.dataSources = applyDataFieldDescriptions(inferJsonDictionary(sampleData).dataSources, {
      root: { label: '采购入库单', description: '采购单据' },
      receiptNo: { label: '入库单号', description: '单据编号' },
      items: { label: '入库明细', description: '商品列表' },
      'items.productName': '商品名称',
    });

    const merged = mergeInferredDataSources(tpl, {
      ...sampleData,
      operator: '李仓管',
    });
    const normalized = normalizeTemplate(merged);
    const root = normalized.dataSources[0];

    expect(root.label).toBe('采购入库单');
    expect(root.description).toBe('采购单据');
    expect(root.groupDescriptions?.items).toEqual({ label: '入库明细', description: '商品列表' });
    const fields = new Map((root.fields ?? []).map(f => [f.name, f]));
    expect(fields.get('receiptNo')?.label).toBe('入库单号');
    expect(fields.get('receiptNo')?.description).toBe('单据编号');
    expect(fields.get('items.productName')?.label).toBe('商品名称');
    expect(fields.get('operator')).toBeDefined();
  });

  it('round-trips descriptions cleanly via extractDataFieldDescriptions', () => {
    const inferred = inferJsonDictionary(sampleData).dataSources;
    const described = applyDataFieldDescriptions(inferred, {
      root: '采购入库单',
      receiptNo: '入库单号',
      items: { label: '入库明细', description: '商品行' },
      'items.qty': { label: '数量', description: '件数' },
    });

    const extracted = extractDataFieldDescriptions(described);
    expect(extracted).toEqual({
      root: '采购入库单',
      receiptNo: '入库单号',
      items: { label: '入库明细', description: '商品行' },
      'items.qty': { label: '数量', description: '件数' },
    });
  });
});
