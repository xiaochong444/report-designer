export { createViewer, mountViewer } from './components/viewer';
export type { ViewerInstance, ViewerOptions, ViewerStateSnapshot } from './components/viewer';
export { createViewerToolbar } from './components/viewerToolbar';
export type { ViewerToolbarInstance, ViewerToolbarOptions } from './components/viewerToolbar';
export { createEventLogPanel } from './components/eventLogPanel';
export type { EventLogPanelInstance, EventLogPanelOptions } from './components/eventLogPanel';
export { createRenderDocumentView, renderDocumentToDom } from './renderers/dom/renderDocumentView';
export type { RenderDocumentViewInstance, RenderDocumentViewOptions, RenderedDocumentDom } from './renderers/dom/renderDocumentView';
export { MM_TO_PX, renderComponentToDom, toAbsoluteStyle } from './renderers/dom/renderComponent';
export type { CssStyleMap, RenderComponentDomOptions } from './renderers/dom/renderComponent';
export { ensureViewerStyles, VIEWER_BASE_CSS } from './styles/inject-styles';
export { installBrowserTextMetrics } from './renderers/text-metrics';
export { ensureReportFontsLoaded } from './renderers/font-loading';
export {
  exportToPDF,
  exportToExcel,
  exportToDocx,
  exportToHtml,
  exportToHtmlAsync,
  exportToCsv,
  exportToSvg,
  exportToSvgAsync,
  printReport,
  downloadPDF,
  downloadExcel,
  downloadDocx,
  downloadHtml,
  downloadCsv,
  downloadSvg,
} from './export';
export type { ExcelExportOptions } from './export/excel/export-excel';
export {
  registerChartRenderer,
  unregisterChartRenderer,
  getChartRenderer,
  hasChartRenderer,
  onChartRendererChange,
  resolveChartSnapshots,
} from './renderers/chart-registry';
export type {
  ChartRendererAdapter,
  ChartRendererListener,
  ChartSize,
  MountedChartHandle,
} from './renderers/chart-registry';
export { buildSparklineSvgMarkup, buildGaugeSvgMarkup } from './renderers/visual-widgets';
export { buildChromePrintRequest, printRenderDocumentWithChromeExtension, sendChromePrintRequest } from './print/chrome-extension-print';
export { exportRenderDocumentToPDF, loadPdfFontBytes, clearPdfFontCache } from './export/pdf/export-render-document';
export { buildPrintHtml, printRenderDocument } from './print/print-frame';
export {
  BARCODE_FORMATS,
  QR_CODE_FORMATS,
  renderCodeSymbolSvg,
  registerCodeSymbolRenderer,
  unregisterCodeSymbolRenderer,
  getCodeSymbolRenderer,
  hasCodeSymbolRenderer,
  onCodeSymbolRendererChange,
} from './code-symbols';
export type {
  BarcodeFormat,
  QRCodeFormat,
  CodeSymbolType,
  CodeSymbolOptions,
  CodeSymbolRenderer,
  CodeSymbolRendererListener,
  RenderedCodeSymbolSvg,
} from './code-symbols';
export { getViewerMessages, viewerMessages } from './i18n';
export type { PdfExportOptions } from './export/pdf/export-render-document';
export type { ChromeExtensionPrintOptions, ChromePrintBackend, ChromePrintRequest, ChromePrintResponse, ChromePrintTransport } from './print/chrome-extension-print';
export type { PrintReportOptions } from './export';
export type { ViewerLocale, ViewerMessages } from './i18n';
