import type { DataField, DataFieldDescriptions, DataGroupMeta, DataSource } from '@report-designer/core';
import { applyDataFieldDescriptions, expandJsonDataBySources, inferJsonDictionary } from '@report-designer/core';
import { collectFieldGroupPaths } from '../../data-source-fields';
import type { DesignerContext } from '../../ui/dom';
import { h } from '../../ui/dom';
import { createButton, createFormItem, createInput, createTextArea, openModal, showToast, type ModalController } from '../../ui/controls';

const SAMPLE_JSON = JSON.stringify({
  orderNo: 'SO-2026-001',
  orderDate: '2026-06-15',
  customer: { name: '华东科技有限公司', contact: '张伟' },
  items: [
    { product: '云报表引擎企业版', qty: 2, price: 4800, amount: 9600 },
    { product: '实施与培训服务', qty: 1, price: 3200, amount: 3200 },
  ],
}, null, 2);

const SAMPLE_DESCRIPTIONS: DataFieldDescriptions = {
  root: { label: '销售订单', description: '销售订单示例主数据' },
  orderNo: '订单编号',
  orderDate: { label: '下单日期', description: '订单创建日期 (YYYY-MM-DD)' },
  customer: { label: '客户信息', description: '下单客户基础资料' },
  'customer.name': '客户名称',
  'customer.contact': '联系人',
  items: { label: '订单明细', description: '订单包含的商品或服务行项目' },
  'items.product': '商品名称',
  'items.qty': '数量',
  'items.price': { label: '单价', description: '含税单价（元）' },
  'items.amount': { label: '小计金额', description: '数量 × 单价（元）' },
};

function cleanFlattenedRoot(row: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (k.includes('.')) {
      const top = k.split('.')[0];
      if (top && typeof row[top] === 'object' && row[top] !== null) {
        continue;
      }
    }
    cleaned[k] = v;
  }
  return cleaned;
}

export function openJsonDataSourceDialog(ctx: DesignerContext, onClose?: () => void): ModalController {
  const t = ctx.t;
  const isEn = ctx.getLocale() === 'en-US';
  const lbl = (zh: string, en: string) => (isEn ? en : zh);
  const initialState = ctx.store.getState();
  const existingRootRow = initialState.dataSources.root?.[0];
  const existingRootDs = initialState.template.dataSources.find(d => d.id === 'root') ?? initialState.template.dataSources[0];

  let json = existingRootRow ? JSON.stringify(cleanFlattenedRoot(existingRootRow), null, 2) : '';
  let activeTab: 'json' | 'descriptions' = 'json';
  let modal: ModalController;

  // Editable description drafts preserved across JSON edits
  let draftSourceLabel = existingRootDs?.label ?? '';
  let draftSourceDesc = existingRootDs?.description ?? '';
  const draftGroups = new Map<string, { label: string; description: string }>();
  const draftFields = new Map<string, { label: string; description: string }>();

  if (existingRootDs?.groupDescriptions) {
    for (const [gp, meta] of Object.entries(existingRootDs.groupDescriptions)) {
      draftGroups.set(gp, { label: meta?.label ?? '', description: meta?.description ?? '' });
    }
  }
  for (const f of existingRootDs?.fields ?? existingRootDs?.schema ?? []) {
    const leaf = f.name.split('.').at(-1) ?? f.name;
    const cleanLabel = f.label && f.label !== f.name && f.label !== leaf ? f.label : '';
    if (cleanLabel || f.description) {
      draftFields.set(f.name, { label: cleanLabel, description: f.description ?? '' });
    }
  }

  const body = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } });
  const tabBar = h('div', { className: 'rd-ds-dialog-tabs' });
  const jsonPane = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } });
  const descPane = h('div', { style: { display: 'none', flexDirection: 'column', gap: 8 } });

  const toolbar = h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between' } });
  const errorHost = h('div');
  const tableHost = h('div', { style: { maxHeight: '210px', overflow: 'auto' } });
  const descHost = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } });

  let parsedValue: unknown = null;

  const buildNextSources = (): DataSource[] => {
    if (!parsedValue) return [];
    const inferred = inferJsonDictionary(parsedValue);
    const state = ctx.store.getState();
    const existingById = new Map((state.template.dataSources ?? []).map(ds => [ds.id, ds]));

    return inferred.dataSources.map((source, idx) => {
      const existing = existingById.get(source.id);
      const existingFieldMap = new Map(
        [...(existing?.fields ?? []), ...(existing?.schema ?? [])].map(f => [f.name, f]),
      );
      const mappedFields: DataField[] = (source.fields ?? []).map(field => {
        const prev = existingFieldMap.get(field.name);
        const draft = draftFields.get(field.name);
        const leaf = field.name.split('.').at(-1) ?? field.name;
        const prevLabel = prev?.label && prev.label !== prev.name && prev.label !== leaf ? prev.label : undefined;
        const label = draft ? (draft.label.trim() || undefined) : prevLabel;
        const description = draft ? (draft.description.trim() || undefined) : prev?.description;
        return {
          name: field.name,
          type: prev?.type && prev.type !== 'null' ? prev.type : (field.type === 'null' ? 'string' : field.type),
          ...(label ? { label } : {}),
          ...(description ? { description } : {}),
        };
      });

      const groupDescriptions: Record<string, DataGroupMeta> = {};
      for (const [gp, meta] of draftGroups.entries()) {
        const l = meta.label.trim() || undefined;
        const d = meta.description.trim() || undefined;
        if (l || d) {
          groupDescriptions[gp] = { ...(l ? { label: l } : {}), ...(d ? { description: d } : {}) };
        }
      }

      const sourceLabel = idx === 0 ? (draftSourceLabel.trim() || undefined) : existing?.label;
      const sourceDesc = idx === 0 ? (draftSourceDesc.trim() || undefined) : existing?.description;

      return {
        id: source.id,
        name: existing?.name || source.name,
        ...(sourceLabel ? { label: sourceLabel } : {}),
        ...(sourceDesc ? { description: sourceDesc } : {}),
        ...(Object.keys(groupDescriptions).length > 0 ? { groupDescriptions } : {}),
        type: 'json',
        path: source.path,
        fields: mappedFields,
        schema: mappedFields.map(f => ({ ...f })),
        calculatedColumns: existing?.calculatedColumns,
      };
    });
  };

  const addBtn = createButton({
    label: t('jsonDataSource.addDataSources'),
    variant: 'primary',
    testId: 'json-ds-save-btn',
    disabled: true,
    onClick: () => {
      if (!parsedValue) return;
      const nextSources = buildNextSources();
      const state = ctx.store.getState();

      state.updateTemplate(template => ({
        ...template,
        dataSources: nextSources,
      }));
      state.setDataSources(expandJsonDataBySources(parsedValue, nextSources));
      showToast(lbl('JSON 数据源已更新（已保存字段中文说明与计算列）', 'JSON data source updated (labels, descriptions & calculated columns saved)'), 'success');
      modal.close();
      onClose?.();
    },
  });

  const cancelBtn = createButton({
    label: t('common.cancel'),
    onClick: () => {
      modal.close();
      onClose?.();
    },
  });

  const renderDescriptionsEditor = () => {
    descHost.textContent = '';
    if (!parsedValue) {
      descHost.appendChild(h('div', {
        className: 'rd-ui-alert',
        text: lbl('请先在「JSON 数据与结构」中粘贴或加载有效的 JSON 数据', 'Paste or load valid JSON data first'),
      }));
      return;
    }

    const inferred = inferJsonDictionary(parsedValue);
    const expanded = expandJsonDataBySources(parsedValue, inferred.dataSources);
    const rootSource = inferred.dataSources[0];
    if (!rootSource) return;

    const metaRow = h('div', { className: 'rd-ds-desc-meta-grid' });
    metaRow.appendChild(
      createFormItem(
        lbl('数据源中文名', 'Source Display Name'),
        createInput({
          ariaLabel: lbl('数据源中文名', 'Source Display Name'),
          value: draftSourceLabel,
          placeholder: lbl('例如：销售订单、采购入库单', 'e.g. Sales Order'),
          onInput: v => { draftSourceLabel = v; },
        }),
      ),
    );
    metaRow.appendChild(
      createFormItem(
        lbl('数据源说明', 'Source Description'),
        createInput({
          ariaLabel: lbl('数据源说明', 'Source Description'),
          value: draftSourceDesc,
          placeholder: lbl('补充该数据源的业务说明', 'Business description'),
          onInput: v => { draftSourceDesc = v; },
        }),
      ),
    );
    descHost.appendChild(metaRow);

    const wrap = h('div', { style: { maxHeight: '280px', overflow: 'auto', border: '1px solid var(--rd-border)', borderRadius: '4px' } });
    const table = h('table', { className: 'rd-ui-table rd-ds-desc-table' });
    table.appendChild(
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          h('th', { style: { width: '34%' }, text: lbl('字段 / 分组路径', 'Field / Group Path') }),
          h('th', { style: { width: '28%' }, text: lbl('中文显示名', 'Display Name') }),
          h('th', { style: { width: '38%' }, text: lbl('说明 / 备注', 'Description') }),
        ),
      ),
    );
    const tbody = h('tbody');

    const groupPaths = collectFieldGroupPaths(rootSource);
    for (const gp of groupPaths) {
      const cur = draftGroups.get(gp) ?? { label: '', description: '' };
      draftGroups.set(gp, cur);
      const isArr = Array.isArray(expanded[gp]);
      const lblInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: cur.label,
          placeholder: isArr ? lbl('列表中文名...', 'Array label...') : lbl('分组中文名...', 'Group label...'),
          'data-json-group-label': gp,
        },
        on: { input: () => { cur.label = lblInput.value; } },
      });
      const descInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: cur.description,
          placeholder: lbl('补充说明...', 'Description...'),
          'data-json-group-desc': gp,
        },
        on: { input: () => { cur.description = descInput.value; } },
      });
      tbody.appendChild(
        h(
          'tr',
          { className: 'rd-ds-desc-group-row' },
          h(
            'td',
            null,
            h(
              'div',
              { className: 'rd-ds-desc-path-cell' },
              h('span', { className: `rd-dict-badge ${isArr ? 'is-arr' : ''}`, text: isArr ? lbl('列表', 'Arr') : lbl('分组', 'Grp') }),
              h('code', { text: gp }),
            ),
          ),
          h('td', null, lblInput),
          h('td', null, descInput),
        ),
      );
    }

    for (const field of rootSource.fields ?? []) {
      const cur = draftFields.get(field.name) ?? { label: '', description: '' };
      draftFields.set(field.name, cur);
      const lblInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: cur.label,
          placeholder: lbl('填写中文名...', 'Display name...'),
          'data-json-field-label': field.name,
        },
        on: { input: () => { cur.label = lblInput.value; } },
      });
      const descInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: cur.description,
          placeholder: lbl('填写字段说明...', 'Field description...'),
          'data-json-field-desc': field.name,
        },
        on: { input: () => { cur.description = descInput.value; } },
      });
      tbody.appendChild(
        h(
          'tr',
          null,
          h('td', null, h('div', { className: 'rd-ds-desc-path-cell' }, h('code', { text: field.name }))),
          h('td', null, lblInput),
          h('td', null, descInput),
        ),
      );
    }

    table.appendChild(tbody);
    wrap.appendChild(table);
    descHost.appendChild(wrap);
  };

  const renderTabs = () => {
    tabBar.textContent = '';
    const tabs: Array<{ key: 'json' | 'descriptions'; text: string; testId: string }> = [
      { key: 'json', text: lbl('1. JSON 数据与结构', '1. JSON Data & Schema'), testId: 'json-ds-tab-json' },
      { key: 'descriptions', text: lbl('2. 字段中文名与说明', '2. Field Labels & Descriptions'), testId: 'json-ds-tab-descriptions' },
    ];
    for (const tab of tabs) {
      tabBar.appendChild(
        h('button', {
          className: `rd-ds-dialog-tab${activeTab === tab.key ? ' is-active' : ''}`,
          text: tab.text,
          attrs: { type: 'button', 'data-testid': tab.testId },
          on: {
            click: () => {
              activeTab = tab.key;
              jsonPane.style.display = activeTab === 'json' ? 'flex' : 'none';
              descPane.style.display = activeTab === 'descriptions' ? 'flex' : 'none';
              if (activeTab === 'descriptions') renderDescriptionsEditor();
              renderTabs();
            },
          },
        }),
      );
    }
  };

  const updatePreview = () => {
    errorHost.textContent = '';
    tableHost.textContent = '';
    parsedValue = null;

    if (json.trim()) {
      try {
        parsedValue = JSON.parse(json);
      } catch {
        errorHost.appendChild(h('div', { className: 'rd-ui-alert rd-ui-alert-error', text: t('jsonDataSource.invalidJson') }));
      }
    }

    const inferred = parsedValue ? inferJsonDictionary(parsedValue) : { dataSources: [] };
    const expanded = parsedValue ? expandJsonDataBySources(parsedValue, inferred.dataSources) : {};
    addBtn.disabled = inferred.dataSources.length === 0;

    const table = h('table', { className: 'rd-ui-table' });
    const thead = h(
      'thead',
      null,
      h(
        'tr',
        null,
        h('th', { text: t('jsonDataSource.column.name') }),
        h('th', { text: lbl('行数', 'Rows') }),
        h('th', { text: t('jsonDataSource.column.fields') }),
      ),
    );
    const tbody = h('tbody');
    const expandedEntries = Object.entries(expanded);
    if (expandedEntries.length > 0) {
      for (const [key, rows] of expandedEntries) {
        const firstRow = rows[0] ?? {};
        const sampleCols = Object.keys(firstRow).filter(k => !Array.isArray(firstRow[k]) && typeof firstRow[k] !== 'object').slice(0, 8);
        const groupLabel = key === 'root'
          ? (draftSourceLabel.trim() ? `${draftSourceLabel.trim()} (${key})` : key)
          : (draftGroups.get(key)?.label.trim() ? `${draftGroups.get(key)!.label.trim()} (${key})` : key);
        tbody.appendChild(
          h(
            'tr',
            null,
            h('td', { text: groupLabel }),
            h('td', { text: String(rows.length) }),
            h('td', { text: sampleCols.map(k => `${k}: ${String(firstRow[k] ?? '')}`).join(' · ') }),
          ),
        );
      }
    } else {
      for (const source of inferred.dataSources) {
        tbody.appendChild(
          h(
            'tr',
            null,
            h('td', { text: source.id }),
            h('td', { text: '1' }),
            h('td', { text: (source.fields ?? []).map(f => f.name).join(', ') }),
          ),
        );
      }
    }
    table.appendChild(thead);
    table.appendChild(tbody);
    tableHost.appendChild(table);
    if (activeTab === 'descriptions') {
      renderDescriptionsEditor();
    }
  };

  const textarea = createTextArea({
    ariaLabel: 'JSON',
    value: json,
    rows: 9,
    placeholder: '{ "employees": [{ "name": "Alice", "salary": 100 }] }',
    onInput: value => {
      json = value;
      updatePreview();
    },
  });

  const fileInput = h('input', {
    attrs: { type: 'file', accept: '.json,application/json' },
    style: { display: 'none' },
    on: {
      change: () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          json = String(reader.result ?? '');
          textarea.value = json;
          updatePreview();
        };
        reader.readAsText(file);
        fileInput.value = '';
      },
    },
  });

  const leftBtns = h('div', { style: { display: 'flex', gap: '6px' } },
    createButton({
      label: lbl('上传 JSON 文件', 'Load .json File'),
      size: 'small',
      onClick: () => fileInput.click(),
    }),
    createButton({
      label: lbl('加载示例数据', 'Load Sample'),
      size: 'small',
      onClick: () => {
        json = SAMPLE_JSON;
        textarea.value = json;
        // Pre-populate Chinese descriptions for the sample dataset
        const sampleInferred = inferJsonDictionary(JSON.parse(SAMPLE_JSON));
        const described = applyDataFieldDescriptions(sampleInferred.dataSources, SAMPLE_DESCRIPTIONS, { overwrite: true })[0];
        if (described) {
          draftSourceLabel = described.label ?? '';
          draftSourceDesc = described.description ?? '';
          draftGroups.clear();
          for (const [k, v] of Object.entries(described.groupDescriptions ?? {})) {
            draftGroups.set(k, { label: v.label ?? '', description: v.description ?? '' });
          }
          draftFields.clear();
          for (const f of described.fields ?? []) {
            draftFields.set(f.name, { label: f.label ?? '', description: f.description ?? '' });
          }
        }
        updatePreview();
      },
    }),
    createButton({
      label: lbl('格式化', 'Format'),
      size: 'small',
      onClick: () => {
        if (!parsedValue) return;
        json = JSON.stringify(parsedValue, null, 2);
        textarea.value = json;
      },
    }),
  );
  toolbar.appendChild(leftBtns);
  toolbar.appendChild(fileInput);

  jsonPane.appendChild(toolbar);
  jsonPane.appendChild(textarea);
  jsonPane.appendChild(errorHost);
  jsonPane.appendChild(tableHost);

  descPane.appendChild(descHost);

  body.appendChild(tabBar);
  body.appendChild(jsonPane);
  body.appendChild(descPane);
  renderTabs();
  updatePreview();

  modal = openModal({
    title: t('jsonDataSource.title'),
    width: 780,
    body,
    footer: [cancelBtn, addBtn],
    onClose: () => {
      modal.close();
      onClose?.();
    },
  });

  return modal;
}
