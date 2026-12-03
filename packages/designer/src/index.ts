export { createDesigner, mountDesigner } from './designer';
export type { DesignerInstance, DesignerOptions } from './designer';
export { applyDataFieldDescriptions, extractDataFieldDescriptions } from '@report-designer/core';
export type {
  ApplyDataFieldDescriptionsOptions,
  DataFieldDescriptionEntry,
  DataFieldDescriptions,
  DataGroupMeta,
} from '@report-designer/core';
export { createDesignerShell } from './components/shell/designerShell';
export type { DesignerShellInstance, DesignerShellOptions } from './components/shell/designerShell';
export { createDesignerStatusBar } from './components/shell/designerStatusBar';
export { createDesignerRibbon } from './components/ribbon/designerRibbon';
export { createCanvasView } from './components/canvas/canvasView';
export { createLeftPanel } from './components/leftPanel';
export { createDesignerPropertyPanel } from './components/panels/designerPropertyPanel';
export { openJsonDataSourceDialog } from './components/dialogs/jsonDataSourceDialog';
export {
  openDataSourceDescriptionsDialog,
  openDataFieldMetaDialog,
  openDataGroupMetaDialog,
} from './components/dialogs/dataSourceDescriptionsDialog';
export { openPageSetupDialog } from './components/dialogs/pageSetupDialog';
export { openReportCheckerDialog } from './components/dialogs/reportCheckerDialog';
export { openReportWizardDialog, buildWizardReportTemplate } from './components/dialogs/reportWizardDialog';
export { openExpressionEditorDialog } from './components/expressionEditorDialog';
export { openEventEditorDialog } from './components/events/eventEditorDialog';
export { openTextStyleLibraryDialog } from './components/textStyleLibraryDialog';
export { openConditionalFormatManager } from './components/conditionalFormatManager';
export { createInlineExpressionEditor } from './components/expression/inlineExpressionEditor';
export { createRichTextInlineEditor } from './components/richtext/richTextInlineEditor';
export type { DesignerSaveHandler } from './components/template-save';
export { saveTemplate, saveTemplateAsJson } from './components/template-save';
export { openTemplate } from './components/template-open';
export { createDesignerStore, designerStore, useDesignerStore } from './store/designer-store';
export type {
  CanvasUserGuide,
  DesignerEventNavigationTarget,
  DesignerState,
  DesignerStore,
  DesignerTheme,
  FormatPainterPayload,
  HistoryTimelineEntry,
  PropertyGridLevel,
  PropertyGridMode,
  TableCellSelection,
  TableRowSelection,
} from './store/designer-store';
export { createDesignerI18n, designerMessages, interpolateMessage } from './i18n';
export type { DesignerI18n, DesignerLocale, DesignerMessageKey } from './i18n';
export { ensureDesignerStyles, DESIGNER_STYLES_CSS } from './ui/styles';
export type { ExpressionCatalogExtensions } from './expression/expression-catalog';
export {
  registerMonacoLoader,
  unregisterMonacoLoader,
  getMonacoLoader,
  hasMonacoLoader,
} from './code-editor-registry';
export type { MonacoLoader } from './code-editor-registry';
export { resolveExpressionCatalog, createRuntimeExpressionCatalogExtensions } from './expression/expression-catalog';
