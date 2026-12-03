import type { DataFieldDescriptions, DataGroupMeta, DataSource, JsonFieldType } from '@report-designer/core';
import { extractDataFieldDescriptions } from '@report-designer/core';
import {
  collectFieldGroupPaths,
  formatDataFieldExpression,
  getDataSourceDisplayLabel,
} from '../../data-source-fields';
import {
  createButton,
  createFormItem,
  createInput,
  createSelect,
  createTextArea,
  openModal,
  showToast,
  type ModalController,
} from '../../ui/controls';
import { h, type DesignerContext } from '../../ui/dom';

function readSampleValue(
  dataSources: Record<string, Record<string, unknown>[]>,
  sourceId: string,
  fieldPath: string,
): string | undefined {
  const formatVal = (val: unknown): string | undefined => {
    if (val === undefined || val === null || typeof val === 'object') return undefined;
    const text = String(val).trim();
    if (!text) return undefined;
    return text.length > 22 ? `${text.slice(0, 21)}…` : text;
  };
  const rootRow = dataSources[sourceId]?.[0];
  if (rootRow) {
    if (fieldPath in rootRow) return formatVal(rootRow[fieldPath]);
    const nested = fieldPath.split('.').reduce<unknown>((acc, seg) => (
      acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[seg] : undefined
    ), rootRow);
    if (nested !== undefined) return formatVal(nested);
  }
  const dotIdx = fieldPath.indexOf('.');
  if (dotIdx > 0) {
    const prefix = fieldPath.slice(0, dotIdx);
    const rest = fieldPath.slice(dotIdx + 1);
    const arrRow = dataSources[prefix]?.[0];
    if (arrRow) {
      if (rest in arrRow) return formatVal(arrRow[rest]);
      const nested = rest.split('.').reduce<unknown>((acc, seg) => (
        acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[seg] : undefined
      ), arrRow);
      if (nested !== undefined) return formatVal(nested);
    }
  }
  return undefined;
}

export function openDataFieldMetaDialog(
  ctx: DesignerContext,
  target: { dataSourceId: string; fieldName: string },
): ModalController | null {
  const isEn = ctx.getLocale() === 'en-US';
  const lbl = (zh: string, en: string) => (isEn ? en : zh);
  const st = ctx.store.getState();
  const ds = st.template.dataSources.find(item => item.id === target.dataSourceId);
  const field = (ds?.fields ?? ds?.schema ?? []).find(item => item.name === target.fieldName);
  if (!ds || !field) return null;

  const leafName = field.name.split('.').at(-1) ?? field.name;
  let fieldLabel = field.label && field.label !== field.name && field.label !== leafName ? field.label : '';
  let fieldDesc = field.description ?? '';
  let fieldType: JsonFieldType = field.type ?? 'string';
  const expr = formatDataFieldExpression(ds.id, field.name);
  const sample = readSampleValue(st.dataSources, ds.id, field.name);

  const form = h('div', { className: 'rd-ui-form' });
  form.appendChild(
    createFormItem(
      lbl('字段路径', 'Field Path'),
      h(
        'div',
        { className: 'rd-ds-meta-readonly' },
        h('code', { text: field.name }),
        h('span', { className: 'rd-ds-meta-expr', text: expr }),
        ...(sample ? [h('span', { className: 'rd-ds-meta-sample', text: `${lbl('示例', 'Sample')}: ${sample}` })] : []),
      ),
    ),
  );
  form.appendChild(
    createFormItem(
      lbl('中文名称', 'Display Name'),
      createInput({
        ariaLabel: lbl('中文名称', 'Display Name'),
        value: fieldLabel,
        placeholder: lbl('例如：入库单号、商品名称（留空则显示原字段名）', 'e.g. Receipt No, Product Name'),
        onInput: v => { fieldLabel = v; },
      }),
    ),
  );
  form.appendChild(
    createFormItem(
      lbl('字段说明', 'Description'),
      createTextArea({
        ariaLabel: lbl('字段说明', 'Description'),
        value: fieldDesc,
        rows: 3,
        placeholder: lbl('补充业务含义、单位或格式说明（悬停与表达式编辑器中可见）', 'Business meaning, units, or formatting notes'),
        onInput: v => { fieldDesc = v; },
      }),
    ),
  );
  form.appendChild(
    createFormItem(
      lbl('数据类型', 'Data Type'),
      createSelect<JsonFieldType>({
        ariaLabel: lbl('数据类型', 'Data Type'),
        value: fieldType,
        searchable: false,
        options: [
          { value: 'string', label: lbl('文本 (string)', 'String') },
          { value: 'number', label: lbl('数值 (number)', 'Number') },
          { value: 'date', label: lbl('日期 (date)', 'Date') },
          { value: 'boolean', label: lbl('布尔 (boolean)', 'Boolean') },
        ],
        onChange: v => { if (v) fieldType = v; },
      }),
    ),
  );

  let modal: ModalController;
  modal = openModal({
    title: lbl('编辑字段说明', 'Edit Field Description'),
    width: 460,
    body: form,
    onClose: () => modal.close(),
    footer: [
      createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
      createButton({
        label: lbl('保存', 'Save'),
        variant: 'primary',
        testId: 'field-meta-save-btn',
        onClick: () => {
          ctx.store.getState().updateDataFieldMeta(ds.id, field.name, {
            label: fieldLabel.trim(),
            description: fieldDesc.trim(),
            type: fieldType,
          });
          showToast(lbl('字段说明已更新', 'Field description saved'), 'success');
          modal.close();
        },
      }),
    ],
  });
  return modal;
}

export function openDataGroupMetaDialog(
  ctx: DesignerContext,
  target: { dataSourceId: string; groupPath: string; isArray?: boolean },
): ModalController | null {
  const isEn = ctx.getLocale() === 'en-US';
  const lbl = (zh: string, en: string) => (isEn ? en : zh);
  const st = ctx.store.getState();
  const ds = st.template.dataSources.find(item => item.id === target.dataSourceId);
  if (!ds) return null;

  const existing = ds.groupDescriptions?.[target.groupPath];
  let groupLabel = existing?.label ?? '';
  let groupDesc = existing?.description ?? '';

  const form = h('div', { className: 'rd-ui-form' });
  form.appendChild(
    createFormItem(
      target.isArray ? lbl('列表路径', 'Array Path') : lbl('分组路径', 'Group Path'),
      h(
        'div',
        { className: 'rd-ds-meta-readonly' },
        h('code', { text: target.groupPath }),
        h('span', {
          className: `rd-dict-badge ${target.isArray ? 'is-arr' : ''}`,
          text: target.isArray ? lbl('明细列表', 'Array') : lbl('对象分组', 'Object'),
        }),
      ),
    ),
  );
  form.appendChild(
    createFormItem(
      lbl('中文名称', 'Display Name'),
      createInput({
        ariaLabel: lbl('中文名称', 'Display Name'),
        value: groupLabel,
        placeholder: target.isArray
          ? lbl('例如：商品明细、订单行', 'e.g. Line Items')
          : lbl('例如：供应商信息、仓库信息', 'e.g. Supplier Info'),
        onInput: v => { groupLabel = v; },
      }),
    ),
  );
  form.appendChild(
    createFormItem(
      lbl('分组说明', 'Description'),
      createTextArea({
        ariaLabel: lbl('分组说明', 'Description'),
        value: groupDesc,
        rows: 3,
        placeholder: lbl('补充该对象或明细表的业务用途说明', 'Describe this object group or array list'),
        onInput: v => { groupDesc = v; },
      }),
    ),
  );

  let modal: ModalController;
  modal = openModal({
    title: target.isArray ? lbl('编辑明细列表说明', 'Edit Array Description') : lbl('编辑分组说明', 'Edit Group Description'),
    width: 440,
    body: form,
    onClose: () => modal.close(),
    footer: [
      createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
      createButton({
        label: lbl('保存', 'Save'),
        variant: 'primary',
        testId: 'group-meta-save-btn',
        onClick: () => {
          ctx.store.getState().updateDataGroupMeta(ds.id, target.groupPath, {
            label: groupLabel.trim(),
            description: groupDesc.trim(),
          });
          showToast(lbl('分组说明已更新', 'Group description saved'), 'success');
          modal.close();
        },
      }),
    ],
  });
  return modal;
}

export function openDataSourceDescriptionsDialog(
  ctx: DesignerContext,
  initialDataSourceId?: string,
): ModalController | null {
  const isEn = ctx.getLocale() === 'en-US';
  const lbl = (zh: string, en: string) => (isEn ? en : zh);
  const st = ctx.store.getState();
  const allSources = st.template.dataSources ?? [];
  if (allSources.length === 0) {
    showToast(lbl('当前暂无数据源，请先添加 JSON 数据源', 'No data source yet. Add a JSON data source first.'), 'info');
    return null;
  }

  let activeSourceId = (initialDataSourceId && allSources.some(d => d.id === initialDataSourceId))
    ? initialDataSourceId
    : allSources[0].id;
  let searchQuery = '';
  let onlyUnnamed = false;
  let jsonImportOpen = false;

  interface DraftSourceState {
    label: string;
    description: string;
    groups: Record<string, { label: string; description: string }>;
    fields: Record<string, { label: string; description: string; type: JsonFieldType }>;
  }

  const drafts = new Map<string, DraftSourceState>();
  const initDraft = (ds: DataSource): DraftSourceState => {
    const groups: Record<string, { label: string; description: string }> = {};
    for (const gp of collectFieldGroupPaths(ds)) {
      groups[gp] = {
        label: ds.groupDescriptions?.[gp]?.label ?? '',
        description: ds.groupDescriptions?.[gp]?.description ?? '',
      };
    }
    const fields: Record<string, { label: string; description: string; type: JsonFieldType }> = {};
    for (const f of ds.fields ?? ds.schema ?? []) {
      const leaf = f.name.split('.').at(-1) ?? f.name;
      const cleanLabel = f.label && f.label !== f.name && f.label !== leaf ? f.label : '';
      fields[f.name] = {
        label: cleanLabel,
        description: f.description ?? '',
        type: f.type ?? 'string',
      };
    }
    return {
      label: ds.label ?? '',
      description: ds.description ?? '',
      groups,
      fields,
    };
  };
  for (const ds of allSources) {
    drafts.set(ds.id, initDraft(ds));
  }

  const body = h('div', { className: 'rd-ds-desc-dialog', attrs: { 'data-testid': 'data-source-descriptions-dialog' } });
  const headerArea = h('div', { className: 'rd-ds-desc-header' });
  const filterBar = h('div', { className: 'rd-ds-desc-filterbar' });
  const jsonPanel = h('div', { className: 'rd-ds-desc-json-panel', style: { display: 'none' } });
  const tableWrap = h('div', { className: 'rd-ds-desc-table-wrap' });
  const statsBar = h('div', { className: 'rd-ds-desc-stats' });

  const getActiveSource = () => allSources.find(d => d.id === activeSourceId) ?? allSources[0];
  const getActiveDraft = () => drafts.get(activeSourceId)!;

  const renderHeader = () => {
    headerArea.textContent = '';
    const ds = getActiveSource();
    const draft = getActiveDraft();

    const row = h('div', { className: 'rd-ds-desc-meta-grid' });
    if (allSources.length > 1) {
      row.appendChild(
        createFormItem(
          lbl('数据源', 'Data Source'),
          createSelect({
            ariaLabel: lbl('数据源', 'Data Source'),
            value: activeSourceId,
            searchable: false,
            options: allSources.map(item => ({
              value: item.id,
              label: `${getDataSourceDisplayLabel(item)} (${item.id})`,
            })),
            onChange: v => {
              if (!v) return;
              activeSourceId = v;
              renderHeader();
              renderTable();
            },
          }),
        ),
      );
    }
    row.appendChild(
      createFormItem(
        lbl('数据源中文名', 'Source Display Name'),
        createInput({
          ariaLabel: lbl('数据源中文名', 'Source Display Name'),
          value: draft.label,
          placeholder: lbl(`例如：采购入库单（默认显示 ${ds.id}）`, `e.g. Purchase Receipt (default: ${ds.id})`),
          onInput: v => { draft.label = v; },
        }),
      ),
    );
    row.appendChild(
      createFormItem(
        lbl('数据源说明', 'Source Description'),
        createInput({
          ariaLabel: lbl('数据源说明', 'Source Description'),
          value: draft.description,
          placeholder: lbl('说明该数据源的业务场景或接口来源', 'Describe the business meaning of this data source'),
          onInput: v => { draft.description = v; },
        }),
      ),
    );
    headerArea.appendChild(row);
  };

  const renderStats = () => {
    const ds = getActiveSource();
    const draft = getActiveDraft();
    const fields = ds.fields ?? ds.schema ?? [];
    const groupKeys = Object.keys(draft.groups);
    const namedFields = fields.filter(f => Boolean(draft.fields[f.name]?.label.trim())).length;
    const namedGroups = groupKeys.filter(g => Boolean(draft.groups[g]?.label.trim())).length;
    statsBar.textContent = isEn
      ? `Named ${namedFields}/${fields.length} fields, ${namedGroups}/${groupKeys.length} groups`
      : `已填写中文名：${namedFields} / ${fields.length} 个字段，${namedGroups} / ${groupKeys.length} 个分组`;
  };

  const renderTable = () => {
    tableWrap.textContent = '';
    const ds = getActiveSource();
    const draft = getActiveDraft();
    const q = searchQuery.trim().toLowerCase();

    const table = h('table', { className: 'rd-ui-table rd-ds-desc-table' });
    table.appendChild(
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          h('th', { style: { width: '32%' }, text: lbl('字段 / 分组路径', 'Field / Group Path') }),
          h('th', { style: { width: '26%' }, text: lbl('中文显示名', 'Display Name') }),
          h('th', { style: { width: '30%' }, text: lbl('说明 / 备注', 'Description') }),
          h('th', { style: { width: '12%' }, text: lbl('示例', 'Sample') }),
        ),
      ),
    );

    const tbody = h('tbody');
    let visibleCount = 0;

    // 1. Nested Groups / Arrays
    const groupPaths = Object.keys(draft.groups).sort((a, b) => a.localeCompare(b));
    for (const groupPath of groupPaths) {
      const entry = draft.groups[groupPath];
      const isArray = Array.isArray(st.dataSources[groupPath]);
      if (onlyUnnamed && entry.label.trim()) continue;
      if (q && !`${groupPath} ${entry.label} ${entry.description}`.toLowerCase().includes(q)) continue;
      visibleCount += 1;

      const labelInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: entry.label,
          placeholder: isArray ? lbl('列表中文名，如：商品明细', 'Array label') : lbl('分组中文名，如：供应商信息', 'Group label'),
          'aria-label': `${groupPath} ${lbl('中文名', 'Label')}`,
          'data-group-label': groupPath,
        },
        on: {
          input: () => {
            entry.label = labelInput.value;
            renderStats();
          },
        },
      });
      const descInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: entry.description,
          placeholder: lbl('补充说明...', 'Description...'),
          'aria-label': `${groupPath} ${lbl('说明', 'Description')}`,
          'data-group-desc': groupPath,
        },
        on: {
          input: () => {
            entry.description = descInput.value;
          },
        },
      });

      const rowCount = isArray ? st.dataSources[groupPath].length : 0;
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
              h('span', { className: `rd-dict-badge ${isArray ? 'is-arr' : ''}`, text: isArray ? lbl('列表', 'Arr') : lbl('分组', 'Grp') }),
              h('code', { text: groupPath }),
            ),
          ),
          h('td', null, labelInput),
          h('td', null, descInput),
          h('td', { className: 'rd-ds-desc-sample-cell', text: isArray ? lbl(`${rowCount} 行`, `${rowCount} rows`) : lbl('对象', 'Object') }),
        ),
      );
    }

    // 2. Leaf Fields
    const fields = ds.fields ?? ds.schema ?? [];
    for (const field of fields) {
      const entry = draft.fields[field.name];
      if (!entry) continue;
      const sample = readSampleValue(st.dataSources, ds.id, field.name);
      if (onlyUnnamed && entry.label.trim()) continue;
      if (q && !`${field.name} ${entry.label} ${entry.description} ${sample ?? ''}`.toLowerCase().includes(q)) continue;
      visibleCount += 1;

      const labelInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: entry.label,
          placeholder: lbl('填写中文名...', 'Chinese / display name...'),
          'aria-label': `${field.name} ${lbl('中文名', 'Label')}`,
          'data-field-label': field.name,
        },
        on: {
          input: () => {
            entry.label = labelInput.value;
            renderStats();
          },
        },
      });
      const descInput = h('input', {
        className: 'rd-ui-input rd-ds-desc-input',
        attrs: {
          type: 'text',
          value: entry.description,
          placeholder: lbl('填写字段说明...', 'Field description...'),
          'aria-label': `${field.name} ${lbl('说明', 'Description')}`,
          'data-field-desc': field.name,
        },
        on: {
          input: () => {
            entry.description = descInput.value;
          },
        },
      });

      const typeBadgeCls = field.type === 'number'
        ? 'is-num'
        : field.type === 'date'
          ? 'is-date'
          : field.type === 'boolean'
            ? 'is-bool'
            : 'is-str';
      const typeBadgeTxt = field.type === 'number'
        ? '123'
        : field.type === 'date'
          ? 'DATE'
          : field.type === 'boolean'
            ? 'BOOL'
            : 'Abc';

      tbody.appendChild(
        h(
          'tr',
          null,
          h(
            'td',
            null,
            h(
              'div',
              { className: 'rd-ds-desc-path-cell' },
              h('span', { className: `rd-dict-badge ${typeBadgeCls}`, text: typeBadgeTxt }),
              h('code', { text: field.name }),
            ),
          ),
          h('td', null, labelInput),
          h('td', null, descInput),
          h('td', { className: 'rd-ds-desc-sample-cell', text: sample ?? '—', title: sample ?? '' }),
        ),
      );
    }

    if (visibleCount === 0) {
      tbody.appendChild(
        h(
          'tr',
          null,
          h('td', {
            attrs: { colspan: '4' },
            style: { textAlign: 'center', color: 'var(--rd-muted)', padding: '16px' },
            text: lbl('没有匹配的字段或分组', 'No matching fields or groups'),
          }),
        ),
      );
    }

    table.appendChild(tbody);
    tableWrap.appendChild(table);
    renderStats();
  };

  // JSON Import / Export mini panel
  const jsonTextArea = createTextArea({
    ariaLabel: lbl('JSON 字段说明配置', 'JSON Descriptions'),
    rows: 6,
    placeholder: '{ "root": "采购入库单", "receiptNo": "入库单号", "items": "商品明细", "items.productName": { "label": "商品名称", "description": "SKU 名称" } }',
  });
  const syncDraftToJson = () => {
    const simulatedSources: DataSource[] = allSources.map(ds => {
      const draft = drafts.get(ds.id)!;
      const groupDescriptions: Record<string, DataGroupMeta> = {};
      for (const [k, v] of Object.entries(draft.groups)) {
        if (v.label.trim() || v.description.trim()) {
          groupDescriptions[k] = {
            ...(v.label.trim() ? { label: v.label.trim() } : {}),
            ...(v.description.trim() ? { description: v.description.trim() } : {}),
          };
        }
      }
      const fields = (ds.fields ?? ds.schema ?? []).map(f => {
        const patch = draft.fields[f.name];
        return {
          ...f,
          label: patch?.label.trim() || undefined,
          description: patch?.description.trim() || undefined,
        };
      });
      return {
        ...ds,
        label: draft.label.trim() || undefined,
        description: draft.description.trim() || undefined,
        groupDescriptions: Object.keys(groupDescriptions).length > 0 ? groupDescriptions : undefined,
        fields,
      };
    });
    jsonTextArea.value = JSON.stringify(extractDataFieldDescriptions(simulatedSources), null, 2);
  };

  jsonPanel.appendChild(
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' } },
      h('span', { style: { fontSize: '12px', fontWeight: 500 }, text: lbl('批量 JSON 说明（可直接粘贴后端字段字典）', 'Batch JSON Descriptions') }),
      h(
        'div',
        { style: { display: 'flex', gap: '6px' } },
        createButton({
          label: lbl('导出当前配置', 'Export Current'),
          size: 'small',
          onClick: () => {
            syncDraftToJson();
            showToast(lbl('已生成当前字段说明 JSON', 'Exported current descriptions'), 'info');
          },
        }),
        createButton({
          label: lbl('应用到下方表格', 'Apply to Table'),
          size: 'small',
          variant: 'primary',
          testId: 'ds-desc-apply-json-btn',
          onClick: () => {
            try {
              const parsed = JSON.parse(jsonTextArea.value || '{}') as DataFieldDescriptions;
              if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('Invalid');
              }
              const ds = getActiveSource();
              const draft = getActiveDraft();
              const applyEntry = (raw: unknown): { label?: string; description?: string } | null => {
                if (typeof raw === 'string') return { label: raw.trim() };
                if (raw && typeof raw === 'object') {
                  const rec = raw as Record<string, unknown>;
                  return {
                    label: typeof rec.label === 'string' ? rec.label.trim() : undefined,
                    description: typeof rec.description === 'string' ? rec.description.trim() : undefined,
                  };
                }
                return null;
              };
              const srcEntry = applyEntry(parsed[ds.id]);
              if (srcEntry) {
                if (srcEntry.label !== undefined) draft.label = srcEntry.label;
                if (srcEntry.description !== undefined) draft.description = srcEntry.description;
              }
              for (const gp of Object.keys(draft.groups)) {
                const entry = applyEntry(parsed[`${ds.id}.${gp}`] ?? parsed[gp]);
                if (entry) {
                  if (entry.label !== undefined) draft.groups[gp].label = entry.label;
                  if (entry.description !== undefined) draft.groups[gp].description = entry.description;
                }
              }
              for (const fn of Object.keys(draft.fields)) {
                const entry = applyEntry(parsed[`${ds.id}.${fn}`] ?? parsed[fn]);
                if (entry) {
                  if (entry.label !== undefined) draft.fields[fn].label = entry.label;
                  if (entry.description !== undefined) draft.fields[fn].description = entry.description;
                }
              }
              renderHeader();
              renderTable();
              showToast(lbl('已将 JSON 说明填充到表格，点击「保存说明」生效', 'Applied JSON to table. Click Save to commit.'), 'success');
            } catch {
              showToast(lbl('JSON 格式无效，请检查语法', 'Invalid JSON format'), 'error');
            }
          },
        }),
      ),
    ),
  );
  jsonPanel.appendChild(jsonTextArea);

  const searchInput = createInput({
    placeholder: lbl('搜索字段路径、中文名或说明...', 'Search field path, label, or description...'),
    ariaLabel: lbl('搜索字段说明', 'Search field descriptions'),
    onInput: val => {
      searchQuery = val;
      renderTable();
    },
  });
  const unnamedCheckbox = h('input', {
    attrs: { type: 'checkbox' },
    on: {
      change: () => {
        onlyUnnamed = unnamedCheckbox.checked;
        renderTable();
      },
    },
  });
  const unnamedLabel = h(
    'label',
    { className: 'rd-ds-desc-toggle' },
    unnamedCheckbox,
    h('span', { text: lbl('仅看未命名', 'Unnamed only') }),
  );
  const toggleJsonBtn = createButton({
    label: lbl('JSON 批量导入/导出', 'JSON Import / Export'),
    size: 'small',
    testId: 'ds-desc-toggle-json-btn',
    onClick: () => {
      jsonImportOpen = !jsonImportOpen;
      jsonPanel.style.display = jsonImportOpen ? '' : 'none';
      if (jsonImportOpen) syncDraftToJson();
    },
  });

  filterBar.appendChild(searchInput);
  filterBar.appendChild(unnamedLabel);
  filterBar.appendChild(toggleJsonBtn);

  body.appendChild(headerArea);
  body.appendChild(filterBar);
  body.appendChild(jsonPanel);
  body.appendChild(tableWrap);
  body.appendChild(statsBar);

  renderHeader();
  renderTable();

  let modal: ModalController;
  modal = openModal({
    title: lbl('数据源与字段说明管理', 'Data Source & Field Descriptions'),
    width: 780,
    body,
    onClose: () => modal.close(),
    footer: [
      createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
      createButton({
        label: lbl('保存说明', 'Save Descriptions'),
        variant: 'primary',
        testId: 'ds-desc-save-btn',
        onClick: () => {
          const store = ctx.store.getState();
          for (const ds of allSources) {
            const draft = drafts.get(ds.id);
            if (!draft) continue;
            const groupDescriptions: Record<string, DataGroupMeta> = {};
            for (const [gp, meta] of Object.entries(draft.groups)) {
              if (meta.label.trim() || meta.description.trim()) {
                groupDescriptions[gp] = {
                  ...(meta.label.trim() ? { label: meta.label.trim() } : {}),
                  ...(meta.description.trim() ? { description: meta.description.trim() } : {}),
                };
              }
            }
            const fieldUpdates: Record<string, { label?: string; description?: string; type?: JsonFieldType }> = {};
            for (const [fn, meta] of Object.entries(draft.fields)) {
              fieldUpdates[fn] = {
                label: meta.label.trim(),
                description: meta.description.trim(),
                type: meta.type,
              };
            }
            store.batchUpdateDataSourceDescriptions(ds.id, {
              label: draft.label.trim(),
              description: draft.description.trim(),
              groupDescriptions,
              fields: fieldUpdates,
            });
          }
          showToast(lbl('数据源与字段中文说明已保存', 'Data source & field descriptions saved'), 'success');
          modal.close();
        },
      }),
    ],
  });
  return modal;
}
