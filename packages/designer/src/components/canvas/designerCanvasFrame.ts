import { createViewer, type ViewerInstance } from '@report-designer/viewer';
import type { RenderReportOptions, ReportTemplate } from '@report-designer/core';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';
import { createCanvasView, type CanvasViewInstance } from './canvasView';

export interface DesignerCanvasFrameOptions {
  subreports?: Record<string, ReportTemplate>;
  expressionExtensions?: ExpressionCatalogExtensions;
  expressionVariables?: RenderReportOptions['expressionVariables'];
  expressionFunctions?: RenderReportOptions['expressionFunctions'];
}

export interface DesignerCanvasFrameInstance {
  readonly element: HTMLElement;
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

  const main = h('main', {
    className: 'rd-canvas-frame',
    attrs: { 'data-testid': 'designer-canvas-frame' },
  });

  const getRuntimeFunctions = () => ({
    ...resolveExpressionCatalog(options.expressionExtensions).runtimeFunctions,
    ...(options.expressionFunctions ?? {}),
  });

  const cleanupView = () => {
    canvasInstance?.destroy();
    canvasInstance = null;
    viewerInstance?.destroy();
    viewerInstance = null;
    main.textContent = '';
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
        });
      } else {
        main.className = 'rd-canvas-frame';
        const workspace = h('div', { className: 'rd-canvas-workspace' });
        main.appendChild(workspace);
        canvasInstance = createCanvasView(ctx);
        workspace.appendChild(canvasInstance.element);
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
      });
    }
  };

  disposables.add(ctx.store.subscribe(sync));
  disposables.add(ctx.onLocaleChange(sync));
  sync();

  return {
    element: main,
    update(next) {
      options = { ...options, ...next };
      sync();
    },
    destroy() {
      cleanupView();
      disposables.dispose();
      main.remove();
    },
  };
}
