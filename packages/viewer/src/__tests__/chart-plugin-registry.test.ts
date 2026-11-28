/* @vitest-environment jsdom */
import { screen } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RenderChart, RenderDocument } from '@report-designer/core';
import {
  getChartRenderer,
  hasChartRenderer,
  registerChartRenderer,
  unregisterChartRenderer,
  type ChartRendererAdapter,
} from '../renderers/chart-registry';
import { buildPrintHtml } from '../print/print-frame';
import { exportRenderDocumentToPDF } from '../export/pdf/export-render-document';
import { makeRenderDocument } from './phase-4-helpers';
import { mountDocumentViewForTest } from './dom-test-helpers';

function sampleChart(overrides: Partial<RenderChart> = {}): RenderChart {
  return {
    id: 'chart-1',
    type: 'chart',
    x: 30,
    y: 30,
    width: 80,
    height: 50,
    chartType: 'column',
    data: [
      { category: 'East', series: 'Online', value: 25, label: 'East', x: null, y: 25, raw: {} },
      { category: 'West', series: 'Retail', value: 20, label: 'West', x: null, y: 20, raw: {} },
    ],
    rawData: [
      { category: 'East', series: 'Online', value: 25 },
      { category: 'West', series: 'Retail', value: 20 },
    ],
    title: 'Sales',
    showLegend: true,
    legendPosition: 'right',
    showAxes: true,
    showGrid: true,
    showLabels: true,
    aggregate: 'sum',
    emptyMessage: 'No chart data',
    style: {},
    ...overrides,
  };
}

function documentWithChart(component = sampleChart()): RenderDocument {
  const doc = makeRenderDocument();
  doc.pages[0].items[0].components.push(component);
  return doc;
}

describe('viewer chart renderer plugin registry', () => {
  afterEach(() => {
    unregisterChartRenderer();
  });

  it('renders a graceful placeholder when no chart renderer package is registered', async () => {
    expect(hasChartRenderer()).toBe(false);
    expect(getChartRenderer()).toBeNull();

    mountDocumentViewForTest({ document: documentWithChart(), zoom: 100 });
    const node = screen.getByTestId('render-component-chart');
    expect(node).toHaveAttribute('data-chart-unregistered', 'true');
    expect(node.textContent).toContain('Sales');
    expect(node.textContent).toContain('@report-designer/chart');

    // Static snapshot image still renders even without the chart package
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    const html = buildPrintHtml(documentWithChart(sampleChart({ imageDataUrl: dataUrl })));
    expect(html).toContain('rd-print-chart');
    expect(html).toContain(`src="${dataUrl}"`);

    // PDF export succeeds without throwing when chart renderer is absent
    await expect(exportRenderDocumentToPDF(documentWithChart())).resolves.toBeInstanceOf(Uint8Array);
  });

  it('delegates mount/update/destroy to a registered ChartRendererAdapter and reacts to late registration', () => {
    const mountSpy = vi.fn();
    const updateSpy = vi.fn();
    const destroySpy = vi.fn();

    const adapter: ChartRendererAdapter = {
      name: 'custom-test-chart',
      mountChart(chart, options) {
        mountSpy(chart.chartType, options.width, options.height);
        const container = options.ownerDocument.createElement('div');
        container.setAttribute('data-testid', 'custom-chart-canvas');
        container.setAttribute('data-chart-type', chart.chartType);
        return {
          container,
          update(nextChart, nextSize) {
            updateSpy(nextChart.chartType, nextSize.width, nextSize.height);
            container.setAttribute('data-chart-type', nextChart.chartType);
          },
          destroy() {
            destroySpy();
            container.remove();
          },
        };
      },
    };

    // Mount BEFORE registration -> fallback shown
    const { instance } = mountDocumentViewForTest({ document: documentWithChart(), zoom: 100 });
    expect(screen.getByTestId('render-component-chart')).toHaveAttribute('data-chart-unregistered', 'true');

    // Late registration automatically re-renders mounted view with the live adapter
    const dispose = registerChartRenderer(adapter);
    expect(hasChartRenderer()).toBe(true);
    expect(screen.getByTestId('custom-chart-canvas')).toHaveAttribute('data-chart-type', 'column');
    expect(mountSpy).toHaveBeenCalledTimes(1);

    // Document update reuses mounted handle via update() instead of remounting
    instance.update({ document: documentWithChart(sampleChart({ chartType: 'pie' })), zoom: 100 });
    expect(mountSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('custom-chart-canvas')).toHaveAttribute('data-chart-type', 'pie');

    // Unregister cleans up chart instance and returns to fallback
    dispose();
    expect(hasChartRenderer()).toBe(false);
    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('render-component-chart')).toHaveAttribute('data-chart-unregistered', 'true');
  });
});
