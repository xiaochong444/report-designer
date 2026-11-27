import {
  renderReport,
  type EventLogEntry,
  type RenderDocument,
  type RenderReportOptions,
  type ReportTemplate,
} from '@report-designer/core';
import { downloadPDF, exportToPDF, printReport, type PdfExportOptions, type PrintReportOptions } from '../export';
import { createRenderDocumentView } from '../renderers/dom/renderDocumentView';
import { ensureReportFontsLoaded } from '../renderers/font-loading';
import { installBrowserTextMetrics } from '../renderers/text-metrics';
import { getViewerMessages, type ViewerLocale } from '../i18n';
import { ensureViewerStyles } from '../styles/inject-styles';
import { createViewerToolbar } from './viewerToolbar';
import { createEventLogPanel } from './eventLogPanel';

installBrowserTextMetrics();

export interface ViewerOptions {
  template: ReportTemplate;
  data: unknown;
  className?: string;
  subreports?: RenderReportOptions['subreports'];
  expressionVariables?: RenderReportOptions['expressionVariables'];
  expressionFunctions?: RenderReportOptions['expressionFunctions'];
  printOptions?: PrintReportOptions;
  pdfOptions?: PdfExportOptions;
  onEventLogSelect?: (entry: EventLogEntry) => void;
  onEventLogsClear?: () => void;
  onEventLogsExport?: (logs: EventLogEntry[]) => void;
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
}

export interface ViewerInstance {
  readonly element: HTMLDivElement;
  update: (options: Partial<ViewerOptions>) => void;
  setTemplate: (template: ReportTemplate) => void;
  setData: (data: unknown) => void;
  setPage: (page: number) => void;
  setZoom: (zoom: number) => void;
  setLocale: (locale: ViewerLocale) => void;
  getDocument: () => RenderDocument;
  getState: () => ViewerStateSnapshot;
  print: () => Promise<void>;
  exportPDF: (filename?: string) => Promise<Uint8Array>;
  openEventLogs: () => void;
  closeEventLogs: () => void;
  destroy: () => void;
}

export function createViewer(container: HTMLElement, initialOptions: ViewerOptions): ViewerInstance {
  const ownerDoc = container.ownerDocument ?? document;
  ensureViewerStyles(ownerDoc);

  let options: ViewerOptions = { ...initialOptions };
  let currentPage = initialOptions.currentPage ?? 1;
  let zoom = initialOptions.zoom ?? 100;
  let eventLogOpen = false;
  let eventLogsCleared = false;
  let outputEventLogs: EventLogEntry[] = [];
  let destroyed = false;
  let fontLoadVersion = 0;

  const computeDocument = (): RenderDocument => renderReport(options.template, options.data, {
    subreports: options.subreports,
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

  const previewScroll = ownerDoc.createElement('div');
  previewScroll.className = 'rd-viewer-preview-scroll';
  previewScroll.setAttribute('data-testid', 'viewer-preview-scroll');

  root.appendChild(toolbarHost);
  root.appendChild(previewScroll);
  container.appendChild(root);

  const getEventLogs = (): EventLogEntry[] => (
    eventLogsCleared ? [] : [...(renderDoc.eventLogs ?? []), ...outputEventLogs]
  );

  const handlePrint = (): Promise<void> => printReport(renderDoc, options.printOptions);

  const handleExportPDF = async (filename = 'report.pdf'): Promise<Uint8Array> => {
    await ensureReportFontsLoaded(options.template.fonts);
    const pdfDocument = renderReport(options.template, options.data, {
      subreports: options.subreports,
      expressionVariables: options.expressionVariables,
      expressionFunctions: options.expressionFunctions,
      mode: 'pdf',
    });
    eventLogsCleared = false;
    outputEventLogs = pdfDocument.eventLogs ?? [];
    syncChrome();
    const pdfBytes = await exportToPDF(pdfDocument, options.pdfOptions);
    await downloadPDF(pdfBytes, filename);
    return pdfBytes;
  };

  const docView = createRenderDocumentView(previewScroll, {
    document: renderDoc,
    zoom,
    currentPage,
    scrollContainer: previewScroll,
    ownerDocument: ownerDoc,
  });

  const toolbar = createViewerToolbar({
    currentPage,
    totalPages: renderDoc.pages.length,
    zoom,
    onPageChange: (page) => setPage(page),
    onZoomChange: (nextZoom) => setZoom(nextZoom),
    onPrint: () => { void handlePrint(); },
    onExportPDF: () => { void handleExportPDF(); },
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
      onPrint: () => { void handlePrint(); },
      onExportPDF: () => { void handleExportPDF(); },
      eventLogCount: logs.length,
      onShowEventLogs: () => {
        eventLogOpen = true;
        syncChrome();
      },
      fullscreenTarget: root,
      messages,
    });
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

  watchReportFonts();

  return {
    element: root,
    update(partial) {
      const prevFonts = options.template.fonts;
      const shouldRecompute =
        partial.template !== undefined
        || partial.data !== undefined
        || partial.subreports !== undefined
        || partial.expressionVariables !== undefined
        || partial.expressionFunctions !== undefined;

      options = { ...options, ...partial };
      applyRootClass();

      if (partial.zoom !== undefined) {
        zoom = partial.zoom;
      }
      if (partial.currentPage !== undefined) {
        currentPage = partial.currentPage;
      }

      if (shouldRecompute) {
        renderDoc = computeDocument();
        eventLogsCleared = false;
        outputEventLogs = [];
        currentPage = Math.min(Math.max(1, currentPage), Math.max(1, renderDoc.pages.length));
        docView.update({ document: renderDoc, zoom, currentPage });
        if (options.template.fonts !== prevFonts) {
          watchReportFonts();
        }
      } else if (partial.zoom !== undefined || partial.currentPage !== undefined) {
        docView.update({ zoom, currentPage });
      }
      syncChrome();
    },
    setTemplate(template) {
      this.update({ template });
    },
    setData(data) {
      this.update({ data });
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
    }),
    print: handlePrint,
    exportPDF: handleExportPDF,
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
      docView.destroy();
      toolbar.destroy();
      eventLogPanel.destroy();
      root.remove();
    },
  };
}

export const mountViewer = createViewer;
