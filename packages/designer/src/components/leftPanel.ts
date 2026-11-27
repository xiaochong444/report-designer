import type { ComponentType } from '@report-designer/core';
import type { DesignerMessageKey } from '../i18n';
import { getBandDisplayName, getComponentNamePrefix } from '../report-structure';
import { createDefaultComponent } from '../component-factory';
import { COMPONENT_GROUPS, COMPONENT_TYPES } from '../component-palette-model';
import { buildFieldPathTree, formatDataFieldExpression, type FieldPathTreeNode } from '../data-source-fields';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from '../expression/expression-catalog';
import { EXPRESSION_FUNCTION_CATEGORIES, FUNCTION_FOLDER_LABELS } from '../expression/function-catalog';
import { openJsonDataSourceDialog } from './dialogs/jsonDataSourceDialog';
import { DisposableStore, h, type DesignerContext } from '../ui/dom';
import { createButton, createInput, createTree, type TreeNodeData } from '../ui/controls';
import { createIcon, type DesignerIconName } from '../ui/icons';

export type LeftPanelTabKey = 'palette' | 'data' | 'tree';

export interface LeftPanelOptions {
  activeTab?: LeftPanelTabKey;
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
    case 'chart': return 'barChart';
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

export function createLeftPanel(ctx: DesignerContext, initialOptions: LeftPanelOptions = {}): LeftPanelInstance {
  const disposables = new DisposableStore();
  let options = { ...initialOptions };
  let activeTab: LeftPanelTabKey = initialOptions.activeTab ?? 'tree';
  let paletteQuery = '';
  let dictQuery = '';
  let treeQuery = '';
  const dictExpanded = new Set<string>(['dict:dataSources', 'dict:systemVariables']);
  const reportTreeExpanded = new Set<string>(['report-root']);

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

  const addComponentToCurrentBand = (type: ComponentType) => {
    const state = ctx.store.getState();
    const page = state.template.pages.find(p => p.id === state.currentPageId);
    if (!page) return;
    const targetBand = page.bands.find(b => b.id === state.selectedBandId)
      ?? page.bands.find(b => b.type === 'data')
      ?? page.bands[0];
    if (!targetBand) return;
    const comp = createDefaultComponent(type, 10, 8);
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
      const q = paletteQuery.trim().toLowerCase();
      const filtered = q
        ? COMPONENT_TYPES.filter(item => t(item.labelKey as DesignerMessageKey).toLowerCase().includes(q) || item.type.includes(q))
        : COMPONENT_TYPES;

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
                dblclick: () => addComponentToCurrentBand(item.type),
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

    const treeContainer = h('div', { className: 'rd-dictionary-tree' });

    const buildFieldTreeNodes = (dataSourceId: string, nodes: FieldPathTreeNode[]): TreeNodeData[] => nodes.map(node => {
      if (!node.field) {
        return {
          key: `ds:${dataSourceId}:${node.path}`,
          label: node.label,
          content: h(
            'span',
            { className: 'rd-dictionary-node' },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-folder', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: node.label }),
          ),
          children: buildFieldTreeNodes(dataSourceId, node.children ?? []),
        };
      }
      const expr = formatDataFieldExpression(dataSourceId, node.path);
      return {
        key: `ds:${dataSourceId}:${node.path}`,
        label: expr,
        draggable: true,
        onDragStart: ev => {
          ev.dataTransfer?.setData('fieldBinding', JSON.stringify({
            dataSourceId,
            fieldName: node.path,
            fieldType: node.field?.type ?? 'string',
            label: node.label,
          }));
        },
        content: h(
          'span',
          { className: 'rd-dictionary-node rd-dictionary-node-field', title: expr },
          h('span', { className: `rd-dictionary-glyph ${fieldGlyphClass(node.field.type)}`, attrs: { 'aria-hidden': 'true' } }),
          h('span', { text: expr }),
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
        dictExpanded.add(`ds:${ds.id}`);
        return {
          key: `ds:${ds.id}`,
          label: ds.name || ds.id,
          content: h(
            'span',
            { className: 'rd-dictionary-node' },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-datasource', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: ds.name || ds.id }),
          ),
          children: buildFieldTreeNodes(ds.id, buildFieldPathTree(ds)),
        };
      });

      const sysNodes: TreeNodeData[] = catalog.variables.map(v => {
        const insertText = v.insertText ?? v.name;
        return {
          key: `sys:${v.name}`,
          label: insertText,
          draggable: true,
          onDragStart: ev => ev.dataTransfer?.setData('expressionBinding', insertText),
          content: h(
            'span',
            { className: 'rd-dictionary-node rd-dictionary-node-field', title: insertText },
            h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-system', attrs: { 'aria-hidden': 'true' } }),
            h('span', { text: v.name }),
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
            .map(fn => ({
              key: `fn:${fn.name}`,
              label: fn.name,
              draggable: true,
              onDragStart: (ev: DragEvent) => ev.dataTransfer?.setData('expressionBinding', fn.insertText),
              content: h(
                'span',
                { className: 'rd-dictionary-node rd-dictionary-node-field', title: fn.signature },
                h('span', { className: 'rd-dictionary-glyph rd-dictionary-glyph-function', attrs: { 'aria-hidden': 'true' } }),
                h('span', { text: fn.name }),
              ),
            })),
        };
      }).filter(c => (c.children?.length ?? 0) > 0);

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
    wrap.appendChild(treeContainer);
    return wrap;
  };

  const renderReportTree = (): HTMLElement => {
    const t = ctx.t;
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

      const pageNodes: TreeNodeData[] = template.pages.map((page, pageIndex) => {
        const pageKey = `page:${page.id}`;
        reportTreeExpanded.add(pageKey);
        const bandNodes: TreeNodeData[] = page.bands.map((band, bandIndex) => {
          const bandKey = `band:${band.id}`;
          reportTreeExpanded.add(bandKey);
          const bandLabel = getBandDisplayName(band, bandIndex + 1);
          const compNodes: TreeNodeData[] = band.components
            .map(comp => {
              const compLabel = comp.name || `${getComponentNamePrefix(comp.type)}${comp.id.slice(0, 4)}`;
              return {
                key: `comp:${comp.id}`,
                label: compLabel,
                content: h(
                  'span',
                  { className: 'rd-report-tree-node-main' },
                  h('span', { className: `rd-report-tree-glyph rd-report-tree-glyph-${comp.type}`, attrs: { 'aria-hidden': 'true' } }),
                  h('span', { text: compLabel }),
                ),
                onClick: () => {
                  const st = ctx.store.getState();
                  st.setCurrentPage(page.id);
                  st.selectBand(null);
                  st.selectComponents([comp.id]);
                },
              };
            })
            .filter(item => !q || item.label.toLowerCase().includes(q));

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
              st.selectBand(band.id);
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
            st.selectBand(null);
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
  let lastSelectionKey = '';

  const renderTabsAndBody = (force = false) => {
    const t = ctx.t;
    const state = ctx.store.getState();
    const selectionKey = `${state.currentPageId}|${state.selectedBandId ?? ''}|${state.selectedComponentIds.join(',')}`;
    if (!force && state.template === lastTemplateRef && selectionKey === lastSelectionKey) {
      return;
    }
    lastTemplateRef = state.template;
    lastSelectionKey = selectionKey;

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
  };

  disposables.add(ctx.store.subscribe(() => renderTabsAndBody(false)));
  disposables.add(ctx.onLocaleChange(() => renderTabsAndBody(true)));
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
