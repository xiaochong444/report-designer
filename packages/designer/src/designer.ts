import {
  expandJsonDataBySources,
  mergeInferredDataSources,
  type RenderReportOptions,
  type ReportTemplate,
} from '@report-designer/core';
import { createDesignerI18n, type DesignerI18n, type DesignerLocale, type DesignerMessageKey } from './i18n';
import {
  createDesignerStore,
  type DesignerEventNavigationTarget,
  type DesignerStore,
} from './store/designer-store';
import type { ExpressionCatalogExtensions } from './expression/expression-catalog';
import { saveTemplate, saveTemplateAsJson, type DesignerSaveHandler } from './components/template-save';
import { openTemplate } from './components/template-open';
import { createDesignerShell } from './components/shell/designerShell';
import type { DesignerContext } from './ui/dom';
import { ensureDesignerStyles } from './ui/styles';

export interface DesignerOptions {
  /** Optional initial template to load */
  template?: ReportTemplate;
  /** Optional data to bind to the template */
  data?: unknown;
  /** Optional local subreport templates keyed by subreport template key/name */
  subreports?: Record<string, ReportTemplate>;
  /** Emits the current in-designer template so hosts can preview or persist draft edits. */
  onTemplateChange?: (template: ReportTemplate) => void;
  /** Called when the built-in save command is used. Defaults to downloading the JSON template. */
  onSave?: DesignerSaveHandler;
  /** Controls whether the built-in quick access close button is shown. */
  showClose?: boolean;
  /** Called when the built-in quick access close button is clicked. */
  onClose?: () => void;
  /**
   * Controls whether the Chart component appears in the designer palette/insert menus.
   * Defaults to auto-detection via `hasChartRenderer()` from `@report-designer/viewer`
   * (enabled automatically when `@report-designer/chart` is registered).
   */
  enableCharts?: boolean;
  locale?: DesignerLocale;
  expressionExtensions?: ExpressionCatalogExtensions;
  expressionVariables?: RenderReportOptions['expressionVariables'];
  expressionFunctions?: RenderReportOptions['expressionFunctions'];
  eventNavigationTarget?: DesignerEventNavigationTarget;
  className?: string;
  /** Optional external store instance (defaults to an isolated per-designer store). */
  store?: DesignerStore;
}

export interface DesignerInstance {
  readonly element: HTMLDivElement;
  readonly store: DesignerStore;
  update: (options: Partial<DesignerOptions>) => void;
  setTemplate: (template: ReportTemplate) => void;
  getTemplate: () => ReportTemplate;
  setData: (data: unknown) => void;
  setLocale: (locale: DesignerLocale) => void;
  setMode: (mode: 'design' | 'preview') => void;
  navigateToEvent: (target: DesignerEventNavigationTarget) => void;
  undo: () => void;
  redo: () => void;
  save: () => void;
  saveAsJson: () => void;
  open: () => void;
  destroy: () => void;
}

function computeDataSignature(data: unknown): string {
  if (data == null) return '';
  if (Array.isArray(data)) return `array:${data.length}`;
  if (typeof data === 'object') return Object.keys(data as Record<string, unknown>).join('|');
  return typeof data;
}

function locateEventTarget(template: ReportTemplate, target: DesignerEventNavigationTarget): { pageId: string } | null {
  if (target.ownerType === 'report') {
    return template.pages[0] ? { pageId: template.pages[0].id } : null;
  }
  if (target.ownerType === 'page') {
    return template.pages.some(page => page.id === target.ownerId) ? { pageId: target.ownerId } : null;
  }
  for (const page of template.pages) {
    for (const band of page.bands) {
      if (target.ownerType === 'band' && band.id === target.ownerId) {
        return { pageId: page.id };
      }
      if (target.ownerType === 'component' && band.components.some(c => c.id === target.ownerId)) {
        return { pageId: page.id };
      }
    }
  }
  return null;
}

function buildNavigationKey(target: DesignerEventNavigationTarget): string {
  return [
    target.ownerType,
    target.ownerId,
    target.eventName,
    target.line ?? '',
    target.column ?? '',
    target.nonce ?? '',
  ].join(':');
}

export function createDesigner(container: HTMLElement, initialOptions: DesignerOptions = {}): DesignerInstance {
  const ownerDoc = container.ownerDocument ?? document;
  ensureDesignerStyles(ownerDoc);

  let options: DesignerOptions = { locale: 'zh-CN', showClose: true, ...initialOptions };
  const store = initialOptions.store ?? createDesignerStore(initialOptions.template);
  let i18n: DesignerI18n = createDesignerI18n(options.locale ?? 'zh-CN');
  const localeListeners = new Set<(locale: DesignerLocale) => void>();

  let loadedTemplateId: string | undefined;
  let loadedDataSignature: string | undefined;
  let handledNavKey: string | undefined;

  const ctx: DesignerContext = {
    store,
    doc: ownerDoc,
    getLocale: () => i18n.locale,
    getI18n: () => i18n,
    t: (key: DesignerMessageKey, values?: Record<string, string | number>) => i18n.t(key, values),
    onLocaleChange(listener) {
      localeListeners.add(listener);
      return () => localeListeners.delete(listener);
    },
  };

  const syncTemplateAndData = (forceTemplate = false) => {
    const dataSig = computeDataSignature(options.data);
    const baseDefs = options.template?.dataSources ?? store.getState().template.dataSources;
    const inferredDefs = mergeInferredDataSources({ dataSources: baseDefs } as ReportTemplate, options.data).dataSources;
    // Preserve Chinese field labels, explicit types, and calculatedColumns defined on named template dataSources
    const labelMap = new Map<string, string>();
    const typeMap = new Map<string, NonNullable<ReportTemplate['dataSources'][number]['fields']>[number]['type']>();
    const preservedCalcs: NonNullable<ReportTemplate['dataSources'][number]['calculatedColumns']> = [];
    for (const ds of baseDefs) {
      for (const f of ds.fields ?? []) {
        if (f.label) {
          labelMap.set(f.name, f.label);
          if (ds.id && ds.id !== 'root') labelMap.set(`${ds.id}.${f.name}`, f.label);
        }
        if (f.type) {
          typeMap.set(f.name, f.type);
          if (ds.id && ds.id !== 'root') typeMap.set(`${ds.id}.${f.name}`, f.type);
        }
      }
      if (ds.calculatedColumns?.length) {
        for (const col of ds.calculatedColumns) {
          if (!preservedCalcs.some(c => c.id === col.id || c.name === col.name)) {
            preservedCalcs.push({ ...col });
          }
        }
      }
    }
    const runtimeDataSources = inferredDefs.map((ds, idx) => ({
      ...ds,
      fields: (ds.fields ?? []).map(f => ({
        ...f,
        label: f.label || labelMap.get(f.name),
        type: typeMap.get(f.name) ?? f.type,
      })),
      ...(idx === 0 && preservedCalcs.length > 0
        ? {
            calculatedColumns: [
              ...(ds.calculatedColumns ?? []),
              ...preservedCalcs.filter(c => !(ds.calculatedColumns ?? []).some(e => e.id === c.id || e.name === c.name)),
            ],
          }
        : {}),
    }));

    if (options.template && (forceTemplate || loadedTemplateId !== options.template.id || loadedDataSignature !== dataSig)) {
      loadedTemplateId = options.template.id;
      loadedDataSignature = dataSig;
      store.getState().loadTemplate({ ...options.template, dataSources: runtimeDataSources });
    }
    if (options.data != null) {
      store.getState().setDataSources(expandJsonDataBySources(options.data, runtimeDataSources));
    }
  };

  const navigateToEvent = (target: DesignerEventNavigationTarget) => {
    const key = buildNavigationKey(target);
    if (handledNavKey === key) return;
    const currentTemplate = store.getState().template;
    const located = locateEventTarget(currentTemplate, target);
    if (!located) return;

    const st = store.getState();
    st.setCurrentPage(located.pageId);
    if (target.ownerType === 'component') {
      st.selectBand(null);
      st.selectComponents([target.ownerId]);
    } else if (target.ownerType === 'band') {
      st.selectComponents([]);
      st.selectBand(target.ownerId);
    } else {
      st.selectComponents([]);
      st.selectBand(null);
    }
    st.openEventEditorTarget(target);
    handledNavKey = key;
  };

  syncTemplateAndData(true);

  let previousTemplate = store.getState().template;
  const unsubTemplateChange = store.subscribe((state) => {
    if (state.template === previousTemplate) return;
    previousTemplate = state.template;
    options.onTemplateChange?.(state.template);
  });

  const shell = createDesignerShell(ctx, {
    className: options.className,
    subreports: options.subreports,
    expressionExtensions: options.expressionExtensions,
    expressionVariables: options.expressionVariables,
    expressionFunctions: options.expressionFunctions,
    onSave: options.onSave,
    showClose: options.showClose,
    onClose: options.onClose,
    enableCharts: options.enableCharts,
  });

  container.appendChild(shell.element);

  if (options.eventNavigationTarget) {
    navigateToEvent(options.eventNavigationTarget);
  }

  return {
    element: shell.element,
    store,
    update(partial) {
      const prevLocale = options.locale;
      const templateChanged = partial.template !== undefined && partial.template !== options.template;
      const dataChanged = partial.data !== undefined && partial.data !== options.data;
      options = { ...options, ...partial };

      if (partial.locale && partial.locale !== prevLocale) {
        i18n = createDesignerI18n(partial.locale);
        for (const listener of Array.from(localeListeners)) {
          listener(partial.locale);
        }
      }

      if (templateChanged || dataChanged) {
        syncTemplateAndData(templateChanged && partial.template?.id !== loadedTemplateId);
      }

      shell.update({
        className: options.className,
        subreports: options.subreports,
        expressionExtensions: options.expressionExtensions,
        expressionVariables: options.expressionVariables,
        expressionFunctions: options.expressionFunctions,
        onSave: options.onSave,
        showClose: options.showClose,
        onClose: options.onClose,
        enableCharts: options.enableCharts,
      });

      if (partial.eventNavigationTarget) {
        navigateToEvent(partial.eventNavigationTarget);
      }
    },
    setTemplate(template) {
      options = { ...options, template };
      syncTemplateAndData(true);
    },
    getTemplate: () => store.getState().template,
    setData(data) {
      options = { ...options, data };
      syncTemplateAndData(false);
    },
    setLocale(locale) {
      this.update({ locale });
    },
    setMode(mode) {
      store.getState().setMode(mode);
    },
    navigateToEvent,
    undo: () => store.getState().undo(),
    redo: () => store.getState().redo(),
    save: () => saveTemplate(store.getState().template, options.onSave),
    saveAsJson: () => saveTemplateAsJson(store.getState().template),
    open: () => openTemplate(tpl => store.getState().loadTemplate(tpl), { hasUnsavedChanges: false, t: ctx.t }),
    destroy() {
      unsubTemplateChange();
      localeListeners.clear();
      shell.destroy();
    },
  };
}

export const mountDesigner = createDesigner;
