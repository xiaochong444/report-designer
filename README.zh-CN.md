# Report Designer

[English](./README.md) | [使用说明](./docs/user-guide/README.zh-CN.md)

Report Designer 是一个**平台无关、框架无关**的纯 JS/TS 报表设计器、预览器和打印/PDF 工具集，并提供开箱即用的 **React 18/19** 与 **Vue 3** 双框架封装包。它面向业务系统里的单据、报表和打印模板：用户可以在浏览器里可视化设计模板，绑定 JSON 数据，预览分页结果，并把打印、PDF 导出或静默打印流程集成到 ERP、CRM、WMS、零售和后台管理系统中。

## 产品截图

### 设计器

![报表设计器截图](./docs/assets/designer-preview.png)

### 打印预览

![打印预览截图](./docs/assets/print-preview.png)

## 产品特点

- **纯原生 JS/TS 底座**：`@report-designer/core`、`@report-designer/viewer`、`@report-designer/designer` 彻底去除 React、Ant Design、Zustand 依赖，可在任意前端技术栈或原生页面直接挂载。
- **极致按需拆分与懒加载**：图表（`@report-designer/chart`）、全制式条码（`@report-designer/barcode`）、精简版 Monaco 代码编辑器（`@report-designer/monaco`）均独立成可选插件包；PDF 导出库（`pdf-lib`/`@pdf-lib/fontkit`）与富文本编辑器（`@tiptap/*`）按需动态懒加载。
- **双框架官方封装**：`@report-designer/react`（React 18/19）与 `@report-designer/vue`（Vue 3）均为极薄封装层，支持响应式属性同步、Vue `v-model:template`、Hooks/Composables、命令式 Ref/Expose，且不依赖任何第三方 UI 组件库。
- **商业级可视化设计体验**：支持画布实时数据预览、**数据源与字段中文说明**（支持 `dataDescriptions` 一键传入及设计器内可视化批量编辑与 JSON 导入导出）、**三合一表达式输入体验**（`{` / `/` / `Ctrl+Space` 即时补全 + `{x}` 字段选择器 + `fx` 编辑器与 `∑` 聚合向导）、60fps 标尺光标跟踪与拖拉自定义参考线、表格行列边框顺滑拖拽、撤销/重做历史时间线、一键报表向导、`Space+拖拽` 平移画布、以及浅色 / Office 蓝 / 深色主题。
- **交互式预览与全格式导出**：支持客户端表格列排序、分组折叠展开、下钻/超链接交互、商业级带样式 Excel（彩色分边边框、货币/百分比数值格式、中文字宽与冻结窗格）、PDF 自动嵌入矢量中文字体、Word (`.docx`)、异步图表快照 HTML/SVG、CSV 与 Chrome 静默打印。

## 使用场景

当你的产品需要“可编辑、可预览、可打印”的业务文档时，Report Designer 会比较适合：

- ERP/WMS 单据：采购单、入库单、出库单、调拨单、拣货单、库存报表。
- 零售和会员系统：销售日报、会员消费单、收银小票、商品吊牌、价签。
- 财务和运营场景：合同模板、结算单、对账单、经营看板和业务汇总报表。
- SaaS 后台：让租户或实施人员配置自己的打印模板，不需要每次修改模板都重新发版。
- 受控桌面环境：需要 PDF 导出、浏览器打印，或需要配合 Chrome 扩展完成静默打印。

## 包结构

| 包名 | 说明 | 对等依赖（Peer Dependencies） |
| --- | --- | --- |
| `@report-designer/core` | 纯 TS 模板模型、数据字典、表达式引擎、分页、布局、渲染、事件、图表、表格和共享运行时能力。 | 无 |
| `@report-designer/viewer` | 纯 JS/TS 交互式预览器（`createViewer`）、DOM 渲染、内置零依赖 Code 128B/QR 矢量回退、按需懒加载 PDF 导出、带样式 Excel/Word/HTML/SVG/CSV 导出和 Chrome 扩展静默打印集成。 | `@report-designer/core` |
| `@report-designer/chart` | **可选**图表渲染插件包（基于 VisActor VChart / VSeed），不需要图表时无需安装。 | `@report-designer/core`、`@report-designer/viewer` |
| `@report-designer/barcode` | **可选**全制式条码插件包（基于 `bwip-js`，支持 EAN-13、Code 39、DataMatrix、PDF417、GS1 等）；不安装时自动使用内置轻量 Code 128B / QR SVG。 | `@report-designer/viewer` |
| `@report-designer/monaco` | **可选**精简版 Monaco 代码编辑器插件（仅引入 `editor.api` + JS 词法高亮，去除重型 `ts.worker` 与 60+ 冗余语言）；不安装时自动回退至内置代码编辑器。 | `@report-designer/designer` |
| `@report-designer/designer` | 纯 JS/TS 可视化设计器（`createDesigner`）、原生 UI 外壳、画布、实时数据预览、标尺参考线、一键向导、懒加载 Tiptap 富文本、面板弹窗与响应式状态库。 | `@report-designer/core` |
| `@report-designer/react` | React 18/19 薄封装包（`<ReportDesigner />`、`<ReportViewer />`、`useReportDesigner`、`useReportViewer`）。 | `react >=18`、`react-dom >=18` |
| `@report-designer/vue` | Vue 3 薄封装包（`<ReportDesigner />`、`<ReportViewer />`、`useReportDesigner`、`useReportViewer`、`ReportDesignerPlugin`）。 | `vue ^3.3.0` |
| `@report-designer/example` | React + Vite 示例应用（接入 `@report-designer/react`）。 | — |
| `@report-designer/example-vue` | Vue 3 + Vite 示例应用（接入 `@report-designer/vue`）。 | — |
| `@report-designer/example-vanilla` | 零框架纯原生 JS/TS + Vite 示例应用。 | — |

## 快速开始

```bash
pnpm install

# 启动 React 示例
pnpm --filter @report-designer/example dev

# 启动 Vue 3 示例
pnpm --filter @report-designer/example-vue dev

# 启动纯原生 JS/TS 示例
pnpm --filter @report-designer/example-vanilla dev
```

打开 Vite 输出的本地地址，选择示例模板，在预览和设计器之间切换，修改模板后返回预览即可看到渲染结果。

## 在你的应用中安装

### 纯原生 JS / TS（框架无关）

```bash
pnpm add @report-designer/core @report-designer/designer @report-designer/viewer
```

```ts
import { createDesigner } from '@report-designer/designer';
import { createViewer } from '@report-designer/viewer';

const designer = createDesigner(document.getElementById('designer')!, {
  template,
  data,
  dataDescriptions: {
    root: { label: '采购入库单', description: '采购入库主单据与明细行数据' },
    receiptNo: '入库单号',
    items: '入库明细',
    'items.productName': { label: '商品名称', description: 'SKU 对应中文品名' },
  },
  locale: 'zh-CN',
  onTemplateChange: (next) => {
    viewer.setTemplate(next);
  },
});

const viewer = createViewer(document.getElementById('viewer')!, {
  template,
  data,
  locale: 'zh-CN',
});

// 页面卸载时释放资源
designer.destroy();
viewer.destroy();
```

### React（18 / 19）

无需安装 Ant Design 或 Zustand：

```bash
pnpm add @report-designer/core @report-designer/react
```

```tsx
import { useState } from 'react';
import type { ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer } from '@report-designer/react';

function ReportWorkspace({ initialTemplate, data }: { initialTemplate: ReportTemplate; data: unknown }) {
  const [template, setTemplate] = useState(initialTemplate);

  return (
    <>
      <ReportDesigner template={template} data={data} onTemplateChange={setTemplate} />
      <ReportViewer template={template} data={data} />
    </>
  );
}
```

### Vue 3

```bash
pnpm add @report-designer/core @report-designer/vue
```

```vue
<script setup lang="ts">
import { ref } from 'vue';
import type { ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer } from '@report-designer/vue';

const props = defineProps<{ initialTemplate: ReportTemplate; data: unknown }>();
const template = ref<ReportTemplate>(props.initialTemplate);
</script>

<template>
  <ReportDesigner v-model:template="template" :data="data" locale="zh-CN" />
  <ReportViewer :template="template" :data="data" locale="zh-CN" />
</template>
```

### 可选插件包（`chart`、`barcode`、`monaco`）

所有重型第三方能力已全部解耦为独立可选插件包，业务按需安装，未引入的能力**零打包体积**：

```bash
# 按需安装对应插件：
pnpm add @report-designer/chart    # VisActor VChart/VSeed 图表
pnpm add @report-designer/barcode  # bwip-js 全制式一维/二维条码
pnpm add @report-designer/monaco   # 精简版 JS-only Monaco 代码编辑器
```

```ts
// 应用入口一行代码按需自动注册（纯 JS / React / Vue 3 通用）：
import '@report-designer/chart/register';
import '@report-designer/barcode/register';
import '@report-designer/monaco/register';
```

如需接入其他实现，也可以分别通过 `@report-designer/viewer` 的 `registerChartRenderer` / `registerCodeSymbolRenderer` 及 `@report-designer/designer` 的 `registerMonacoLoader` 注册自定义适配器。

## Chrome 扩展与静默打印

Report Designer 内置 Chrome 打印桥接方案，适合 Web 应用需要把打印任务发送到受控打印机、并尽量减少人工确认步骤的场景。

打印桥接方案包含：

- Chrome 扩展：[`extensions/chrome-silent-print`](./extensions/chrome-silent-print/README.md)。

典型流程：

1. 预览器把报表渲染为打印文档或 PDF 任务。
2. `@report-designer/viewer` 将任务发送给 Chrome 扩展。
3. Chrome 扩展通过 Chrome `printing` API 提交 PDF。
4. Chrome 将任务发送到配置好的打印机。

```tsx
<ReportViewer
  template={template}
  data={data}
  printOptions={{
    adapter: 'chrome-extension',
    chromeExtension: {
      backend: 'chromePrinting',
      printerId: 'printer-01',
      silent: true,
    },
  }}
/>
```

这条链路适合门店收银台、仓库工作站、柜台打印、企业受控桌面等组织统一管理打印机的环境。普通浏览器场景仍可以使用标准浏览器打印和 PDF 导出。

## 使用说明

- [快速上手](./docs/user-guide/getting-started.zh-CN.md)
- [设计器](./docs/user-guide/designer.zh-CN.md)
- [数据绑定](./docs/user-guide/data-binding.zh-CN.md)
- [表达式](./docs/user-guide/expressions.zh-CN.md)
- [自定义变量和函数](./docs/user-guide/custom-expressions.zh-CN.md)
- [事件脚本](./docs/user-guide/events.zh-CN.md)
- [预览与打印](./docs/user-guide/preview-and-print.zh-CN.md)
- [PDF 导出](./docs/user-guide/pdf-export.zh-CN.md)
- [Chrome 扩展](./docs/user-guide/chrome-extension.zh-CN.md)
- [静默打印](./docs/user-guide/silent-printing.zh-CN.md)
- [模板管理](./docs/user-guide/templates.zh-CN.md)
- [API 参考](./docs/user-guide/api-reference.zh-CN.md)
- [常见问题](./docs/user-guide/faq.zh-CN.md)

## 本地开发

```bash
pnpm install
pnpm build
pnpm test
```

常用包级命令：

```bash
pnpm --filter @report-designer/core test
pnpm --filter @report-designer/viewer test
pnpm --filter @report-designer/designer test
pnpm --filter @report-designer/react test
pnpm --filter @report-designer/vue test
pnpm --filter @report-designer/example dev
pnpm --filter @report-designer/example-vue dev
pnpm --filter @report-designer/example-vanilla dev
```

## 发布状态

`1.1.0` 正式版已覆盖全部 8 个模块化可发布包（`core`、`viewer`、`designer`、`chart`、`barcode`、`monaco`、`react`、`vue`）。
