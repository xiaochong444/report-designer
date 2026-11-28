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
import { ReportDesigner, ReportViewer } from '@report-designer/vue';
// Optional plugins:
// import '@report-designer/chart/register';
// import '@report-designer/barcode/register';
// import '@report-designer/monaco/register';

const props = defineProps<{ initialTemplate: ReportTemplate; data: unknown }>();
const template = ref<ReportTemplate>(props.initialTemplate);
</script>

<template>
  <ReportDesigner v-model:template="template" :data="data" locale="zh-CN" />
  <ReportViewer :template="template" :data="data" locale="zh-CN" />
</template>
```

## License

MIT
