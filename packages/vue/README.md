# @report-designer/vue

Thin Vue 3 wrapper for **Report Designer** (`<ReportDesigner />`, `<ReportViewer />`, `useReportDesigner`, `useReportViewer`, `ReportDesignerPlugin`) supporting `v-model:template` and zero UI library peer dependencies.

## Install

```bash
pnpm add @report-designer/core @report-designer/vue
# Optional plugins (install only what you need):
# pnpm add @report-designer/chart @report-designer/barcode @report-designer/monaco
```

## Quick Usage

```vue
<script setup lang="ts">
import { ref } from 'vue';
import type { ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer, type DataFieldDescriptions } from '@report-designer/vue';
// Optional plugins:
// import '@report-designer/chart/register';
// import '@report-designer/barcode/register';
// import '@report-designer/monaco/register';

const props = defineProps<{ initialTemplate: ReportTemplate; data: unknown }>();
const template = ref<ReportTemplate>(props.initialTemplate);
const dataDescriptions: DataFieldDescriptions = {
  root: '采购入库单',
  receiptNo: '入库单号',
  items: '入库明细',
  'items.productName': { label: '商品名称', description: 'SKU 中文名称' },
};
</script>

<template>
  <ReportDesigner v-model:template="template" :data="data" :data-descriptions="dataDescriptions" locale="zh-CN" />
  <ReportViewer :template="template" :data="data" locale="zh-CN" />
</template>
```

## License

MIT
