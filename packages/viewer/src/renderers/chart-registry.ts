import type { RenderChart, RenderComponentBox, RenderDocument } from '@report-designer/core';

const MM_TO_PX = 96 / 25.4;

export interface ChartSize {
  width: number;
  height: number;
}

export interface MountedChartHandle {
  readonly container: HTMLElement;
  update: (chart: RenderChart, size: ChartSize) => void;
  destroy: () => void;
}

export interface ChartRendererAdapter {
  readonly name: string;
  mountChart: (
    chart: RenderChart,
    options: ChartSize & { ownerDocument: Document },
  ) => MountedChartHandle;
  renderChartSnapshot?: (
    chart: RenderChart,
    options: ChartSize,
  ) => Promise<string | undefined>;
}

export type ChartRendererListener = (adapter: ChartRendererAdapter | null) => void;

let activeChartRenderer: ChartRendererAdapter | null = null;
const listeners = new Set<ChartRendererListener>();

function notifyListeners(): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener(activeChartRenderer);
    } catch {
      // ignore listener errors so one consumer never blocks others
    }
  }
}

/**
 * Register a chart renderer adapter (e.g. from `@report-designer/chart`) so
 * `@report-designer/viewer` can render interactive charts and export PDF/print snapshots.
 * Returns a disposer function that unregisters this adapter.
 */
export function registerChartRenderer(adapter: ChartRendererAdapter): () => void {
  const changed = activeChartRenderer !== adapter;
  activeChartRenderer = adapter;
  if (changed) {
    notifyListeners();
  }
  return () => {
    unregisterChartRenderer(adapter);
  };
}

/**
 * Unregister the active chart renderer (or only if it matches `adapter`).
 */
export function unregisterChartRenderer(adapter?: ChartRendererAdapter): void {
  if (adapter && activeChartRenderer !== adapter) {
    return;
  }
  if (activeChartRenderer === null) {
    return;
  }
  activeChartRenderer = null;
  notifyListeners();
}

export function getChartRenderer(): ChartRendererAdapter | null {
  return activeChartRenderer;
}

export function hasChartRenderer(): boolean {
  return activeChartRenderer !== null;
}

export function onChartRendererChange(listener: ChartRendererListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isJsdom(): boolean {
  return typeof window !== 'undefined' && window.navigator.userAgent.toLowerCase().includes('jsdom');
}

function documentHasCharts(renderDocument: RenderDocument): boolean {
  const checkBox = (box: RenderComponentBox): boolean => {
    if (box.type === 'chart') return true;
    if ('children' in box && Array.isArray(box.children)) {
      return box.children.some(checkBox);
    }
    return false;
  };
  return renderDocument.pages.some(page =>
    page.items.some(band => band.components.some(checkBox)),
  );
}

/**
 * Resolve offscreen PNG snapshots for chart components using the registered
 * chart renderer adapter (used by PDF export and browser print).
 * When no chart renderer is registered or no chart exists, returns `renderDocument` untouched.
 */
export async function resolveChartSnapshots(renderDocument: RenderDocument): Promise<RenderDocument> {
  const renderer = activeChartRenderer;
  if (!renderer?.renderChartSnapshot) {
    return renderDocument;
  }
  if (typeof window === 'undefined' || !window.document?.body || isJsdom()) {
    return renderDocument;
  }
  if (!documentHasCharts(renderDocument)) {
    return renderDocument;
  }

  const renderSnapshot = renderer.renderChartSnapshot;

  const resolveBox = async (component: RenderComponentBox): Promise<RenderComponentBox> => {
    if (component.type === 'chart') {
      const chart = component as RenderChart;
      if (chart.imageDataUrl) {
        return chart;
      }
      const width = Math.max(1, Math.round(chart.width * MM_TO_PX));
      const height = Math.max(1, Math.round(chart.height * MM_TO_PX));
      try {
        const imageDataUrl = await renderSnapshot(chart, { width, height });
        return imageDataUrl ? { ...chart, imageDataUrl } : chart;
      } catch {
        return chart;
      }
    }

    if ('children' in component && Array.isArray(component.children)) {
      return {
        ...component,
        children: await Promise.all(component.children.map(resolveBox)),
      };
    }

    return component;
  };

  return {
    ...renderDocument,
    pages: await Promise.all(renderDocument.pages.map(async page => ({
      ...page,
      items: await Promise.all(page.items.map(async band => ({
        ...band,
        components: await Promise.all(band.components.map(resolveBox)),
      }))),
    }))),
  };
}
