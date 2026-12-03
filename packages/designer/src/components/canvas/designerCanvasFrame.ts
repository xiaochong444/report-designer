import { createViewer, type ViewerInstance } from '@report-designer/viewer';
import type { EventLogEntry, RenderReportOptions, ReportTemplate } from '@report-designer/core';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { openFloatingMenu } from '../../ui/controls';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';
import { createCanvasView, type CanvasViewInstance } from './canvasView';

export interface DesignerCanvasFrameOptions {
  subreports?: Record<string, ReportTemplate>;
  enableCharts?: boolean;
  expressionExtensions?: ExpressionCatalogExtensions;
  expressionVariables?: RenderReportOptions['expressionVariables'];
  expressionFunctions?: RenderReportOptions['expressionFunctions'];
  onSave?: (template: ReportTemplate) => void | Promise<void>;
  onEventLogSelect?: (entry: EventLogEntry) => void;
}

export interface DesignerCanvasFrameInstance {
  readonly element: HTMLElement;
  scrollToComponent: (componentId: string) => void;
  update: (options: DesignerCanvasFrameOptions) => void;
  destroy: () => void;
}

export function createDesignerCanvasFrame(
  ctx: DesignerContext,
  initialOptions: DesignerCanvasFrameOptions = {},
): DesignerCanvasFrameInstance {
  const disposables = new DisposableStore();
  let options = { ...initialOptions };
  let activeMode: 'design' | 'preview' | null = null;
  let canvasInstance: CanvasViewInstance | null = null;
  let viewerInstance: ViewerInstance | null = null;
  let pageTabsEl: HTMLDivElement | null = null;
  let renamingPageId: string | null = null;
  let savedCanvasScroll = { left: 0, top: 0 };

  const main = h('main', {
    className: 'rd-canvas-frame',
    attrs: { 'data-testid': 'designer-canvas-frame' },
  });

  const getRuntimeFunctions = () => ({
    ...resolveExpressionCatalog(options.expressionExtensions).runtimeFunctions,
    ...(options.expressionFunctions ?? {}),
  });

  const cleanupView = () => {
    if (canvasInstance) {
      savedCanvasScroll = {
        left: canvasInstance.element.scrollLeft,
        top: canvasInstance.element.scrollTop,
      };
    }
    canvasInstance?.destroy();
    canvasInstance = null;
    viewerInstance?.destroy();
    viewerInstance = null;
    pageTabsEl = null;
    main.textContent = '';
  };

  // Global F5 shortcut to toggle back from Preview to Design
  disposables.on(window, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'F5' && activeMode === 'preview') {
      e.preventDefault();
      ctx.store.getState().setMode('design');
    }
  });

  const renderPageTabs = () => {
    if (!pageTabsEl) return;
    if (renamingPageId && pageTabsEl.querySelector('.rd-page-tab-input')) return;
    const isEn = ctx.getLocale() === 'en-US';
    const st = ctx.store.getState();
    pageTabsEl.textContent = '';

    st.template.pages.forEach((page, idx) => {
      const isActive = page.id === st.currentPageId;
      const defaultName = page.name || (isEn ? `Page ${idx + 1}` : `页面 ${idx + 1}`);

      if (renamingPageId === page.id) {
        const input = h('input', {
          className: 'rd-page-tab-input',
          attrs: { value: defaultName, 'aria-label': isEn ? 'Rename Page' : '重命名页面' },
        }) as HTMLInputElement;
        input.value = defaultName;
        const commit = () => {
          renamingPageId = null;
          if (input.value.trim()) ctx.store.getState().renamePage(page.id, input.value.trim());
          renderPageTabs();
        };
        input.addEventListener('blur', commit);
        input.addEventListener('keydown', ev => {
          if (ev.key === 'Enter') commit();
          if (ev.key === 'Escape') {
            renamingPageId = null;
            renderPageTabs();
          }
        });
        pageTabsEl!.appendChild(input);
        window.setTimeout(() => { input.focus(); input.select(); }, 0);
        return;
      }

      const tabBtn = h('button', {
        className: `rd-page-tab${isActive ? ' is-active' : ''}`,
        text: defaultName,
        title: isEn ? 'Click to switch, double-click to rename, right-click for menu' : '单击切换，双击重命名，右键管理页面',
        attrs: { type: 'button', 'data-testid': `designer-page-tab-${idx}` },
        on: {
          click: () => {
            const store = ctx.store.getState();
            store.setCurrentPage(page.id);
            store.selectComponents([]);
            store.selectBand(null);
            store.selectTableCell(null);
          },
          dblclick: () => {
            renamingPageId = page.id;
            renderPageTabs();
          },
          contextmenu: (rawEv: Event) => {
            const ev = rawEv as MouseEvent;
            ev.preventDefault();
            openFloatingMenu({
              x: ev.clientX,
              y: Math.max(8, ev.clientY - 105),
              items: [
                {
                  key: 'rename',
                  label: isEn ? 'Rename Page' : '重命名页面',
                  onClick: () => { renamingPageId = page.id; renderPageTabs(); },
                },
                {
                  key: 'duplicate',
                  label: isEn ? 'Duplicate Page' : '复制页面',
                  onClick: () => ctx.store.getState().duplicatePage(page.id),
                },
                {
                  key: 'delete',
                  label: isEn ? 'Delete Page' : '删除页面',
                  danger: true,
                  disabled: st.template.pages.length <= 1,
                  onClick: () => ctx.store.getState().deletePage(page.id),
                },
              ],
            });
          },
        },
      });
      pageTabsEl!.appendChild(tabBtn);
    });

    pageTabsEl.appendChild(
      h('button', {
        className: 'rd-page-tab-add',
        text: '+',
        title: isEn ? 'Add Page' : '新增页面',
        attrs: { type: 'button', 'aria-label': isEn ? 'Add Page' : '新增页面', 'data-testid': 'designer-add-page-btn' },
        on: { click: () => ctx.store.getState().addPage() },
      }),
    );
  };

  const handleViewerEventLogSelect = (entry: EventLogEntry) => {
    if (options.onEventLogSelect) {
      options.onEventLogSelect(entry);
      return;
    }
    const st = ctx.store.getState();
    st.setMode('design');
    if (entry.ownerType && entry.ownerId && entry.eventName) {
      st.openEventEditorTarget({
        ownerType: entry.ownerType,
        ownerId: entry.ownerId,
        eventName: entry.eventName,
        line: entry.line,
        column: entry.column,
      });
    }
  };

  const sync = () => {
    const st = ctx.store.getState();
    const mode = st.mode;

    if (mode !== activeMode) {
      cleanupView();
      activeMode = mode;
      if (mode === 'preview') {
        main.className = 'rd-canvas-frame rd-canvas-frame-preview';
        const previewHost = h('div', { className: 'rd-preview-workspace' });
        main.appendChild(previewHost);
        viewerInstance = createViewer(previewHost, {
          template: st.template,
          data: st.dataSources,
          locale: ctx.getLocale(),
          subreports: options.subreports,
          expressionVariables: options.expressionVariables,
          expressionFunctions: getRuntimeFunctions(),
          onEventLogSelect: handleViewerEventLogSelect,
        });
      } else {
        main.className = 'rd-canvas-frame';
        const workspace = h('div', { className: 'rd-canvas-workspace' });
        pageTabsEl = h('div', { className: 'rd-page-tabs', attrs: { 'data-testid': 'designer-page-tabs' } });
        main.appendChild(workspace);
        main.appendChild(pageTabsEl);
        canvasInstance = createCanvasView(ctx, {
          enableCharts: options.enableCharts,
          expressionExtensions: options.expressionExtensions,
          onSave: options.onSave,
        });
        workspace.appendChild(canvasInstance.element);
        canvasInstance.element.scrollLeft = savedCanvasScroll.left;
        canvasInstance.element.scrollTop = savedCanvasScroll.top;
        renderPageTabs();
      }
      return;
    }

    if (mode === 'preview' && viewerInstance) {
      viewerInstance.update({
        template: st.template,
        data: st.dataSources,
        locale: ctx.getLocale(),
        subreports: options.subreports,
        expressionVariables: options.expressionVariables,
        expressionFunctions: getRuntimeFunctions(),
        onEventLogSelect: handleViewerEventLogSelect,
      });
    } else if (mode === 'design') {
      renderPageTabs();
    }
  };

  disposables.add(ctx.store.subscribe(sync));
  disposables.add(ctx.onLocaleChange(sync));
  sync();

  return {
    element: main,
    scrollToComponent(componentId) {
      canvasInstance?.scrollToComponent(componentId);
    },
    update(next) {
      options = { ...options, ...next };
      canvasInstance?.update({
        enableCharts: options.enableCharts,
        expressionExtensions: options.expressionExtensions,
        onSave: options.onSave,
      });
      sync();
    },
    destroy() {
      cleanupView();
      disposables.dispose();
      main.remove();
    },
  };
}
