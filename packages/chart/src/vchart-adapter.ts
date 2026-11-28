import type { RenderChart } from '@report-designer/core';
import {
  registerChartRenderer,
  unregisterChartRenderer,
  type ChartRendererAdapter,
  type ChartSize,
  type MountedChartHandle,
} from '@report-designer/viewer';
import { buildVChartSpec } from './chart-spec';

type VChartSpec = ReturnType<typeof buildVChartSpec>;

type VChartInstance = {
  renderAsync: () => Promise<unknown>;
  updateSpec?: (spec: VChartSpec, forceMerge?: boolean) => Promise<unknown>;
  getDataURL?: () => Promise<unknown>;
  release: () => void;
};

interface InternalMountedVChart extends MountedChartHandle {
  chartHost: HTMLDivElement;
  instance: VChartInstance | null;
  latestSpec: VChartSpec;
  canceled: boolean;
  failedOverlay?: HTMLDivElement;
}

function isDomNotFoundError(error: unknown): boolean {
  return (error instanceof DOMException && error.name === 'NotFoundError')
    || (error instanceof Error && (error.name === 'NotFoundError' || error.message.includes('not a child of this node')));
}

function releaseChartInstance(instance: VChartInstance | null): void {
  if (!instance) return;
  try {
    instance.release();
  } catch (error) {
    if (!isDomNotFoundError(error)) {
      throw error;
    }
  }
}

function removeChartHost(container: HTMLDivElement, chartHost: HTMLDivElement): void {
  if (chartHost.parentNode !== container) return;
  try {
    container.removeChild(chartHost);
  } catch (error) {
    if (!isDomNotFoundError(error)) {
      throw error;
    }
  }
}

function mountAsyncVChart(
  chart: RenderChart,
  size: ChartSize,
  ownerDocument: Document,
): MountedChartHandle {
  const container = ownerDocument.createElement('div');
  container.style.position = 'relative';
  container.style.width = '100%';
  container.style.height = '100%';

  const chartHost = ownerDocument.createElement('div');
  chartHost.setAttribute('data-testid', 'render-component-chart-vchart');
  chartHost.style.width = '100%';
  chartHost.style.height = '100%';
  container.appendChild(chartHost);

  const setFailed = (failed: boolean) => {
    if (failed) {
      if (!record.failedOverlay) {
        const overlay = ownerDocument.createElement('div');
        overlay.style.position = 'absolute';
        overlay.style.inset = '0';
        container.appendChild(overlay);
        record.failedOverlay = overlay;
      }
    } else if (record.failedOverlay) {
      record.failedOverlay.remove();
      record.failedOverlay = undefined;
    }
  };

  const initialSpec = buildVChartSpec(chart, size);

  const record: InternalMountedVChart = {
    container,
    chartHost,
    instance: null,
    latestSpec: initialSpec,
    canceled: false,
    update(nextChart, nextSize) {
      const nextSpec = buildVChartSpec(nextChart, nextSize);
      record.latestSpec = nextSpec;
      const instance = record.instance;
      if (!instance) return;
      setFailed(false);
      Promise.resolve(instance.updateSpec?.(nextSpec)).catch(() => {
        if (!record.canceled && record.instance === instance) {
          setFailed(true);
        }
      });
    },
    destroy() {
      record.canceled = true;
      releaseChartInstance(record.instance);
      record.instance = null;
      removeChartHost(container, chartHost);
    },
  };

  import('@visactor/vchart')
    .then(async (module) => {
      if (record.canceled) return undefined;
      const VChart = module.default;
      const specAtMount = record.latestSpec;
      const instance = new VChart(specAtMount as any, { dom: chartHost }) as VChartInstance;
      record.instance = instance;
      await instance.renderAsync();
      if (!record.canceled && record.instance === instance && record.latestSpec !== specAtMount) {
        await instance.updateSpec?.(record.latestSpec);
      }
      return undefined;
    })
    .catch(() => {
      if (!record.canceled) {
        setFailed(true);
      }
    });

  return record;
}

async function renderVChartDataUrl(
  chart: RenderChart,
  size: ChartSize,
): Promise<string | undefined> {
  if (
    typeof window === 'undefined'
    || !window.document?.body
    || window.navigator.userAgent.toLowerCase().includes('jsdom')
  ) {
    return undefined;
  }

  const container = window.document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = `${Math.max(1, Math.round(size.width))}px`;
  container.style.height = `${Math.max(1, Math.round(size.height))}px`;
  window.document.body.appendChild(container);

  try {
    const { default: VChart } = await import('@visactor/vchart');
    const spec = buildVChartSpec(chart, size);
    const instance = new VChart(spec as any, { dom: container }) as VChartInstance;
    await instance.renderAsync();
    const dataUrl = await instance.getDataURL?.();
    releaseChartInstance(instance);
    return typeof dataUrl === 'string' ? dataUrl : undefined;
  } catch {
    return undefined;
  } finally {
    container.remove();
  }
}

export function createVChartRenderer(): ChartRendererAdapter {
  return {
    name: '@report-designer/chart/vchart',
    mountChart(chart, options) {
      return mountAsyncVChart(chart, { width: options.width, height: options.height }, options.ownerDocument);
    },
    renderChartSnapshot(chart, size) {
      return renderVChartDataUrl(chart, size);
    },
  };
}

export const vchartRenderer: ChartRendererAdapter = createVChartRenderer();

/**
 * Register the VisActor VChart/VSeed renderer plugin with `@report-designer/viewer`.
 * Returns a disposer function that unregisters the renderer.
 */
export function registerVChartRenderer(): () => void {
  return registerChartRenderer(vchartRenderer);
}

/**
 * Unregister the VisActor VChart/VSeed renderer plugin from `@report-designer/viewer`.
 */
export function unregisterVChartRenderer(): void {
  unregisterChartRenderer(vchartRenderer);
}
