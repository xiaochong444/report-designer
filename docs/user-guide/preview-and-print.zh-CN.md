# 预览与打印

`@report-designer/viewer` 是纯原生 JS/TS 实现的交互式报表预览器、打印引擎与多格式导出工具包。在原生项目中使用 `createViewer(container, options)`，在 React / Vue 3 项目中使用 `@report-designer/react` 或 `@report-designer/vue` 导出的 `<ReportViewer />`。

## 挂载预览器

### 纯原生 JS / TS

```ts
import { createViewer } from '@report-designer/viewer';
import type { ReportTemplate } from '@report-designer/core';

const viewer = createViewer(document.getElementById('viewer')!, {
  template,
  data,
  locale: 'zh-CN',
  interactive: true,
  expressionVariables: { reportName: '月度经营报表' },
  onDrillDown: ({ pageId, parameters, componentId }) => {
    console.log('触发下钻：', pageId, parameters, componentId);
  },
});

// 命令式 API：
viewer.setPage(2);
viewer.setZoom(125);
await viewer.print();
await viewer.exportPDF('report.pdf');
viewer.exportExcel('report.xlsx');
viewer.exportDocx('report.docx');
viewer.destroy();
```

### React / Vue 3

- **React**：`import { ReportViewer } from '@report-designer/react';`（`<ReportViewer template={template} data={data} onDrillDown={handleDrillDown} />`）
- **Vue 3**：`import { ReportViewer } from '@report-designer/vue';`（`<ReportViewer :template="template" :data="data" @drill-down="handleDrillDown" />`）

### 配置项（`ViewerOptions`）

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `template` | `ReportTemplate` | 要渲染的报表模板。 |
| `data` | `unknown` | 运行时 JSON 对象或数组，字段和数组行集自动推断。 |
| `parameters` | `Record<string, unknown>` | 运行时参数初始值。 |
| `subreports` | `Record<string, ReportTemplate>` | 本地子报表模板映射。 |
| `expressionVariables` / `expressionFunctions` | `Record<string, ...>` | 宿主注入的表达式变量和自定义函数。 |
| `interactive` | `boolean` | 启用交互式表格列排序、分组折叠与下钻/超链接回调（默认 `true`）。 |
| `onDrillDown` | `(payload) => void` | 点击配置了 `interaction.drillDownPageId` / `sortField` 组件时的回调。 |
| `onParametersChange` | `(params) => void` | 用户在交互式参数栏点击应用时的回调。 |
| `printOptions` | `PrintReportOptions` | 打印配置（浏览器打印或 Chrome 扩展静默打印）。 |
| `pdfOptions` | `PdfExportOptions` | PDF 导出字体、自动中文字体嵌入与元数据选项。 |
| `locale` | `'zh-CN' \| 'en-US'` | 工具栏与日志抽屉语言。 |
| `zoom` / `currentPage` | `number` | 初始缩放百分比（`50-300`）和页码。 |

## 交互式预览能力

- **客户端表格列排序**：当 `interactive: true` 时，点击多行表格的任意表头单元格即可按升序（`▲`）→ 降序（`▼`）→ 原始顺序循环排序（自动识别货币 `¥`/`$`、千分位、百分比数值与中文排序），同时自动固定底部的合并合计行不动。
- **分组带区折叠/展开**：点击 `groupHeader` 分组头（或其 `▾`/`▸` 折叠按钮），可即时折叠/展开该分组下的 `data`/`groupFooter` 带区并平滑上移后续内容（页脚固定在底部）。
- **下钻与安全超链接**：配置了 `interaction.drillDownPageId` 或 `sortField` 的组件可点击触发 `onDrillDown`；合法的 `http(s):` / `mailto:` 链接会在新窗口安全打开（`noopener,noreferrer`）。
- **交互式参数栏**：模板中设置 `requestFromUser: true` 的参数会自动在工具栏下方渲染文本、数字、日期、下拉选择或复选框，点击“应用参数”实时重算报表。
- **全文检索与高亮**：点击工具栏搜索图标，可高亮匹配文本、表格和交叉表单元格，支持上下跳转。
- **缩略图与书签目录侧边栏**：一键展开左侧边栏切换页码缩略图，或直接点击 `interaction.bookmarkExpression` 生成的书签跳转目标页。
- **事件日志抽屉**：查看渲染过程中 `ctx.log` 记录的信息/警告/错误条目，支持筛选、定位与导出。

## 多格式导出矩阵

所有导出格式均已集成至预览器工具栏并开放函数式 API：

| 格式 | 导出 API | 能力说明 |
| --- | --- | --- |
| **PDF** | `exportToPDF(doc, opts)` / `downloadPDF` | 按需懒加载 `pdf-lib` 与 `@pdf-lib/fontkit`；自动嵌入 `document.fonts` 矢量中文字体；与预览/打印分页保持一致。 |
| **Excel (`.xlsx`)** | `exportToExcel(doc, opts)` / `downloadExcel` | 商业级带样式 OOXML：分边彩色边框、加粗/斜体/下划线/删除线、货币（`¥`/`$`）与百分比/千分位数值格式、中文字宽自适应、可选 `freezeRows` 冻结窗格。 |
| **Word (`.docx`)** | `exportToDocx(doc)` / `downloadDocx` | 标准 OOXML Word 文档，保留分页、表格、样式与中文内容。 |
| **HTML** | `exportToHtmlAsync(doc)` / `exportToHtml(doc)` / `downloadHtml` | 独立打印就绪 HTML；异步版自动把图表快照嵌入为 PNG。 |
| **SVG** | `exportToSvgAsync(doc, pageIndex)` / `exportToSvg` / `downloadSvg` | 单页矢量 SVG，支持图片与异步图表快照 `<image>` 嵌入。 |
| **CSV** | `exportToCsv(doc)` / `downloadCsv` | 带 UTF-8 BOM 编码，Excel 直接双击打开中文无乱码。 |

## 可选图表与条码插件

- **图表**：按需安装并引入 `import '@report-designer/chart/register'`，预览、打印、PDF 和异步 HTML/SVG 导出自动生效。
- **工业全制式条码**：`CODE128` 和 `QR_CODE` 零依赖内置支持；如需 `EAN13`、`CODE39`、`ITF14`、`DATAMATRIX`、`PDF417`、`AZTEC` 等，引入 `import '@report-designer/barcode/register'`。

## 渲染管线

1. **模板规范化** —— `normalizeTemplate()` 补齐默认值。
2. **数据处理** —— 自动推断 `root` 字段树和数组行集，计算列、主从关系、过滤与排序生效。
3. **事件：`beforeData`** —— 报表级结构修改脚本在排版测量前执行。
4. **带区规划与分页** —— 支持 `unlimitedHeight`、`keepTogether`、`canBreak`、`child` 与 `emptyData`。
5. **双遍与页码传递** —— 解析 `PAGE()`、`TOTALPAGES()`，启用 `twoPass: true` 时支持前置汇总引用。
6. **统一输出** —— 基于同一份不可变 `RenderDocument` 输出到 DOM 预览、打印 iframe、PDF、Excel、Word、HTML、SVG 与 CSV。

## 浏览器打印与 Chrome 静默打印

```ts
import { printReport } from '@report-designer/viewer';

// 标准浏览器打印（隔离 iframe，样式与分页与 PDF 一致）：
await printReport(renderDocument);

// 或 Chrome 扩展静默打印：
await printReport(renderDocument, {
  adapter: 'chrome-extension',
  chromeExtension: { backend: 'chromePrinting', printerId: 'printer-01', silent: true },
});
```

## 自定义拼装预览壳

如需自定义 UI 布局，可以直接组合纯 JS 工厂函数（`createViewerToolbar`、`createRenderDocumentView`、`renderDocumentToDom`、`createEventLogPanel`）：

```ts
import { createRenderDocumentView } from '@report-designer/viewer';

const view = createRenderDocumentView(container, {
  document: renderDoc,
  zoom: 100,
  interactive: true,
  onDrillDown: (payload) => console.log(payload),
});
```
