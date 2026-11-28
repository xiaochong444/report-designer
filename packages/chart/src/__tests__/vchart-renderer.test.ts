/* @vitest-environment jsdom */
import { screen, waitFor } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RenderChart, RenderDocument } from '@report-designer/core';
import {
  buildPrintHtml,
  createRenderDocumentView,
  exportRenderDocumentToPDF,
  hasChartRenderer,
} from '@report-designer/viewer';
import { buildVChartSpec } from '../chart-spec';
import { registerVChartRenderer, unregisterVChartRenderer } from '../vchart-adapter';

const vchartMockState = vi.hoisted(() => ({
  construct: vi.fn(),
  renderAsync: vi.fn(),
  updateSpec: vi.fn(),
  release: vi.fn(),
  detachDomOnUpdate: false,
}));

vi.mock('@visactor/vchart', () => ({
  default: class MockVChart {
    private readonly dom: HTMLElement;
    private spec: Record<string, unknown>;
    private readonly canvas: HTMLDivElement;
    static instances: MockVChart[] = [];

    constructor(spec: Record<string, unknown>, options: { dom: HTMLElement }) {
      this.spec = spec;
      this.dom = options.dom;
      vchartMockState.construct(spec);
      this.dom.setAttribute('data-chart-type', String(this.spec.type));
      this.canvas = document.createElement('div');
      this.canvas.dataset.mockChartCanvas = 'true';
      this.dom.appendChild(this.canvas);
      MockVChart.instances.push(this);
    }

    async renderAsync() {
      vchartMockState.renderAsync(this.spec);
    }
    async updateSpec(spec: Record<string, unknown>) {
      this.spec = spec;
      vchartMockState.updateSpec(spec);
      this.dom.setAttribute('data-chart-type', String(this.spec.type));
      if (vchartMockState.detachDomOnUpdate && this.dom.parentElement) {
        this.dom.parentElement.removeChild(this.dom);
      }
    }
    release() {
      vchartMockState.release();
      this.dom.removeChild(this.canvas);
    }
    async getDataURL() {
      return 'data:image/png;base64,iVBORw0KGgo=';
    }
  },
}));

function makeBaseDoc(): RenderDocument {
  return {
    id: 'doc-1',
    name: 'Test Report',
    pages: [
      {
        id: 'page-1',
        pageNumber: 1,
        width: 210,
        height: 297,
        orientation: 'portrait',
        items: [
          {
            id: 'band-1',
            bandType: 'data',
            x: 10,
            y: 10,
            width: 190,
            height: 120,
            components: [],
          },
        ],
      },
    ],
    totalPages: 1,
  };
}

function chart(overrides: Partial<RenderChart> = {}): RenderChart {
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
      { category: 'East', series: 'Retail', value: 20, label: 'East', x: null, y: 20, raw: {} },
    ],
    rawData: [
      { category: 'East', series: 'Online', value: 25 },
      { category: 'East', series: 'Retail', value: 20 },
    ],
    binding: {
      dimensions: [{ field: 'category' }],
      measures: [{ field: 'value' }],
      seriesField: 'series',
      aggregate: 'sum',
      sort: [],
    },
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

function documentWithChart(component = chart()): RenderDocument {
  const doc = makeBaseDoc();
  doc.pages[0].items[0].components.push(component);
  return doc;
}

describe('@report-designer/chart VChart renderer plugin', () => {
  const containers: HTMLElement[] = [];

  beforeEach(() => {
    vchartMockState.construct.mockClear();
    vchartMockState.renderAsync.mockClear();
    vchartMockState.updateSpec.mockClear();
    vchartMockState.release.mockClear();
    vchartMockState.detachDomOnUpdate = false;
    registerVChartRenderer();
  });

  afterEach(() => {
    while (containers.length > 0) {
      containers.pop()?.remove();
    }
    unregisterVChartRenderer();
  });

  function mountView(doc: RenderDocument) {
    const host = document.createElement('div');
    document.body.appendChild(host);
    containers.push(host);
    const instance = createRenderDocumentView(host, { document: doc, zoom: 100 });
    return { host, instance };
  }

  it('builds VChart specs using VSeed pipeline for various chart types', () => {
    expect(hasChartRenderer()).toBe(true);
    const columnSpec = buildVChartSpec(chart());
    expect(columnSpec).toBeDefined();
    expect(columnSpec.type).toBeDefined();

    const pieSpec = buildVChartSpec(chart({ chartType: 'pie' }));
    expect(pieSpec).toBeDefined();

    const scatterSpec = buildVChartSpec(chart({
      chartType: 'scatter',
      data: [
        { category: '10', value: 25, series: undefined, label: 'A', x: 10, y: 25, raw: {} },
      ],
      rawData: [{ x: 10, y: 25 }],
      binding: {
        dimensions: [{ field: 'x' }],
        measures: [{ field: 'y' }],
        aggregate: 'none',
        sort: [],
      },
    }));
    expect(scatterSpec).toBeDefined();
  });

  it('applies theme and custom palette to the spec', () => {
    const spec = buildVChartSpec(chart({
      theme: { baseTheme: 'light', customPalette: ['#ff0000', '#00ff00'] },
    }));
    expect(spec).toBeDefined();
    expect(String((spec as any).theme)).toMatch(/^rd-chart-light-/);
    expect((spec as any).color?.range).toEqual(['#ff0000', '#00ff00']);
  });

  it('renders charts through the viewer DOM renderer when registered', async () => {
    const { instance } = mountView(documentWithChart());

    expect(screen.getByTestId('render-component-chart')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('render-component-chart-vchart')).toHaveAttribute('data-chart-type', 'bar');
    });
    instance.destroy();
  });

  it('updates the mounted chart spec without clearing VChart-owned DOM nodes', async () => {
    const initialDocument = documentWithChart(chart());
    const updatedDocument = documentWithChart(chart({
      theme: { baseTheme: 'light', palettePresetId: 'soft' },
    }));
    const { instance } = mountView(initialDocument);
    await waitFor(() => expect(vchartMockState.construct).toHaveBeenCalledTimes(1));

    instance.update({ document: updatedDocument, zoom: 100 });

    await waitFor(() => expect(vchartMockState.updateSpec).toHaveBeenCalledTimes(1));
    expect(vchartMockState.construct).toHaveBeenCalledTimes(1);
    expect(vchartMockState.release).not.toHaveBeenCalled();
    instance.destroy();
  });

  it('safely unmounts even if VChart detached its own DOM nodes during update', async () => {
    const initialDocument = documentWithChart(chart());
    const updatedDocument = documentWithChart(chart({
      theme: { baseTheme: 'dark', palettePresetId: 'soft' },
    }));
    const emptyDocument = makeBaseDoc();
    const { instance } = mountView(initialDocument);
    await waitFor(() => expect(vchartMockState.construct).toHaveBeenCalledTimes(1));

    vchartMockState.detachDomOnUpdate = true;
    instance.update({ document: updatedDocument, zoom: 100 });

    await waitFor(() => expect(vchartMockState.updateSpec).toHaveBeenCalledTimes(1));
    expect(() => instance.update({ document: emptyDocument, zoom: 100 })).not.toThrow();
    instance.destroy();
  });

  it('prints chart snapshots as static images and exports PDF cleanly', async () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    const imageHtml = buildPrintHtml(documentWithChart(chart({ imageDataUrl: dataUrl })));
    expect(imageHtml).toContain('rd-print-chart');
    expect(imageHtml).toContain(`src="${dataUrl}"`);

    const placeholderHtml = buildPrintHtml(documentWithChart(chart({ data: [], rawData: [] })));
    expect(placeholderHtml).toContain('No chart data');

    await expect(exportRenderDocumentToPDF(documentWithChart(chart({ data: [], rawData: [] })))).resolves.toBeInstanceOf(Uint8Array);
  });
});
