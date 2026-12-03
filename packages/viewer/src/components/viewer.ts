import {
  renderReport,
  type EventLogEntry,
  type RenderDocument,
  type RenderReportOptions,
  type ReportParameter,
  type ReportTemplate,
} from '@report-designer/core';
import {
  downloadCsv,
  downloadDocx,
  downloadExcel,
  downloadHtml,
  downloadPDF,
  downloadSvg,
  exportToCsv,
  exportToDocx,
  exportToExcel,
  exportToHtmlAsync,
  exportToPDF,
  exportToSvgAsync,
  printReport,
  type PdfExportOptions,
  type PrintReportOptions,
} from '../export';
import { createRenderDocumentView } from '../renderers/dom/renderDocumentView';
import { MM_TO_PX } from '../renderers/dom/renderComponent';
import { ensureReportFontsLoaded } from '../renderers/font-loading';
import { installBrowserTextMetrics } from '../renderers/text-metrics';
import { getViewerMessages, type ViewerLocale } from '../i18n';
import { ensureViewerStyles } from '../styles/inject-styles';
import { createViewerToolbar, type ViewerExportFormat } from './viewerToolbar';
import { createEventLogPanel } from './eventLogPanel';

export interface ViewerOptions {
  template: ReportTemplate;
  data: unknown;
  className?: string;
  subreports?: RenderReportOptions['subreports'];
  parameters?: Record<string, unknown>;
  expressionVariables?: RenderReportOptions['expressionVariables'];
  expressionFunctions?: RenderReportOptions['expressionFunctions'];
  printOptions?: PrintReportOptions;
  pdfOptions?: PdfExportOptions;
  onEventLogSelect?: (entry: EventLogEntry) => void;
  onEventLogsClear?: () => void;
  onEventLogsExport?: (logs: EventLogEntry[]) => void;
  onParametersChange?: (params: Record<string, unknown>) => void;
  onDrillDown?: (payload: { pageId?: string; parameters?: Record<string, unknown>; componentId?: string; sortField?: string }) => void;
  /** Enable interactive table sorting, collapsible group headers, and drill-down clicks (default: true). */
  interactive?: boolean;
  locale?: ViewerLocale;
  zoom?: number;
  currentPage?: number;
}

export interface ViewerStateSnapshot {
  currentPage: number;
  totalPages: number;
  zoom: number;
  locale: ViewerLocale;
  eventLogOpen: boolean;
  eventLogs: EventLogEntry[];
  parameters: Record<string, unknown>;
}

export interface ViewerInstance {
  readonly element: HTMLDivElement;
  update: (options: Partial<ViewerOptions>) => void;
  setTemplate: (template: ReportTemplate) => void;
  setData: (data: unknown) => void;
  setParameters: (params: Record<string, unknown>) => void;
  setPage: (page: number) => void;
  setZoom: (zoom: number) => void;
  setLocale: (locale: ViewerLocale) => void;
  getDocument: () => RenderDocument;
  getState: () => ViewerStateSnapshot;
  print: () => Promise<void>;
  exportPDF: (filename?: string) => Promise<Uint8Array>;
  exportExcel: (filename?: string) => Uint8Array;
  exportDocx: (filename?: string) => Uint8Array;
  openEventLogs: () => void;
  closeEventLogs: () => void;
  destroy: () => void;
}

function resolveInitialParams(template: ReportTemplate, passed?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of template.parameters ?? []) {
    if (p.defaultValue !== undefined) out[p.name] = p.defaultValue;
  }
  if (passed) Object.assign(out, passed);
  return out;
}

export function createViewer(container: HTMLElement, initialOptions: ViewerOptions): ViewerInstance {
  installBrowserTextMetrics();
  const ownerDoc = container.ownerDocument ?? document;
  ensureViewerStyles(ownerDoc);

  let options: ViewerOptions = { ...initialOptions };
  let currentPage = initialOptions.currentPage ?? 1;
  let zoom = initialOptions.zoom ?? 100;
  let runtimeParams = resolveInitialParams(initialOptions.template, initialOptions.parameters);
  let eventLogOpen = false;
  let eventLogsCleared = false;
  let outputEventLogs: EventLogEntry[] = [];
  let destroyed = false;
  let fontLoadVersion = 0;

  let searchOpen = false;
  let searchQuery = '';
  let searchMatches: HTMLElement[] = [];
  let searchIndex = -1;

  let sidebarOpen = false;
  let sidebarTab: 'thumbnails' | 'bookmarks' = 'thumbnails';

  const getUserParameters = (): ReportParameter[] =>
    (options.template.parameters ?? []).filter(p => p.requestFromUser);

  let parametersOpen = getUserParameters().length > 0;
  let paramBarSignature = '';
  let paramBarDirty = false;
  let scrollSyncRaf: number | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;

  const computeDocument = (): RenderDocument => renderReport(options.template, options.data, {
    subreports: options.subreports,
    parameters: runtimeParams,
    expressionVariables: options.expressionVariables,
    expressionFunctions: options.expressionFunctions,
    mode: 'preview',
  });

  let renderDoc = computeDocument();

  const root = ownerDoc.createElement('div');
  root.setAttribute('data-testid', 'viewer-root');
  root.style.height = '100%';
  root.style.width = '100%';

  const applyRootClass = () => {
    root.className = options.className ? `rd-viewer-root ${options.className}` : 'rd-viewer-root';
  };
  applyRootClass();

  const toolbarHost = ownerDoc.createElement('div');
  toolbarHost.className = 'rd-viewer-toolbar-host';

  // Interactive Parameter Bar
  const paramBar = ownerDoc.createElement('div');
  paramBar.className = 'rd-viewer-param-bar';
  paramBar.setAttribute('data-testid', 'viewer-param-bar');

  // Search Bar
  const searchBar = ownerDoc.createElement('div');
  searchBar.className = 'rd-viewer-search-bar';
  searchBar.setAttribute('data-testid', 'viewer-search-bar');
  searchBar.hidden = true;

  const searchInput = ownerDoc.createElement('input');
  searchInput.type = 'text';
  searchInput.className = 'rd-viewer-search-input';
  searchInput.setAttribute('data-testid', 'viewer-search-input');

  const searchCount = ownerDoc.createElement('span');
  searchCount.className = 'rd-viewer-search-count';

  const searchPrevBtn = ownerDoc.createElement('button');
  searchPrevBtn.type = 'button';
  searchPrevBtn.className = 'rd-viewer-btn';
  searchPrevBtn.textContent = '↑';

  const searchNextBtn = ownerDoc.createElement('button');
  searchNextBtn.type = 'button';
  searchNextBtn.className = 'rd-viewer-btn';
  searchNextBtn.textContent = '↓';

  const searchCloseBtn = ownerDoc.createElement('button');
  searchCloseBtn.type = 'button';
  searchCloseBtn.className = 'rd-viewer-btn';
  searchCloseBtn.textContent = '×';

  searchBar.append(searchInput, searchCount, searchPrevBtn, searchNextBtn, searchCloseBtn);

  // Body (Sidebar + Scroll Stage)
  const body = ownerDoc.createElement('div');
  body.className = 'rd-viewer-body';

  const sidebar = ownerDoc.createElement('aside');
  sidebar.className = 'rd-viewer-sidebar';
  sidebar.setAttribute('data-testid', 'viewer-sidebar');
  sidebar.hidden = true;

  const previewScroll = ownerDoc.createElement('div');
  previewScroll.className = 'rd-viewer-preview-scroll';
  previewScroll.setAttribute('data-testid', 'viewer-preview-scroll');

  const noticeBanner = ownerDoc.createElement('div');
  noticeBanner.className = 'rd-viewer-toast';
  noticeBanner.setAttribute('data-testid', 'viewer-notice');
  noticeBanner.hidden = true;

  body.append(sidebar, previewScroll);
  root.append(toolbarHost, paramBar, searchBar, body, noticeBanner);
  container.appendChild(root);

  const showViewerNotice = (message: string, variant: 'info' | 'error' = 'info', durationMs = 2600) => {
    if (noticeTimer) {
      clearTimeout(noticeTimer);
      noticeTimer = null;
    }
    noticeBanner.textContent = message;
    noticeBanner.className = `rd-viewer-toast${variant === 'error' ? ' is-error' : ''}`;
    noticeBanner.hidden = false;
    if (durationMs > 0) {
      noticeTimer = setTimeout(() => {
        noticeBanner.hidden = true;
        noticeTimer = null;
      }, durationMs);
    }
  };

  const clearSearchHighlights = () => {
    for (const el of searchMatches) {
      el.classList.remove('rd-viewer-search-hit', 'rd-viewer-search-hit-active');
    }
    searchMatches = [];
    searchIndex = -1;
  };

  const focusSearchMatch = (idx: number) => {
    if (searchMatches.length === 0) {
      searchIndex = -1;
      searchCount.textContent = getViewerMessages(options.locale ?? 'en-US').searchNoMatch;
      return;
    }
    searchMatches.forEach(el => el.classList.remove('rd-viewer-search-hit-active'));
    searchIndex = (idx + searchMatches.length) % searchMatches.length;
    const target = searchMatches[searchIndex];
    target.classList.add('rd-viewer-search-hit-active');
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    searchCount.textContent = `${searchIndex + 1} / ${searchMatches.length}`;
  };

  const runSearch = (query: string) => {
    searchQuery = query;
    clearSearchHighlights();
    const q = query.trim().toLowerCase();
    if (!q) {
      searchCount.textContent = '';
      return;
    }
    const candidates = previewScroll.querySelectorAll<HTMLElement>(
      '[data-testid="render-component-text-content"], [data-testid="render-component-table"] > div, [data-testid="render-component-crosstab"] > div',
    );
    candidates.forEach(node => {
      if ((node.textContent ?? '').toLowerCase().includes(q)) {
        node.classList.add('rd-viewer-search-hit');
        searchMatches.push(node);
      }
    });
    focusSearchMatch(0);
  };

  searchInput.addEventListener('input', () => runSearch(searchInput.value));
  searchInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      focusSearchMatch(ev.shiftKey ? searchIndex - 1 : searchIndex + 1);
    } else if (ev.key === 'Escape') {
      searchOpen = false;
      clearSearchHighlights();
      syncChrome();
    }
  });
  searchPrevBtn.addEventListener('click', () => focusSearchMatch(searchIndex - 1));
  searchNextBtn.addEventListener('click', () => focusSearchMatch(searchIndex + 1));
  searchCloseBtn.addEventListener('click', () => {
    searchOpen = false;
    clearSearchHighlights();
    syncChrome();
  });

  const renderParamBar = (forceRebuild = false) => {
    const userParams = getUserParameters();
    const messages = getViewerMessages(options.locale ?? 'en-US');
    const shouldHide = userParams.length === 0 || !parametersOpen;
    paramBar.hidden = shouldHide;
    if (shouldHide) {
      paramBar.textContent = '';
      paramBarSignature = '';
      paramBarDirty = false;
      return;
    }

    const nextSig = `${options.template.id}:${options.locale ?? 'en-US'}:${userParams.map(p => p.name).join(',')}`;
    const hasFocusInside = Boolean(ownerDoc.activeElement && paramBar.contains(ownerDoc.activeElement));
    if (!forceRebuild && paramBarSignature === nextSig && (hasFocusInside || paramBarDirty) && paramBar.childElementCount > 0) {
      return;
    }
    paramBarSignature = nextSig;
    paramBarDirty = false;
    paramBar.textContent = '';

    const draft: Record<string, unknown> = { ...runtimeParams };

    for (const p of userParams) {
      const field = ownerDoc.createElement('label');
      field.className = 'rd-viewer-param-field';
      const title = ownerDoc.createElement('span');
      title.className = 'rd-viewer-param-label';
      title.textContent = p.label || p.name;
      field.appendChild(title);

      if (p.options && p.options.length > 0) {
        const sel = ownerDoc.createElement('select');
        sel.className = 'rd-viewer-param-input';
        sel.setAttribute('aria-label', p.label || p.name);
        for (const opt of p.options) {
          const o = ownerDoc.createElement('option');
          o.value = String(opt.value ?? '');
          o.textContent = opt.label;
          sel.appendChild(o);
        }
        sel.value = String(draft[p.name] ?? '');
        sel.addEventListener('change', () => {
          const found = p.options!.find(o => String(o.value ?? '') === sel.value);
          draft[p.name] = found ? found.value : sel.value;
          paramBarDirty = true;
        });
        field.appendChild(sel);
      } else if (p.type === 'boolean') {
        const cb = ownerDoc.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Boolean(draft[p.name]);
        cb.setAttribute('aria-label', p.label || p.name);
        cb.addEventListener('change', () => { draft[p.name] = cb.checked; paramBarDirty = true; });
        field.appendChild(cb);
      } else {
        const inp = ownerDoc.createElement('input');
        inp.className = 'rd-viewer-param-input';
        inp.type = p.type === 'number' ? 'number' : p.type === 'date' ? 'date' : 'text';
        inp.placeholder = p.placeholder ?? '';
        inp.value = draft[p.name] != null ? String(draft[p.name]) : '';
        inp.setAttribute('aria-label', p.label || p.name);
        inp.addEventListener('input', () => {
          draft[p.name] = p.type === 'number' && inp.value !== '' ? Number(inp.value) : inp.value;
          paramBarDirty = true;
        });
        inp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') applyDraft();
        });
        field.appendChild(inp);
      }
      paramBar.appendChild(field);
    }

    const applyDraft = () => {
      paramBarDirty = false;
      runtimeParams = { ...draft };
      options.onParametersChange?.({ ...runtimeParams });
      recomputeAndRender();
    };

    const actions = ownerDoc.createElement('div');
    actions.className = 'rd-viewer-param-actions';

    const applyBtn = ownerDoc.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'rd-viewer-btn rd-viewer-btn-primary';
    applyBtn.setAttribute('data-testid', 'viewer-param-apply');
    applyBtn.textContent = messages.applyParameters;
    applyBtn.addEventListener('click', applyDraft);

    const resetBtn = ownerDoc.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'rd-viewer-btn';
    resetBtn.textContent = messages.resetParameters;
    resetBtn.addEventListener('click', () => {
      paramBarDirty = false;
      runtimeParams = resolveInitialParams(options.template, undefined);
      options.onParametersChange?.({ ...runtimeParams });
      recomputeAndRender();
      renderParamBar(true);
    });

    actions.append(applyBtn, resetBtn);
    paramBar.appendChild(actions);
  };

  const renderSidebar = () => {
    const messages = getViewerMessages(options.locale ?? 'en-US');
    sidebar.hidden = !sidebarOpen;
    sidebar.textContent = '';
    if (!sidebarOpen) return;

    const tabs = ownerDoc.createElement('div');
    tabs.className = 'rd-viewer-sidebar-tabs';
    for (const [key, label] of [
      ['thumbnails', messages.thumbnails],
      ['bookmarks', messages.bookmarks],
    ] as const) {
      const tabBtn = ownerDoc.createElement('button');
      tabBtn.type = 'button';
      tabBtn.className = sidebarTab === key ? 'rd-viewer-sidebar-tab is-active' : 'rd-viewer-sidebar-tab';
      tabBtn.textContent = label;
      tabBtn.addEventListener('click', () => {
        sidebarTab = key;
        renderSidebar();
      });
      tabs.appendChild(tabBtn);
    }

    const list = ownerDoc.createElement('div');
    list.className = 'rd-viewer-sidebar-list';

    if (sidebarTab === 'thumbnails') {
      for (const page of renderDoc.pages) {
        const card = ownerDoc.createElement('button');
        card.type = 'button';
        card.className = page.pageNumber === currentPage ? 'rd-viewer-thumb is-active' : 'rd-viewer-thumb';
        const aspect = page.height / Math.max(1, page.width);
        const box = ownerDoc.createElement('div');
        box.className = 'rd-viewer-thumb-paper';
        box.style.height = `${Math.max(48, Math.min(140, Math.round(96 * aspect)))}px`;
        box.textContent = `${page.items.length} bands`;
        const caption = ownerDoc.createElement('span');
        caption.className = 'rd-viewer-thumb-caption';
        caption.textContent = `${page.pageNumber} / ${renderDoc.pages.length}`;
        card.append(box, caption);
        card.addEventListener('click', () => setPage(page.pageNumber));
        list.appendChild(card);
      }
    } else {
      const bookmarks = renderDoc.bookmarks ?? [];
      if (bookmarks.length === 0) {
        const empty = ownerDoc.createElement('div');
        empty.className = 'rd-viewer-sidebar-empty';
        empty.textContent = messages.bookmarksEmpty;
        list.appendChild(empty);
      } else {
        for (const bm of bookmarks) {
          const item = ownerDoc.createElement('button');
          item.type = 'button';
          item.className = 'rd-viewer-bookmark-item';
          item.textContent = `${bm.title}  (P.${bm.pageNumber})`;
          item.addEventListener('click', () => setPage(bm.pageNumber));
          list.appendChild(item);
        }
      }
    }

    sidebar.append(tabs, list);
  };

  const getEventLogs = (): EventLogEntry[] => (
    eventLogsCleared ? [] : [...(renderDoc.eventLogs ?? []), ...outputEventLogs]
  );

  const handlePrint = (): Promise<void> => printReport(renderDoc, options.printOptions);

  const handleExportPDF = async (filename = 'report.pdf'): Promise<Uint8Array> => {
    const isZh = options.locale === 'zh-CN';
    showViewerNotice(isZh ? '正在生成 PDF...' : 'Exporting PDF...', 'info', 0);
    try {
      await ensureReportFontsLoaded(options.template.fonts);
      const pdfDocument = renderReport(options.template, options.data, {
        subreports: options.subreports,
        parameters: runtimeParams,
        expressionVariables: options.expressionVariables,
        expressionFunctions: options.expressionFunctions,
        mode: 'pdf',
      });
      eventLogsCleared = false;
      outputEventLogs = pdfDocument.eventLogs ?? [];
      syncChrome();
      const pdfBytes = await exportToPDF(pdfDocument, options.pdfOptions);
      await downloadPDF(pdfBytes, filename);
      showViewerNotice(isZh ? 'PDF 导出完成' : 'PDF exported', 'info', 1800);
      return pdfBytes;
    } catch (error) {
      showViewerNotice(isZh ? `PDF 导出失败：${String(error)}` : `PDF export failed: ${String(error)}`, 'error', 4000);
      throw error;
    }
  };

  const handleExportExcel = (filename?: string): Uint8Array => {
    const bytes = exportToExcel(renderDoc, { sheetName: options.template.name || 'Report' });
    downloadExcel(bytes, filename ?? `${options.template.name || 'report'}.xlsx`);
    return bytes;
  };

  const handleExportDocx = (filename?: string): Uint8Array => {
    const bytes = exportToDocx(renderDoc);
    downloadDocx(bytes, filename ?? `${options.template.name || 'report'}.docx`);
    return bytes;
  };

  const handleExportFormat = (format: ViewerExportFormat) => {
    const baseName = options.template.name || 'report';
    const isZh = options.locale === 'zh-CN';
    try {
      if (format === 'excel') {
        handleExportExcel(`${baseName}.xlsx`);
        showViewerNotice(isZh ? 'Excel 导出完成' : 'Excel exported', 'info', 1800);
      } else if (format === 'word') {
        handleExportDocx(`${baseName}.docx`);
        showViewerNotice(isZh ? 'Word 导出完成' : 'Word exported', 'info', 1800);
      } else if (format === 'html') {
        showViewerNotice(isZh ? '正在导出 HTML...' : 'Exporting HTML...', 'info', 0);
        void exportToHtmlAsync(renderDoc)
          .then(html => {
            downloadHtml(html, `${baseName}.html`);
            showViewerNotice(isZh ? 'HTML 导出完成' : 'HTML exported', 'info', 1800);
          })
          .catch(err => showViewerNotice(isZh ? `HTML 导出失败：${String(err)}` : `HTML export failed: ${String(err)}`, 'error', 4000));
      } else if (format === 'csv') {
        downloadCsv(exportToCsv(renderDoc), `${baseName}.csv`);
        showViewerNotice(isZh ? 'CSV 导出完成' : 'CSV exported', 'info', 1800);
      } else if (format === 'svg') {
        showViewerNotice(isZh ? '正在导出 SVG...' : 'Exporting SVG...', 'info', 0);
        void exportToSvgAsync(renderDoc, currentPage - 1)
          .then(svg => {
            downloadSvg(svg, `${baseName}-p${currentPage}.svg`);
            showViewerNotice(isZh ? 'SVG 导出完成' : 'SVG exported', 'info', 1800);
          })
          .catch(err => showViewerNotice(isZh ? `SVG 导出失败：${String(err)}` : `SVG export failed: ${String(err)}`, 'error', 4000));
      }
    } catch (error) {
      showViewerNotice(isZh ? `导出失败：${String(error)}` : `Export failed: ${String(error)}`, 'error', 4000);
    }
  };

  const computeFitWidthZoom = (): number => {
    const page = renderDoc.pages[0];
    if (!page) return 100;
    const availW = Math.max(240, (previewScroll.clientWidth || 840) - 56);
    const pagePx = page.width * MM_TO_PX;
    return Math.min(300, Math.max(50, Math.round((availW / pagePx) * 100)));
  };

  const computeFitPageZoom = (): number => {
    const page = renderDoc.pages[0];
    if (!page) return 100;
    const availW = Math.max(240, (previewScroll.clientWidth || 840) - 56);
    const availH = Math.max(240, (previewScroll.clientHeight || 640) - 56);
    const ratio = Math.min(availW / (page.width * MM_TO_PX), availH / (page.height * MM_TO_PX));
    return Math.min(300, Math.max(50, Math.round(ratio * 100)));
  };

  const docView = createRenderDocumentView(previewScroll, {
    document: renderDoc,
    zoom,
    currentPage,
    scrollContainer: previewScroll,
    ownerDocument: ownerDoc,
    interactive: options.interactive !== false,
    locale: options.locale,
    onDrillDown: (payload) => options.onDrillDown?.(payload),
  });

  // Sync currentPage indicator as user scrolls across pages
  const syncPageFromScroll = () => {
    if (renderDoc.pages.length <= 1) return;
    const containerRect = previewScroll.getBoundingClientRect();
    const probeY = containerRect.top + containerRect.height * 0.3;
    const pageEls = previewScroll.querySelectorAll<HTMLElement>('[data-testid="render-document-page"]');
    let bestPage = currentPage;
    let bestDist = Number.POSITIVE_INFINITY;
    pageEls.forEach((el) => {
      const num = Number(el.getAttribute('data-page-number'));
      if (!Number.isFinite(num)) return;
      const r = el.getBoundingClientRect();
      if (r.top <= probeY && r.bottom >= probeY) {
        bestPage = num;
        bestDist = -1;
        return;
      }
      const dist = Math.min(Math.abs(r.top - probeY), Math.abs(r.bottom - probeY));
      if (bestDist >= 0 && dist < bestDist) {
        bestDist = dist;
        bestPage = num;
      }
    });
    if (bestPage !== currentPage) {
      currentPage = bestPage;
      syncChrome();
    }
  };

  const onPreviewScroll = () => {
    if (scrollSyncRaf !== null) return;
    const win = ownerDoc.defaultView ?? (typeof window !== 'undefined' ? window : undefined);
    if (win && typeof win.requestAnimationFrame === 'function') {
      scrollSyncRaf = win.requestAnimationFrame(() => {
        scrollSyncRaf = null;
        syncPageFromScroll();
      });
    } else {
      syncPageFromScroll();
    }
  };
  previewScroll.addEventListener('scroll', onPreviewScroll, { passive: true });

  // Viewer keyboard shortcuts (Ctrl+F, Ctrl+P, PageUp, PageDown)
  const onViewerKeyDown = (ev: KeyboardEvent) => {
    if (!root.isConnected) return;
    const target = ev.target as HTMLElement | null;
    const isEditable = Boolean(
      target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable),
    );
    const isCtrl = ev.ctrlKey || ev.metaKey;
    if (isCtrl && ev.key.toLowerCase() === 'f') {
      ev.preventDefault();
      searchOpen = true;
      syncChrome();
      searchInput.focus();
      searchInput.select();
      return;
    }
    if (isCtrl && ev.key.toLowerCase() === 'p') {
      ev.preventDefault();
      void handlePrint();
      return;
    }
    if (!isEditable && !isCtrl && !ev.altKey) {
      if (ev.key === 'PageDown' && currentPage < renderDoc.pages.length) {
        ev.preventDefault();
        setPage(currentPage + 1);
      } else if (ev.key === 'PageUp' && currentPage > 1) {
        ev.preventDefault();
        setPage(currentPage - 1);
      }
    }
  };
  ownerDoc.addEventListener('keydown', onViewerKeyDown);

  const toolbar = createViewerToolbar({
    currentPage,
    totalPages: renderDoc.pages.length,
    zoom,
    onPageChange: (page) => setPage(page),
    onZoomChange: (nextZoom) => setZoom(nextZoom),
    onFitWidth: () => setZoom(computeFitWidthZoom()),
    onFitPage: () => setZoom(computeFitPageZoom()),
    onPrint: () => { void handlePrint(); },
    onExportPDF: () => { void handleExportPDF(); },
    onExportFormat: handleExportFormat,
    searchOpen,
    onToggleSearch: () => {
      searchOpen = !searchOpen;
      if (!searchOpen) clearSearchHighlights();
      syncChrome();
      if (searchOpen) searchInput.focus();
    },
    sidebarOpen,
    onToggleSidebar: () => {
      sidebarOpen = !sidebarOpen;
      syncChrome();
    },
    hasParameters: getUserParameters().length > 0,
    parametersOpen,
    onToggleParameters: () => {
      parametersOpen = !parametersOpen;
      syncChrome();
    },
    eventLogCount: getEventLogs().length,
    onShowEventLogs: () => {
      eventLogOpen = true;
      syncChrome();
    },
    fullscreenTarget: root,
    messages: getViewerMessages(options.locale ?? 'en-US'),
  });
  toolbarHost.appendChild(toolbar.element);

  const eventLogPanel = createEventLogPanel({
    open: eventLogOpen,
    logs: getEventLogs(),
    onClose: () => {
      eventLogOpen = false;
      syncChrome();
    },
    onSelect: options.onEventLogSelect,
    onExport: options.onEventLogsExport,
    onClear: () => {
      eventLogsCleared = true;
      options.onEventLogsClear?.();
      syncChrome();
    },
    messages: getViewerMessages(options.locale ?? 'en-US'),
  });
  root.appendChild(eventLogPanel.element);

  const syncChrome = () => {
    const messages = getViewerMessages(options.locale ?? 'en-US');
    const logs = getEventLogs();
    toolbar.update({
      currentPage,
      totalPages: renderDoc.pages.length,
      zoom,
      onPageChange: (page) => setPage(page),
      onZoomChange: (nextZoom) => setZoom(nextZoom),
      onFitWidth: () => setZoom(computeFitWidthZoom()),
      onFitPage: () => setZoom(computeFitPageZoom()),
      onPrint: () => { void handlePrint(); },
      onExportPDF: () => { void handleExportPDF(); },
      onExportFormat: handleExportFormat,
      searchOpen,
      onToggleSearch: () => {
        searchOpen = !searchOpen;
        if (!searchOpen) clearSearchHighlights();
        syncChrome();
        if (searchOpen) searchInput.focus();
      },
      sidebarOpen,
      onToggleSidebar: () => {
        sidebarOpen = !sidebarOpen;
        syncChrome();
      },
      hasParameters: getUserParameters().length > 0,
      parametersOpen,
      onToggleParameters: () => {
        parametersOpen = !parametersOpen;
        syncChrome();
      },
      eventLogCount: logs.length,
      onShowEventLogs: () => {
        eventLogOpen = true;
        syncChrome();
      },
      fullscreenTarget: root,
      messages,
    });
    searchBar.hidden = !searchOpen;
    searchInput.placeholder = messages.searchPlaceholder;
    searchPrevBtn.title = messages.searchPrev;
    searchNextBtn.title = messages.searchNext;
    renderParamBar();
    renderSidebar();
    eventLogPanel.update({
      open: eventLogOpen,
      logs,
      onClose: () => {
        eventLogOpen = false;
        syncChrome();
      },
      onSelect: options.onEventLogSelect,
      onExport: options.onEventLogsExport,
      onClear: () => {
        eventLogsCleared = true;
        options.onEventLogsClear?.();
        syncChrome();
      },
      messages,
    });
  };

  const recomputeAndRender = () => {
    renderDoc = computeDocument();
    eventLogsCleared = false;
    outputEventLogs = [];
    currentPage = Math.min(Math.max(1, currentPage), Math.max(1, renderDoc.pages.length));
    docView.update({ document: renderDoc, zoom, currentPage });
    if (searchOpen && searchQuery) {
      runSearch(searchQuery);
    }
    syncChrome();
  };

  const watchReportFonts = () => {
    const version = ++fontLoadVersion;
    void ensureReportFontsLoaded(options.template.fonts).then((waited) => {
      if (destroyed || version !== fontLoadVersion || !waited) return;
      renderDoc = computeDocument();
      docView.update({ document: renderDoc, zoom });
      syncChrome();
    });
  };

  const setPage = (page: number) => {
    const maxPage = Math.max(1, renderDoc.pages.length);
    currentPage = Math.min(Math.max(1, page), maxPage);
    docView.update({ currentPage });
    syncChrome();
  };

  const setZoom = (nextZoom: number) => {
    zoom = Math.min(300, Math.max(50, nextZoom));
    docView.update({ zoom });
    syncChrome();
  };

  const setParameters = (params: Record<string, unknown>) => {
    runtimeParams = resolveInitialParams(options.template, params);
    recomputeAndRender();
  };

  syncChrome();
  watchReportFonts();

  return {
    element: root,
    update(partial) {
      const prevFonts = options.template.fonts;
      const prevTemplateId = options.template.id;
      const shouldRecompute =
        partial.template !== undefined
        || partial.data !== undefined
        || partial.parameters !== undefined
        || partial.subreports !== undefined
        || partial.expressionVariables !== undefined
        || partial.expressionFunctions !== undefined;

      options = { ...options, ...partial };
      applyRootClass();

      if (partial.template !== undefined && partial.template.id !== prevTemplateId) {
        runtimeParams = resolveInitialParams(options.template, options.parameters);
        parametersOpen = getUserParameters().length > 0;
        paramBarDirty = false;
      } else if (partial.parameters !== undefined) {
        runtimeParams = resolveInitialParams(options.template, partial.parameters);
        paramBarDirty = false;
      }

      if (partial.zoom !== undefined) {
        zoom = partial.zoom;
      }
      if (partial.currentPage !== undefined) {
        currentPage = partial.currentPage;
      }

      if (shouldRecompute) {
        recomputeAndRender();
        if (options.template.fonts !== prevFonts) {
          watchReportFonts();
        }
      } else if (partial.zoom !== undefined || partial.currentPage !== undefined || partial.interactive !== undefined || partial.locale !== undefined) {
        docView.update({ zoom, currentPage, interactive: options.interactive !== false, locale: options.locale });
        syncChrome();
      } else {
        syncChrome();
      }
    },
    setTemplate(template) {
      this.update({ template });
    },
    setData(data) {
      this.update({ data });
    },
    setParameters(params) {
      paramBarDirty = false;
      setParameters(params);
      renderParamBar(true);
    },
    setPage,
    setZoom,
    setLocale(locale) {
      this.update({ locale });
    },
    getDocument: () => renderDoc,
    getState: () => ({
      currentPage,
      totalPages: renderDoc.pages.length,
      zoom,
      locale: options.locale ?? 'en-US',
      eventLogOpen,
      eventLogs: getEventLogs(),
      parameters: { ...runtimeParams },
    }),
    print: handlePrint,
    exportPDF: handleExportPDF,
    exportExcel: handleExportExcel,
    exportDocx: handleExportDocx,
    openEventLogs() {
      eventLogOpen = true;
      syncChrome();
    },
    closeEventLogs() {
      eventLogOpen = false;
      syncChrome();
    },
    destroy() {
      destroyed = true;
      fontLoadVersion += 1;
      if (scrollSyncRaf !== null) {
        ownerDoc.defaultView?.cancelAnimationFrame(scrollSyncRaf);
        scrollSyncRaf = null;
      }
      if (noticeTimer) {
        clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      previewScroll.removeEventListener('scroll', onPreviewScroll);
      ownerDoc.removeEventListener('keydown', onViewerKeyDown);
      docView.destroy();
      toolbar.destroy();
      eventLogPanel.destroy();
      root.remove();
    },
  };
}

export const mountViewer = createViewer;
