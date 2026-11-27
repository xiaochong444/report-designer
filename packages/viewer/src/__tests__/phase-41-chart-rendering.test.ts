/* @vitest-environment jsdom */
import { screen, waitFor } from '@testing-library/dom';
import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RenderChart, RenderDocument } from '@report-designer/core';
import { buildVChartSpec } from '../renderers/chart/chart-spec';
import { buildPrintHtml } from '../print/print-frame';
import { exportRenderDocumentToPDF } from '../export/pdf/export-render-document';
import { makeRenderDocument } from './phase-4-helpers';
import { mountDocumentViewForTest } from './dom-test-helpers';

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
  const doc = makeRenderDocument();
  doc.pages[0].items[0].components.push(component);
  return doc;
}

describe('phase 41 chart rendering viewer', () => {
  beforeEach(() => {
    vchartMockState.construct.mockClear();
    vchartMockState.renderAsync.mockClear();
    vchartMockState.updateSpec.mockClear();
    vchartMockState.release.mockClear();
    vchartMockState.detachDomOnUpdate = false;
  });

  it('builds VChart specs using VSeed pipeline for various chart types', () => {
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

  it('renders charts through the DOM preview renderer', async () => {
    mountDocumentViewForTest({ document: documentWithChart(), zoom: 100 });

    expect(screen.getByTestId('render-component-chart')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('render-component-chart-vchart')).toHaveAttribute('data-chart-type', 'bar');
    });
  });

  it('updates the mounted chart spec without clearing VChart-owned DOM nodes', async () => {
    const initialDocument = documentWithChart(chart());
    const updatedDocument = documentWithChart(chart({
      theme: { baseTheme: 'light', palettePresetId: 'soft' },
    }));
    const { instance } = mountDocumentViewForTest({ document: initialDocument, zoom: 100 });
    await waitFor(() => expect(vchartMockState.construct).toHaveBeenCalledTimes(1));

    instance.update({ document: updatedDocument, zoom: 100 });

    await waitFor(() => expect(vchartMockState.updateSpec).toHaveBeenCalledTimes(1));
    expect(vchartMockState.construct).toHaveBeenCalledTimes(1);
    expect(vchartMockState.release).not.toHaveBeenCalled();
  });

  it('safely unmounts even if VChart detached its own DOM nodes during update', async () => {
    const initialDocument = documentWithChart(chart());
    const updatedDocument = documentWithChart(chart({
      theme: { baseTheme: 'dark', palettePresetId: 'soft' },
    }));
    const emptyDocument = makeRenderDocument();
    const { instance } = mountDocumentViewForTest({ document: initialDocument, zoom: 100 });
    await waitFor(() => expect(vchartMockState.construct).toHaveBeenCalledTimes(1));

    vchartMockState.detachDomOnUpdate = true;
    instance.update({ document: updatedDocument, zoom: 100 });

    await waitFor(() => expect(vchartMockState.updateSpec).toHaveBeenCalledTimes(1));
    expect(() => instance.update({ document: emptyDocument, zoom: 100 })).not.toThrow();
  });

  it('prints chart snapshots as static images and falls back to a visible placeholder', () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    const imageHtml = buildPrintHtml(documentWithChart(chart({ imageDataUrl: dataUrl })));
    expect(imageHtml).toContain('rd-print-chart');
    expect(imageHtml).toContain(`src="${dataUrl}"`);

    const placeholderHtml = buildPrintHtml(documentWithChart(chart({ data: [], rawData: [] })));
    expect(placeholderHtml).toContain('No chart data');
  });

  it('does not drop chart components during PDF export', async () => {
    await expect(exportRenderDocumentToPDF(documentWithChart(chart({ data: [], rawData: [] })))).resolves.toBeInstanceOf(Uint8Array);
  });
});
