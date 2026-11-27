import type { DesignerContext } from '../ui/dom';
import { h } from '../ui/dom';
import { createButton, createInput, createTree, openModal, type ModalController, type TreeNodeData } from '../ui/controls';
import type { DesignerLocale, DesignerMessageKey } from '../i18n';
import {
  EXPRESSION_FUNCTION_CATEGORIES,
  FUNCTION_FOLDER_LABELS,
  formatExpressionFunctionDocumentation,
} from '../expression/function-catalog';
import { previewReportExpression } from '../expression/expression-preview';
import type { ExpressionDiagnostic } from '../expression/expression-validation';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from '../expression/expression-catalog';
import { buildFieldPathTree, formatDataFieldExpression, type FieldPathTreeNode } from '../data-source-fields';
import { createExpressionMonacoHost } from './expression/expressionMonacoHost';

type ExpressionCategory = 'expression' | 'data' | 'system';

interface ExpressionTreeItem {
  key: string;
  label: string;
  kind: string;
  searchText: string;
  insertValue?: string;
  description?: { title: string; body: string };
  children?: ExpressionTreeItem[];
}

const CATEGORY_ITEMS: Array<{ key: ExpressionCategory; labelKey: DesignerMessageKey; subtitleKey: DesignerMessageKey }> = [
  { key: 'expression', labelKey: 'expressionEditor.category.expression', subtitleKey: 'expressionEditor.category.expressionSubtitle' },
  { key: 'data', labelKey: 'expressionEditor.category.data', subtitleKey: 'expressionEditor.category.dataSubtitle' },
  { key: 'system', labelKey: 'expressionEditor.category.system', subtitleKey: 'expressionEditor.category.systemSubtitle' },
];

function getFieldGlyphKind(type?: string): string {
  const lower = type?.toLowerCase();
  if (lower === 'number' || lower === 'integer' || lower === 'decimal') return 'field-number';
  if (lower === 'date' || lower === 'datetime') return 'field-date';
  if (lower === 'boolean' || lower === 'bool') return 'field-boolean';
  return 'field-string';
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

function buildFieldNodes(dataSourceId: string, nodes: FieldPathTreeNode[]): ExpressionTreeItem[] {
  return nodes.map(node => {
    if (!node.field) {
      return {
        key: `${dataSourceId}.${node.path}`,
        label: node.label,
        kind: 'folder',
        searchText: node.searchText,
        children: buildFieldNodes(dataSourceId, node.children ?? []),
      };
    }
    const insertValue = formatDataFieldExpression(dataSourceId, node.path);
    return {
      key: `${dataSourceId}.${node.path}`,
      label: node.label,
      kind: getFieldGlyphKind(node.field.type),
      insertValue,
      searchText: `${node.searchText} ${insertValue.toLowerCase()}`,
      description: { title: node.label, body: `${insertValue} (${node.field.type})` },
    };
  });
}

export function openExpressionEditorDialog(options: {
  ctx: DesignerContext;
  title?: string;
  value: string;
  expressionExtensions?: ExpressionCatalogExtensions;
  onConfirm: (value: string) => void;
  onCancel?: () => void;
}): ModalController {
  const { ctx, expressionExtensions, onConfirm, onCancel } = options;
  const t = ctx.t;
  const locale: DesignerLocale = ctx.getLocale();
  const state = ctx.store.getState();
  const template = state.template;
  const catalog = resolveExpressionCatalog(expressionExtensions);

  let draft = options.value;
  let activeCategory: ExpressionCategory = 'expression';
  let searchQuery = '';
  let diagnostics: ExpressionDiagnostic[] = [];
  let selectedDesc: { title: string; body: string } | null = null;
  const expandedKeys = new Set<string>();

  const buildCategoryTree = (cat: ExpressionCategory): ExpressionTreeItem[] => {
    if (cat === 'data') {
      return template.dataSources.map(ds => ({
        key: `ds:${ds.id}`,
        label: ds.name || ds.id,
        kind: 'data',
        searchText: `${ds.id} ${ds.name ?? ''}`.toLowerCase(),
        children: buildFieldNodes(ds.id, buildFieldPathTree(ds)),
      }));
    }
    if (cat === 'system') {
      const sysVars: ExpressionTreeItem[] = catalog.variables.map(v => {
        const insertText = v.insertText ?? v.name;
        return {
          key: `sys:${v.name}`,
          label: v.name,
          kind: 'system',
          insertValue: insertText,
          searchText: `${v.name} ${insertText}`.toLowerCase(),
          description: { title: v.name, body: v.description[locale] },
        };
      });
      return [
        { key: 'group:system', label: t('leftPanel.systemVariables'), kind: 'system', searchText: 'system', children: sysVars },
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
          searchText: `${fn.name} ${fn.signature}`.toLowerCase(),
          description: { title: fn.signature, body: formatExpressionFunctionDocumentation(fn, locale) },
        })),
      };
    }).filter(folder => (folder.children?.length ?? 0) > 0);

    return [
      { key: 'root:functions', label: t('leftPanel.functions'), kind: 'function', searchText: 'functions', children: fnFolders },
      ...buildCategoryTree('data'),
      ...buildCategoryTree('system'),
    ];
  };

  for (const k of collectKeys(buildCategoryTree('expression')).slice(0, 8)) {
    expandedKeys.add(k);
  }

  const root = h('div', { className: 'rd-expression-editor' });
  const rail = h('div', { className: 'rd-expression-rail' });
  const main = h('div', { className: 'rd-expression-editor-main' });
  const footer = h('div', { className: 'rd-expression-editor-footer' });
  const browser = h('div', { className: 'rd-expression-browser' });
  const treeHost = h('div', { className: 'rd-expression-browser-tree rd-expression-tree' });
  const descBox = h('div', { className: 'rd-expression-tree-description' });

  const renderFooter = () => {
    footer.textContent = '';
    const errors = diagnostics.filter(d => d.severity === 'error');
    if (errors.length > 0) {
      footer.appendChild(h('div', { className: 'rd-ui-alert rd-ui-alert-error', text: errors[0].message, style: { flex: 1 } }));
      return;
    }
    const preview = previewReportExpression(draft, template, expressionExtensions);
    const previewText = preview.ok
      ? `${t('expressionEditor.runResult')}: ${String(preview.value ?? '')}`
      : preview.message || t('expressionEditor.noDiagnostics');
    footer.appendChild(h('span', { text: previewText }));
  };

  const editorHost = createExpressionMonacoHost({
    ariaLabel: t('expressionEditor.inline.expression'),
    value: draft,
    template,
    locale,
    expressionExtensions,
    onChange: next => {
      draft = next;
      renderFooter();
    },
    onDiagnostics: next => {
      diagnostics = next;
      renderFooter();
    },
  });

  main.appendChild(editorHost.element);
  main.appendChild(footer);

  const renderDescription = () => {
    descBox.textContent = '';
    if (!selectedDesc) {
      descBox.appendChild(h('div', { className: 'rd-expression-tree-description-body', text: t('expressionEditor.noDiagnostics') }));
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
      { className: 'rd-expression-tree-node' },
      h('span', { className: `rd-expression-tree-glyph rd-expression-tree-glyph-${item.kind}`, attrs: { 'aria-hidden': 'true' } }),
      h('span', { text: item.label }),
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
  };

  const renderRail = () => {
    rail.textContent = '';
    for (const cat of CATEGORY_ITEMS) {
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
        h('span', { className: `rd-expression-tree-glyph rd-expression-tree-glyph-${cat.key}`, attrs: { 'aria-hidden': 'true' } }),
        h(
          'span',
          { className: 'rd-expression-rail-copy' },
          h('span', { text: t(cat.labelKey) }),
          h('span', { text: t(cat.subtitleKey) }),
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

  let modal: ModalController;
  const cleanup = () => {
    editorHost.destroy();
    modal.close();
  };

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
    onClick: () => {
      cleanup();
      onConfirm(draft);
    },
  });

  modal = openModal({
    title: options.title ?? t('expressionEditor.title'),
    width: 920,
    body: root,
    footer: [cancelBtn, okBtn],
    onClose: () => {
      cleanup();
      onCancel?.();
    },
  });

  return modal;
}
