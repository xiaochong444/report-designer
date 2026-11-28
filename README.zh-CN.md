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
- **双框架官方封装**：`@report-designer/react`（React 18/19）与 `@report-designer/vue`（Vue 3）均为极薄封装层，支持响应式属性同步、Vue `v-model:template`、Hooks/Composables、命令式 Ref/Expose，且不依赖任何第三方 UI 组件库。
- 可视化报表设计：提供画布、标尺、报表树、组件面板、属性面板、页眉页脚和数据带等编辑能力。
- 面向业务单据的组件能力：支持文本、富文本、表格、条码、二维码、图表、页码、水印和常见版式元素。
- 数据驱动渲染：支持 JSON 数据字典、表达式、分组、汇总、条件格式和事件脚本。
- 所见即所得的预览链路：浏览器预览、分页、打印和 PDF 输出尽量保持一致。
- 多种输出方式：支持浏览器打印、PDF 导出，并提供 Chrome 扩展打印集成方案。
- 中英文界面：适合中文业务系统，也能覆盖中英文混合团队或国际化场景。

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
| `@report-designer/viewer` | 纯 JS/TS 预览器（`createViewer`）、DOM 渲染、打印辅助函数、PDF 导出和 Chrome 扩展打印集成。 | `@report-designer/core` |
| `@report-designer/chart` | **可选**图表渲染插件包（基于 VisActor VChart / VSeed），不需要图表时无需安装，可显著减小打包体积。 | `@report-designer/core`、`@report-designer/viewer` |
| `@report-designer/designer` | 纯 JS/TS 可视化设计器（`createDesigner`）、原生 UI 外壳、画布、面板、弹窗与响应式状态库。 | `@report-designer/core` |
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

### 可选图表插件包（`@report-designer/chart`）

图表能力依赖第三方库 `@visactor/vchart` 与 `@visactor/vseed`，已拆分至独立的 `@report-designer/chart` 包中。如果你的业务只需要单据/表格而不需要图表，**无需安装该包**即可彻底移除图表依赖体积；需要图表时按需安装并在应用入口引入一行代码即可开启（预览、设计器组件面板、PDF 导出与打印自动生效）：

```bash
pnpm add @report-designer/chart
```

```ts
// 应用入口一行代码自动注册（纯 JS / React / Vue 3 通用）
import '@report-designer/chart/register';

// 或手动注册与卸载：
// import { registerVChartRenderer } from '@report-designer/chart';
// const dispose = registerVChartRenderer();
```

如需接入其他图表库（如 ECharts），也可以直接通过 `@report-designer/viewer` 导出的 `registerChartRenderer(adapter)` 注册自定义渲染适配器。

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

项目已完成纯 JS 化与 React/Vue 双框架架构拆分，正准备发布至 npm，首个 `1.0.0` 正式版发布前 API 仍可能继续微调。
