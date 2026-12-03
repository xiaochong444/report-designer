# API Reference

Public exports for all **8 publishable packages** in the Report Designer monorepo.

---

## `@report-designer/core`

Pure TypeScript engine with zero UI or framework dependencies.

### Template Model & Validation

| Export | Kind | Description |
| --- | --- | --- |
| `ReportTemplate`, `Page`, `Band`, `BandType` | `interface / type` | Root template (`version: '2.0'`), pages (`unlimitedHeight`), bands (`STANDARD_BAND_TYPES` including `child`, `emptyData`). |
| `ReportComponent`, `TextComponent`, `TableComponent`, `CrossTabComponent`, `ChartComponent`, `SparklineComponent`, `GaugeComponent`, `ImageComponent`, `BarcodeComponent`, `QRCodeComponent`, `CheckboxComponent`, `RichtextComponent`, `SubreportComponent`, `PanelComponent`, `LineComponent`, `ShapeComponent`, `PageNumberComponent`, `DateTimeComponent` | `interface` | Component definitions, including `interaction` (`ComponentInteractionConfig`). |
| `DataSource`, `DataField`, `DataGroupMeta`, `DataFieldDescriptions`, `DataFieldDescriptionEntry`, `CalculatedColumn`, `DataRelation`, `ReportVariable`, `ReportParameter`, `ReportStyle`, `ConditionalFormat`, `ConditionRule`, `ReportFont`, `TextFormatConfig`, `BorderConfig`, `FontConfig` | `interface / type` | Dictionary (including `label`, `description`, `groupDescriptions`), parameters, variables, relations, styles, conditional formats, and formatting types. |
| `createDefaultTemplate`, `normalizeTemplate`, `validateTemplate` | `function` | Template creation, normalization, and validation. |
| `inferJsonDictionary`, `expandJsonDataBySources`, `mergeInferredDataSources`, `applyDataFieldDescriptions`, `extractDataFieldDescriptions` | `function` | Automatic JSON dictionary & rowset inference, plus applying/extracting human-readable field & group descriptions. |

### Rendering, Expressions, Events & Commands

| Export | Kind | Description |
| --- | --- | --- |
| `renderReport`, `RenderDocument`, `RenderPage`, `RenderBandBox`, `RenderComponentBox`, `RenderInteraction`, `RenderBookmark` | `function / interface` | Pure rendering pipeline producing immutable `RenderDocument` (supports `twoPass`, `unlimitedHeight`, cross-tabs, bookmarks). |
| `tokenize`, `parse`, `evaluate`, `evalExpression`, `builtinFunctions`, `EvalContext`, `BuiltinFunction` | `function / interface` | Expression lexer, parser, AST evaluator, and built-in function registry. |
| `EventContext`, `EventScript`, `EventMap`, `EventLogEntry`, `EventMode` | `interface / type` | Lifecycle event system (`beforeData`, `beforeRender`, `beforePrint`, `afterPrint`, `getValue`, etc.). |
| `CommandDispatcher` | `class` | Command undo/redo dispatcher (`execute`, `undo`, `redo`, `getHistoryEntries`, `getFutureEntries`, `jumpToHistoryIndex`). |
| `formatValue`, `resolveTextStyle`, `evaluateCondition` | `function` | Structured text formatting, style resolution, and conditional evaluation. |

---

## `@report-designer/viewer`

Framework-agnostic pure JS/TS interactive previewer, printer, and multi-format exporter.

### Mounting & DOM Rendering

| Export | Kind | Description |
| --- | --- | --- |
| `createViewer` (alias `mountViewer`) | `function` | Mounts the full interactive Viewer (`ViewerOptions` -> `ViewerInstance`). |
| `createViewerToolbar`, `createEventLogPanel` | `function` | Composable pure JS toolbar and event log drawer factories. |
| `createRenderDocumentView`, `renderDocumentToDom`, `renderComponentToDom` | `function` | DOM document/component renderers supporting `interactive` sorting, collapsible `groupHeader`, and `onDrillDown`. |
| `ensureViewerStyles`, `installBrowserTextMetrics`, `ensureReportFontsLoaded` | `function` | Style injection, browser canvas text measurement, and webfont loading. |

### Exports & Printing

| Export | Kind | Description |
| --- | --- | --- |
| `exportToPDF`, `exportRenderDocumentToPDF`, `downloadPDF`, `loadPdfFontBytes`, `clearPdfFontCache` | `function` | Lazy-loaded PDF export (`pdf-lib` + `@pdf-lib/fontkit`) with auto & cached CJK font embedding. |
| `exportToExcel`, `downloadExcel`, `ExcelExportOptions` | `function / interface` | Styled OOXML `.xlsx` exporter (per-side colored borders, currency/percent `numFmt`, CJK column widths, `freezeRows`). |
| `exportToDocx`, `downloadDocx` | `function` | OOXML Word `.docx` exporter. |
| `exportToHtml`, `exportToHtmlAsync`, `downloadHtml` | `function` | Standalone HTML export (async variant captures chart snapshots). |
| `exportToSvg`, `exportToSvgAsync`, `downloadSvg` | `function` | Vector SVG export with `<image>` and async chart snapshots. |
| `exportToCsv`, `downloadCsv` | `function` | UTF-8 BOM CSV export. |
| `printReport`, `printRenderDocument`, `buildPrintHtml` | `function` | Isolated iframe browser printing. |
| `printRenderDocumentWithChromeExtension`, `buildChromePrintRequest`, `sendChromePrintRequest` | `function` | Chrome extension silent-print bridge. |

### Plugin Registries & Built-in Visuals

| Export | Kind | Description |
| --- | --- | --- |
| `registerChartRenderer`, `unregisterChartRenderer`, `getChartRenderer`, `hasChartRenderer`, `onChartRendererChange`, `resolveChartSnapshots` | `function` | Chart renderer plugin registry (used by `@report-designer/chart` or custom adapters). |
| `registerCodeSymbolRenderer`, `unregisterCodeSymbolRenderer`, `getCodeSymbolRenderer`, `hasCodeSymbolRenderer`, `onCodeSymbolRendererChange`, `renderCodeSymbolSvg`, `BARCODE_FORMATS`, `QR_CODE_FORMATS` | `function / const` | Barcode/QR plugin registry + built-in zero-dep `CODE128` & `QR_CODE` SVG renderer. |
| `buildSparklineSvgMarkup`, `buildGaugeSvgMarkup` | `function` | Zero-dep vector SVG generators for Sparkline & Gauge widgets. |
| `getViewerMessages`, `viewerMessages`, `ViewerLocale` | `function / type` | Viewer i18n (`'en-US' \| 'zh-CN'`). |

---

## `@report-designer/designer`

Framework-agnostic pure JS/TS visual report designer.

| Export | Kind | Description |
| --- | --- | --- |
| `createDesigner` (alias `mountDesigner`) | `function` | Mounts the complete visual Designer (`DesignerOptions` including `dataDescriptions` -> `DesignerInstance` with `setDataDescriptions`). |
| `createDesignerShell`, `createDesignerRibbon`, `createLeftPanel`, `createCanvasView`, `createDesignerPropertyPanel`, `createDesignerStatusBar` | `function` | Composable pure JS designer shell region factories. |
| `openReportWizardDialog`, `buildWizardReportTemplate` | `function` | One-Click Report Wizard dialog and programmatic generator. |
| `openDataSourceDescriptionsDialog`, `openDataFieldMetaDialog`, `openDataGroupMetaDialog` | `function` | Bulk Field Descriptions Manager (with JSON import/export) and per-field/group label & description editors. |
| `openReportCheckerDialog`, `openPageSetupDialog`, `openJsonDataSourceDialog`, `openExpressionEditorDialog`, `openEventEditorDialog`, `openTextStyleLibraryDialog`, `openConditionalFormatManager` | `function` | Pure JS modal dialogs. |
| `createInlineExpressionEditor`, `createRichTextInlineEditor` | `function` | Inline expression and lazy Tiptap rich text editors. |
| `saveTemplate`, `saveTemplateAsJson`, `openTemplate`, `applyDataFieldDescriptions`, `extractDataFieldDescriptions` | `function` | Template JSON import/export and data description utilities. |
| `createDesignerStore`, `designerStore`, `useDesignerStore` | `function / store` | Lightweight zero-dep reactive store (isolated per instance by default; supports `liveDataPreview`, `userGuides`, `getHistoryTimeline`, `jumpToHistory`, `applyWizardTemplate`, `designerTheme`, `updateDataSourceMeta`, `updateDataGroupMeta`, `updateDataFieldMeta`, `batchUpdateDataSourceDescriptions`). |
| `registerMonacoLoader`, `unregisterMonacoLoader`, `getMonacoLoader`, `hasMonacoLoader` | `function` | Optional Monaco code editor plugin registry (used by `@report-designer/monaco`). |
| `createDesignerI18n`, `designerMessages`, `ensureDesignerStyles`, `resolveExpressionCatalog` | `function` | i18n (`'zh-CN' \| 'en-US'`), CSS auto-injection, and expression catalog utilities. |

---

## Optional Plugin Packages

### `@report-designer/chart`

| Export / Entry | Description |
| --- | --- |
| `@report-designer/chart/register` | Side-effect entry that auto-registers VisActor VChart/VSeed renderer on import. |
| `registerVChartRenderer`, `unregisterVChartRenderer`, `createVChartRenderer`, `vchartRenderer` | Explicit registration/disposal APIs. |

### `@report-designer/barcode`

| Export / Entry | Description |
| --- | --- |
| `@report-designer/barcode/register` | Side-effect entry that auto-registers `bwip-js` full-symbology renderer on import. |
| `registerBwipBarcodeRenderer`, `unregisterBwipBarcodeRenderer`, `createBwipBarcodeRenderer`, `bwipBarcodeRenderer` | Explicit registration/disposal APIs. |

### `@report-designer/monaco`

| Export / Entry | Description |
| --- | --- |
| `@report-designer/monaco/register` | Side-effect entry that auto-registers the minimal JS-only Monaco loader on import. |
| `registerMonacoEditor`, `unregisterMonacoEditor`, `loadMinimalMonaco` | Explicit registration/disposal APIs. |

---

## Framework Wrappers

### `@report-designer/react` (React 18 / 19)

| Export | Kind | Description |
| --- | --- | --- |
| `ReportDesigner` (alias `Designer`) | `component` | React wrapper with ref (`ReportDesignerRef`). |
| `ReportViewer` (alias `Viewer`) | `component` | React wrapper with ref (`ReportViewerRef`). |
| `useReportDesigner`, `useReportViewer` | `hook` | Imperative React hooks mounting into a container ref. |
| Re-exports | `utilities` | Convenience re-exports (`createDesigner`, `createViewer`, `exportToPDF`, `printReport`, `loadPdfFontBytes`, plugin registries). |

### `@report-designer/vue` (Vue 3)

| Export | Kind | Description |
| --- | --- | --- |
| `ReportDesigner` (alias `Designer`) | `component` | Vue 3 component supporting `v-model:template` and exposed methods. |
| `ReportViewer` (alias `Viewer`) | `component` | Vue 3 component with reactive props, events, and exposed methods. |
| `useReportDesigner`, `useReportViewer` | `composable` | Vue 3 composables mounting into a template ref. |
| `ReportDesignerPlugin` | `Vue plugin` | Global `app.use(ReportDesignerPlugin)` registration. |
| Re-exports | `utilities` | Convenience re-exports matching `@report-designer/react`. |
