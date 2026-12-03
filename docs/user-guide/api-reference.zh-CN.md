# API 参考

本页面提供 Report Designer 全部 **8 个可发布包** 的公共导出参考。

---

## `@report-designer/core`

纯 TypeScript 引擎，零 UI 与前端框架依赖（浏览器与 Node.js 通用）。

### 模板模型与验证

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `ReportTemplate`、`Page`、`Band`、`BandType` | `interface / type` | 根模板（`version: '2.0'`，`twoPass`）、页面（`unlimitedHeight`）、带区（含 `child`、`emptyData`）。 |
| `ReportComponent`、`TextComponent`、`TableComponent`、`CrossTabComponent`、`ChartComponent`、`SparklineComponent`、`GaugeComponent`、`ImageComponent`、`BarcodeComponent`、`QRCodeComponent`、`CheckboxComponent`、`RichtextComponent`、`SubreportComponent`、`PanelComponent`、`LineComponent`、`ShapeComponent`、`PageNumberComponent`、`DateTimeComponent` | `interface` | 全部组件模型接口，包含交互配置 `ComponentInteractionConfig`。 |
| `DataSource`、`DataField`、`DataGroupMeta`、`DataFieldDescriptions`、`DataFieldDescriptionEntry`、`CalculatedColumn`、`DataRelation`、`ReportVariable`、`ReportParameter`、`ReportStyle`、`ConditionalFormat`、`ConditionRule`、`ReportFont`、`TextFormatConfig`、`BorderConfig`、`FontConfig` | `interface / type` | 数据字典（含 `label`、`description`、`groupDescriptions`）、计算列、主从关系、变量、参数、样式、条件格式与排版配置。 |
| `createDefaultTemplate`、`normalizeTemplate`、`validateTemplate` | `function` | 模板创建、默认值补全与结构校验。 |
| `inferJsonDictionary`、`expandJsonDataBySources`、`mergeInferredDataSources`、`applyDataFieldDescriptions`、`extractDataFieldDescriptions` | `function` | 自动 JSON 数据字典与数组行集推断，以及字段/分组中文说明的批量应用与提取。 |

### 渲染、表达式、事件与命令引擎

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `renderReport`、`RenderDocument`、`RenderPage`、`RenderBandBox`、`RenderComponentBox`、`RenderInteraction`、`RenderBookmark` | `function / interface` | 渲染管线与不可变渲染文档（支持 `twoPass`、`unlimitedHeight`、交叉表与书签）。 |
| `tokenize`、`parse`、`evaluate`、`evalExpression`、`builtinFunctions`、`EvalContext`、`BuiltinFunction` | `function / interface` | 表达式词法分析、解析、AST 求值与内置函数库。 |
| `EventContext`、`EventScript`、`EventMap`、`EventLogEntry`、`EventMode` | `interface / type` | 生命周期事件引擎（`beforeData`、`beforeRender`、`beforePrint`、`afterPrint`、`getValue` 等）。 |
| `CommandDispatcher` | `class` | 命令式撤销/重做调度器（`execute`、`undo`、`redo`、`getHistoryEntries`、`getFutureEntries`、`jumpToHistoryIndex`）。 |
| `formatValue`、`resolveTextStyle`、`evaluateCondition` | `function` | 结构化文本格式化、样式解析与条件求值。 |

---

## `@report-designer/viewer`

纯原生 JS/TS 交互式预览器、打印与多格式导出包。

### 挂载与 DOM 渲染

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `createViewer`（别名 `mountViewer`） | `function` | 挂载完整交互式预览器（`ViewerOptions` -> `ViewerInstance`）。 |
| `createViewerToolbar`、`createEventLogPanel` | `function` | 可组合纯 JS 工具栏与事件日志抽屉工厂。 |
| `createRenderDocumentView`、`renderDocumentToDom`、`renderComponentToDom` | `function` | DOM 渲染器，支持 `interactive` 表格列排序、`groupHeader` 折叠与 `onDrillDown` 回调。 |
| `ensureViewerStyles`、`installBrowserTextMetrics`、`ensureReportFontsLoaded` | `function` | 样式自动注入、浏览器文本测量与自定义字体加载。 |

### 导出与打印

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `exportToPDF`、`exportRenderDocumentToPDF`、`downloadPDF`、`loadPdfFontBytes`、`clearPdfFontCache` | `function` | 懒加载 PDF 导出（`pdf-lib` + `@pdf-lib/fontkit`）与中文字体自动/缓存嵌入。 |
| `exportToExcel`、`downloadExcel`、`ExcelExportOptions` | `function / interface` | 带样式 OOXML `.xlsx` 导出（分边彩色边框、货币/百分比格式、中文字宽、`freezeRows`）。 |
| `exportToDocx`、`downloadDocx` | `function` | OOXML Word `.docx` 导出。 |
| `exportToHtml`、`exportToHtmlAsync`、`downloadHtml` | `function` | 独立打印就绪 HTML 导出（异步版自动嵌入图表快照）。 |
| `exportToSvg`、`exportToSvgAsync`、`downloadSvg` | `function` | 矢量 SVG 导出，支持 `<image>` 与异步图表快照。 |
| `exportToCsv`、`downloadCsv` | `function` | UTF-8 BOM CSV 导出。 |
| `printReport`、`printRenderDocument`、`buildPrintHtml` | `function` | 隔离 iframe 浏览器打印。 |
| `printRenderDocumentWithChromeExtension`、`buildChromePrintRequest`、`sendChromePrintRequest` | `function` | Chrome 扩展静默打印桥接。 |

### 插件注册表与内置矢量组件

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `registerChartRenderer`、`unregisterChartRenderer`、`getChartRenderer`、`hasChartRenderer`、`onChartRendererChange`、`resolveChartSnapshots` | `function` | 图表渲染插件注册表（供 `@report-designer/chart` 或自定义图表库接入）。 |
| `registerCodeSymbolRenderer`、`unregisterCodeSymbolRenderer`、`getCodeSymbolRenderer`、`hasCodeSymbolRenderer`、`onCodeSymbolRendererChange`、`renderCodeSymbolSvg`、`BARCODE_FORMATS`、`QR_CODE_FORMATS` | `function / const` | 条码/二维码插件注册表 + 内置零依赖 `CODE128` / `QR_CODE` SVG 生成器。 |
| `buildSparklineSvgMarkup`、`buildGaugeSvgMarkup` | `function` | 迷你图与仪表盘零依赖矢量 SVG 生成器。 |
| `getViewerMessages`、`viewerMessages`、`ViewerLocale` | `function / type` | 预览器国际化（`'zh-CN' \| 'en-US'`）。 |

---

## `@report-designer/designer`

纯原生 JS/TS 可视化报表设计器。

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `createDesigner`（别名 `mountDesigner`） | `function` | 挂载完整可视化设计器（`DesignerOptions` 支持 `dataDescriptions` -> `DesignerInstance` 支持 `setDataDescriptions`）。 |
| `createDesignerShell`、`createDesignerRibbon`、`createLeftPanel`、`createCanvasView`、`createDesignerPropertyPanel`、`createDesignerStatusBar` | `function` | 可组合纯 JS 外壳区域工厂。 |
| `openReportWizardDialog`、`buildWizardReportTemplate` | `function` | 一键报表向导弹窗与模板生成函数。 |
| `openDataSourceDescriptionsDialog`、`openDataFieldMetaDialog`、`openDataGroupMetaDialog` | `function` | 数据源与字段说明批量管理器（含 JSON 导入/导出）及单字段/分组说明编辑弹窗。 |
| `openReportCheckerDialog`、`openPageSetupDialog`、`openJsonDataSourceDialog`、`openExpressionEditorDialog`、`openEventEditorDialog`、`openTextStyleLibraryDialog`、`openConditionalFormatManager` | `function` | 各类纯 JS 模态弹窗。 |
| `createInlineExpressionEditor`、`createRichTextInlineEditor` | `function` | 内联表达式编辑器与按需懒加载 Tiptap 富文本编辑器。 |
| `saveTemplate`、`saveTemplateAsJson`、`openTemplate`、`applyDataFieldDescriptions`、`extractDataFieldDescriptions` | `function` | 模板 JSON 导入/导出与字段说明批量应用/提取辅助函数。 |
| `createDesignerStore`、`designerStore`、`useDesignerStore` | `function / store` | 零依赖轻量响应式状态库（默认每个设计器实例独立，支持 `liveDataPreview`、`userGuides`、`getHistoryTimeline`、`jumpToHistory`、`applyWizardTemplate`、`designerTheme`、`updateDataSourceMeta`、`updateDataGroupMeta`、`updateDataFieldMeta`、`batchUpdateDataSourceDescriptions`）。 |
| `registerMonacoLoader`、`unregisterMonacoLoader`、`getMonacoLoader`、`hasMonacoLoader` | `function` | 可选 Monaco 代码编辑器插件注册表（供 `@report-designer/monaco` 使用）。 |
| `createDesignerI18n`、`designerMessages`、`ensureDesignerStyles`、`resolveExpressionCatalog` | `function` | 国际化（`'zh-CN' \| 'en-US'`）、样式自动注入与表达式目录解析。 |

---

## 可选插件包

### `@report-designer/chart`

| 导出 / 入口 | 说明 |
| --- | --- |
| `@report-designer/chart/register` | 一行引入自动注册 VisActor VChart/VSeed 渲染与快照适配器。 |
| `registerVChartRenderer`、`unregisterVChartRenderer`、`createVChartRenderer`、`vchartRenderer` | 手动注册与卸载 API。 |

### `@report-designer/barcode`

| 导出 / 入口 | 说明 |
| --- | --- |
| `@report-designer/barcode/register` | 一行引入自动注册 `bwip-js` 全制式一维/二维条码适配器。 |
| `registerBwipBarcodeRenderer`、`unregisterBwipBarcodeRenderer`、`createBwipBarcodeRenderer`、`bwipBarcodeRenderer` | 手动注册与卸载 API。 |

### `@report-designer/monaco`

| 导出 / 入口 | 说明 |
| --- | --- |
| `@report-designer/monaco/register` | 一行引入自动注册精简版 JS-only Monaco 代码编辑器加载器。 |
| `registerMonacoEditor`、`unregisterMonacoEditor`、`loadMinimalMonaco` | 手动注册与卸载 API。 |

---

## 框架封装包

### `@report-designer/react`（React 18 / 19）

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `ReportDesigner`（别名 `Designer`） | `component` | React 设计器组件，支持 `ReportDesignerRef` 命令式调用。 |
| `ReportViewer`（别名 `Viewer`） | `component` | React 预览器组件，支持 `ReportViewerRef` 命令式调用。 |
| `useReportDesigner`、`useReportViewer` | `hook` | 挂载至容器 ref 的 React Hooks。 |
| 便捷重导出 | `utilities` | 重导出 `createDesigner`、`createViewer`、`exportToPDF`、`printReport`、`loadPdfFontBytes` 及三个插件注册表。 |

### `@report-designer/vue`（Vue 3）

| 导出 | 类型 | 说明 |
| --- | --- | --- |
| `ReportDesigner`（别名 `Designer`） | `component` | Vue 3 设计器组件，支持 `v-model:template` 与 `defineExpose` 方法。 |
| `ReportViewer`（别名 `Viewer`） | `component` | Vue 3 预览器组件，支持响应式 props、事件与 `defineExpose` 方法。 |
| `useReportDesigner`、`useReportViewer` | `composable` | 挂载至模板 ref 的 Vue 3 Composables。 |
| `ReportDesignerPlugin` | `Vue plugin` | `app.use(ReportDesignerPlugin)` 全局插件注册。 |
| 便捷重导出 | `utilities` | 与 `@report-designer/react` 一致的常用工具重导出。 |
