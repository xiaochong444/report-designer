export { ReportViewer, Viewer } from './ReportViewer';
export { ReportDesigner, Designer } from './ReportDesigner';
export { useReportViewer, useReportDesigner } from './composables';
export { ReportDesignerPlugin } from './plugin';
export type { ReportDesignerPluginOptions } from './plugin';

// Re-export common pure-JS utilities and types for convenience
export {
  createViewer,
  mountViewer,
  exportToPDF,
  printReport,
  downloadPDF,
  ensureViewerStyles,
  registerChartRenderer,
  unregisterChartRenderer,
  getChartRenderer,
  hasChartRenderer,
} from '@report-designer/viewer';
export type {
  ViewerInstance,
  ViewerOptions,
  ViewerLocale,
  ViewerStateSnapshot,
  PdfExportOptions,
  PrintReportOptions,
  ChartRendererAdapter,
  MountedChartHandle,
  ChartSize,
} from '@report-designer/viewer';

export {
  createDesigner,
  mountDesigner,
  createDesignerStore,
  saveTemplate,
  saveTemplateAsJson,
  openTemplate,
  ensureDesignerStyles,
} from '@report-designer/designer';
export type {
  DesignerInstance,
  DesignerOptions,
  DesignerLocale,
  DesignerEventNavigationTarget,
  DesignerSaveHandler,
  DesignerStore,
  DesignerState,
  ExpressionCatalogExtensions,
} from '@report-designer/designer';
