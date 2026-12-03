# 设计器

`@report-designer/designer` 是纯原生 JS/TS 实现的可视化报表设计器，**零 React、零 Vue、零 Ant Design、零 Zustand 依赖**。你既可以通过 `createDesigner(container, options)` 直接挂载，也可以通过 `@report-designer/react`（`<ReportDesigner />`）或 `@report-designer/vue`（`<ReportDesigner />`）以声明式组件集成。

## 挂载与接入

### 纯原生 JS / TS

```ts
import { createDesigner } from '@report-designer/designer';
import type { ReportTemplate } from '@report-designer/core';

const designer = createDesigner(document.getElementById('designer')!, {
  template,
  data,
  locale: 'zh-CN',
  onTemplateChange: (updated: ReportTemplate) => {
    // 实时同步或暂存草稿模板
  },
  onSave: (tpl) => {
    // 自定义保存逻辑（省略时默认下载 JSON）
  },
});

// 命令式 API：
designer.setLocale('en-US');
designer.setMode('preview');
designer.undo();
designer.redo();
designer.destroy();
```

### React / Vue 3

- **React**：`import { ReportDesigner } from '@report-designer/react';`（`<ReportDesigner template={template} data={data} onTemplateChange={setTemplate} />`）
- **Vue 3**：`import { ReportDesigner } from '@report-designer/vue';`（`<ReportDesigner v-model:template="template" :data="data" />`）

### 配置项（`DesignerOptions`）

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `template` | `ReportTemplate` | 当前报表模板。 |
| `data` | `unknown` | 运行时 JSON 对象或数组，自动推断字段和数组行集。 |
| `dataDescriptions` | `DataFieldDescriptions` | 可选的数据源/嵌套分组/字段中文名称与业务说明映射（如 `{ root: '采购入库单', receiptNo: '入库单号', items: '入库明细', 'items.productName': { label: '商品名称', description: '...' } }`）。 |
| `subreports` | `Record<string, ReportTemplate>` | 按 `templateUrl` 索引的本地子报表模板映射。 |
| `locale` | `'zh-CN' \| 'en-US'` | 界面语言（默认 `'zh-CN'`）。 |
| `enableCharts` | `boolean` | 控制图表组件入口是否显示；默认自动检测 `hasChartRenderer()`（注册 `@report-designer/chart` 后自动开启）。 |
| `expressionVariables` | `Record<string, unknown>` | 宿主注入的运行时变量，同步显示在数据字典和表达式编辑器中。 |
| `expressionFunctions` | `Record<string, BuiltinFunction>` | 宿主注入的运行时表达式函数。 |
| `expressionExtensions` | `ExpressionCatalogExtensions` | 表达式编辑器的扩展目录与片段。 |
| `onTemplateChange` | `(template: ReportTemplate) => void` | 模板修改时触发。 |
| `onSave` | `DesignerSaveHandler` | 自定义保存回调（默认导出本地 JSON）。 |
| `showClose` / `onClose` | `boolean` / `() => void` | 控制并响应顶部关闭按钮。 |
| `store` | `DesignerStore` | 可选外部状态仓库（默认每个设计器实例完全隔离）。 |

## 商业级工作台能力

### 顶部快捷栏与历史时间线

- 打开 / 保存 / 另存为 JSON / 撤销 / 重做。
- **操作历史时间线下拉菜单**：直观展示所有操作步骤，点击任意历史或重做节点即可一键跳转（`jumpToHistory`）。
- **一键报表向导**：自动识别当前 JSON 的主表字段与明细数组，支持选择纸张（A4 纵/横、A5、80mm 无限长热敏小票）、配色主题、列字段及自动 SUM 合计行，一键生成完整报表，且支持 `Ctrl+Z` 整体撤销。
- **画布实时数据预览**：一键开启后，无需切换预览模式即可在设计画布上直接看到 `{字段}`、`FORMAT(...)`、表格单元格、条码/二维码、复选框绑定后的真实数据值。
- **报表体检（Report Checker）**：一键检查缺失数据源、越界组件、重复 ID、分组配置异常等问题。
- **多主题切换**：内置 **浅色默认**、**Office 蓝**、**深色夜间** 三套完整主题，自动同步所有挂在 `body` 的弹窗、右键菜单、下拉列表、调色盘、标尺与缩放条。

### 功能区与上下文标签页

- **主页**：文件操作、历史、剪贴板、格式刷、中文字体下拉选择器、HSV+色板颜色选择器、分边边框、对齐、文本样式库、条件格式库、报表体检与一键向导。
- **插入**：插入全部带区与组件（未注册 `@report-designer/chart` 时自动隐藏图表入口）。
- **页面布局 / 布局**：纸张尺寸、方向、边距、水印、页面边框、多组件对齐与等距分布。
- **预览**：在设计模式与交互式预览模式间无缝切换。
- **动态上下文标签页**：选中**表格**自动出现“表格工具”标签（增删行列、合并/拆分、全框线/外框线/表头底纹）；选中**图表**出现“图表工具”；选中**带区**出现“带区工具”。

### 左侧停靠区（组件 / 字典 / 报表树）

- **组件面板**：按文本、数据、可视化、布局、高级分组，支持搜索过滤与拖拽插入。
- **成熟数据字典与字段中文说明**：彻底去除字段展示中的原始 `{}`，优先展示数据源、嵌套分组/明细列表及字段的中文友好名称，并在侧边展示弱化原始字段名、彩色类型角标（`Abc`、`123`、`Date`、`Bool`、`Arr`）、说明提示及真实样本值；搜索框同时支持按中文名、字段说明与英文路径检索。点击字典工具栏 **「字段说明」** 可打开批量说明管理器（支持搜索、仅看未命名、JSON 批量导入导出），任意节点也可悬停 `✎` 或右键编辑中文名与说明。支持拖拽创建控件、右键数组一键绑定数据带或生成明细表、双击智能插入表达式，并内置**参数、变量、主从关系、计算列**可视化增删改。
- **报表树**：页面/带区/组件层级树，支持拖拽排序与右键菜单。
- 左右停靠面板均支持**固定 / 自动隐藏**切换。

### 画布、标尺与参考线

- **60fps 标尺光标追踪**：移动鼠标时顶部与左侧标尺同步显示红色追踪细线。
- **拖拉自定义参考线**：从顶部或左侧标尺向纸张拖出即可放置持久化辅助参考线（双击删除，状态栏一键清空）。
- **表格列宽 & 行高顺滑拖拽**：直接拖曳表格列分隔线（`col-resize`）或行底边（`row-resize`）调整尺寸，松手记入撤销栈。
- **商业级右键菜单**：针对组件（编辑表达式、格式刷、快速外观、层级对齐、锁定、事件脚本）、带区（自适应高度、快速向导、带区事件）和空白画布（光标处插入组件、网格/吸附、页面设置）分别提供专属菜单。
- **底部多页签栏**：支持新增、切换、双击重命名、复制和删除页面。

### 属性面板、三合一表达式输入与说明栏

- 本地化**对象选择器**（快速切换页面/带区/任意组件）。
- 支持**分类 / A-Z 排序**、**关键词搜索**与**标准 / 专业模式**切换。
- **三合一表达式控件**：属性面板所有表达式字段（文本内容、表格单元格、过滤/分组/可见性、条件格式、计算列、图片/条码/二维码/复选框/仪表盘等）统一提供零依赖 **`{` / `/` / `Ctrl+Space` 即时自动补全**（支持中文名与字段说明模糊匹配）、一键 **`{x}` 字段选择器** 以及 **`fx` 完整表达式编辑器**（内置运算符快捷条、**`∑` 聚合向导**、多样本行实时预览、全屏模式与字段中文说明面板）。画布双击文本或表格单元格进行内联编辑时同样支持 `{` / `/` / `Ctrl+Space` 自动补全。
- **多选批量编辑**：框选或 `Shift+点击` 多个组件后统一修改外观/锁定状态，记为单步可撤销记录。
- **底部属性说明栏（Property Help Bar）**：悬停或聚焦任意属性项，实时解释用途与建议用法。

## 键盘快捷键

| 快捷键 | 操作 |
| --- | --- |
| `Ctrl+Z` / `Ctrl+Y`（或 `Ctrl+Shift+Z`） | 撤销 / 重做 |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` / `Ctrl+D` | 复制 / 剪切 / 粘贴 / 快速克隆 |
| `Delete` / `Backspace` | 删除选中组件或带区 |
| `方向键` | 移动选中组件 `1 mm` |
| `Alt+方向键` | 超精细微调 `0.2 mm` |
| `Ctrl+方向键` | 按当前网格步长（默认 `5 mm`）移动 |
| `Shift+方向键` | 调整选中组件尺寸 |
| `Space + 拖拽`（或鼠标中键拖拽） | 平滑平移画布 |
| `Ctrl+0` / `Ctrl++` / `Ctrl+-` | 重置 100% / 放大 / 缩小 |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+U` | 切换加粗 / 斜体 / 下划线 |

## 懒加载编辑器与可选 Monaco

- **富文本编辑器（`@tiptap/*`）**：仅在双击富文本组件时按需动态加载，加载前即时提供 `contenteditable` 回退。
- **表达式与事件脚本编辑器**：默认使用零依赖内置代码编辑器（支持 Tab 缩进）。如需 Monaco 语法高亮与智能补全，按需安装并引入精简版插件包：

```ts
import '@report-designer/monaco/register';
```

## 国际化

通过 `locale` 配置（`'zh-CN'` 或 `'en-US'`）或运行时调用 `designer.setLocale('en-US')` 动态切换中英文界面。
