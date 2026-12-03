import {
  buildReportFontCss,
  DEFAULT_REPORT_FONT_FAMILY,
  type PageBorder,
  type PageWatermark,
  type RenderBandBox,
  type RenderDocument,
  type RenderPage,
} from '@report-designer/core';
import {
  applyInlineStyle,
  MM_TO_PX,
  renderComponentToDom,
  type RenderDrillDownPayload,
} from './renderComponent';
import { onChartRendererChange, type MountedChartHandle } from '../chart-registry';
import { onCodeSymbolRendererChange } from '../../code-symbols';
import { installBrowserTextMetrics } from '../text-metrics';
import { printableBorderWidthPx } from '../border-width';

export interface RenderDocumentViewOptions {
  document: RenderDocument;
  zoom: number;
  currentPage?: number;
  scrollContainer?: HTMLElement | null;
  ownerDocument?: Document;
  interactive?: boolean;
  locale?: 'zh-CN' | 'en-US';
  onDrillDown?: (payload: RenderDrillDownPayload) => void;
}

export interface RenderDocumentViewInstance {
  readonly element: HTMLDivElement;
  update: (options: Partial<RenderDocumentViewOptions>) => void;
  scrollToPage: (pageNumber: number) => void;
  getPageElement: (pageNumber: number) => HTMLDivElement | undefined;
  destroy: () => void;
}

export interface RenderedDocumentDom {
  element: HTMLDivElement;
  getPageElement: (pageNumber: number) => HTMLDivElement | undefined;
  destroy: () => void;
}

export function renderDocumentToDom(
  renderDoc: RenderDocument,
  options: {
    zoom?: number;
    ownerDocument?: Document;
    interactive?: boolean;
    onDrillDown?: (payload: RenderDrillDownPayload) => void;
  } = {},
): RenderedDocumentDom {
  installBrowserTextMetrics();
  const ownerDocument = options.ownerDocument ?? document;
  const charts = new Map<string, MountedChartHandle>();
  const pageElements = new Map<number, HTMLDivElement>();
  const root = ownerDocument.createElement('div');
  root.setAttribute('data-testid', 'render-document');
  applyInlineStyle(root, {
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
    alignItems: 'center',
  });

  populateDocumentRoot(
    root,
    renderDoc,
    options.zoom ?? 100,
    ownerDocument,
    pageElements,
    undefined,
    charts,
    options.interactive ?? false,
    options.onDrillDown,
  );

  return {
    element: root,
    getPageElement: (pageNumber: number) => pageElements.get(pageNumber),
    destroy() {
      for (const chart of charts.values()) {
        chart.destroy();
      }
      charts.clear();
      pageElements.clear();
      root.remove();
    },
  };
}

export function createRenderDocumentView(
  container: HTMLElement,
  initialOptions: RenderDocumentViewOptions,
): RenderDocumentViewInstance {
  const ownerDocument = initialOptions.ownerDocument ?? container.ownerDocument ?? document;
  let state: RenderDocumentViewOptions = { ...initialOptions, ownerDocument };
  let previousPage: number | undefined = initialOptions.currentPage;
  const pageElements = new Map<number, HTMLDivElement>();
  let charts = new Map<string, MountedChartHandle>();

  const root = ownerDocument.createElement('div');
  root.setAttribute('data-testid', 'render-document');
  applyInlineStyle(root, {
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
    alignItems: 'center',
  });
  container.appendChild(root);

  const render = (reuseMountedCharts = true) => {
    const nextCharts = new Map<string, MountedChartHandle>();
    pageElements.clear();
    populateDocumentRoot(
      root,
      state.document,
      state.zoom,
      ownerDocument,
      pageElements,
      reuseMountedCharts ? charts : undefined,
      nextCharts,
      state.interactive ?? false,
      state.onDrillDown,
      state.locale,
    );
    // Destroy any chart instances that were removed or replaced in the new document
    for (const staleChart of charts.values()) {
      staleChart.destroy();
    }
    charts = nextCharts;
  };

  const unsubscribeChartRenderer = onChartRendererChange(() => {
    render(false);
  });
  const unsubscribeCodeSymbolRenderer = onCodeSymbolRendererChange(() => {
    render(true);
  });

  const scrollToPage = (pageNumber: number) => {
    const pageNode = pageElements.get(pageNumber);
    if (!pageNode) return;
    const scrollContainer = state.scrollContainer;
    if (scrollContainer?.scrollTo) {
      const pageRect = pageNode.getBoundingClientRect();
      const containerRect = scrollContainer.getBoundingClientRect();
      scrollContainer.scrollTo({
        top: scrollContainer.scrollTop + pageRect.top - containerRect.top,
        behavior: 'smooth',
      });
      return;
    }
    pageNode.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };

  render();

  return {
    element: root,
    update(partial) {
      const shouldRerender = partial.document !== undefined || partial.zoom !== undefined || partial.interactive !== undefined;
      state = { ...state, ...partial };
      if (shouldRerender) {
        render();
      }
      if (partial.currentPage !== undefined && partial.currentPage !== previousPage) {
        previousPage = partial.currentPage;
        scrollToPage(partial.currentPage);
      }
    },
    scrollToPage,
    getPageElement: (pageNumber: number) => pageElements.get(pageNumber),
    destroy() {
      unsubscribeChartRenderer();
      unsubscribeCodeSymbolRenderer();
      for (const chart of charts.values()) {
        chart.destroy();
      }
      charts.clear();
      pageElements.clear();
      root.remove();
    },
  };
}

function populateDocumentRoot(
  root: HTMLDivElement,
  renderDoc: RenderDocument,
  zoom: number,
  ownerDocument: Document,
  pageElements: Map<number, HTMLDivElement>,
  previousCharts: Map<string, MountedChartHandle> | undefined,
  activeCharts: Map<string, MountedChartHandle>,
  interactive = false,
  onDrillDown?: (payload: RenderDrillDownPayload) => void,
  locale?: 'zh-CN' | 'en-US',
): void {
  root.textContent = '';

  const fontCss = buildReportFontCss(renderDoc.fonts);
  if (fontCss) {
    const styleEl = ownerDocument.createElement('style');
    styleEl.setAttribute('data-report-font-registry', '');
    styleEl.textContent = fontCss;
    root.appendChild(styleEl);
  }

  for (const page of renderDoc.pages) {
    const pageEl = renderPageElement(page, zoom, ownerDocument, previousCharts, activeCharts, interactive, onDrillDown, locale);
    pageElements.set(page.pageNumber, pageEl);
    root.appendChild(pageEl);
  }
}

function renderPageElement(
  page: RenderPage,
  zoom: number,
  ownerDocument: Document,
  previousCharts: Map<string, MountedChartHandle> | undefined,
  activeCharts: Map<string, MountedChartHandle>,
  interactive = false,
  onDrillDown?: (payload: RenderDrillDownPayload) => void,
  locale?: 'zh-CN' | 'en-US',
): HTMLDivElement {
  const scale = zoom / 100;
  const pageEl = ownerDocument.createElement('div');
  pageEl.setAttribute('data-testid', 'render-document-page');
  pageEl.setAttribute('data-page-number', String(page.pageNumber));
  applyInlineStyle(pageEl, {
    width: page.width * MM_TO_PX * scale,
    height: page.height * MM_TO_PX * scale,
    background: page.backgroundColor ?? '#fff',
    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
    position: 'relative',
    overflow: 'hidden',
    fontFamily: DEFAULT_REPORT_FONT_FAMILY,
    flex: '0 0 auto',
  });

  const watermarkEl = renderWatermarkElement(page.watermark, scale, page.watermark?.showBehind === false ? 3 : 1, ownerDocument);
  if (watermarkEl) pageEl.appendChild(watermarkEl);

  const bandEntries: Array<{ band: RenderBandBox; el: HTMLDivElement; collapsed: boolean }> = [];

  for (const band of page.items) {
    const bandEl = ownerDocument.createElement('div');
    bandEl.setAttribute('data-testid', 'render-document-band');
    bandEl.setAttribute('data-band-type', band.bandType);
    applyInlineStyle(bandEl, {
      position: 'absolute',
      left: band.x * MM_TO_PX * scale,
      top: band.y * MM_TO_PX * scale,
      width: band.width * MM_TO_PX * scale,
      height: band.height * MM_TO_PX * scale,
      backgroundColor: band.backgroundColor,
      zIndex: 2,
      overflow: band.overflow ? 'hidden' : 'visible',
    });

    for (const component of band.components) {
      bandEl.appendChild(
        renderComponentToDom(component, {
          zoom,
          parentOriginX: band.x,
          parentOriginY: band.y,
          ownerDocument,
          chartKeyPrefix: `${page.id}:${band.id}:`,
          previousCharts,
          activeCharts,
          interactive,
          onDrillDown,
        }),
      );
    }
    pageEl.appendChild(bandEl);
    bandEntries.push({ band, el: bandEl, collapsed: false });
  }

  if (interactive) {
    const GROUP_CHILD_TYPES = new Set(['data', 'groupFooter', 'child']);
    const GROUP_STOP_TYPES = new Set(['groupHeader', 'reportSummary', 'footer', 'columnFooter', 'pageFooter']);

    const relayoutCollapsedGroups = () => {
      let inCollapsedGroup = false;
      let collapsedOffsetPx = 0;

      for (const entry of bandEntries) {
        const type = entry.band.bandType;
        if (type === 'groupHeader') {
          inCollapsedGroup = entry.collapsed;
          entry.el.style.display = '';
          entry.el.style.transform = collapsedOffsetPx > 0 ? `translateY(-${collapsedOffsetPx}px)` : '';
          continue;
        }
        if (inCollapsedGroup && GROUP_CHILD_TYPES.has(type)) {
          entry.el.style.display = 'none';
          collapsedOffsetPx += entry.band.height * MM_TO_PX * scale;
          continue;
        }
        if (GROUP_STOP_TYPES.has(type)) {
          inCollapsedGroup = false;
        }
        entry.el.style.display = '';
        if (type !== 'pageFooter') {
          entry.el.style.transform = collapsedOffsetPx > 0 ? `translateY(-${collapsedOffsetPx}px)` : '';
        }
      }
    };

    for (let i = 0; i < bandEntries.length; i += 1) {
      const entry = bandEntries[i];
      if (entry.band.bandType !== 'groupHeader') continue;

      let hasGroupChildren = false;
      for (let j = i + 1; j < bandEntries.length; j += 1) {
        const nextType = bandEntries[j].band.bandType;
        if (GROUP_CHILD_TYPES.has(nextType)) {
          hasGroupChildren = true;
          break;
        }
        if (GROUP_STOP_TYPES.has(nextType)) break;
      }
      if (!hasGroupChildren) continue;

      entry.el.setAttribute('data-collapsible-group', 'true');
      entry.el.setAttribute('data-collapsed', 'false');
      entry.el.style.cursor = 'pointer';

      const toggleBtn = ownerDocument.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'rd-viewer-group-toggle';
      toggleBtn.setAttribute('data-testid', 'viewer-group-toggle');
      toggleBtn.setAttribute('aria-expanded', 'true');
      toggleBtn.setAttribute('title', locale === 'en-US' ? 'Collapse / Expand Group' : '折叠/展开分组');
      toggleBtn.textContent = '▾';

      const toggleGroup = (ev: MouseEvent) => {
        const target = ev.target as HTMLElement | null;
        if (target && target !== toggleBtn && target.closest('[data-interactive="true"]')) return;
        ev.stopPropagation();
        entry.collapsed = !entry.collapsed;
        entry.el.setAttribute('data-collapsed', String(entry.collapsed));
        toggleBtn.setAttribute('aria-expanded', String(!entry.collapsed));
        toggleBtn.textContent = entry.collapsed ? '▸' : '▾';
        relayoutCollapsedGroups();
      };

      toggleBtn.addEventListener('click', toggleGroup);
      entry.el.addEventListener('click', toggleGroup);
      entry.el.appendChild(toggleBtn);
    }
  }

  const borderEl = renderPageBorderElement(page.pageBorder, scale, ownerDocument);
  if (borderEl) pageEl.appendChild(borderEl);

  return pageEl;
}

function renderWatermarkElement(
  watermark: PageWatermark | undefined,
  scale: number,
  zIndex: number,
  ownerDocument: Document,
): HTMLDivElement | null {
  if (!watermark?.enabled || !watermark.text) return null;

  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'rd-page-watermark');
  applyInlineStyle(el, {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    justifyContent: horizontalAlignToFlex(watermark.horizontalAlign),
    alignItems: verticalAlignToFlex(watermark.verticalAlign),
    color: watermark.color,
    opacity: watermark.opacity,
    fontFamily: watermark.fontFamily,
    fontSize: watermark.fontSize * MM_TO_PX * scale,
    fontWeight: 600,
    lineHeight: 1,
    whiteSpace: 'pre-wrap',
    textAlign: watermark.horizontalAlign,
    pointerEvents: 'none',
    userSelect: 'none',
    zIndex,
  });

  const text = ownerDocument.createElement('span');
  text.className = 'rd-page-watermark-text';
  applyInlineStyle(text, {
    display: 'inline-block',
    transform: `rotate(${watermark.angle}deg)`,
    transformOrigin: 'center',
  });
  text.textContent = watermark.text;
  el.appendChild(text);
  return el;
}

function renderPageBorderElement(
  pageBorder: PageBorder | undefined,
  scale: number,
  ownerDocument: Document,
): HTMLDivElement | null {
  if (!pageBorder?.enabled || pageBorder.style === 'none' || pageBorder.width <= 0) return null;
  const border = `${printableBorderWidthPx(pageBorder.width, scale)}px ${pageBorder.style} ${pageBorder.color}`;
  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'rd-page-border');
  applyInlineStyle(el, {
    position: 'absolute',
    inset: pageBorder.offset * MM_TO_PX * scale,
    boxSizing: 'border-box',
    borderTop: pageBorder.sides.top ? border : undefined,
    borderRight: pageBorder.sides.right ? border : undefined,
    borderBottom: pageBorder.sides.bottom ? border : undefined,
    borderLeft: pageBorder.sides.left ? border : undefined,
    borderTopStyle: pageBorder.sides.top ? pageBorder.style : 'none',
    borderRightStyle: pageBorder.sides.right ? pageBorder.style : 'none',
    borderBottomStyle: pageBorder.sides.bottom ? pageBorder.style : 'none',
    borderLeftStyle: pageBorder.sides.left ? pageBorder.style : 'none',
    pointerEvents: 'none',
    zIndex: 4,
  });
  return el;
}

function horizontalAlignToFlex(value: PageWatermark['horizontalAlign']): string {
  if (value === 'center') return 'center';
  if (value === 'right') return 'flex-end';
  return 'flex-start';
}

function verticalAlignToFlex(value: PageWatermark['verticalAlign']): string {
  if (value === 'middle') return 'center';
  if (value === 'bottom') return 'flex-end';
  return 'flex-start';
}
