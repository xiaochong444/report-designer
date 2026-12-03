import type { EventEditorDataContractInput, EventMap } from '@report-designer/core';
import type { DesignerContext } from '../../ui/dom';
import { h } from '../../ui/dom';
import { createButton, createInput, createSwitch, createTree, openModal, type ModalController, type TreeNodeData } from '../../ui/controls';
import {
  buildEventExampleItems,
  chooseInitialEvent,
  eventNamesByTarget,
  normalizeEvent,
  updateEventMap,
  validateDesignerScript,
  type DesignerEventName,
  type EventTargetType,
} from './event-editor-utils';
import { getDefaultHelperCompletionItems, type EventCompletionComponentItem } from './event-script-monaco';
import { createEventScriptMonacoHost, type EventScriptEditorDiagnostics } from './eventScriptMonacoHost';

export interface EventTreeItem {
  key: string;
  title: string;
  name?: string;
  type?: string;
  insertable?: boolean;
  children?: EventTreeItem[];
}

export interface OpenEventEditorDialogOptions {
  ctx: DesignerContext;
  targetType: EventTargetType;
  events?: EventMap<string>;
  initialEventName?: string;
  initialCursor?: { line?: number; column?: number };
  dataContext?: EventEditorDataContractInput;
  dictionaryItems?: EventTreeItem[];
  componentItems?: EventTreeItem[];
  textItems?: EventCompletionComponentItem[];
  imageItems?: EventCompletionComponentItem[];
  tableItems?: EventCompletionComponentItem[];
  barcodeItems?: EventCompletionComponentItem[];
  qrcodeItems?: EventCompletionComponentItem[];
  checkboxItems?: EventCompletionComponentItem[];
  richtextItems?: EventCompletionComponentItem[];
  chartItems?: EventCompletionComponentItem[];
  lineItems?: EventCompletionComponentItem[];
  shapeItems?: EventCompletionComponentItem[];
  pageNumberItems?: EventCompletionComponentItem[];
  dateTimeItems?: EventCompletionComponentItem[];
  panelItems?: EventCompletionComponentItem[];
  onSave: (events: EventMap<string>) => void;
  onCancel?: () => void;
}

interface SideItem {
  key: string;
  label: string;
  insertText?: string;
  searchText: string;
  children?: SideItem[];
}

function chooseDialogInitialEvent(
  targetType: EventTargetType,
  events?: EventMap<string>,
  initialEventName?: string,
): DesignerEventName {
  const names = eventNamesByTarget[targetType];
  if (initialEventName && names.includes(initialEventName as DesignerEventName)) {
    return initialEventName as DesignerEventName;
  }
  return chooseInitialEvent(targetType, events);
}

function filterSideTree(items: SideItem[], query: string): SideItem[] {
  if (!query) return items;
  return items
    .map(item => {
      const children = item.children ? filterSideTree(item.children, query) : [];
      if (item.searchText.includes(query) || children.length > 0) {
        return { ...item, children };
      }
      return null;
    })
    .filter(Boolean) as SideItem[];
}

export function openEventEditorDialog(options: OpenEventEditorDialogOptions): ModalController {
  const { ctx, targetType, onSave, onCancel } = options;
  const t = ctx.t;
  const dialogTitle = targetType === 'page'
    ? t('events.pageTitle')
    : targetType === 'report'
      ? t('events.reportTitle')
      : t('events.title');

  let active: DesignerEventName = chooseDialogInitialEvent(targetType, options.events, options.initialEventName);
  let drafts: EventMap<string> = { ...(options.events ?? {}) };
  let errors: string[] = [];
  let editorDiagnostics: EventScriptEditorDiagnostics = { blocking: [], warnings: [] };
  let search = '';
  let fullscreen = false;
  const expandedKeys = new Set<string>(['helpers', 'dictionary', 'components', 'examples']);

  const helperItems = getDefaultHelperCompletionItems(key => t(key as any));
  let exampleItems = buildEventExampleItems(targetType, active, key => t(key as any));

  // Auto-populate dictionaryItems and componentItems from store template when not explicitly provided
  const tpl = ctx.store.getState().template;
  const resolvedDictionaryItems: EventTreeItem[] = (options.dictionaryItems && options.dictionaryItems.length > 0)
    ? options.dictionaryItems
    : [
        ...(tpl.dataSources ?? []).map(ds => ({
          key: `ds:${ds.id}`,
          title: ds.name || ds.id,
          children: [
            ...(ds.schema ?? ds.fields ?? []).map(f => ({
              key: `f:${ds.id}:${f.name}`,
              title: f.label ? `${f.label} (${f.name})` : f.name,
              name: `ctx.row?.['${f.name}']`,
              insertable: true,
            })),
            ...(ds.calculatedColumns ?? []).map(c => ({
              key: `c:${ds.id}:${c.id}`,
              title: `${c.label || c.name} (fx)`,
              name: `ctx.row?.['${c.name}']`,
              insertable: true,
            })),
          ],
        })),
        ...((tpl.parameters?.length ?? 0) > 0
          ? [{
              key: 'params',
              title: ctx.getLocale() === 'en-US' ? 'Parameters' : '报表参数',
              children: tpl.parameters.map(p => ({
                key: `p:${p.id}`,
                title: p.label || p.name,
                name: `ctx.parameters?.['${p.name}']`,
                insertable: true,
              })),
            }]
          : []),
      ];

  const resolvedComponentItems: EventTreeItem[] = (options.componentItems && options.componentItems.length > 0)
    ? options.componentItems
    : tpl.pages.flatMap((p, pIdx) =>
        p.bands.map((b, bIdx) => ({
          key: `band:${p.id}:${b.id}`,
          title: `${p.name || `P${pIdx + 1}`} / ${b.name || `${b.type}#${bIdx + 1}`}`,
          children: b.components.map(c => ({
            key: `comp:${c.id}`,
            title: `${c.name || c.id} (${c.type})`,
            name: `ctx.getComponent('${c.name || c.id}')`,
            insertable: true,
          })),
        })).filter(b => b.children.length > 0),
      );

  const root = h('div', { className: 'rd-event-editor' });
  const rail = h('div', { className: 'rd-event-editor-rail' });
  const main = h('div', { className: 'rd-event-editor-main' });
  const toolbar = h('div', { className: 'rd-event-editor-toolbar' });
  const footer = h('div', { className: 'rd-event-editor-footer' });
  const browser = h('div', { className: 'rd-event-editor-browser' });
  const treeHost = h('div', { className: 'rd-event-editor-browser-tree' });

  const getActiveDraft = () => normalizeEvent(drafts[active]);

  const setActiveDraft = (patch: Partial<{ enabled: boolean; script: string }>) => {
    const current = getActiveDraft();
    drafts = updateEventMap(drafts, active, { ...current, ...patch });
    errors = [];
    renderFooter();
    renderRail();
  };

  const renderFooter = () => {
    footer.textContent = '';
    const allErrors = [...errors, ...editorDiagnostics.blocking];
    if (allErrors.length > 0) {
      footer.appendChild(h('div', { className: 'rd-ui-alert rd-ui-alert-error', text: allErrors[0] }));
      return;
    }
    if (editorDiagnostics.warnings.length > 0) {
      footer.appendChild(h('div', { className: 'rd-ui-alert rd-ui-alert-warning', text: editorDiagnostics.warnings[0] }));
      return;
    }
    footer.textContent = t('events.validationPassed');
  };

  const editorHost = createEventScriptMonacoHost({
    ariaLabel: `${active} ${t('events.script')}`,
    value: getActiveDraft().script,
    targetType,
    eventName: active,
    helperItems,
    dataContext: options.dataContext,
    dictionaryItems: resolvedDictionaryItems,
    componentItems: resolvedComponentItems,
    textItems: options.textItems,
    imageItems: options.imageItems,
    tableItems: options.tableItems,
    barcodeItems: options.barcodeItems,
    qrcodeItems: options.qrcodeItems,
    checkboxItems: options.checkboxItems,
    richtextItems: options.richtextItems,
    chartItems: options.chartItems,
    lineItems: options.lineItems,
    shapeItems: options.shapeItems,
    pageNumberItems: options.pageNumberItems,
    dateTimeItems: options.dateTimeItems,
    panelItems: options.panelItems,
    exampleItems,
    initialCursor: options.initialCursor,
    diagnosticLineLabel: t('events.diagnosticLine'),
    onChange: script => setActiveDraft({ script }),
    onDiagnostics: diag => {
      editorDiagnostics = diag;
      renderFooter();
    },
  });

  const renderToolbar = () => {
    toolbar.textContent = '';
    const activeDraft = getActiveDraft();
    toolbar.appendChild(
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 8 } },
        h('span', { text: t('events.enabled'), style: { fontWeight: 500 } }),
        createSwitch({
          ariaLabel: t('events.enabled'),
          checked: activeDraft.enabled,
          onChange: enabled => setActiveDraft({ enabled }),
        }),
      ),
    );
  };

  const renderRail = () => {
    rail.textContent = '';
    const names = eventNamesByTarget[targetType];
    for (const name of names) {
      const eventItem = drafts[name];
      const hasScript = Boolean(eventItem?.script?.trim());
      const btn = h(
        'button',
        {
          className: `rd-expression-rail-item${active === name ? ' rd-expression-rail-item-active' : ''}`,
          style: { width: '100%', minHeight: 34, marginBottom: 4 },
          attrs: { type: 'button' },
          on: {
            click: () => {
              active = name;
              exampleItems = buildEventExampleItems(targetType, active, key => t(key as any));
              editorHost.setValue(getActiveDraft().script, active);
              renderToolbar();
              renderRail();
              renderTree();
              renderFooter();
            },
          },
        },
        h('span', { text: name, style: { flex: 1, fontSize: 12 } }),
        hasScript ? h('span', { text: '●', style: { color: eventItem?.enabled ? '#1677ff' : '#9ca3af', fontSize: 10 } }) : null,
      );
      rail.appendChild(btn);
    }
  };

  const convertEventTree = (items: EventTreeItem[], prefix: string): SideItem[] => items.map(item => ({
    key: `${prefix}:${item.key}`,
    label: item.title,
    insertText: item.insertable ? item.name ?? item.title : undefined,
    searchText: `${item.title} ${item.name ?? ''}`.toLowerCase(),
    children: item.children ? convertEventTree(item.children, prefix) : undefined,
  }));

  const buildSideItems = (): SideItem[] => {
    const items: SideItem[] = [
      {
        key: 'helpers',
        label: t('events.contextHelpers'),
        searchText: 'helpers',
        children: helperItems.map(item => ({
          key: `helper:${item.label}`,
          label: item.label,
          insertText: item.insertText,
          searchText: `${item.label} ${item.detail ?? ''}`.toLowerCase(),
        })),
      },
    ];
    if (resolvedDictionaryItems.length > 0) {
      items.push({
        key: 'dictionary',
        label: t('events.fields'),
        searchText: 'dictionary fields',
        children: convertEventTree(resolvedDictionaryItems, 'dict'),
      });
    }
    if (resolvedComponentItems.length > 0) {
      items.push({
        key: 'components',
        label: t('events.components'),
        searchText: 'components',
        children: convertEventTree(resolvedComponentItems, 'comp'),
      });
    }
    if (exampleItems.length > 0) {
      items.push({
        key: 'examples',
        label: t('events.scriptTemplates'),
        searchText: 'examples templates',
        children: exampleItems.map(item => ({
          key: `ex:${item.label}`,
          label: item.label,
          insertText: item.insertText,
          searchText: `${item.label} ${item.detail ?? ''}`.toLowerCase(),
        })),
      });
    }
    return items;
  };

  const toTreeNodes = (items: SideItem[]): TreeNodeData[] => items.map(item => ({
    key: item.key,
    label: item.label,
    content: h('div', { className: 'rd-event-editor-tree-node', text: item.label }),
    children: item.children ? toTreeNodes(item.children) : undefined,
    onDoubleClick: () => {
      if (item.insertText) {
        editorHost.insertText(item.insertText);
      }
    },
  }));

  const renderTree = () => {
    treeHost.textContent = '';
    const filtered = filterSideTree(buildSideItems(), search.trim().toLowerCase());
    treeHost.appendChild(
      createTree({
        nodes: toTreeNodes(filtered),
        expandedKeys,
        onToggleExpand: () => renderTree(),
      }),
    );
  };

  main.appendChild(toolbar);
  main.appendChild(editorHost.element);
  main.appendChild(footer);

  browser.appendChild(
    createInput({
      placeholder: t('common.search'),
      ariaLabel: t('common.search'),
      onInput: val => {
        search = val;
        renderTree();
      },
    }),
  );
  browser.appendChild(treeHost);

  root.appendChild(rail);
  root.appendChild(main);
  root.appendChild(browser);

  renderRail();
  renderToolbar();
  renderTree();
  renderFooter();

  let modal: ModalController;
  const cleanup = () => {
    editorHost.destroy();
    modal.close();
  };

  const fullscreenBtn = createButton({
    icon: 'fullscreen',
    variant: 'text',
    ariaLabel: t('events.fullscreen'),
    onClick: () => {
      fullscreen = !fullscreen;
      root.classList.toggle('rd-event-editor-fullscreen', fullscreen);
      modal.setFullscreen(fullscreen);
    },
  });

  const cancelBtn = createButton({
    label: t('events.cancel'),
    onClick: () => {
      cleanup();
      onCancel?.();
    },
  });

  const saveBtn = createButton({
    label: t('events.apply'),
    variant: 'primary',
    onClick: () => {
      const validationErrors: string[] = [];
      for (const [eventName, eventScript] of Object.entries(drafts)) {
        if (!eventScript?.script?.trim()) continue;
        const result = validateDesignerScript(eventScript.script);
        if (result.length > 0) {
          validationErrors.push(`${eventName}: ${result.join('; ')}`);
        }
      }
      if (validationErrors.length > 0 || editorDiagnostics.blocking.length > 0) {
        errors = validationErrors;
        renderFooter();
        return;
      }
      cleanup();
      onSave(drafts);
    },
  });

  modal = openModal({
    title: dialogTitle,
    width: 960,
    body: root,
    headerExtra: [fullscreenBtn],
    footer: [cancelBtn, saveBtn],
    onClose: () => {
      cleanup();
      onCancel?.();
    },
  });

  return modal;
}
