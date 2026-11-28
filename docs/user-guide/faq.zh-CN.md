# 常见问题

关于 Report Designer 的常见问题与排查指南。

## 概述

### Report Designer 是免费开源的吗？

是的，所有可发布包均采用 MIT 许可证。

### 支持哪些浏览器？

支持现代主流浏览器：Chrome、Edge、Firefox 和 Safari，不支持 IE。

### 不使用 React（例如 Vue 3、Angular、原生 JS/TS）能用吗？

完全可以！`@report-designer/core`、`@report-designer/viewer`、`@report-designer/designer` 以及三个可选插件包均为 **100% 框架无关的纯 JS/TS**，零 React、零 Vue、零 Ant Design、零 Zustand 依赖。既可直接调用 `createDesigner` / `createViewer`，也提供官方 `@report-designer/react` 和 `@report-designer/vue` 封装包。

### 可以在服务端 Node.js 使用吗？

可以。`@report-designer/core` 可在 Node.js 中完成模板校验、数据处理和生成 `RenderDocument`。

## 打包体积与可选插件

### 如何把项目打包体积压到最小？

1. 只安装 `@report-designer/core` + `@report-designer/viewer`（需要在线设计时再加 `@report-designer/designer`）。
2. 不需要图表、全制式工业条码或 Monaco 高亮时，**不要安装** `@report-designer/chart`、`@report-designer/barcode`、`@report-designer/monaco`：
   - 极简 Viewer 首屏 JS 仅 **~82 KB gzip**（`pdf-lib` 和 `@pdf-lib/fontkit` 仅在导出 PDF 时懒加载）。
   - `CODE128` 和 `QR_CODE` 已零依赖内置支持。
   - 设计器默认内置零依赖代码编辑器，`@tiptap/*` 仅在双击富文本组件时按需加载。

### 为什么图表显示占位提示，或者设计器组件面板里没有“图表”？

图表已独立为可选包 `@report-designer/chart`。按需安装并在应用入口引入一次 `import '@report-designer/chart/register'` 即可自动启用预览、PDF/HTML/SVG 快照和设计器组件面板入口。

### 为什么 EAN-13 / Code 39 / DataMatrix 等条码没有按工业制式渲染？

`@report-designer/viewer` 默认内置零依赖的 `CODE128` 与 `QR_CODE`。如需全制式条码，请安装并在入口引入 `import '@report-designer/barcode/register'`。

### 为什么表达式/事件弹窗不是 Monaco 编辑器？

Monaco 已拆为精简版 JS-only 可选包 `@report-designer/monaco`（剔除了 6.7 MB `ts.worker` 与 60+ 冗余语言）。如需高亮与补全，按需安装并引入 `import '@report-designer/monaco/register'`。

## 数据与样式

### 支持哪些数据源？

支持任意嵌套结构的 JSON 对象或数组，自动推断字段和数组路径；并支持在模板内配置交互式参数（`parameters`）、模板变量（`variables`）、计算列（`calculatedColumns`）和主从关系（`relations`）。

### 如何切换主题或自定义样式？

设计器内置 **浅色默认**、**Office 蓝**、**深色夜间** 三套主题（通过右上角调色板按钮或 `designer.store.getState().setDesignerTheme('dark' | 'office-blue' | 'light')` 切换），也可直接覆盖 `--rd-bg`、`--rd-surface`、`--rd-accent`、`--rd-border`、`--rd-text`、`--rd-muted` 等 CSS 变量。

### PDF 导出中文空白/方块怎么办？

可在 `template.fonts` 注册字体 URL（默认 `autoEmbedDocumentFonts: true` 自动嵌入），或使用 `loadPdfFontBytes('/fonts/NotoSansSC-Regular.ttf')` 传入 `exportToPDF`。详见 [PDF 导出](./pdf-export.zh-CN.md)。

## 打印与故障排查

### 可以不弹浏览器打印对话框直接静默打印吗？

可以，通过 Chrome 扩展静默打印桥接实现，参见 [Chrome 扩展](./chrome-extension.zh-CN.md) 与 [静默打印](./silent-printing.zh-CN.md)。

### 数据带没有显示任何行？

请检查：
- `dataBand.dataSourceId` 是否与运行时 JSON 数组路径一致（如 `items`、`orders.items`）。
- 对应数组是否为空（可添加 `emptyData` 带区显示友好空提示）。
- `filterExpression` 是否把全部行过滤掉了。

### 模板加载异常或校验不通过？

先调用 `@report-designer/core` 的 `normalizeTemplate` 与 `validateTemplate`（或在设计器点击**报表体检**），按错误路径定位重复 ID、越界组件或无效数据源引用。
