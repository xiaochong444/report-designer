# Report Designer

[中文](./README.zh-CN.md) | [User Guide](./docs/user-guide/README.md)

Report Designer is an embeddable, **framework-agnostic** report designer, previewer, and print/PDF toolkit for business documents. Built in pure JavaScript/TypeScript with **zero UI framework lock-in**, it ships first-class packages for **Vanilla JS/TS**, **React 18/19**, and **Vue 3**. It helps product teams build report templates visually, bind them to JSON data, preview paginated output in the browser, and integrate printing workflows into ERP, CRM, WMS, retail, and back-office systems.

## Screenshots

### Designer

![Report Designer screenshot](./docs/assets/designer-preview.png)

### Print Preview

![Print preview screenshot](./docs/assets/print-preview.png)

## Product Highlights

- **Framework-agnostic pure JS/TS core, viewer, and designer**: zero React, Vue, Ant Design, or Zustand dependencies in `@report-designer/core`, `@report-designer/viewer`, and `@report-designer/designer`.
- **Modular Optional Plugins & Lazy Loading**: VisActor Charts (`@report-designer/chart`), full industrial `bwip-js` Barcodes (`@report-designer/barcode`), and minimal JS-only Monaco (`@report-designer/monaco`) are standalone optional packages; `pdf-lib`, `@pdf-lib/fontkit`, and `@tiptap/*` load lazily on demand.
- **Official React & Vue 3 wrappers**: thin, ergonomic packages (`@report-designer/react` and `@report-designer/vue`) with reactive prop syncing, `v-model:template`, hooks/composables, imperative refs/exposed methods, and zero UI library peer dependencies.
- **Commercial Designer Experience**: live JSON data preview on the canvas, **human-readable Data Source & Field Descriptions (`dataDescriptions` + built-in bulk Field Descriptions Manager)**, unified **3-in-1 Expression Control** (`{` / `/` / `Ctrl+Space` autocomplete + `{x}` Field Picker + `fx` Editor with `∑` Aggregate Wizard), 60fps ruler cursor hairlines & drag-from-ruler guidelines, smooth table row/column drag-resize, undo/redo history timeline, one-click Report Wizard, `Space+Drag` panning, and Light / Office-Blue / Dark themes.
- **Interactive Viewer & Styled Exports**: client-side table sorting, collapsible group bands, clickable drill-down/hyperlinks, styled `.xlsx` (colored borders, currency/percent formats, CJK column widths), auto-embedded CJK vector PDF fonts, Word (`.docx`), async HTML/SVG with chart snapshots, CSV, and Chrome silent printing.

## Use Cases

Report Designer is a good fit when your application needs editable, printable business documents:

- ERP and WMS documents such as purchase orders, inbound/outbound warehouse forms, picking lists, and transfer orders.
- Retail and membership reports such as sales summaries, member consumption statements, receipts, and product hang tags.
- Finance and operations documents such as contracts, settlement sheets, reconciliation reports, and daily business dashboards.
- SaaS admin consoles that need tenant-specific print templates without redeploying frontend code.
- Internal systems that need PDF export, browser printing, or silent printing from controlled desktop environments.

## Packages

| Package | Purpose | Peer Dependencies |
| --- | --- | --- |
| `@report-designer/core` | Pure TypeScript template model, data dictionary, expression engine, pagination, layout, rendering, events, charts, tables, and shared runtime logic. | None |
| `@report-designer/viewer` | Pure JS/TS interactive previewer (`createViewer`), DOM renderer, built-in lightweight Code 128B/QR SVG fallback, lazy PDF export, styled Excel/Word/HTML/SVG/CSV exports, and Chrome extension print integration. | `@report-designer/core` |
| `@report-designer/chart` | **Optional** VisActor VChart/VSeed chart rendering & snapshot plugin. Omit when charts are not needed. | `@report-designer/core`, `@report-designer/viewer` |
| `@report-designer/barcode` | **Optional** full-symbology `bwip-js` barcode/2D code plugin (EAN-13, Code 39, DataMatrix, PDF417, GS1, etc.). Omit to use built-in lightweight Code 128B & QR SVG. | `@report-designer/viewer` |
| `@report-designer/monaco` | **Optional** minimal JS-only Monaco code editor plugin for expression & event script editors (no heavy `ts.worker` / CSS / HTML workers). Omit to use built-in textarea editor. | `@report-designer/designer` |
| `@report-designer/designer` | Pure JS/TS visual designer (`createDesigner`), native UI shell, canvas, rulers/guides, wizard, lazy Tiptap rich text, panels, dialogs, and reactive store. | `@report-designer/core` |
| `@report-designer/react` | Thin React 18/19 wrapper (`<ReportDesigner />`, `<ReportViewer />`, `useReportDesigner`, `useReportViewer`). | `react >=18`, `react-dom >=18` |
| `@report-designer/vue` | Thin Vue 3 wrapper (`<ReportDesigner />`, `<ReportViewer />`, `useReportDesigner`, `useReportViewer`, `ReportDesignerPlugin`). | `vue ^3.3.0` |
| `@report-designer/example` | React + Vite example app using `@report-designer/react`. | — |
| `@report-designer/example-vue` | Vue 3 + Vite example app using `@report-designer/vue`. | — |
| `@report-designer/example-vanilla` | Zero-framework Vanilla JS/TS + Vite example app. | — |

## Quick Start

```bash
pnpm install

# Run the React example
pnpm --filter @report-designer/example dev

# Run the Vue 3 example
pnpm --filter @report-designer/example-vue dev

# Run the pure Vanilla JS/TS example
pnpm --filter @report-designer/example-vanilla dev
```

Open the local Vite URL, choose a sample template, switch between preview and designer, then edit the template and return to preview to see the rendered result.

## Install In Your App

### Vanilla JS / TS (Framework-Agnostic)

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
    root: { label: 'Purchase Receipt', description: 'Purchase receipt header and line items' },
    receiptNo: 'Receipt No',
    items: 'Line Items',
    'items.productName': { label: 'Product Name', description: 'SKU display name' },
  },
  locale: 'en-US',
  onTemplateChange: (next) => {
    viewer.setTemplate(next);
  },
});

const viewer = createViewer(document.getElementById('viewer')!, {
  template,
  data,
  locale: 'en-US',
});

// Clean up when unmounting
designer.destroy();
viewer.destroy();
```

### React (18 / 19)

No Ant Design or Zustand required:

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
  <ReportDesigner v-model:template="template" :data="data" locale="en-US" />
  <ReportViewer :template="template" :data="data" locale="en-US" />
</template>
```

### Optional Plugins (`chart`, `barcode`, `monaco`)

Heavy third-party capabilities are decoupled into optional plugin packages so minimal builds stay lean:

```bash
# Install only what your app needs:
pnpm add @report-designer/chart    # VisActor VChart/VSeed charts
pnpm add @report-designer/barcode  # Full bwip-js 1D/2D barcode symbologies
pnpm add @report-designer/monaco   # Minimal JS-only Monaco code editor
```

```ts
// One-line auto-registration at app startup (Vanilla JS, React, or Vue 3):
import '@report-designer/chart/register';
import '@report-designer/barcode/register';
import '@report-designer/monaco/register';
```

You can also register custom implementations via `registerChartRenderer`, `registerCodeSymbolRenderer` (from `@report-designer/viewer`), and `registerMonacoLoader` (from `@report-designer/designer`).

## Chrome Extension and Silent Printing

Report Designer includes a Chrome print bridge for scenarios where a web app needs to send print jobs to managed printers with fewer manual steps.

The print bridge contains:

- A Chrome extension in [`extensions/chrome-silent-print`](./extensions/chrome-silent-print/README.md).

Typical flow:

1. The viewer renders a report into a print document or PDF payload.
2. `@report-designer/viewer` sends the job to the Chrome extension.
3. The extension submits the PDF through Chrome's `chrome.printing` API.
4. Chrome sends the job to a configured printer.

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

Use this path for controlled desktops, store counters, warehouse workstations, and other environments where printers are managed by the organization. For normal browser usage, the viewer can still use standard browser print and PDF export.

## Documentation

- [Getting Started](./docs/user-guide/getting-started.md)
- [Designer](./docs/user-guide/designer.md)
- [Data Binding](./docs/user-guide/data-binding.md)
- [Expressions](./docs/user-guide/expressions.md)
- [Custom Variables and Functions](./docs/user-guide/custom-expressions.md)
- [Events](./docs/user-guide/events.md)
- [Preview and Print](./docs/user-guide/preview-and-print.md)
- [PDF Export](./docs/user-guide/pdf-export.md)
- [Chrome Extension](./docs/user-guide/chrome-extension.md)
- [Silent Printing](./docs/user-guide/silent-printing.md)
- [Templates](./docs/user-guide/templates.md)
- [API Reference](./docs/user-guide/api-reference.md)
- [FAQ](./docs/user-guide/faq.md)

## Development

```bash
pnpm install
pnpm build
pnpm test
```

Useful package-level commands:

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

## Release Status

Version `1.1.0` publishes all 8 modular packages (`core`, `viewer`, `designer`, `chart`, `barcode`, `monaco`, `react`, `vue`) to npm.
