# Getting Started

This guide walks you through installing **Report Designer**, understanding its modular architecture and core concepts, and rendering your first report in **Vanilla JS/TS**, **React 18/19**, or **Vue 3**.

## What is Report Designer?

Report Designer is a **framework-agnostic pure JS/TS** report designer, interactive previewer, and multi-format export toolkit for business documents. It has **zero Ant Design or Zustand dependencies** and ships modular packages so you only bundle what your app uses:

| Package | Purpose | Peer Dependencies |
| --- | --- | --- |
| `@report-designer/core` | Template model, JSON dictionary, expression engine, pagination, layout, rendering, cross-tab, events, and undo/redo command engine. Works in browsers and Node.js. | None |
| `@report-designer/viewer` | Pure JS/TS interactive previewer (`createViewer`), DOM renderer, built-in zero-dep Code 128B & QR SVG, lazy-loaded PDF export, styled Excel/Word/HTML/SVG/CSV exports, and Chrome silent-print bridge. | `@report-designer/core` |
| `@report-designer/designer` | Pure JS/TS visual designer (`createDesigner`) — native UI shell, Ribbon, canvas with live data preview, rulers/guides, Report Wizard, lazy Tiptap rich text, property grid, and Light / Office-Blue / Dark themes. | `@report-designer/core` |
| `@report-designer/react` | Thin React 18/19 wrapper (`<ReportDesigner />`, `<ReportViewer />`, `useReportDesigner`, `useReportViewer`). | `react >=18`, `react-dom >=18` |
| `@report-designer/vue` | Thin Vue 3 wrapper (`<ReportDesigner />`, `<ReportViewer />`, `useReportDesigner`, `useReportViewer`, `ReportDesignerPlugin`). | `vue ^3.3.0` |
| `@report-designer/chart` | **Optional** VisActor VChart/VSeed chart rendering & snapshot plugin. Omit when charts are not needed. | `@report-designer/core`, `@report-designer/viewer` |
| `@report-designer/barcode` | **Optional** full-symbology `bwip-js` barcode/2D code plugin (EAN-13, Code 39, DataMatrix, PDF417, GS1, etc.). Omit to use built-in lightweight Code 128B & QR SVG. | `@report-designer/viewer` |
| `@report-designer/monaco` | **Optional** minimal JS-only Monaco code editor plugin for expression & event script editors (excludes heavy `ts.worker` / CSS / HTML workers). Omit to use built-in code textarea editor. | `@report-designer/designer` |

## Prerequisites

- Node.js 18+ and pnpm (or npm / yarn)
- Optional: React 18/19 (only if using `@report-designer/react`) or Vue 3.3+ (only if using `@report-designer/vue`)
- **No Ant Design, Element Plus, or Zustand required**

## Core Concepts

### Template (`ReportTemplate` v2.0)

A `ReportTemplate` is a plain JSON object containing:

- **Pages** — dimensions (mm), margins, orientation, optional `unlimitedHeight` (for 80mm thermal receipts), watermark, page border, and bands.
- **Bands** — horizontal layout sections (`reportTitle`, `pageHeader`, `header`, `columnHeader`, `groupHeader`, `data`, `hierarchicalData`, `child`, `emptyData`, `groupFooter`, `columnFooter`, `footer`, `reportSummary`, `pageFooter`, `overlay`).
- **Components** — visual building blocks placed in bands.
- **Data Sources** — automatically inferred `root` fields and array paths, plus optional `calculatedColumns`.
- **Styles & Conditional Formats** — reusable text styles and rule-based appearance/content overrides.
- **Parameters, Variables & Relations** — user-promptable runtime parameters, template variables, and master-detail relations.
- **Events & `twoPass`** — lifecycle JavaScript hooks and optional two-pass rendering for forward totals/page counts.

### Band System

| Band Type | Purpose |
| --- | --- |
| `reportTitle` | Prints once at the beginning of the report. |
| `reportSummary` | Prints once at the end of the report. |
| `pageHeader` / `pageFooter` | Repeats at the top / bottom of every page (or per `printOn`). |
| `header` / `footer` | Section header / footer surrounding a data block. |
| `columnHeader` / `columnFooter` | Column headers / footers for tabular or multi-column layouts. |
| `groupHeader` / `groupFooter` | Prints at group boundaries; `groupHeader` supports interactive collapse/expand in Viewer. |
| `data` | Iterates over an array rowset (e.g. `items`). |
| `hierarchicalData` | Recursive data band for tree/hierarchical JSON rows (`childrenField`). |
| `child` | Chained secondary band rendered immediately after its parent band. |
| `emptyData` | Fallback band rendered automatically when the bound data source has 0 rows. |
| `overlay` | Free-floating overlay band across the page. |

### Component Types

| Type | Description |
| --- | --- |
| `text` | Single/multi-line text with typography, structured `format`, `canGrow`/`canShrink`, duplicate handling. |
| `richtext` | Rich HTML / Tiptap JSON content (Tiptap loads lazily on demand in Designer). |
| `image` | Image from URL, data URI, or expression (`contain`, `cover`, `fill`, `stretch`). |
| `table` | Structured rows/columns with merged cells, per-side borders, cell wrap, interactive Viewer column sorting. |
| `crosstab` | Zero-dep pivot table aggregating row × column dimensions with subtotals & grand totals. |
| `sparkline` | Zero-dep inline trend chart (`line`, `bar`, `area`, `winLoss`). |
| `gauge` | Zero-dep KPI dial (`radial`, `semicircle`, `linear`) with target & threshold colors. |
| `chart` | 20+ VisActor VChart/VSeed charts (enabled by optional `@report-designer/chart`). |
| `barcode` | Built-in zero-dep `CODE128`; full industrial formats via optional `@report-designer/barcode`. |
| `qrcode` | Built-in zero-dep `QR_CODE`; DataMatrix / PDF417 / Aztec via optional `@report-designer/barcode`. |
| `checkbox` | Checkmark box with optional label. |
| `pagenumber` / `datetime` | Dynamic page numbers and formatted date/time. |
| `subreport` / `panel` | Embedded sub-report and nested container panel. |
| `line` / `shape` | Vector lines and shapes (rectangle, ellipse, roundRect, triangle). |

## Quick Start

### Option 1: Pure Vanilla JS / TS (Framework-Agnostic)

```bash
pnpm add @report-designer/core @report-designer/viewer @report-designer/designer
```

```ts
import { createDefaultTemplate } from '@report-designer/core';
import { createDesigner } from '@report-designer/designer';
import { createViewer } from '@report-designer/viewer';

// Optional plugins (import only what you need):
// import '@report-designer/chart/register';
// import '@report-designer/barcode/register';
// import '@report-designer/monaco/register';

const template = createDefaultTemplate('Sales Report');
const sampleData = {
  orderNo: 'ORD-001',
  customer: { name: 'Alice' },
  items: [
    { product: { name: 'Cloud Service' }, amount: 1200, orderDate: '2026-01-15' },
    { product: { name: 'Implementation' }, amount: 850, orderDate: '2026-01-16' },
  ],
};

const designer = createDesigner(document.getElementById('designer')!, {
  template,
  data: sampleData,
  locale: 'en-US',
  onTemplateChange: (next) => viewer.setTemplate(next),
});

const viewer = createViewer(document.getElementById('viewer')!, {
  template,
  data: sampleData,
  locale: 'en-US',
});

// Clean up when unmounting:
// designer.destroy();
// viewer.destroy();
```

### Option 2: React (18 / 19)

```bash
pnpm add @report-designer/core @report-designer/react
```

```tsx
import { useState } from 'react';
import { createDefaultTemplate, type ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer } from '@report-designer/react';
// Optional plugins:
// import '@report-designer/chart/register';
// import '@report-designer/barcode/register';
// import '@report-designer/monaco/register';

export function ReportWorkspace({ data }: { data: unknown }) {
  const [template, setTemplate] = useState<ReportTemplate>(() => createDefaultTemplate('Sample Report'));
  const [mode, setMode] = useState<'preview' | 'designer'>('preview');

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: 8, display: 'flex', gap: 8 }}>
        <button onClick={() => setMode('designer')}>Designer</button>
        <button onClick={() => setMode('preview')}>Preview</button>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        {mode === 'designer' ? (
          <ReportDesigner template={template} data={data} locale="en-US" onTemplateChange={setTemplate} />
        ) : (
          <ReportViewer template={template} data={data} locale="en-US" />
        )}
      </div>
    </div>
  );
}
```

### Option 3: Vue 3

```bash
pnpm add @report-designer/core @report-designer/vue
```

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { createDefaultTemplate, type ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer } from '@report-designer/vue';

const props = defineProps<{ data: unknown }>();
const template = ref<ReportTemplate>(createDefaultTemplate('Sample Report'));
const mode = ref<'preview' | 'designer'>('preview');
</script>

<template>
  <div style="height: 100vh; display: flex; flex-direction: column">
    <div style="padding: 8px; display: flex; gap: 8px">
      <button @click="mode = 'designer'">Designer</button>
      <button @click="mode = 'preview'">Preview</button>
    </div>
    <div style="flex: 1; min-height: 0">
      <ReportDesigner v-if="mode === 'designer'" v-model:template="template" :data="props.data" locale="en-US" />
      <ReportViewer v-else :template="template" :data="props.data" locale="en-US" />
    </div>
  </div>
</template>
```

## Next Steps

- Explore the [Designer](./designer.md) interface, Live Data Preview, Report Wizard, and shortcuts.
- Learn [Data Binding](./data-binding.md) for JSON dictionaries, parameters, variables, and relations.
- Review [Expressions](./expressions.md) and [Events](./events.md).
- Configure [Preview and Print](./preview-and-print.md) and [PDF Export](./pdf-export.md).
