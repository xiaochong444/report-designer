# 快速上手

本指南将带你完成 **Report Designer** 的安装、模块化架构理解，以及在 **纯原生 JS/TS**、**React 18/19** 或 **Vue 3** 项目中渲染你的第一份报表。

## 什么是 Report Designer？

Report Designer 是一套**框架无关的纯 JS/TS** 报表设计器、交互式预览器与多格式导出工具包。底座**彻底零 Ant Design、零 Zustand、零框架锁死**，并将重型能力拆分成了按需引入的可选插件包：

| 包名 | 说明 | 对等依赖（Peer Dependencies） |
| --- | --- | --- |
| `@report-designer/core` | 模板模型、JSON 数据字典、表达式引擎、分页、布局、渲染、交叉表、事件和撤销/重做命令引擎。可在浏览器或 Node.js 运行。 | 无 |
| `@report-designer/viewer` | 纯 JS/TS 交互式预览器（`createViewer`）、DOM 渲染、内置零依赖 Code 128B/QR 矢量回退、按需懒加载 PDF 导出、带样式 Excel/Word/HTML/SVG/CSV 导出及 Chrome 静默打印桥接。 | `@report-designer/core` |
| `@report-designer/designer` | 纯 JS/TS 可视化设计器（`createDesigner`）—— 原生 UI 外壳、功能区、画布实时数据预览、标尺与参考线、一键报表向导、懒加载 Tiptap 富文本、属性面板及浅色/Office 蓝/深色主题。 | `@report-designer/core` |
| `@report-designer/react` | React 18/19 薄封装包（`<ReportDesigner />`、`<ReportViewer />`、`useReportDesigner`、`useReportViewer`）。 | `react >=18`、`react-dom >=18` |
| `@report-designer/vue` | Vue 3 薄封装包（`<ReportDesigner />`、`<ReportViewer />`、`useReportDesigner`、`useReportViewer`、`ReportDesignerPlugin`）。 | `vue ^3.3.0` |
| `@report-designer/chart` | **可选**图表插件包（基于 VisActor VChart/VSeed）；不需要图表时无需安装，显著减小包体积。 | `@report-designer/core`、`@report-designer/viewer` |
| `@report-designer/barcode` | **可选**全制式条码插件包（基于 `bwip-js`，支持 EAN-13、Code 39、DataMatrix、PDF417、GS1 等）；不安装时内置支持 `CODE128` 和 `QR_CODE`。 | `@report-designer/viewer` |
| `@report-designer/monaco` | **可选**精简版 JS-only Monaco 代码编辑器插件（剔除重型 `ts.worker`/CSS/HTML Worker）；不安装时自动使用内置轻量代码编辑器。 | `@report-designer/designer` |

## 前置要求

- Node.js 18+ 和 pnpm（或 npm / yarn）
- 可选：React 18/19（仅使用 `@report-designer/react` 时）或 Vue 3.3+（仅使用 `@report-designer/vue` 时）
- **不再需要安装 Ant Design、Element Plus 或 Zustand**

## 核心概念

### 模板（`ReportTemplate` v2.0）

`ReportTemplate` 是纯 JSON 对象，包含：

- **页面（Pages）** —— 尺寸（mm）、边距、方向、可选 `unlimitedHeight`（80mm 热敏小票无限长页）、水印、页面边框和带区。
- **带区（Bands）** —— 页面的水平布局区块（标题、页眉页脚、数据带、分组带、子带、空数据带等）。
- **组件（Components）** —— 放置在带区中的可视化元素。
- **数据源（Data Sources）** —— 根据运行时 JSON 自动推断 `root` 字段树和数组路径，并支持定义计算列（`calculatedColumns`）。
- **样式与条件格式** —— 可复用的文本样式库，以及基于规则的样式/文本替换。
- **参数、变量与关系** —— 交互式参数栏（`parameters`）、模板变量（`variables`）和主从关联关系（`relations`）。
- **事件与双遍渲染（`twoPass`）** —— 生命周期 JS 脚本钩子与双遍渲染支持。

### 带（Band）系统

| 带类型 | 用途 |
| --- | --- |
| `reportTitle` | 在报表开头输出一次。 |
| `reportSummary` | 在报表末尾输出一次。 |
| `pageHeader` / `pageFooter` | 在每页顶部 / 底部重复输出（或按 `printOn` 规则）。 |
| `header` / `footer` | 数据区域前后的区域头 / 区域尾。 |
| `columnHeader` / `columnFooter` | 表格或多列布局的列标题 / 列脚。 |
| `groupHeader` / `groupFooter` | 分组头 / 分组尾；预览器支持点击 `groupHeader` 折叠/展开分组。 |
| `data` | 遍历指定数组行集（如 `items`）。 |
| `hierarchicalData` | 递归数据带，用于树形/层级 JSON 数据（`childrenField`）。 |
| `child` | 紧随父带区输出的附属子带，用于附加明细或条件备注。 |
| `emptyData` | 当数据带行集为空时自动输出的空数据提示带。 |
| `overlay` | 覆盖整页的自由浮动层。 |

### 组件类型

| 类型 | 说明 |
| --- | --- |
| `text` | 带完整排版、结构化 `format`、`canGrow`/`canShrink` 与重复值处理的文本组件。 |
| `richtext` | 富文本内容（HTML / Tiptap JSON，设计器双击时懒加载 Tiptap）。 |
| `image` | URL、Base64 或表达式图片（支持 `contain`/`cover`/`fill`/`stretch`）。 |
| `table` | 结构化行列网格，支持合并单元格、分边边框、自动换行、预览器客户端列排序。 |
| `crosstab` | 零依赖透视交叉表，按行/列维度聚合汇总（支持小计与总计）。 |
| `sparkline` | 零依赖迷你趋势图（折线、柱状、面积、盈亏图）。 |
| `gauge` | 零依赖 KPI 仪表盘（圆形、半圆、线性），支持目标线与预警阈值色。 |
| `chart` | 20+ 种 VisActor VChart/VSeed 图表（安装 `@report-designer/chart` 启用）。 |
| `barcode` | 内置零依赖 `CODE128`；全制式条码通过可选 `@report-designer/barcode` 启用。 |
| `qrcode` | 内置零依赖 `QR_CODE`；DataMatrix / PDF417 / Aztec 通过可选 `@report-designer/barcode` 启用。 |
| `checkbox` | 带可选标签的复选框。 |
| `pagenumber` / `datetime` | 动态页码与格式化日期时间。 |
| `subreport` / `panel` | 嵌入子报表与容器面板。 |
| `line` / `shape` | 矢量线条与几何形状（矩形、椭圆、圆角矩形、三角形）。 |

## 快速开始

### 方式 1：纯原生 JS / TS（框架无关）

```bash
pnpm add @report-designer/core @report-designer/viewer @report-designer/designer
```

```ts
import { createDefaultTemplate } from '@report-designer/core';
import { createDesigner } from '@report-designer/designer';
import { createViewer } from '@report-designer/viewer';

// 按需引入可选插件（不需要可完全不引入）：
// import '@report-designer/chart/register';
// import '@report-designer/barcode/register';
// import '@report-designer/monaco/register';

const template = createDefaultTemplate('我的第一份报表');
const sampleData = {
  orderNo: 'ORD-001',
  customer: { name: '张三' },
  items: [
    { product: { name: '云服务年包' }, amount: 1200, orderDate: '2026-01-15' },
    { product: { name: '实施服务' }, amount: 850, orderDate: '2026-01-16' },
  ],
};

const designer = createDesigner(document.getElementById('designer')!, {
  template,
  data: sampleData,
  locale: 'zh-CN',
  onTemplateChange: (next) => viewer.setTemplate(next),
});

const viewer = createViewer(document.getElementById('viewer')!, {
  template,
  data: sampleData,
  locale: 'zh-CN',
});

// 页面卸载时释放资源：
// designer.destroy();
// viewer.destroy();
```

### 方式 2：React（18 / 19）

```bash
pnpm add @report-designer/core @report-designer/react
```

```tsx
import { useState } from 'react';
import { createDefaultTemplate, type ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer } from '@report-designer/react';
// 可选插件：
// import '@report-designer/chart/register';
// import '@report-designer/barcode/register';
// import '@report-designer/monaco/register';

export function ReportWorkspace({ data }: { data: unknown }) {
  const [template, setTemplate] = useState<ReportTemplate>(() => createDefaultTemplate('示例报表'));
  const [mode, setMode] = useState<'preview' | 'designer'>('preview');

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: 8, display: 'flex', gap: 8 }}>
        <button onClick={() => setMode('designer')}>设计器</button>
        <button onClick={() => setMode('preview')}>预览</button>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        {mode === 'designer' ? (
          <ReportDesigner template={template} data={data} locale="zh-CN" onTemplateChange={setTemplate} />
        ) : (
          <ReportViewer template={template} data={data} locale="zh-CN" />
        )}
      </div>
    </div>
  );
}
```

### 方式 3：Vue 3

```bash
pnpm add @report-designer/core @report-designer/vue
```

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { createDefaultTemplate, type ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer } from '@report-designer/vue';

const props = defineProps<{ data: unknown }>();
const template = ref<ReportTemplate>(createDefaultTemplate('示例报表'));
const mode = ref<'preview' | 'designer'>('preview');
</script>

<template>
  <div style="height: 100vh; display: flex; flex-direction: column">
    <div style="padding: 8px; display: flex; gap: 8px">
      <button @click="mode = 'designer'">设计器</button>
      <button @click="mode = 'preview'">预览</button>
    </div>
    <div style="flex: 1; min-height: 0">
      <ReportDesigner v-if="mode === 'designer'" v-model:template="template" :data="props.data" locale="zh-CN" />
      <ReportViewer v-else :template="template" :data="props.data" locale="zh-CN" />
    </div>
  </div>
</template>
```

## 下一步

- 了解[设计器](./designer.zh-CN.md)的实时数据预览、一键向导、标尺参考线与主题能力。
- 学习[数据绑定](./data-binding.zh-CN.md)的数据字典、参数、变量、计算列与主从关系。
- 探索[表达式](./expressions.zh-CN.md)与[事件脚本](./events.zh-CN.md)。
- 查看[预览与打印](./preview-and-print.zh-CN.md)及[PDF 导出](./pdf-export.zh-CN.md)完整工作流。
