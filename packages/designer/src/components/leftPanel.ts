import type { CalculatedColumn, ComponentType, DataRelation, ReportComponent, ReportParameter, ReportVariable, TableComponent } from '@report-designer/core';
import { hasChartRenderer, onChartRendererChange } from '@report-designer/viewer';
import type { DesignerMessageKey } from '../i18n';
import { getBandDisplayName, getComponentNamePrefix } from '../report-structure';
import { createDefaultComponent, createFieldExpressionComponent, createTextExpressionComponent } from '../component-factory';
import { COMPONENT_GROUPS, COMPONENT_TYPES } from '../component-palette-model';
import {
  buildFieldPathTree,
  formatDataFieldExpression,
  getDataSourceDisplayLabel,
  type FieldPathTreeNode,
} from '../data-source-fields';
import { createArrayPathOptions, getFieldsForPath } from '../data-source-paths';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from '../expression/expression-catalog';
import { expandExpressionSnippet, EXPRESSION_FUNCTION_CATEGORIES, FUNCTION_FOLDER_LABELS } from '../expression/function-catalog';
import { createExpressionFieldControl } from './expression/expressionFieldControl';
import {
  openDataFieldMetaDialog,
  openDataGroupMetaDialog,
  openDataSourceDescriptionsDialog,
} from './dialogs/dataSourceDescriptionsDialog';
import { openJsonDataSourceDialog } from './dialogs/jsonDataSourceDialog';
import { openPageSetupDialog } from './dialogs/pageSetupDialog';
import { buildEventEditorDataContext } from './events/event-editor-utils';
import { openEventEditorDialog } from './events/eventEditorDialog';
import { DisposableStore, h, type DesignerContext } from '../ui/dom';
import {
  createButton,
  createFormItem,
  createInput,
  createSelect,
  createSwitch,
  createTree,
  openConfirmModal,
  openFloatingMenu,
  openModal,
  showToast,
  type TreeNodeData,
} from '../ui/controls';
import { createIcon, type DesignerIconName } from '../ui/icons';

export type LeftPanelTabKey = 'palette' | 'data' | 'tree';

export interface LeftPanelOptions {
  activeTab?: LeftPanelTabKey;
  enableCharts?: boolean;
  expressionExtensions?: ExpressionCatalogExtensions;
  onActiveTabChange?: (key: LeftPanelTabKey) => void;
}

export interface LeftPanelInstance {
  readonly element: HTMLElement;
  setActiveTab: (tab: LeftPanelTabKey) => void;
  update: (options: Partial<LeftPanelOptions>) => void;
  destroy: () => void;
}

function paletteIcon(type: ComponentType): DesignerIconName {
  switch (type) {
    case 'text': return 'fontSize';
    case 'richtext': return 'fileText';
    case 'image': return 'picture';
    case 'table': return 'table';
    case 'crosstab': return 'crosstab';
    case 'chart': return 'barChart';
    case 'sparkline': return 'sparkline';
    case 'gauge': return 'gauge';
    case 'barcode': return 'barcode';
    case 'qrcode': return 'qrcode';
    case 'checkbox': return 'checkbox';
    case 'pagenumber': return 'fieldNumber';
    case 'datetime': return 'calendar';
    case 'line': return 'line';
    case 'shape': return 'border';
    case 'panel': return 'layout';
    case 'subreport': return 'profile';
    default: return 'block';
  }
}

function fieldGlyphClass(type?: string): string {
  const lower = type?.toLowerCase();
  if (lower === 'number' || lower === 'integer' || lower === 'decimal') return 'rd-dictionary-glyph-field-number';
  if (lower === 'date' || lower === 'datetime') return 'rd-dictionary-glyph-field-date';
  if (lower === 'boolean' || lower === 'bool') return 'rd-dictionary-glyph-field-boolean';
  return 'rd-dictionary-glyph-field-string';
}

function fieldTypeTag(type: string | undefined, isEn: boolean): { text: string; cls: string } {
  const lower = type?.toLowerCase();
  if (lower === 'number' || lower === 'integer' || lower === 'decimal') return { text: '123', cls: 'is-num' };
  if (lower === 'date' || lower === 'datetime') return { text: isEn ? 'Date' : '日期', cls: 'is-date' };
  if (lower === 'boolean' || lower === 'bool') return { text: isEn ? 'Bool' : '布尔', cls: 'is-bool' };
  return { text: 'Abc', cls: 'is-str' };
}

function lookupSampleValue(
  dataSources: Record<string, Record<string, unknown>[]>,
  dataSourceId: string,
  fieldPath: string,
): string | null {
  const leaf = fieldPath.split('.').at(-1) ?? fieldPath;
  const candidateRows: Record<string, unknown>[] = [];
  if (dataSources[dataSourceId]?.[0]) candidateRows.push(dataSources[dataSourceId][0]);
  if (fieldPath.includes('.')) {
    const parentPath = fieldPath.slice(0, fieldPath.lastIndexOf('.'));
    if (dataSources[parentPath]?.[0]) candidateRows.push(dataSources[parentPath][0]);
  }
  if (dataSources.root?.[0]) candidateRows.push(dataSources.root[0]);

  for (const row of candidateRows) {
    const direct = row[fieldPath] ?? row[leaf];
    if (direct !== undefined && direct !== null && typeof direct !== 'object') {
      const str = String(direct).trim();
      if (str.length > 0) return str.length > 18 ? `${str.slice(0, 17)}…` : str;
    }
  }
  return null;
}

function copyTextToClipboard(text: string): void {
  try {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
  } catch {
    // ignore clipboard restrictions
  }
}

export function createLeftPanel(ctx: DesignerContext, initialOptions: LeftPanelOptions = {}): LeftPanelInstance {
  const disposables = new DisposableStore();
  let options = { ...initialOptions };
  let activeTab: LeftPanelTabKey = initialOptions.activeTab ?? 'tree';
  let paletteQuery = '';
  let dictQuery = '';
  let treeQuery = '';
  const dictExpanded = new Set<string>(['dict:dataSources', 'dict:parameters', 'dict:variables', 'dict:relations', 'dict:calculatedColumns', 'dict:systemVariables']);
  const dictInitializedKeys = new Set<string>();
  const reportTreeExpanded = new Set<string>(['report-root']);
  const treeInitializedKeys = new Set<string>();
  let insertCounter = 0;

  const root = h('aside', {
    className: 'rd-left-panel',
    attrs: { 'data-testid': 'designer-left-panel' },
  });
  const titleEl = h('div', { className: 'rd-panel-title' });
  const bodyEl = h('div', { className: 'rd-left-panel-body' });

  const tabsRoot = h('div', { className: 'rd-ui-tabs', style: { padding: '0 6px 6px' } });
  const tabList = h('div', { className: 'rd-ui-tablist', attrs: { role: 'tablist' } });
  const tabPanelHost = h('div', { className: 'rd-ui-tab-panels' });
  tabsRoot.appendChild(tabList);
  tabsRoot.appendChild(tabPanelHost);

  bodyEl.appendChild(tabsRoot);
  root.appendChild(titleEl);
  root.appendChild(bodyEl);

  const nextInsertPosition = (band: { components: ReportComponent[]; height: number }, baseX = 10, baseY = 6) => {
    const step = (insertCounter % 6) * 4;
    insertCounter += 1;
    const x = baseX + step;
    const y = Math.min(Math.max(2, band.height - 8), baseY + (step % 12));
    return { x, y };
  };

  const addComponentToCurrentBand = (type: ComponentType) => {
    const state = ctx.store.getState();
    const page = state.template.pages.find(p => p.id === state.currentPageId);
    if (!page) return;
    const targetBand = page.bands.find(b => b.id === state.selectedBandId)
      ?? page.bands.find(b => b.type === 'data')
      ?? page.bands[0];
    if (!targetBand) return;
    const { x, y } = nextInsertPosition(targetBand, 10, 6);
    const comp = createDefaultComponent(type, x, y);
    state.addComponent(page.id, targetBand.id, comp);
    state.selectBand(null);
    state.selectComponents([comp.id]);
  };

  const insertExpressionSmart = (
    expr: string,
    fieldMeta?: { dataSourceId: string; fieldName: string; fieldType?: string; label?: string },
  ) => {
    const state = ctx.store.getState();
    const page = state.template.pages.find(p => p.id === state.currentPageId);
    if (!page) return;
    if (state.selectedTableCell) {
      const updates: Record<string, unknown> = { text: expr };
      if (fieldMeta?.fieldType === 'number') {
        updates.textAlign = 'right';
      }
      state.updateSelectedTableCell(updates as any);
      return;
    }
    if (state.selectedComponentIds.length === 1) {
      const targetId = state.selectedComponentIds[0];
      for (const band of page.bands) {
        const found = band.components.find(c => c.id === targetId);
        if (found) {
          if (found.type === 'text') {
            state.updateComponent(page.id, band.id, found.id, { text: expr });
            return;
          }
          if (found.type === 'image') {
            state.updateComponent(page.id, band.id, found.id, { src: expr });
            return;
          }
          if (found.type === 'barcode' || found.type === 'qrcode' || found.type === 'gauge') {
            state.updateComponent(page.id, band.id, found.id, { value: expr });
            return;
          }
          if (found.type === 'checkbox') {
            state.updateComponent(page.id, band.id, found.id, { checked: expr });
            return;
          }
          if (found.type === 'richtext') {
            state.updateComponent(page.id, band.id, found.id, { html: `${(found as any).html ?? ''}${expr}` });
            return;
          }
        }
      }
    }
    const targetBand = page.bands.find(b => b.id === state.selectedBandId)
      ?? page.bands.find(b => b.type === 'data')
      ?? page.bands[0];
    if (!targetBand) return;
    const { x, y } = nextInsertPosition(targetBand, 10, 6);
    const comp = fieldMeta
      ? createFieldExpressionComponent({
          dataSourceId: fieldMeta.dataSourceId,
          fieldName: fieldMeta.fieldName,
          fieldType: (fieldMeta.fieldType as any) ?? 'string',
          label: fieldMeta.label,
        }, x, y)
      : createTextExpressionComponent(expr, x, y);
    state.addComponent(page.id, targetBand.id, comp);
    state.selectBand(null);
    state.selectComponents([comp.id]);
  };

  const renderPalette = (): HTMLElement => {
    const t = ctx.t;
    const wrap = h('div', { className: 'rd-component-palette' });
    const search = createInput({
      className: 'rd-panel-search',
      value: paletteQuery,
      placeholder: t('leftPanel.searchComponents'),
      ariaLabel: t('leftPanel.searchComponents'),
      onInput: val => {
        paletteQuery = val;
        renderPaletteGroups();
      },
    });
    const hint = h('p', { className: 'rd-component-palette-hint', text: t('leftPanel.componentsHint') });
    const groupsHost = h('div', { className: 'rd-component-palette-groups' });

    const renderPaletteGroups = () => {
      groupsHost.textContent = '';
      const chartsEnabled = options.enableCharts ?? hasChartRenderer();
      const availableTypes = chartsEnabled
        ? COMPONENT_TYPES
        : COMPONENT_TYPES.filter(item => item.type !== 'chart');
      const q = paletteQuery.trim().toLowerCase();
      const filtered = q
        ? availableTypes.filter(item => t(item.labelKey as DesignerMessageKey).toLowerCase().includes(q) || item.type.includes(q))
        : availableTypes;

      for (const group of COMPONENT_GROUPS) {
        const items = filtered.filter(item => group.types.includes(item.type));
        if (items.length === 0) continue;
        const grid = h('div', { className: 'rd-component-toolbox-grid' });
        for (const item of items) {
          const label = t(item.labelKey as DesignerMessageKey);
          const btn = h(
            'button',
            {
              className: 'rd-component-toolbox-item',
              title: label,
              attrs: { type: 'button', draggable: 'true', 'data-testid': `palette-item-${item.type}` },
              on: {
                dragstart: (ev) => {
                  const dragEv = ev as DragEvent;
                  dragEv.dataTransfer?.setData('componentType', item.type);
                },
                click: () => addComponentToCurrentBand(item.type),
              },
            },
            createIcon(paletteIcon(item.type), 14),
            h('span', { className: 'rd-component-toolbox-label', text: label }),
          );
          grid.appendChild(btn);
        }
        groupsHost.appendChild(
          h(
            'section',
            { className: 'rd-component-palette-group' },
            h('h4', { className: 'rd-component-palette-group-title', text: t(group.labelKey as DesignerMessageKey) }),
            grid,
          ),
        );
      }
    };

    renderPaletteGroups();
    wrap.appendChild(search);
    wrap.appendChild(hint);
    wrap.appendChild(groupsHost);
    return wrap;
  };

  const renderDictionary = (): HTMLElement => {
    const t = ctx.t;
    const locale = ctx.getLocale();
    const isEn = locale === 'en-US';
    const lbl = (zh: string, en: string) => (isEn ? en : zh);
    const state = ctx.store.getState();
    const wrap = h('div', { className: 'rd-dictionary-panel' });

    const topRow = h('div', { style: { display: 'flex', gap: 4, alignItems: 'center' } });
    const search = createInput({
      value: dictQuery,
      placeholder: t('leftPanel.searchDictionary'),
      ariaLabel: t('leftPanel.searchDictionary'),
      onInput: val => {
        dictQuery = val;
        renderDictTree();
      },
    });
    const addDsBtn = createButton({
      icon: 'plus',
      ariaLabel: t('jsonDataSource.title'),
      title: t('jsonDataSource.title'),
      onClick: () => openJsonDataSourceDialog(ctx),
    });
    topRow.appendChild(search);
    topRow.appendChild(addDsBtn);

    const openParameterModal = (existing?: ReportParameter) => {
      let name = existing?.name ?? '';
      let paramLabel = existing?.label ?? '';
      let type: ReportParameter['type'] = existing?.type ?? 'string';
      let defaultValue = existing?.defaultValue == null ? '' : String(existing.defaultValue);
      let placeholder = existing?.placeholder ?? '';
      let required = Boolean(existing?.required);
      let requestFromUser = existing ? existing.requestFromUser !== false : true;
      const form = h('div', { className: 'rd-ui-form' });
      form.appendChild(createFormItem(lbl('参数名', 'Name'), createInput({ ariaLabel: lbl('参数名', 'Name'), value: name, placeholder: 'e.g. minAmount', onChange: v => { name = v.trim(); } })));
      form.appendChild(createFormItem(lbl('显示标签', 'Label'), createInput({ ariaLabel: lbl('显示标签', 'Label'), value: paramLabel, placeholder: 'e.g. 最低金额', onChange: v => { paramLabel = v.trim(); } })));
      form.appendChild(
        createFormItem(
          lbl('类型', 'Type'),
          createSelect<ReportParameter['type']>({
            ariaLabel: lbl('类型', 'Type'),
            value: type,
            searchable: false,
            options: [
              { value: 'string', label: 'string' },
              { value: 'number', label: 'number' },
              { value: 'boolean', label: 'boolean' },
              { value: 'date', label: 'date' },
            ],
            onChange: v => { if (v) type = v; },
          }),
        ),
      );
      form.appendChild(createFormItem(lbl('默认值', 'Default'), createInput({ ariaLabel: lbl('默认值', 'Default'), value: defaultValue, onChange: v => { defaultValue = v; } })));
      form.appendChild(createFormItem(lbl('占位提示', 'Placeholder'), createInput({ ariaLabel: lbl('占位提示', 'Placeholder'), value: placeholder, onChange: v => { placeholder = v.trim(); } })));
      form.appendChild(createFormItem(lbl('必填参数', 'Required'), createSwitch({ ariaLabel: lbl('必填参数', 'Required'), checked: required, onChange: v => { required = v; } })));
      form.appendChild(createFormItem(lbl('预览时询问用户', 'Request from User'), createSwitch({ ariaLabel: lbl('预览时询问用户', 'Request from User'), checked: requestFromUser, onChange: v => { requestFromUser = v; } })));
      const modal = openModal({
        title: existing ? lbl('编辑报表参数', 'Edit Report Parameter') : lbl('新增报表参数', 'New Report Parameter'),
        width: 420,
        body: form,
        onClose: () => modal.close(),
        footer: [
          createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
          createButton({
            label: lbl('保存', 'Save'),
            variant: 'primary',
            onClick: () => {
              if (!name) return;
              const parsedDefault = type === 'number' ? Number(defaultValue || 0) : type === 'boolean' ? defaultValue === 'true' : defaultValue;
              ctx.store.getState().upsertParameter({
                id: existing?.id ?? `param_${Date.now()}`,
                name,
                label: paramLabel || name,
                type,
                defaultValue: parsedDefault,
                placeholder: placeholder || undefined,
                required,
                requestFromUser,
              });
              modal.close();
            },
          }),
        ],
      });
    };

    const openVariableModal = (existing?: ReportVariable) => {
      let name = existing?.name ?? '';
      let type: NonNullable<ReportVariable['type']> = existing?.type ?? 'string';
      let expression = existing?.expression ?? (existing?.value != null ? String(existing.value) : '');
      let description = existing?.description ?? '';
      const form = h('div', { className: 'rd-ui-form' });
      form.appendChild(createFormItem(lbl('变量名', 'Name'), createInput({ ariaLabel: lbl('变量名', 'Name'), value: name, placeholder: 'e.g. taxRate', onChange: v => { name = v.trim(); } })));
      form.appendChild(createFormItem(
        lbl('类型', 'Type'),
        createSelect<NonNullable<ReportVariable['type']>>({
          ariaLabel: lbl('类型', 'Type'),
          value: type,
          searchable: false,
          options: [
            { value: 'string', label: 'string' },
            { value: 'number', label: 'number' },
            { value: 'boolean', label: 'boolean' },
            { value: 'date', label: 'date' },
          ],
          onChange: v => { if (v) type = v; },
        }),
      ));
      form.appendChild(createFormItem(
        lbl('表达式/值', 'Expression'),
        createExpressionFieldControl({
          ctx,
          ariaLabel: lbl('表达式/值', 'Expression'),
          value: expression,
          mode: 'auto',
          expressionExtensions: options.expressionExtensions,
          placeholder: 'e.g. 0.13 or {companyName}',
          onChange: v => { expression = v.trim(); },
        }),
      ));
      form.appendChild(createFormItem(lbl('说明', 'Description'), createInput({ ariaLabel: lbl('说明', 'Description'), value: description, onChange: v => { description = v.trim(); } })));
      const modal = openModal({
        title: existing ? lbl('编辑自定义变量', 'Edit Variable') : lbl('新增自定义变量', 'New Variable'),
        width: 440,
        body: form,
        onClose: () => modal.close(),
        footer: [
          createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
          createButton({
            label: lbl('保存', 'Save'),
            variant: 'primary',
            onClick: () => {
              if (!name) return;
              const isExpr = expression.includes('{') || /^[A-Z_][A-Z0-9_]*\s*\(/i.test(expression);
              const parsedStatic = type === 'number' && !Number.isNaN(Number(expression))
                ? Number(expression)
                : type === 'boolean'
                  ? expression === 'true'
                  : expression;
              const v: ReportVariable = {
                id: existing?.id ?? `var_${Date.now()}`,
                name,
                type,
                expression: isExpr ? expression : undefined,
                value: isExpr ? undefined : parsedStatic,
                description: description || undefined,
              };
              ctx.store.getState().upsertVariable(v);
              modal.close();
            },
          }),
        ],
      });
    };

    const openRelationModal = (existing?: DataRelation) => {
      const liveSt = ctx.store.getState();
      const sourceOptions = [
        ...createArrayPathOptions(liveSt.template.dataSources, liveSt.dataSources),
        ...liveSt.template.dataSources.map(ds => ({ value: ds.id, label: getDataSourceDisplayLabel(ds) })),
      ].filter((opt, idx, arr) => arr.findIndex(o => o.value === opt.value) === idx);
      let name = existing?.name ?? '';
      let parentDs = existing?.parentDataSourceId ?? sourceOptions[0]?.value ?? '';
      let parentField = existing?.parentField ?? 'id';
      let childDs = existing?.childDataSourceId ?? sourceOptions[1]?.value ?? sourceOptions[0]?.value ?? '';
      let childField = existing?.childField ?? 'parentId';

      const parentFieldHost = h('div');
      const childFieldHost = h('div');
      const renderFieldSelect = (host: HTMLElement, dsId: string, curVal: string, aria: string, onPick: (v: string) => void) => {
        host.textContent = '';
        const fields = getFieldsForPath(liveSt.template.dataSources, dsId || undefined);
        if (fields.length > 0) {
          const opts = fields.map(f => ({ value: f.name, label: f.label ? `${f.label} (${f.name})` : f.name }));
          if (curVal && !opts.some(o => o.value === curVal)) opts.unshift({ value: curVal, label: curVal });
          host.appendChild(createSelect({ ariaLabel: aria, value: curVal || undefined, options: opts, onChange: v => { if (v) onPick(v); } }));
        } else {
          host.appendChild(createInput({ ariaLabel: aria, value: curVal, onChange: v => onPick(v.trim()) }));
        }
      };

      const form = h('div', { className: 'rd-ui-form' });
      form.appendChild(createFormItem(lbl('关系名称', 'Relation Name'), createInput({ ariaLabel: lbl('关系名称', 'Relation Name'), value: name, placeholder: 'e.g. OrderItems', onChange: v => { name = v.trim(); } })));
      form.appendChild(createFormItem(
        lbl('主数据源', 'Parent DS'),
        sourceOptions.length > 0
          ? createSelect({
              ariaLabel: lbl('主数据源', 'Parent DS'),
              value: parentDs || undefined,
              options: sourceOptions,
              onChange: v => {
                parentDs = v ?? '';
                renderFieldSelect(parentFieldHost, parentDs, parentField, lbl('主键字段', 'Parent Field'), f => { parentField = f; });
              },
            })
          : createInput({ ariaLabel: lbl('主数据源', 'Parent DS'), value: parentDs, onChange: v => { parentDs = v.trim(); } }),
      ));
      form.appendChild(createFormItem(lbl('主键字段', 'Parent Field'), parentFieldHost));
      form.appendChild(createFormItem(
        lbl('从数据源', 'Child DS'),
        sourceOptions.length > 0
          ? createSelect({
              ariaLabel: lbl('从数据源', 'Child DS'),
              value: childDs || undefined,
              options: sourceOptions,
              onChange: v => {
                childDs = v ?? '';
                renderFieldSelect(childFieldHost, childDs, childField, lbl('外键字段', 'Child Field'), f => { childField = f; });
              },
            })
          : createInput({ ariaLabel: lbl('从数据源', 'Child DS'), value: childDs, onChange: v => { childDs = v.trim(); } }),
      ));
      form.appendChild(createFormItem(lbl('外键字段', 'Child Field'), childFieldHost));

      renderFieldSelect(parentFieldHost, parentDs, parentField, lbl('主键字段', 'Parent Field'), f => { parentField = f; });
      renderFieldSelect(childFieldHost, childDs, childField, lbl('外键字段', 'Child Field'), f => { childField = f; });

      const modal = openModal({
        title: existing ? lbl('编辑主从关系', 'Edit Relation') : lbl('新增主从关系', 'New Master-Detail Relation'),
        width: 440,
        body: form,
        onClose: () => modal.close(),
        footer: [
          createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
          createButton({
            label: lbl('保存', 'Save'),
            variant: 'primary',
            onClick: () => {
              if (!parentDs || !childDs || !parentField || !childField) return;
              const rel: DataRelation = {
                id: existing?.id ?? `rel_${Date.now()}`,
                name: name || `${parentDs}_${childDs}`,
                parentDataSourceId: parentDs,
                parentField,
                childDataSourceId: childDs,
                childField,
              };
              ctx.store.getState().upsertRelation(rel);
              modal.close();
            },
          }),
        ],
      });
    };

    const openCalcColModal = (existingDsId?: string, existing?: CalculatedColumn) => {
      const liveSt = ctx.store.getState();
      const arrayOpts = createArrayPathOptions(liveSt.template.dataSources, liveSt.dataSources);
      const targetOptions = [
        ...arrayOpts,
        ...liveSt.template.dataSources
          .filter(ds => !arrayOpts.some(a => a.value === ds.id))
          .map(ds => ({ value: ds.id, label: getDataSourceDisplayLabel(ds) })),
      ];
      const ownerDsId = existingDsId ?? liveSt.template.dataSources[0]?.id ?? 'root';
      let targetPath = existing?.dataSourceId ?? arrayOpts[0]?.value ?? ownerDsId;
      let name = existing?.name ?? '';
      let colLabel = existing?.label ?? '';
      let type: NonNullable<CalculatedColumn['type']> = existing?.type ?? 'number';
      let expression = existing?.expression ?? '';
      const form = h('div', { className: 'rd-ui-form' });
      form.appendChild(createFormItem(
        lbl('作用数据源 / 列表', 'Target Source / List'),
        targetOptions.length > 0
          ? createSelect({
              ariaLabel: lbl('作用数据源 / 列表', 'Target Source / List'),
              value: targetPath || undefined,
              options: targetOptions,
              onChange: v => { if (v) targetPath = v; },
            })
          : createInput({ ariaLabel: lbl('数据源 ID', 'Data Source'), value: targetPath, onChange: v => { targetPath = v.trim(); } }),
      ));
      form.appendChild(createFormItem(lbl('计算列名', 'Column Name'), createInput({ ariaLabel: lbl('计算列名', 'Column Name'), value: name, placeholder: 'e.g. lineTotal', onChange: v => { name = v.trim(); } })));
      form.appendChild(createFormItem(lbl('显示标签', 'Label'), createInput({ ariaLabel: lbl('显示标签', 'Label'), value: colLabel, placeholder: 'e.g. 行小计', onChange: v => { colLabel = v.trim(); } })));
      form.appendChild(createFormItem(
        lbl('值类型', 'Type'),
        createSelect<NonNullable<CalculatedColumn['type']>>({
          ariaLabel: lbl('值类型', 'Type'),
          value: type,
          searchable: false,
          options: [
            { value: 'number', label: 'number' },
            { value: 'string', label: 'string' },
            { value: 'boolean', label: 'boolean' },
            { value: 'date', label: 'date' },
          ],
          onChange: v => { if (v) type = v; },
        }),
      ));
      form.appendChild(createFormItem(
        lbl('计算表达式', 'Expression'),
        createExpressionFieldControl({
          ctx,
          ariaLabel: lbl('计算表达式', 'Expression'),
          value: expression,
          mode: 'expression',
          preferredDataSourceId: targetPath,
          expressionExtensions: options.expressionExtensions,
          placeholder: 'e.g. {qty} * {price}',
          onChange: v => { expression = v.trim(); },
        }),
      ));
      const modal = openModal({
        title: existing ? lbl('编辑计算列', 'Edit Calculated Column') : lbl('新增计算列', 'New Calculated Column'),
        width: 460,
        body: form,
        onClose: () => modal.close(),
        footer: [
          createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
          createButton({
            label: lbl('保存', 'Save'),
            variant: 'primary',
            onClick: () => {
              if (!name || !expression) return;
              const col: CalculatedColumn = {
                id: existing?.id ?? `calc_${Date.now()}`,
                name,
                label: colLabel || undefined,
                expression,
                type,
                dataSourceId: targetPath || undefined,
              };
              const storeDsId = liveSt.template.dataSources.some(d => d.id === targetPath) ? targetPath : ownerDsId;
              ctx.store.getState().upsertCalculatedColumn(storeDsId, col);
              modal.close();
            },
          }),
        ],
      });
    };

    const actionRow = h(
      'div',
      { className: 'rd-dict-actions', attrs: { 'data-testid': 'dictionary-crud-actions' } },
      createButton({ label: lbl('字段说明', 'Labels'), title: lbl('管理数据源、分组和字段的中文名称与说明', 'Manage data source & field labels/descriptions'), style: { height: 21, padding: '0 6px', fontSize: 11 }, testId: 'dict-manage-descriptions', onClick: () => openDataSourceDescriptionsDialog(ctx) }),
      createButton({ label: lbl('+参数', '+Param'), style: { height: 21, padding: '0 6px', fontSize: 11 }, testId: 'dict-add-param', onClick: () => openParameterModal() }),
      createButton({ label: lbl('+变量', '+Var'), style: { height: 21, padding: '0 6px', fontSize: 11 }, testId: 'dict-add-var', onClick: () => openVariableModal() }),
      createButton({ label: lbl('+关系', '+Rel'), style: { height: 21, padding: '0 6px', fontSize: 11 }, testId: 'dict-add-rel', onClick: () => openRelationModal() }),
      createButton({ label: lbl('+计算列', '+Calc'), style: { height: 21, padding: '0 6px', fontSize: 11 }, testId: 'dict-add-calc', onClick: () => openCalcColModal() }),
    );

    const hintBar = h('div', {
      className: 'rd-dict-hint',
      text: lbl('拖拽或双击字段即可绑定到画布/表格单元格', 'Drag or double-click any field to insert'),
    });

    const treeContainer = h('div', { className: 'rd-dictionary-tree' });

    const buildFieldTreeNodes = (dataSourceId: string, nodes: FieldPathTreeNode[]): TreeNodeData[] => nodes.map(node => {
      if (!node.field) {
        const isArraySource = Array.isArray(state.dataSources[node.path]) && state.dataSources[node.path].length > 0;
        const childCount = node.children?.length ?? 0;
        const rowCount = isArraySource ? state.dataSources[node.path].length : 0;
        const bindArrayToCurrentDataBand = () => {
          const st = ctx.store.getState();
          const page = st.template.pages.find(p => p.id === st.currentPageId);
          if (!page) return;
          const targetBand = page.bands.find(b => b.id === st.selectedBandId && (b.type === 'data' || b.type === 'hierarchicalData'))
            ?? page.bands.find(b => b.type === 'data' || b.type === 'hierarchicalData');
          if (!targetBand) return;
          st.updateBand(page.id, targetBand.id, {
            dataSource: node.path,
            dataBand: { ...(targetBand.dataBand ?? {}), dataSourceId: node.path },
          });
          showToast(lbl(`已将「${node.path}」绑定至数据带`, `Bound "${node.path}" to DataBand`), 'success');
        };
        const generateDetailTableForArray = () => {
          const st = ctx.store.getState();
          const page = st.template.pages.find(p => p.id === st.currentPageId);
          if (!page) return;
          const targetBand = page.bands.find(b => b.id === st.selectedBandId && (b.type === 'data' || b.type === 'hierarchicalData'))
            ?? page.bands.find(b => b.type === 'data' || b.type === 'hierarchicalData')
            ?? page.bands[0];
          if (!targetBand) return;
          const fields = getFieldsForPath(st.template.dataSources, node.path).slice(0, 6);
          if (fields.length === 0) return;
          const printableW = Math.max(60, page.width - (page.margins?.left ?? 0) - (page.margins?.right ?? 0));
          const colW = Math.round((printableW / fields.length) * 10) / 10;
          if (targetBand.type === 'data' || targetBand.type === 'hierarchicalData') {
            st.updateBand(page.id, targetBand.id, {
              dataSource: node.path,
              dataBand: { ...(targetBand.dataBand ?? {}), dataSourceId: node.path },
            });
          }
          const tableComp: TableComponent = {
            ...(createDefaultComponent('table', 0, 0) as TableComponent),
            width: printableW,
            height: 8,
            rowCount: 1,
            columnCount: fields.length,
            showBorder: true,
            rows: [{
              id: `row_${Date.now()}`,
              height: 8,
              cells: fields.map((f, ci) => ({
                id: `cell_${Date.now()}_${ci}`,
                text: formatDataFieldExpression(node.path, f.name),
                width: colW,
                textAlign: f.type === 'number' ? 'right' : 'left',
              })),
            }],
          };
          st.addComponent(page.id, targetBand.id, tableComp);
          st.selectComponents([tableComp.id]);
          showToast(lbl(`已为「${node.path}」生成 ${fields.length} 列明细表`, `Generated ${fields.length}-col detail table for "${node.path}"`), 'success');
        };
        const groupDisplayTitle = node.hasCustomLabel ? `${node.label} (${node.path})` : node.path;
        const groupTooltipParts = [
          `${isArraySource ? lbl('明细列表', 'Array') : lbl('对象分组', 'Group')}: ${groupDisplayTitle}`,
          ...(node.description ? [`${lbl('说明', 'Description')}: ${node.description}`] : []),
          isArraySource
            ? lbl(`包含 ${rowCount} 条记录、${childCount} 个字段 — 可拖拽到数据带或右键生成明细表`, `${rowCount} rows, ${childCount} fields — drag onto DataBand or right-click`)
            : lbl(`包含 ${childCount} 个字段`, `${childCount} fields`),
        ];
        return {
          key: `ds:${dataSourceId}:${node.path}`,
          label: `${node.label} ${node.path} ${node.description ?? ''}`,
          draggable: isArraySource,
          onDragStart: isArraySource
            ? (ev: DragEvent) => ev.dataTransfer?.setData('arrayPath', node.path)
            : undefined,
          onContextMenu: (ev: MouseEvent) => {
            ev.preventDefault();
            openFloatingMenu({
              x: ev.clientX,
              y: ev.clientY,
              items: [
                ...(isArraySource
                  ? [
                      { key: 'bindBand', label: lbl(`绑定到数据带 (${groupDisplayTitle})`, `Bind to DataBand (${groupDisplayTitle})`), icon: 'database' as const, onClick: bindArrayToCurrentDataBand },
                      { key: 'genTable', label: lbl('一键生成明细表格', 'Insert Detail Table'), icon: 'table' as const, onClick: generateDetailTableForArray },
                      { type: 'divider' as const, key: 'd-grp' },
                    ]
                  : []),
                {
                  key: 'editGroupMeta',
                  label: lbl('编辑中文名与说明...', 'Edit Label & Description...'),
                  icon: 'edit' as const,
                  onClick: () => openDataGroupMetaDialog(ctx, { dataSourceId, groupPath: node.path, isArray: isArraySource }),
                },
              ],
            });
          },
          content: h(
            'span',
            {
              className: 'rd-dictionary-node rd-dictionary-node-group',
              title: groupTooltipParts.join('\n'),
            },
            h('span', { className: `rd-dictionary-glyph ${isArraySource ? 'rd-dictionary-glyph-datasource' : 'rd-dictionary-glyph-folder'}`, attrs: { 'aria-hidden': 'true' } }),
            h('span', { className: 'rd-dict-folder-name', text: node.label }),
            node.hasCustomLabel ? h('span', { className: 'rd-dict-field-code', text: node.rawName }) : null,
            isArraySource
              ? h('span', { className: 'rd-dict-badge is-arr', text: lbl(`列表·${rowCount}行`, `List·${rowCount}`) })
              : h('span', { className: 'rd-dict-badge', text: String(childCount) }),
            h('button', {
              className: 'rd-dict-edit-btn',
              text: '✎',
              title: lbl('编辑分组中文名与说明', 'Edit label & description'),
              attrs: { type: 'button', 'aria-label': lbl(`编辑 ${node.path} 说明`, `Edit ${node.path} description`) },
              on: {
                click: ev => {
                  ev.stopPropagation();
                  openDataGroupMetaDialog(ctx, { dataSourceId, groupPath: node.path, isArray: isArraySource });
                },
                dblclick: ev => ev.stopPropagation(),
              },
            }),
          ),
          children: buildFieldTreeNodes(dataSourceId, node.children ?? []),
        };
      }
      const expr = formatDataFieldExpression(dataSourceId, node.path);
      const leafName = node.rawName;
      const hasCustomLabel = node.hasCustomLabel;
      const primaryText = node.label;
      const sample = lookupSampleValue(state.dataSources, dataSourceId, node.path);
      const typeInfo = fieldTypeTag(node.field.type, isEn);
      const tooltipParts = [
        ...(hasCustomLabel ? [`${lbl('中文名', 'Label')}: ${primaryText}`] : []),
        `${lbl('字段', 'Field')}: ${node.path}`,
        `${lbl('类型', 'Type')}: ${node.field.type ?? 'string'}`,
        ...(node.description ? [`${lbl('说明', 'Description')}: ${node.description}`] : []),
        ...(sample ? [`${lbl('示例值', 'Sample')}: ${sample}`] : []),
        `${lbl('插入表达式', 'Expr')}: ${expr}`,
      ];
      return {
        key: `ds:${dataSourceId}:${node.path}`,
        label: `${primaryText} ${node.path} ${node.description ?? ''} ${sample ?? ''}`,
        draggable: true,
        onDragStart: ev => {
          ev.dataTransfer?.setData('fieldBinding', JSON.stringify({
            dataSourceId,
            fieldName: node.path,
            fieldType: node.field?.type ?? 'string',
            label: primaryText,
          }));
        },
        onDoubleClick: () => {
          insertExpressionSmart(expr, {
            dataSourceId,
            fieldName: node.path,
            fieldType: node.field?.type ?? 'string',
            label: primaryText,
          });
        },
        onContextMenu: ev => {
          ev.preventDefault();
          openFloatingMenu({
            x: ev.clientX,
            y: ev.clientY,
            items: [
              {
                key: 'insert',
                label: lbl('插入到当前选中/带区', 'Insert into Canvas / Cell'),
                icon: 'plus',
                onClick: () => insertExpressionSmart(expr, {
                  dataSourceId,
                  fieldName: node.path,
                  fieldType: node.field?.type ?? 'string',
                  label: primaryText,
                }),
              },
              {
                key: 'copyExpr',
                label: lbl(`复制表达式 ${expr}`, `Copy ${expr}`),
                icon: 'copy',
                onClick: () => {
                  copyTextToClipboard(expr);
                  showToast(lbl(`已复制 ${expr}`, `Copied ${expr}`), 'success');
                },
              },
              { type: 'divider', key: 'd-fld' },
              {
                key: 'editFieldMeta',
                label: lbl('编辑中文名与说明...', 'Edit Label & Description...'),
                icon: 'edit',
                onClick: () => openDataFieldMetaDialog(ctx, { dataSourceId, fieldName: node.path }),
              },
            ],
          });
        },
        content: h(
          'span',
          { className: 'rd-dictionary-node rd-dictionary-node-field', title: tooltipParts.join('\n') },
          h('span', { className: `rd-dictionary-glyph ${fieldGlyphClass(node.field.type)}`, attrs: { 'aria-hidden': 'true' } }),
          h('span', { className: 'rd-dict-field-name', text: primaryText }),
          hasCustomLabel ? h('span', { className: 'rd-dict-field-code', text: leafName }) : null,
          sample ? h('span', { className: 'rd-dict-field-sample', text: sample }) : null,
          h('span', { className: `rd-dict-badge ${typeInfo.cls}`, text: typeInfo.text }),
          h('button', {
            className: 'rd-dict-edit-btn',
            text: '✎',
            title: lbl('编辑字段中文名与说明', 'Edit field label & description'),
            attrs: { type: 'button', 'aria-label': lbl(`编辑 ${node.path} 说明`, `Edit ${node.path} description`) },
            on: {
              click: ev => {
                ev.stopPropagation();
                openDataFieldMetaDialog(ctx, { dataSourceId, fieldName: node.path });
              },
              dblclick: ev => ev.stopPropagation(),
            },
          }),
        ),
      };
    });

    const filterTree = (nodes: TreeNodeData[], query: string): TreeNodeData[] => {
      if (!query) return nodes;
      return nodes
        .map(node => {
          const children = node.children ? filterTree(node.children, query) : [];
          if (node.label.toLowerCase().includes(query) || children.length > 0) {
            return { ...node, children };
          }
          return null;
        })
        .filter(Boolean) as TreeNodeData[];
    };

    const expandAllKeys = (nodes: TreeNodeData[]) => {
      for (const n of nodes) {
        if (n.children && n.children.length > 0) {
          dictExpanded.add(n.key);
          expandAllKeys(n.children);
        }
      }
    };

    const renderDictTree = () => {
      treeContainer.textContent = '';
      const catalog = resolveExpressionCatalog(options.expressionExtensions);
      const dataSources = state.template.dataSources;

      const dsNodes: TreeNodeData[] = dataSources.map(ds => {
        const dsKey = `ds:${ds.id}`;
        if (!dictInitializedKeys.has(dsKey)) {
          dictInitializedKeys.add(dsKey);
          dictExpanded.add(dsKey);
        }
        const dsDisplayName = getDataSourceDisplayLabel(ds, lbl('主数据 (JSON)', 'Report Data (JSON)'));
        const hasCustomDsLabel = Boolean(ds.label && ds.label.trim() && ds.label.trim() !== ds.id);
        const dsTooltip = [
          `${lbl('数据源', 'Data Source')}: ${dsDisplayName} (${ds.id})`,
          ...(ds.description ? [`${lbl('说明', 'Description')}: ${ds.description}`] : []),
        ].join('\n');
        const fieldNodes = buildFieldTreeNodes(ds.id, buildFieldPathTree(ds));
        return {
          key: `ds:${ds.id}`,
          label: `${dsDisplayName} ${ds.id} ${ds.description ?? ''}`,
          onContextMenu: (ev: MouseEvent) => {
            ev.preventDefault();
            openFloatingMenu({
              x: ev.clientX,
              y: ev.clientY,
              items: [
                {
                  key: 'manageDesc',
                  label: lbl('管理数据源与字段说明...', 'Manage Labels & Descriptions...'),
                  icon: 'edit',
                  onClick: () => openDataSourceDescriptionsDialog(ctx, ds.id),
                },
                {
                  key: 'editJson',
                  label: lbl('编辑 JSON 数据源...', 'Edit JSON Data Source...'),
                  icon: 'database',
                  onClick: () => openJsonDataSourceDialog(ctx),
                },
              ],
            });
          },
          content: h(
            'span',
            { className: 'rd-dictionary-node rd-dictionary-node-source', title: dsTooltip },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-datasource', attrs: { 'aria-hidden': 'true' } }),
            h('span', { className: 'rd-dict-folder-name', text: dsDisplayName }),
            hasCustomDsLabel ? h('span', { className: 'rd-dict-field-code', text: ds.id }) : null,
            h('span', { className: 'rd-dict-badge', text: String(fieldNodes.length) }),
            h('button', {
              className: 'rd-dict-edit-btn',
              text: '✎',
              title: lbl('管理数据源与字段中文说明', 'Manage data source & field descriptions'),
              attrs: { type: 'button', 'aria-label': lbl('管理字段说明', 'Manage field descriptions') },
              on: {
                click: ev => {
                  ev.stopPropagation();
                  openDataSourceDescriptionsDialog(ctx, ds.id);
                },
                dblclick: ev => ev.stopPropagation(),
              },
            }),
          ),
          children: fieldNodes,
        };
      });

      const sysNodes: TreeNodeData[] = catalog.variables.map(v => {
        const cleanName = v.name.replace(/^\{|\}$/g, '');
        const insertText = v.insertText ?? `{${cleanName}}`;
        const descFull = v.description?.[ctx.getLocale()] ?? '';
        const shortDesc = descFull.split(/[。.]/)[0]?.trim() ?? '';
        return {
          key: `sys:${cleanName}`,
          label: `${cleanName} ${shortDesc} ${insertText}`,
          draggable: true,
          onDragStart: ev => ev.dataTransfer?.setData('expressionBinding', insertText),
          onDoubleClick: () => insertExpressionSmart(insertText),
          onContextMenu: ev => {
            ev.preventDefault();
            openFloatingMenu({
              x: ev.clientX,
              y: ev.clientY,
              items: [
                { key: 'ins', label: lbl('插入到画布/单元格', 'Insert'), icon: 'plus', onClick: () => insertExpressionSmart(insertText) },
                { key: 'cp', label: lbl(`复制 ${insertText}`, `Copy ${insertText}`), icon: 'copy', onClick: () => { copyTextToClipboard(insertText); showToast(lbl(`已复制 ${insertText}`, `Copied ${insertText}`), 'success'); } },
              ],
            });
          },
          content: h(
            'span',
            { className: 'rd-dictionary-node rd-dictionary-node-field', title: `${cleanName}${descFull ? ` — ${descFull}` : ''}\n${lbl('插入表达式', 'Expr')}: ${insertText}` },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-system', attrs: { 'aria-hidden': 'true' } }),
            h('span', { className: 'rd-dict-field-name', text: cleanName }),
            shortDesc ? h('span', { className: 'rd-dict-field-sample', text: shortDesc }) : null,
          ),
        };
      });

      const fnNodes: TreeNodeData[] = EXPRESSION_FUNCTION_CATEGORIES.map(category => {
        const folderLabel = t((FUNCTION_FOLDER_LABELS[category.key] ?? category.labelKey) as DesignerMessageKey);
        return {
          key: `fn-cat:${category.key}`,
          label: folderLabel,
          content: h(
            'span',
            { className: 'rd-dictionary-node' },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-folder', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: folderLabel }),
          ),
          children: catalog.functions
            .filter(fn => fn.category === category.key)
            .map(fn => {
              const cleanInsert = expandExpressionSnippet(fn.insertText).text;
              return {
                key: `fn:${fn.name}`,
                label: fn.name,
                draggable: true,
                onDragStart: (ev: DragEvent) => ev.dataTransfer?.setData('expressionBinding', cleanInsert),
                onDoubleClick: () => insertExpressionSmart(cleanInsert),
                onContextMenu: (ev: MouseEvent) => {
                  ev.preventDefault();
                  openFloatingMenu({
                    x: ev.clientX,
                    y: ev.clientY,
                    items: [
                      { key: 'ins', label: lbl(`插入 ${cleanInsert}`, `Insert ${cleanInsert}`), icon: 'plus', onClick: () => insertExpressionSmart(cleanInsert) },
                      { key: 'cp', label: lbl('复制表达式', 'Copy Expression'), icon: 'copy', onClick: () => { copyTextToClipboard(cleanInsert); showToast(lbl(`已复制 ${cleanInsert}`, `Copied ${cleanInsert}`), 'success'); } },
                    ],
                  });
                },
                content: h(
                  'span',
                  { className: 'rd-dictionary-node rd-dictionary-node-field', title: `${fn.signature}\n${fn.description[locale]}` },
                  h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-function', attrs: { 'aria-hidden': 'true' } }),
                  h('span', { className: 'rd-dict-field-name', text: fn.name }),
                ),
              };
            }),
        };
      }).filter(c => (c.children?.length ?? 0) > 0);

      const confirmDelete = (itemName: string, onConfirmed: () => void) => {
        openConfirmModal({
          title: lbl('确认删除', 'Confirm Delete'),
          content: lbl(`确定要删除「${itemName}」吗？`, `Delete "${itemName}"?`),
          okText: lbl('删除', 'Delete'),
          cancelText: lbl('取消', 'Cancel'),
          danger: true,
          onOk: onConfirmed,
        });
      };

      const makeEditableNode = (
        text: string,
        subText: string | undefined,
        titleText: string,
        onEdit: () => void,
        onRemove: () => void,
        glyphClass: string,
      ) => h(
        'span',
        { className: 'rd-dictionary-node rd-dictionary-node-field', title: titleText },
        h('span', { className: `rd-dictionary-glyph ${glyphClass}`, attrs: { 'aria-hidden': 'true' } }),
        h('span', { className: 'rd-dict-field-name', text }),
        subText ? h('span', { className: 'rd-dict-field-sample', text: subText }) : null,
        h('button', {
          className: 'rd-dict-del-btn',
          text: '✎',
          title: lbl('编辑', 'Edit'),
          attrs: { type: 'button' },
          on: {
            click: ev => {
              ev.stopPropagation();
              onEdit();
            },
          },
        }),
        h('button', {
          className: 'rd-dict-del-btn',
          text: '×',
          title: lbl('删除', 'Delete'),
          attrs: { type: 'button' },
          on: {
            click: ev => {
              ev.stopPropagation();
              confirmDelete(text, onRemove);
            },
          },
        }),
      );

      const paramNodes: TreeNodeData[] = (state.template.parameters ?? []).map(p => ({
        key: `param:${p.id}`,
        label: `${p.label || p.name} ${p.name}`,
        draggable: true,
        onDragStart: ev => ev.dataTransfer?.setData('expressionBinding', `{Parameters.${p.name}}`),
        onDoubleClick: () => insertExpressionSmart(`{Parameters.${p.name}}`),
        onContextMenu: ev => {
          ev.preventDefault();
          openFloatingMenu({
            x: ev.clientX,
            y: ev.clientY,
            items: [
              { key: 'ins', label: lbl('插入参数到画布', 'Insert Parameter'), icon: 'plus', onClick: () => insertExpressionSmart(`{Parameters.${p.name}}`) },
              { key: 'edit', label: lbl('编辑参数...', 'Edit Parameter...'), icon: 'edit', onClick: () => openParameterModal(p) },
              { key: 'cp', label: lbl(`复制 {Parameters.${p.name}}`, `Copy {Parameters.${p.name}}`), icon: 'copy', onClick: () => { copyTextToClipboard(`{Parameters.${p.name}}`); showToast(lbl(`已复制 {Parameters.${p.name}}`, `Copied {Parameters.${p.name}}`), 'success'); } },
              { type: 'divider', key: 'd1' },
              { key: 'del', label: lbl('删除参数', 'Delete'), icon: 'delete', danger: true, onClick: () => confirmDelete(p.name, () => ctx.store.getState().deleteParameter(p.id)) },
            ],
          });
        },
        content: makeEditableNode(
          `${p.label || p.name}${p.requestFromUser ? ' ⚑' : ''}`,
          p.name !== (p.label || p.name) ? p.name : String(p.defaultValue ?? ''),
          `{Parameters.${p.name}} (${p.type})`,
          () => openParameterModal(p),
          () => ctx.store.getState().deleteParameter(p.id),
          'rd-dictionary-glyph-system',
        ),
      }));

      const varNodes: TreeNodeData[] = (state.template.variables ?? []).map(v => ({
        key: `var:${v.id}`,
        label: v.name,
        draggable: true,
        onDragStart: ev => ev.dataTransfer?.setData('expressionBinding', `{${v.name}}`),
        onDoubleClick: () => insertExpressionSmart(`{${v.name}}`),
        onContextMenu: ev => {
          ev.preventDefault();
          openFloatingMenu({
            x: ev.clientX,
            y: ev.clientY,
            items: [
              { key: 'ins', label: lbl('插入变量到画布', 'Insert Variable'), icon: 'plus', onClick: () => insertExpressionSmart(`{${v.name}}`) },
              { key: 'edit', label: lbl('编辑变量...', 'Edit Variable...'), icon: 'edit', onClick: () => openVariableModal(v) },
              { key: 'del', label: lbl('删除变量', 'Delete'), icon: 'delete', danger: true, onClick: () => confirmDelete(v.name, () => ctx.store.getState().deleteVariable(v.id)) },
            ],
          });
        },
        content: makeEditableNode(
          v.name,
          String(v.expression ?? v.value ?? ''),
          `{${v.name}} = ${v.expression ?? v.value ?? ''}`,
          () => openVariableModal(v),
          () => ctx.store.getState().deleteVariable(v.id),
          'rd-dictionary-glyph-system',
        ),
      }));

      const relNodes: TreeNodeData[] = (state.template.relations ?? []).map(r => ({
        key: `rel:${r.id}`,
        label: r.name,
        onDoubleClick: () => openRelationModal(r),
        onContextMenu: ev => {
          ev.preventDefault();
          openFloatingMenu({
            x: ev.clientX,
            y: ev.clientY,
            items: [
              { key: 'edit', label: lbl('编辑关系...', 'Edit Relation...'), icon: 'edit', onClick: () => openRelationModal(r) },
              { key: 'del', label: lbl('删除关系', 'Delete'), icon: 'delete', danger: true, onClick: () => confirmDelete(r.name, () => ctx.store.getState().deleteRelation(r.id)) },
            ],
          });
        },
        content: makeEditableNode(
          r.name,
          `${r.parentField}→${r.childField}`,
          `${r.parentDataSourceId}.${r.parentField} → ${r.childDataSourceId}.${r.childField}`,
          () => openRelationModal(r),
          () => ctx.store.getState().deleteRelation(r.id),
          'rd-dictionary-glyph-datasource',
        ),
      }));

      const calcNodes: TreeNodeData[] = dataSources.flatMap(ds =>
        (ds.calculatedColumns ?? []).map(c => {
          const exprTarget = c.dataSourceId && !c.name.startsWith(`${c.dataSourceId}.`)
            ? `{${c.dataSourceId}.${c.name}}`
            : `{${c.name}}`;
          return {
            key: `calc:${ds.id}:${c.id}`,
            label: `${c.label || c.name} ${c.name} ${ds.id}`,
            draggable: true,
            onDragStart: (ev: DragEvent) => ev.dataTransfer?.setData('expressionBinding', exprTarget),
            onDoubleClick: () => insertExpressionSmart(exprTarget),
            onContextMenu: (ev: MouseEvent) => {
              ev.preventDefault();
              openFloatingMenu({
                x: ev.clientX,
                y: ev.clientY,
                items: [
                  { key: 'ins', label: lbl(`插入 ${exprTarget}`, `Insert ${exprTarget}`), icon: 'plus', onClick: () => insertExpressionSmart(exprTarget) },
                  { key: 'edit', label: lbl('编辑计算列...', 'Edit Calculated Column...'), icon: 'edit', onClick: () => openCalcColModal(ds.id, c) },
                  { key: 'cp', label: lbl(`复制 ${exprTarget}`, `Copy ${exprTarget}`), icon: 'copy', onClick: () => { copyTextToClipboard(exprTarget); showToast(lbl(`已复制 ${exprTarget}`, `Copied ${exprTarget}`), 'success'); } },
                  { type: 'divider', key: 'd1' },
                  { key: 'del', label: lbl('删除计算列', 'Delete'), icon: 'delete', danger: true, onClick: () => confirmDelete(c.name, () => ctx.store.getState().deleteCalculatedColumn(ds.id, c.id)) },
                ],
              });
            },
            content: makeEditableNode(
              c.label || c.name,
              c.expression,
              `${exprTarget} = ${c.expression}`,
              () => openCalcColModal(ds.id, c),
              () => ctx.store.getState().deleteCalculatedColumn(ds.id, c.id),
              'rd-dictionary-glyph-function',
            ),
          };
        }),
      );

      const allNodes: TreeNodeData[] = [
        {
          key: 'dict:dataSources',
          label: t('leftPanel.dataSources'),
          content: h(
            'span',
            { className: 'rd-dictionary-node', style: { fontWeight: 600 } },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-datasource', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: t('leftPanel.dataSources') }),
          ),
          children: dsNodes,
        },
        {
          key: 'dict:parameters',
          label: lbl('报表参数', 'Parameters'),
          content: h(
            'span',
            { className: 'rd-dictionary-node', style: { fontWeight: 600 } },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-system', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: `${lbl('报表参数', 'Parameters')} (${paramNodes.length})` }),
          ),
          children: paramNodes,
        },
        {
          key: 'dict:variables',
          label: lbl('自定义变量', 'Variables'),
          content: h(
            'span',
            { className: 'rd-dictionary-node', style: { fontWeight: 600 } },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-system', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: `${lbl('自定义变量', 'Variables')} (${varNodes.length})` }),
          ),
          children: varNodes,
        },
        {
          key: 'dict:relations',
          label: lbl('主从关系', 'Relations'),
          content: h(
            'span',
            { className: 'rd-dictionary-node', style: { fontWeight: 600 } },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-datasource', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: `${lbl('主从关系', 'Relations')} (${relNodes.length})` }),
          ),
          children: relNodes,
        },
        {
          key: 'dict:calculatedColumns',
          label: lbl('计算列', 'Calculated Columns'),
          content: h(
            'span',
            { className: 'rd-dictionary-node', style: { fontWeight: 600 } },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-function', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: `${lbl('计算列', 'Calculated Columns')} (${calcNodes.length})` }),
          ),
          children: calcNodes,
        },
        {
          key: 'dict:systemVariables',
          label: t('leftPanel.systemVariables'),
          content: h(
            'span',
            { className: 'rd-dictionary-node', style: { fontWeight: 600 } },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-system', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: t('leftPanel.systemVariables') }),
          ),
          children: sysNodes,
        },
        {
          key: 'dict:functions',
          label: t('leftPanel.functions'),
          content: h(
            'span',
            { className: 'rd-dictionary-node', style: { fontWeight: 600 } },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-function', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: t('leftPanel.functions') }),
          ),
          children: fnNodes,
        },
      ];

      const q = dictQuery.trim().toLowerCase();
      const filtered = filterTree(allNodes, q);
      if (q) expandAllKeys(filtered);

      treeContainer.appendChild(
        createTree({
          nodes: filtered,
          expandedKeys: dictExpanded,
          onToggleExpand: () => renderDictTree(),
        }),
      );
    };

    renderDictTree();
    wrap.appendChild(topRow);
    wrap.appendChild(actionRow);
    wrap.appendChild(hintBar);
    wrap.appendChild(treeContainer);
    return wrap;
  };

  const renderReportTree = (): HTMLElement => {
    const t = ctx.t;
    const isEn = ctx.getLocale() === 'en-US';
    const lbl = (zh: string, en: string) => (isEn ? en : zh);
    const state = ctx.store.getState();
    const wrap = h('div', { className: 'rd-report-tree', attrs: { 'data-testid': 'report-tree' } });

    const search = createInput({
      value: treeQuery,
      placeholder: t('leftPanel.searchReportTree'),
      ariaLabel: t('leftPanel.searchReportTree'),
      onInput: val => {
        treeQuery = val;
        renderTreeNodes();
      },
    });
    const treeBody = h('div', { className: 'rd-report-tree-body rd-report-tree-tree' });

    const renderTreeNodes = () => {
      treeBody.textContent = '';
      const q = treeQuery.trim().toLowerCase();
      const template = state.template;
      const selectedKeys = new Set<string>();
      for (const id of state.selectedComponentIds) selectedKeys.add(`comp:${id}`);
      if (state.selectedComponentIds.length === 0 && state.selectedBandId) {
        selectedKeys.add(`band:${state.selectedBandId}`);
      } else if (state.selectedComponentIds.length === 0 && !state.selectedBandId && state.currentPageId) {
        selectedKeys.add(`page:${state.currentPageId}`);
      }

      const buildCompTreeNodes = (pageId: string, bandId: string, comps: ReportComponent[]): TreeNodeData[] => comps
        .map(comp => {
          const compLabel = comp.name || `${getComponentNamePrefix(comp.type)}${comp.id.slice(0, 4)}`;
          const panelChildren: ReportComponent[] = comp.type === 'panel' && Array.isArray((comp as any).components)
            ? (comp as any).components
            : [];
          const childNodes = panelChildren.length > 0 ? buildCompTreeNodes(pageId, bandId, panelChildren) : undefined;
          if (q && !compLabel.toLowerCase().includes(q) && (!childNodes || childNodes.length === 0)) {
            return null;
          }
          return {
            key: `comp:${comp.id}`,
            label: compLabel,
            children: childNodes,
            content: h(
              'span',
              { className: 'rd-report-tree-node-main' },
              h('span', { className: `rd-report-tree-glyph rd-report-tree-glyph-${comp.type}`, attrs: { 'aria-hidden': 'true' } }),
              h('span', { text: compLabel }),
              comp.locked ? h('span', { text: '🔒', style: { fontSize: 10, marginLeft: 'auto' } }) : null,
            ),
            onClick: () => {
              const st = ctx.store.getState();
              st.setCurrentPage(pageId);
              st.selectBand(null);
              st.selectTableCell(null);
              st.selectComponents([comp.id]);
            },
            onContextMenu: (ev: MouseEvent) => {
              ev.preventDefault();
              const st = ctx.store.getState();
              st.setCurrentPage(pageId);
              st.selectBand(null);
              st.selectTableCell(null);
              st.selectComponents([comp.id]);
              openFloatingMenu({
                x: ev.clientX,
                y: ev.clientY,
                items: [
                  { key: 'dup', label: lbl('创建副本', 'Duplicate'), icon: 'duplicate', shortcut: 'Ctrl+D', onClick: () => ctx.store.getState().duplicateSelected() },
                  {
                    key: 'lock',
                    label: comp.locked ? lbl('解锁组件', 'Unlock') : lbl('锁定组件', 'Lock'),
                    icon: comp.locked ? 'unlock' : 'lock',
                    onClick: () => ctx.store.getState().updateComponent(pageId, bandId, comp.id, { locked: !comp.locked }),
                  },
                  {
                    key: 'evt',
                    label: lbl('编辑事件...', 'Edit Events...'),
                    icon: 'edit',
                    onClick: () => openEventEditorDialog({
                      ctx,
                      targetType: 'component',
                      events: comp.events,
                      dataContext: buildEventEditorDataContext(ctx.store.getState().template, { targetType: 'component', pageId, bandId, componentId: comp.id }),
                      onSave: events => ctx.store.getState().replaceComponentEvents(pageId, bandId, comp.id, events as any),
                    }),
                  },
                  { type: 'divider', key: 'd1' },
                  { key: 'del', label: lbl('删除组件', 'Delete'), icon: 'delete', danger: true, shortcut: 'Del', onClick: () => ctx.store.getState().deleteSelected() },
                ],
              });
            },
          };
        })
        .filter(Boolean) as TreeNodeData[];

      const pageNodes: TreeNodeData[] = template.pages.map((page, pageIndex) => {
        const pageKey = `page:${page.id}`;
        if (!treeInitializedKeys.has(pageKey)) {
          treeInitializedKeys.add(pageKey);
          reportTreeExpanded.add(pageKey);
        }
        const bandNodes: TreeNodeData[] = page.bands.map((band, bandIndex) => {
          const bandKey = `band:${band.id}`;
          if (!treeInitializedKeys.has(bandKey)) {
            treeInitializedKeys.add(bandKey);
            reportTreeExpanded.add(bandKey);
          }
          const bandLabel = getBandDisplayName(band, bandIndex + 1);
          const compNodes: TreeNodeData[] = buildCompTreeNodes(page.id, band.id, band.components);

          if (q && !bandLabel.toLowerCase().includes(q) && compNodes.length === 0) {
            return null;
          }

          return {
            key: bandKey,
            label: bandLabel,
            content: h(
              'span',
              { className: 'rd-report-tree-node-main' },
              h('span', { className: `rd-report-tree-band-swatch rd-report-tree-band-${band.type}`, attrs: { 'aria-hidden': 'true' } }),
              h('span', { text: bandLabel }),
            ),
            children: compNodes,
            onClick: () => {
              const st = ctx.store.getState();
              st.setCurrentPage(page.id);
              st.selectComponents([]);
              st.selectTableCell(null);
              st.selectBand(band.id);
            },
            onContextMenu: (ev: MouseEvent) => {
              ev.preventDefault();
              const st = ctx.store.getState();
              st.setCurrentPage(page.id);
              st.selectComponents([]);
              st.selectTableCell(null);
              st.selectBand(band.id);
              openFloatingMenu({
                x: ev.clientX,
                y: ev.clientY,
                items: [
                  { key: 'up', label: lbl('上移带区', 'Move Up'), icon: 'arrowUp', disabled: bandIndex <= 0, onClick: () => ctx.store.getState().moveBand(page.id, band.id, bandIndex - 1) },
                  { key: 'down', label: lbl('下移带区', 'Move Down'), icon: 'arrowDown', disabled: bandIndex >= page.bands.length - 1, onClick: () => ctx.store.getState().moveBand(page.id, band.id, bandIndex + 1) },
                  { key: 'dup', label: lbl('复制带区', 'Duplicate Band'), icon: 'duplicate', onClick: () => ctx.store.getState().duplicateBandAfter(page.id, band.id) },
                  {
                    key: 'evt',
                    label: lbl('编辑带区事件...', 'Band Events...'),
                    icon: 'edit',
                    onClick: () => openEventEditorDialog({
                      ctx,
                      targetType: 'band',
                      events: band.events,
                      dataContext: buildEventEditorDataContext(ctx.store.getState().template, { targetType: 'band', pageId: page.id, bandId: band.id }),
                      onSave: events => ctx.store.getState().replaceBandEvents(page.id, band.id, events as any),
                    }),
                  },
                  { type: 'divider', key: 'd1' },
                  { key: 'del', label: lbl('删除带区', 'Delete Band'), icon: 'delete', danger: true, onClick: () => ctx.store.getState().deleteBand(page.id, band.id) },
                ],
              });
            },
          };
        }).filter(Boolean) as TreeNodeData[];

        const pageLabel = page.name || `${t('leftPanel.page')} ${pageIndex + 1}`;
        return {
          key: pageKey,
          label: pageLabel,
          content: h(
            'span',
            { className: 'rd-report-tree-node-main' },
            h('span', { className: 'rd-report-tree-glyph rd-report-tree-glyph-doc rd-report-tree-glyph-page', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: pageLabel }),
          ),
          children: bandNodes,
          onClick: () => {
            const st = ctx.store.getState();
            st.setCurrentPage(page.id);
            st.selectComponents([]);
            st.selectTableCell(null);
            st.selectBand(null);
          },
          onContextMenu: (ev: MouseEvent) => {
            ev.preventDefault();
            const st = ctx.store.getState();
            st.setCurrentPage(page.id);
            st.selectComponents([]);
            st.selectBand(null);
            openFloatingMenu({
              x: ev.clientX,
              y: ev.clientY,
              items: [
                { key: 'setup', label: lbl('页面设置...', 'Page Setup...'), icon: 'setting', onClick: () => openPageSetupDialog(ctx) },
                { key: 'add', label: lbl('新增页面', 'Add Page'), icon: 'plus', onClick: () => ctx.store.getState().addPage() },
                { key: 'dup', label: lbl('复制此页', 'Duplicate Page'), icon: 'duplicate', onClick: () => ctx.store.getState().duplicatePage(page.id) },
                { type: 'divider', key: 'd1' },
                { key: 'del', label: lbl('删除此页', 'Delete Page'), icon: 'delete', danger: true, disabled: template.pages.length <= 1, onClick: () => ctx.store.getState().deletePage(page.id) },
              ],
            });
          },
        };
      });

      const rootNode: TreeNodeData = {
        key: 'report-root',
        label: template.name || t('shell.untitledReport'),
        content: h(
          'span',
          { className: 'rd-report-tree-root' },
          h('span', { className: 'rd-report-tree-glyph rd-report-tree-glyph-doc rd-report-tree-glyph-report', attrs: { 'aria-hidden': 'true' } }),
          h('span', { text: template.name || t('shell.untitledReport') }),
        ),
        children: pageNodes,
      };

      treeBody.appendChild(
        createTree({
          nodes: [rootNode],
          expandedKeys: reportTreeExpanded,
          selectedKeys,
          onToggleExpand: () => renderTreeNodes(),
        }),
      );
    };

    renderTreeNodes();
    wrap.appendChild(search);
    wrap.appendChild(treeBody);
    return wrap;
  };

  let lastTemplateRef = ctx.store.getState().template;
  let lastDataSourcesRef = ctx.store.getState().dataSources;
  let lastSelectionKey = '';

  const renderTabsAndBody = (force = false) => {
    const t = ctx.t;
    const state = ctx.store.getState();
    const selectionKey = `${state.currentPageId}|${state.selectedBandId ?? ''}|${state.selectedComponentIds.join(',')}`;
    if (!force && state.template === lastTemplateRef && state.dataSources === lastDataSourcesRef && selectionKey === lastSelectionKey) {
      return;
    }
    // Don't destroy focused search input inside left panel on unrelated template/selection updates
    const activeEl = document.activeElement as HTMLElement | null;
    if (!force && activeEl && tabPanelHost.contains(activeEl) && activeEl.tagName === 'INPUT') {
      lastTemplateRef = state.template;
      lastDataSourcesRef = state.dataSources;
      lastSelectionKey = selectionKey;
      return;
    }
    lastTemplateRef = state.template;
    lastDataSourcesRef = state.dataSources;
    lastSelectionKey = selectionKey;

    const prevScrollEl = tabPanelHost.querySelector<HTMLElement>('.rd-dictionary-tree, .rd-report-tree-body, .rd-component-palette-groups');
    const prevScrollTop = prevScrollEl?.scrollTop ?? 0;

    const tabMeta: Array<{ key: LeftPanelTabKey; label: string; icon: DesignerIconName }> = [
      { key: 'palette', label: t('leftPanel.components'), icon: 'appstore' },
      { key: 'data', label: t('leftPanel.dictionary'), icon: 'database' },
      { key: 'tree', label: t('leftPanel.report'), icon: 'fileText' },
    ];
    const currentMeta = tabMeta.find(m => m.key === activeTab) ?? tabMeta[2];
    titleEl.textContent = currentMeta.label;

    tabList.textContent = '';
    for (const tab of tabMeta) {
      const isActive = tab.key === activeTab;
      tabList.appendChild(
        h(
          'button',
          {
            className: `rd-ui-tab${isActive ? ' is-active' : ''}`,
            attrs: { type: 'button', role: 'tab', 'aria-selected': String(isActive) },
            on: {
              click: () => {
                activeTab = tab.key;
                options.onActiveTabChange?.(tab.key);
                renderTabsAndBody(true);
              },
            },
          },
          createIcon(tab.icon, 12),
          h('span', { text: tab.label }),
        ),
      );
    }

    tabPanelHost.textContent = '';
    const panel = h('div', { className: 'rd-ui-tab-panel', attrs: { role: 'tabpanel' } });
    if (activeTab === 'palette') {
      panel.appendChild(renderPalette());
    } else if (activeTab === 'data') {
      panel.appendChild(renderDictionary());
    } else {
      panel.appendChild(renderReportTree());
    }
    tabPanelHost.appendChild(panel);

    if (prevScrollTop > 0) {
      const nextScrollEl = tabPanelHost.querySelector<HTMLElement>('.rd-dictionary-tree, .rd-report-tree-body, .rd-component-palette-groups');
      if (nextScrollEl) nextScrollEl.scrollTop = prevScrollTop;
    }
  };

  disposables.add(ctx.store.subscribe(() => renderTabsAndBody(false)));
  disposables.add(ctx.onLocaleChange(() => renderTabsAndBody(true)));
  disposables.add(onChartRendererChange(() => renderTabsAndBody(true)));
  renderTabsAndBody(true);

  return {
    element: root,
    setActiveTab(tab) {
      if (tab === activeTab) return;
      activeTab = tab;
      renderTabsAndBody(true);
    },
    update(next) {
      options = { ...options, ...next };
      if (next.activeTab && next.activeTab !== activeTab) {
        activeTab = next.activeTab;
      }
      renderTabsAndBody(true);
    },
    destroy() {
      disposables.dispose();
      root.remove();
    },
  };
}
