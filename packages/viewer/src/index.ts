import { installBrowserTextMetrics } from './renderers/text-metrics';

// 消费方可能直接调用 core 的 renderReport（如自行组装打印文档），入口装一次度量器即可全覆盖。
installBrowserTextMetrics();

export { Viewer } from './components/Viewer';
export { ViewerToolbar } from './components/ViewerToolbar';
export { EventLogPanel } from './components/EventLogPanel';
export { exportToPDF, printReport, downloadPDF } from './export';
export { buildChromePrintRequest, printRenderDocumentWithChromeExtension, sendChromePrintRequest } from './print/chrome-extension-print';
export { RenderDocumentView } from './renderers/dom/RenderDocumentView';
export { RenderComponent } from './renderers/dom/renderComponent';
export { exportRenderDocumentToPDF } from './export/pdf/export-render-document';
export { buildPrintHtml, printRenderDocument } from './print/print-frame';
export { BARCODE_FORMATS, QR_CODE_FORMATS, renderCodeSymbolSvg } from './code-symbols';
export { getViewerMessages, viewerMessages } from './i18n';
export type { PdfExportOptions } from './export/pdf/export-render-document';
export type { ChromeExtensionPrintOptions, ChromePrintBackend, ChromePrintRequest, ChromePrintResponse, ChromePrintTransport } from './print/chrome-extension-print';
export type { PrintReportOptions } from './export';
export type { ViewerLocale, ViewerMessages } from './i18n';
