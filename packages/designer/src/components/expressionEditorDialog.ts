import type { DesignerContext } from '../ui/dom';
import { h } from '../ui/dom';
import {
  createButton,
  createFormItem,
  createInput,
  createSelect,
  createTree,
  openModal,
  type ModalController,
  type TreeNodeData,
} from '../ui/controls';
import type { DesignerLocale, DesignerMessageKey } from '../i18n';
import {
  EXPRESSION_FUNCTION_CATEGORIES,
  FUNCTION_FOLDER_LABELS,
  formatExpressionFunctionDocumentation,
} from '../expression/function-catalog';
import { previewReportExpression } from '../expression/expression-preview';
import type { ExpressionDiagnostic, ValidateExpressionOptions } from '../expression/expression-validation';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from '../expression/expression-catalog';
import {
  buildFieldPathTree,
  formatDataFieldExpression,
  getDataSourceDisplayLabel,
  type FieldPathTreeNode,
} from '../data-source-fields';
import { createArrayPathOptions, getFieldsForPath } from '../data-source-paths';
import { createExpressionMonacoHost } from './expression/expressionMonacoHost';

type ExpressionCategory = 'expression' | 'data' | 'system' | 'format';

interface ExpressionTreeItem {
  key: string;
  label: string;
  kind: string;
  badge?: string;
  sample?: string;
  searchText: string;
  insertValue?: string;
  description?: { title: string; body: string };
  children?: ExpressionTreeItem[];
}

function getFieldGlyphKind(type?: string): string {
  const lower = type?.toLowerCase();
  if (lower === 'number' || lower === 'integer' || lower === 'decimal') return 'field-number';
  if (lower === 'date' || lower === 'datetime') return 'field-date';
  if (lower === 'boolean' || lower === 'bool') return 'field-boolean';
  return 'field-string';
}

function getFieldTypeShort(type?: string): string {
  const lower = type?.toLowerCase();
  if (lower === 'number' || lower === 'integer' || lower === 'decimal') return '123';
  if (lower === 'date' || lower === 'datetime') return 'DATE';
  if (lower === 'boolean' || lower === 'bool') return 'BOOL';
  return 'Abc';
}

function filterItems(nodes: ExpressionTreeItem[], query: string): ExpressionTreeItem[] {
  if (!query) return nodes;
  return nodes
    .map(node => {
      const children = node.children ? filterItems(node.children, query) : [];
      if (node.searchText.includes(query) || children.length > 0) {
        return { ...node, children };
      }
      return null;
    })
    .filter(Boolean) as ExpressionTreeItem[];
}

function collectKeys(nodes: ExpressionTreeItem[]): string[] {
  return nodes.flatMap(node => [
    ...(node.children && node.children.length > 0 ? [node.key, ...collectKeys(node.children)] : []),
  ]);
}

function readSampleFromStore(
  dataSources: Record<string, Record<string, unknown>[]>,
  dataSourceId: string,
  fieldPath: string,
  rowIndex: number,
): string | undefined {
  const formatVal = (v: unknown) => {
    if (v === undefined || v === null || typeof v === 'object') return undefined;
    const s = String(v).trim();
    if (!s) return undefined;
    return s.length > 18 ? `${s.slice(0, 17)}…` : s;
  };
  const rows = dataSources[dataSourceId];
  const row = rows?.[Math.min(rowIndex, Math.max(0, (rows?.length ?? 1) - 1))];
  if (row) {
    if (fieldPath in row) return formatVal(row[fieldPath]);
    const nested = fieldPath.split('.').reduce<unknown>((acc, seg) => (
      acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[seg] : undefined
    ), row);
    if (nested !== undefined) return formatVal(nested);
  }
  const dot = fieldPath.indexOf('.');
  if (dot > 0) {
    const prefix = fieldPath.slice(0, dot);
    const rest = fieldPath.slice(dot + 1);
    const arrRows = dataSources[prefix];
    const arrRow = arrRows?.[Math.min(rowIndex, Math.max(0, (arrRows?.length ?? 1) - 1))];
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

function buildFieldNodes(
  dataSourceId: string,
  nodes: FieldPathTreeNode[],
  liveDataSources: Record<string, Record<string, unknown>[]>,
  rowIndex: number,
  isEn: boolean,
): ExpressionTreeItem[] {
  return nodes.map(node => {
    if (!node.field) {
      const displayLabel = node.hasCustomLabel ? `${node.label} (${node.rawName})` : node.label;
      return {
        key: `${dataSourceId}.${node.path}`,
        label: displayLabel,
        kind: 'folder',
        searchText: node.searchText,
        description: {
          title: node.hasCustomLabel ? `${node.label} (${node.path})` : node.path,
          body: node.description
            ? `${node.description}\n${isEn ? 'Group Path' : '分组路径'}: ${node.path}`
            : `${isEn ? 'Group Path' : '分组路径'}: ${node.path}`,
        },
        children: buildFieldNodes(dataSourceId, node.children ?? [], liveDataSources, rowIndex, isEn),
      };
    }
    const insertValue = formatDataFieldExpression(dataSourceId, node.path);
    const sample = readSampleFromStore(liveDataSources, dataSourceId, node.path, rowIndex);
    const displayLabel = node.hasCustomLabel ? `${node.label} (${node.rawName})` : node.label;
    const descLines = [
      ...(node.description ? [node.description] : []),
      `${isEn ? 'Expression' : '表达式'}: ${insertValue} (${node.field.type})`,
      ...(sample ? [`${isEn ? 'Sample' : '示例值'}: ${sample}`] : []),
    ];
    return {
      key: `${dataSourceId}.${node.path}`,
      label: displayLabel,
      kind: getFieldGlyphKind(node.field.type),
      badge: getFieldTypeShort(node.field.type),
      sample,
      insertValue,
      searchText: `${node.searchText} ${insertValue.toLowerCase()}`,
      description: {
        title: node.hasCustomLabel ? `${node.label} (${node.path})` : node.path,
        body: descLines.join('\n'),
      },
    };
  });
}

export function openExpressionEditorDialog(options: {
  ctx: DesignerContext;
  title?: string;
  value: string;
  mode?: ValidateExpressionOptions['mode'];
  preferredDataSourceId?: string;
  expressionExtensions?: ExpressionCatalogExtensions;
  onConfirm: (value: string) => void;
  onCancel?: () => void;
}): ModalController {
  const { ctx, expressionExtensions, onConfirm, onCancel } = options;
  const t = ctx.t;
  const locale: DesignerLocale = ctx.getLocale();
  const isEn = locale === 'en-US';
  const state = ctx.store.getState();
  const template = state.template;
  const liveDataSources = state.dataSources ?? {};
  const catalog = resolveExpressionCatalog(expressionExtensions);

  let draft = options.value;
  let activeCategory: ExpressionCategory = 'expression';
  let searchQuery = '';
  let diagnostics: ExpressionDiagnostic[] = [];
  let selectedDesc: { title: string; body: string } | null = null;
  let previewRowIndex = 0;
  let isFullscreen = false;
  const expandedKeys = new Set<string>();

  const railCategories: Array<{ key: ExpressionCategory; label: string; subtitle: string; glyph: string }> = [
    { key: 'expression', label: t('expressionEditor.category.expression' as DesignerMessageKey), subtitle: t('expressionEditor.category.expressionSubtitle' as DesignerMessageKey), glyph: 'expression' },
    { key: 'data', label: t('expressionEditor.category.data' as DesignerMessageKey), subtitle: t('expressionEditor.category.dataSubtitle' as DesignerMessageKey), glyph: 'data' },
    { key: 'system', label: t('expressionEditor.category.system' as DesignerMessageKey), subtitle: t('expressionEditor.category.systemSubtitle' as DesignerMessageKey), glyph: 'system' },
    { key: 'format', label: isEn ? 'Formats' : '格式片段', subtitle: isEn ? 'Number & Date' : '数字 / 日期格式', glyph: 'function' },
  ];

  const buildCategoryTree = (cat: ExpressionCategory): ExpressionTreeItem[] => {
    if (cat === 'data') {
      const dsNodes: ExpressionTreeItem[] = template.dataSources.map(ds => {
        const fieldChildren = buildFieldNodes(ds.id, buildFieldPathTree(ds), liveDataSources, previewRowIndex, isEn);
        const dsDisplayName = getDataSourceDisplayLabel(ds, isEn ? 'Report Data (JSON)' : '主数据 (JSON)');
        const calcChildren: ExpressionTreeItem[] = (ds.calculatedColumns ?? []).map(col => {
          const targetName = col.dataSourceId && !col.name.startsWith(`${col.dataSourceId}.`)
            ? `${col.dataSourceId}.${col.name}`
            : col.name;
          const expr = formatDataFieldExpression(ds.id, targetName);
          return {
            key: `calc:${ds.id}:${col.id}`,
            label: col.label ? `${col.label} (${col.name})` : col.name,
            kind: 'function',
            badge: 'fx',
            insertValue: expr,
            searchText: `${col.name} ${col.label ?? ''} ${col.description ?? ''} ${expr} ${col.expression}`.toLowerCase(),
            description: {
              title: `${col.label || col.name} (${isEn ? 'Calculated Column' : '计算列'})`,
              body: `${col.description ? `${col.description}\n` : ''}${expr}\n= ${col.expression}`,
            },
          };
        });
        return {
          key: `ds:${ds.id}`,
          label: ds.label && ds.label !== ds.id ? `${dsDisplayName} (${ds.id})` : dsDisplayName,
          kind: 'data',
          searchText: `${ds.id} ${ds.name ?? ''} ${ds.label ?? ''} ${ds.description ?? ''}`.toLowerCase(),
          description: ds.description || ds.label
            ? {
                title: `${dsDisplayName} (${ds.id})`,
                body: ds.description || `${isEn ? 'Data Source' : '数据源'}: ${ds.id}`,
              }
            : undefined,
          children: [
            ...fieldChildren,
            ...(calcChildren.length > 0
              ? [{
                  key: `ds-calc:${ds.id}`,
                  label: isEn ? 'Calculated Columns' : '计算列',
                  kind: 'folder',
                  searchText: 'calculated columns 计算列',
                  children: calcChildren,
                }]
              : []),
          ],
        };
      });

      const paramChildren: ExpressionTreeItem[] = (template.parameters ?? []).map(p => ({
        key: `param:${p.id}`,
        label: p.label ? `${p.label} (${p.name})` : p.name,
        kind: 'system',
        badge: 'PRM',
        sample: p.defaultValue !== undefined ? String(p.defaultValue) : undefined,
        insertValue: `{Parameters.${p.name}}`,
        searchText: `parameter params 参数 ${p.name} ${p.label ?? ''}`.toLowerCase(),
        description: {
          title: `{Parameters.${p.name}}`,
          body: `${isEn ? 'Report Parameter' : '报表参数'} (${p.type})${p.defaultValue !== undefined ? `\n${isEn ? 'Default' : '默认值'}: ${String(p.defaultValue)}` : ''}`,
        },
      }));
      if (paramChildren.length > 0) {
        dsNodes.push({
          key: 'group:parameters',
          label: isEn ? 'Parameters' : '报表参数',
          kind: 'system',
          searchText: 'parameters 参数',
          children: paramChildren,
        });
      }

      const varChildren: ExpressionTreeItem[] = (template.variables ?? []).map(v => ({
        key: `var:${v.id}`,
        label: v.name,
        kind: 'system',
        badge: 'VAR',
        sample: v.value !== undefined ? String(v.value) : undefined,
        insertValue: `{${v.name}}`,
        searchText: `variable 变量 ${v.name} ${v.description ?? ''}`.toLowerCase(),
        description: {
          title: `{${v.name}}`,
          body: v.description || (v.expression ? `= ${v.expression}` : String(v.value ?? '')),
        },
      }));
      if (varChildren.length > 0) {
        dsNodes.push({
          key: 'group:variables',
          label: isEn ? 'Variables' : '自定义变量',
          kind: 'system',
          searchText: 'variables 变量',
          children: varChildren,
        });
      }

      return dsNodes;
    }

    if (cat === 'system') {
      const sysVars: ExpressionTreeItem[] = catalog.variables.map(v => {
        const insertText = v.insertText ?? v.name;
        return {
          key: `sys:${v.name}`,
          label: v.name,
          kind: 'system',
          badge: 'SYS',
          insertValue: insertText,
          searchText: `${v.name} ${insertText} ${v.description[locale]}`.toLowerCase(),
          description: { title: v.name, body: v.description[locale] },
        };
      });
      return [
        { key: 'group:system', label: t('leftPanel.systemVariables'), kind: 'system', searchText: 'system', children: sysVars },
      ];
    }

    if (cat === 'format') {
      const fmtItems: ExpressionTreeItem[] = catalog.formats.map(item => ({
        key: `fmt:${item.name}`,
        label: item.name,
        kind: 'function',
        badge: 'FMT',
        sample: item.detail[locale],
        insertValue: item.insertText,
        searchText: `${item.name} ${item.detail[locale]} ${item.description[locale]}`.toLowerCase(),
        description: {
          title: `${item.name} — ${item.detail[locale]}`,
          body: item.description[locale],
        },
      }));
      return [
        { key: 'group:formats', label: isEn ? 'Format Snippets' : '常用格式片段', kind: 'function', searchText: 'format 格式', children: fmtItems },
      ];
    }

    const fnFolders: ExpressionTreeItem[] = EXPRESSION_FUNCTION_CATEGORIES.map(category => {
      const fns = catalog.functions.filter(fn => fn.category === category.key);
      const folderLabel = t((FUNCTION_FOLDER_LABELS[category.key] ?? category.labelKey) as any);
      return {
        key: `fn-cat:${category.key}`,
        label: folderLabel,
        kind: 'function',
        searchText: `${category.key} ${folderLabel}`.toLowerCase(),
        children: fns.map(fn => ({
          key: `fn:${fn.name}`,
          label: fn.name,
          kind: 'function',
          insertValue: fn.insertText,
          searchText: `${fn.name} ${fn.signature} ${fn.description[locale]}`.toLowerCase(),
          description: { title: fn.signature, body: formatExpressionFunctionDocumentation(fn, locale) },
        })),
      };
    }).filter(folder => (folder.children?.length ?? 0) > 0);

    return [
      ...buildCategoryTree('data'),
      { key: 'root:functions', label: t('leftPanel.functions'), kind: 'function', searchText: 'functions', children: fnFolders },
      ...buildCategoryTree('system'),
      ...buildCategoryTree('format'),
    ];
  };

  for (const k of collectKeys(buildCategoryTree('expression')).slice(0, 10)) {
    expandedKeys.add(k);
  }

  const root = h('div', { className: 'rd-expression-editor' });
  const rail = h('div', { className: 'rd-expression-rail' });
  const main = h('div', { className: 'rd-expression-editor-main' });
  const opBar = h('div', { className: 'rd-expr-opbar' });
  const footer = h('div', { className: 'rd-expression-editor-footer' });
  const browser = h('div', { className: 'rd-expression-browser' });
  const treeHost = h('div', { className: 'rd-expression-browser-tree rd-expression-tree' });
  const descBox = h('div', { className: 'rd-expression-tree-description' });

  const renderFooter = () => {
    footer.textContent = '';
    const errors = diagnostics.filter(d => d.severity === 'error');
    const warnings = diagnostics.filter(d => d.severity === 'warning');
    if (errors.length > 0) {
      footer.appendChild(h('div', {
        className: 'rd-ui-alert rd-ui-alert-error',
        text: errors.length > 1 ? `${errors[0].message} (+${errors.length - 1})` : errors[0].message,
        style: { flex: 1 },
      }));
      return;
    }

    const preview = previewReportExpression(draft, template, expressionExtensions, {
      dataSources: liveDataSources,
      rowIndex: previewRowIndex,
      dataSourceId: options.preferredDataSourceId,
    });

    const leftText = preview.ok
      ? `${t('expressionEditor.runResult')}: ${String(preview.value ?? '')}`
      : preview.message || t('expressionEditor.noDiagnostics');

    const statusWrap = h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flex: '1', minWidth: '0' } },
      h('span', {
        text: leftText,
        style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
        attrs: { title: leftText },
      }),
      ...(warnings.length > 0
        ? [h('span', {
            text: `⚠ ${warnings[0].message}`,
            style: { color: '#d97706', fontSize: '11px', whiteSpace: 'nowrap' },
            attrs: { title: warnings.map(w => w.message).join('\n') },
          })]
        : []),
    );
    footer.appendChild(statusWrap);

    const rowCount = preview.ok ? (preview.rowCount ?? 0) : 0;
    if (rowCount > 1) {
      const pager = h('div', { className: 'rd-expr-preview-pager' },
        createButton({
          label: '‹',
          size: 'small',
          disabled: previewRowIndex <= 0,
          ariaLabel: isEn ? 'Previous sample row' : '上一行样本',
          onClick: () => {
            if (previewRowIndex > 0) {
              previewRowIndex -= 1;
              renderFooter();
              renderTree();
            }
          },
        }),
        h('span', { text: `${isEn ? 'Row' : '样本行'} ${previewRowIndex + 1}/${rowCount}` }),
        createButton({
          label: '›',
          size: 'small',
          disabled: previewRowIndex >= rowCount - 1,
          ariaLabel: isEn ? 'Next sample row' : '下一行样本',
          onClick: () => {
            if (previewRowIndex < rowCount - 1) {
              previewRowIndex += 1;
              renderFooter();
              renderTree();
            }
          },
        }),
      );
      footer.appendChild(pager);
    }
  };

  let modal: ModalController;
  const confirmAndClose = () => {
    cleanup();
    onConfirm(draft);
  };

  const editorHost = createExpressionMonacoHost({
    ariaLabel: t('expressionEditor.inline.expression'),
    value: draft,
    template,
    locale,
    dataSources: liveDataSources,
    preferredDataSourceId: options.preferredDataSourceId,
    validationMode: options.mode ?? 'auto',
    expressionExtensions,
    onChange: next => {
      draft = next;
      renderFooter();
    },
    onDiagnostics: next => {
      diagnostics = next;
      renderFooter();
    },
    onConfirmShortcut: confirmAndClose,
  });

  // Operator quick-bar + Aggregate Wizard
  const quickOps: Array<{ label: string; insert: string; title?: string }> = [
    { label: '+', insert: ' + ' },
    { label: '-', insert: ' - ' },
    { label: '*', insert: ' * ' },
    { label: '/', insert: ' / ' },
    { label: '=', insert: ' = ' },
    { label: '!=', insert: ' != ' },
    { label: '>', insert: ' > ' },
    { label: '<', insert: ' < ' },
    { label: 'AND', insert: ' AND ' },
    { label: 'OR', insert: ' OR ' },
    { label: 'IF()', insert: 'IF(${1:condition}, ${2:trueVal}, ${3:falseVal})' },
    { label: 'CONCAT()', insert: 'CONCAT(${1:val1}, ${2:val2})' },
  ];
  for (const op of quickOps) {
    opBar.appendChild(h('button', {
      className: 'rd-expr-op-btn',
      text: op.label,
      attrs: { type: 'button', title: op.title ?? op.label },
      on: { click: () => editorHost.insertText(op.insert) },
    }));
  }

  const openAggregateWizard = () => {
    const arrayOpts = createArrayPathOptions(template.dataSources, liveDataSources);
    const sourceOptions = [
      ...arrayOpts,
      ...template.dataSources
        .filter(ds => !arrayOpts.some(a => a.value === ds.id))
        .map(ds => ({ value: ds.id, label: getDataSourceDisplayLabel(ds) })),
    ];
    let aggFn = 'SUM';
    let sourceId = options.preferredDataSourceId || sourceOptions[0]?.value || '';
    let fieldName = '';
    let condition = '';

    const form = h('div', { className: 'rd-ui-form' });
    const fieldSelectHost = h('div');
    const condHost = h('div');
    const previewLine = h('div', {
      style: { fontFamily: 'Consolas, Monaco, monospace', fontSize: '12px', padding: '6px 8px', borderRadius: '4px', background: 'var(--rd-surface-alt, #f1f5f9)' },
    });

    const buildAggExpr = (): string => {
      const targetRef = sourceId && sourceId !== 'root' && fieldName && !fieldName.startsWith(`${sourceId}.`)
        ? `{${sourceId}.${fieldName}}`
        : (fieldName ? `{${fieldName}}` : '{Amount}');
      if (aggFn === 'COUNTIF') {
        return `COUNTIF("${(condition || `${targetRef} > 0`).replace(/"/g, '\\"')}")`;
      }
      if (aggFn === 'SUMIF') {
        return `SUMIF(${targetRef}, "${(condition || `${targetRef} > 0`).replace(/"/g, '\\"')}")`;
      }
      return `${aggFn}(${targetRef})`;
    };

    const syncFieldOptions = () => {
      fieldSelectHost.textContent = '';
      const fields = getFieldsForPath(template.dataSources, sourceId || undefined);
      if (!fieldName || !fields.some(f => f.name === fieldName)) {
        const numeric = fields.find(f => f.type === 'number');
        fieldName = numeric?.name ?? fields[0]?.name ?? '';
      }
      fieldSelectHost.appendChild(createSelect({
        ariaLabel: isEn ? 'Field' : '统计字段',
        value: fieldName || undefined,
        options: fields.map(f => ({ value: f.name, label: f.label ? `${f.label} (${f.name})` : f.name })),
        onChange: v => {
          fieldName = v ?? '';
          previewLine.textContent = buildAggExpr();
        },
      }));
      previewLine.textContent = buildAggExpr();
    };

    const syncCondVisibility = () => {
      condHost.style.display = (aggFn === 'SUMIF' || aggFn === 'COUNTIF') ? '' : 'none';
      previewLine.textContent = buildAggExpr();
    };

    form.appendChild(createFormItem(
      isEn ? 'Function' : '汇总函数',
      createSelect({
        ariaLabel: isEn ? 'Aggregate Function' : '汇总函数',
        value: aggFn,
        searchable: false,
        options: [
          { value: 'SUM', label: isEn ? 'SUM (Total)' : 'SUM（求和）' },
          { value: 'AVG', label: isEn ? 'AVG (Average)' : 'AVG（平均值）' },
          { value: 'COUNT', label: isEn ? 'COUNT (Count)' : 'COUNT（计数）' },
          { value: 'COUNTDISTINCT', label: isEn ? 'COUNTDISTINCT (Unique)' : 'COUNTDISTINCT（去重计数）' },
          { value: 'MIN', label: isEn ? 'MIN (Minimum)' : 'MIN（最小值）' },
          { value: 'MAX', label: isEn ? 'MAX (Maximum)' : 'MAX（最大值）' },
          { value: 'RUNNINGSUM', label: isEn ? 'RUNNINGSUM (Running Total)' : 'RUNNINGSUM（累计求和）' },
          { value: 'SUMIF', label: isEn ? 'SUMIF (Conditional Sum)' : 'SUMIF（条件求和）' },
          { value: 'COUNTIF', label: isEn ? 'COUNTIF (Conditional Count)' : 'COUNTIF（条件计数）' },
        ],
        onChange: v => {
          aggFn = v ?? 'SUM';
          syncCondVisibility();
        },
      }),
    ));
    form.appendChild(createFormItem(
      isEn ? 'Data Source / Array' : '数据源 / 明细列表',
      createSelect({
        ariaLabel: isEn ? 'Data Source' : '数据源',
        value: sourceId || undefined,
        options: sourceOptions,
        onChange: v => {
          sourceId = v ?? '';
          syncFieldOptions();
        },
      }),
    ));
    form.appendChild(createFormItem(isEn ? 'Target Field' : '汇总字段', fieldSelectHost));
    condHost.appendChild(createFormItem(
      isEn ? 'Condition' : '过滤条件',
      createInput({
        ariaLabel: isEn ? 'Condition' : '过滤条件',
        placeholder: '{items.status} = "paid"',
        onInput: v => {
          condition = v;
          previewLine.textContent = buildAggExpr();
        },
      }),
    ));
    form.appendChild(condHost);
    form.appendChild(createFormItem(isEn ? 'Generated Expression' : '生成表达式', previewLine));

    syncFieldOptions();
    syncCondVisibility();

    let wizModal: ModalController;
    wizModal = openModal({
      title: isEn ? 'Aggregate Function Wizard' : '聚合汇总向导',
      width: 440,
      body: form,
      footer: [
        createButton({ label: t('common.cancel'), onClick: () => wizModal.close() }),
        createButton({
          label: isEn ? 'Insert' : '插入表达式',
          variant: 'primary',
          onClick: () => {
            editorHost.insertText(buildAggExpr());
            wizModal.close();
          },
        }),
      ],
      onClose: () => wizModal.close(),
    });
  };

  opBar.appendChild(h('button', {
    className: 'rd-expr-op-btn is-wizard',
    text: isEn ? '∑ Aggregate Wizard' : '∑ 聚合向导',
    attrs: { type: 'button', 'data-testid': 'expr-aggregate-wizard-btn' },
    on: { click: openAggregateWizard },
  }));

  main.appendChild(opBar);
  main.appendChild(editorHost.element);
  main.appendChild(footer);

  const renderDescription = () => {
    descBox.textContent = '';
    if (!selectedDesc) {
      descBox.appendChild(h('div', {
        className: 'rd-expression-tree-description-body',
        text: isEn
          ? 'Tip: Double-click any item (or click +) to insert at cursor. Type { or / or Ctrl+Space in the editor for autocomplete. Press Ctrl+Enter to apply.'
          : '提示：双击右侧任意字段/参数/函数（或点击 + 按钮）即可在光标处插入。在编辑区输入 {、/ 或按 Ctrl+Space 可唤起自动补全；按 Ctrl+Enter 快速确认。',
      }));
      return;
    }
    descBox.appendChild(h('div', { className: 'rd-expression-tree-description-title', text: selectedDesc.title }));
    descBox.appendChild(h('div', { className: 'rd-expression-tree-description-body', text: selectedDesc.body }));
  };

  const toTreeNodeData = (items: ExpressionTreeItem[]): TreeNodeData[] => items.map(item => ({
    key: item.key,
    label: item.label,
    content: h(
      'div',
      { className: 'rd-expression-tree-node', style: { display: 'flex', alignItems: 'center', gap: '5px', width: '100%', minWidth: '0' } },
      h('span', { className: `rd-expression-tree-glyph rd-expression-tree-glyph-${item.kind}`, attrs: { 'aria-hidden': 'true' } }),
      h('span', { text: item.label, style: { flex: '1 1 110px', minWidth: '84px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }),
      ...(item.badge ? [h('span', { className: 'rd-dict-badge', text: item.badge, style: { fontSize: '9px' } })] : []),
      ...(item.sample ? [h('span', { className: 'rd-expr-ac-sample', text: item.sample })] : []),
      ...(item.insertValue
        ? [h('button', {
            className: 'rd-expr-op-btn',
            text: '+',
            style: { padding: '0 4px', fontSize: '11px', lineHeight: '16px' },
            attrs: { type: 'button', title: isEn ? 'Insert at cursor' : '插入到光标处' },
            on: {
              click: (ev) => {
                ev.stopPropagation();
                editorHost.insertText(item.insertValue!);
              },
            },
          })]
        : []),
    ),
    children: item.children ? toTreeNodeData(item.children) : undefined,
    onClick: () => {
      if (item.description) {
        selectedDesc = item.description;
        renderDescription();
      }
    },
    onDoubleClick: () => {
      if (item.insertValue) {
        editorHost.insertText(item.insertValue);
      }
    },
  }));

  const renderTree = () => {
    const prevScroll = treeHost.scrollTop;
    treeHost.textContent = '';
    const raw = buildCategoryTree(activeCategory);
    const q = searchQuery.trim().toLowerCase();
    const filtered = filterItems(raw, q);
    if (q) {
      for (const key of collectKeys(filtered)) expandedKeys.add(key);
    }
    treeHost.appendChild(
      createTree({
        nodes: toTreeNodeData(filtered),
        expandedKeys,
        onToggleExpand: () => renderTree(),
      }),
    );
    treeHost.scrollTop = prevScroll;
  };

  const renderRail = () => {
    rail.textContent = '';
    for (const cat of railCategories) {
      const btn = h(
        'button',
        {
          className: `rd-expression-rail-item${activeCategory === cat.key ? ' rd-expression-rail-item-active' : ''}`,
          attrs: { type: 'button' },
          on: {
            click: () => {
              activeCategory = cat.key;
              renderRail();
              renderTree();
            },
          },
        },
        h('span', { className: `rd-expression-tree-glyph rd-expression-tree-glyph-${cat.glyph}`, attrs: { 'aria-hidden': 'true' } }),
        h(
          'span',
          { className: 'rd-expression-rail-copy' },
          h('span', { text: cat.label }),
          h('span', { text: cat.subtitle }),
        ),
      );
      rail.appendChild(btn);
    }
  };

  const searchInput = createInput({
    placeholder: t('common.search'),
    ariaLabel: t('common.search'),
    onInput: val => {
      searchQuery = val;
      renderTree();
    },
  });

  browser.appendChild(searchInput);
  browser.appendChild(treeHost);
  browser.appendChild(descBox);

  root.appendChild(rail);
  root.appendChild(main);
  root.appendChild(browser);

  renderRail();
  renderTree();
  renderDescription();
  renderFooter();

  const cleanup = () => {
    editorHost.destroy();
    modal.close();
  };

  const fullscreenBtn = createButton({
    label: isEn ? 'Expand' : '全屏',
    size: 'small',
    variant: 'text',
    onClick: () => {
      isFullscreen = !isFullscreen;
      modal.setFullscreen(isFullscreen);
      fullscreenBtn.textContent = isFullscreen ? (isEn ? 'Restore' : '还原') : (isEn ? 'Expand' : '全屏');
    },
  });

  const cancelBtn = createButton({
    label: t('common.cancel'),
    onClick: () => {
      cleanup();
      onCancel?.();
    },
  });
  const okBtn = createButton({
    label: t('common.ok'),
    variant: 'primary',
    onClick: confirmAndClose,
  });

  modal = openModal({
    title: options.title ?? t('expressionEditor.title'),
    width: 940,
    body: root,
    headerExtra: [fullscreenBtn],
    footer: [cancelBtn, okBtn],
    onClose: () => {
      cleanup();
      onCancel?.();
    },
  });

  return modal;
}
