# Preview and Print

`@report-designer/viewer` is a pure JS/TS interactive report previewer, browser/silent print engine, and multi-format exporter. Use `createViewer(container, options)` in Vanilla JS/TS, or `<ReportViewer />` from `@report-designer/react` / `@report-designer/vue`.

## Mounting the Viewer

### Pure JS / TS

```ts
import { createViewer } from '@report-designer/viewer';
import type { ReportTemplate } from '@report-designer/core';

const viewer = createViewer(document.getElementById('viewer')!, {
  template,
  data,
  locale: 'en-US',
  interactive: true,
  expressionVariables: { reportName: 'Monthly Report' },
  onDrillDown: ({ pageId, parameters, componentId }) => {
    console.log('Drill-down clicked:', pageId, parameters, componentId);
  },
});

// Imperative API:
viewer.setPage(2);
viewer.setZoom(125);
await viewer.print();
await viewer.exportPDF('report.pdf');
viewer.exportExcel('report.xlsx');
viewer.exportDocx('report.docx');
viewer.destroy();
```

### React / Vue 3

- **React**: `import { ReportViewer } from '@report-designer/react';` (`<ReportViewer template={template} data={data} onDrillDown={handleDrillDown} />`)
- **Vue 3**: `import { ReportViewer } from '@report-designer/vue';` (`<ReportViewer :template="template" :data="data" @drill-down="handleDrillDown" />`)

### Options (`ViewerOptions`)

| Option | Type | Description |
| --- | --- | --- |
| `template` | `ReportTemplate` | Report template to render. |
| `data` | `unknown` | Runtime JSON object or array. |
| `parameters` | `Record<string, unknown>` | Initial runtime parameter values. |
| `subreports` | `Record<string, ReportTemplate>` | Local subreport templates map. |
| `expressionVariables` / `expressionFunctions` | `Record<string, ...>` | Custom runtime variables & functions. |
| `interactive` | `boolean` | Enables client-side table sorting, collapsible group headers, and drill-down/hyperlink clicks (default `true`). |
| `onDrillDown` | `(payload) => void` | Callback when clicking a component with `interaction.drillDownPageId` or `sortField`. |
| `onParametersChange` | `(params) => void` | Callback when the user applies values in the interactive parameter bar. |
| `printOptions` | `PrintReportOptions` | Print adapter (`'browser'` or `'chrome-extension'`). |
| `pdfOptions` | `PdfExportOptions` | PDF font bytes, auto CJK font embedding, and metadata. |
| `locale` | `'en-US' \| 'zh-CN'` | Toolbar and drawer localization. |
| `zoom` / `currentPage` | `number` | Initial zoom percentage (`50-300`) and active page number. |

## Interactive Viewer Capabilities

- **Client-Side Table Column Sorting**: when `interactive: true`, clicking any column header on a multi-row table cycles ascending (`▲`), descending (`▼`), and original order (currency, percentage, numeric, and Chinese locale aware), while keeping trailing merged total/footer rows pinned at the bottom.
- **Collapsible Group Headers**: clicking a `groupHeader` band (or its `▾`/`▸` chevron) collapses/expands its child `data`/`groupFooter` bands and shifts subsequent content up smoothly while keeping `pageFooter` anchored.
- **Drill-Down & Safe Hyperlinks**: components with `interaction.drillDownPageId` or `sortField` invoke `onDrillDown`; safe `http(s):` / `mailto:` URLs open in a new tab with `noopener,noreferrer`.
- **Interactive Parameter Bar**: parameters marked `requestFromUser: true` automatically render inputs, dropdowns, date pickers, and checkboxes with Apply/Reset buttons.
- **Full-Text Search**: toolbar Search highlights all matches across text, tables, and cross-tabs with next/previous navigation.
- **Thumbnails & Bookmarks Sidebar**: toggle the left sidebar to browse page thumbnails or jump directly to components defining `interaction.bookmarkExpression`.
- **Event Log Drawer**: inspect info/warning/error logs emitted during rendering with source locations and export/clear controls.

## Multi-Format Exports

All formats are available both from the Viewer toolbar and programmatically:

| Format | Sync / Async API | Highlights |
| --- | --- | --- |
| **PDF** | `exportToPDF(doc, opts)` / `downloadPDF` | Lazy-loads `pdf-lib` & `@pdf-lib/fontkit`; auto-embeds `document.fonts` CJK vector fonts; matches DOM preview & browser print. |
| **Excel (`.xlsx`)** | `exportToExcel(doc, opts)` / `downloadExcel` | Styled OOXML workbook: per-side colored borders, bold/italic/underline/strikethrough, currency (`¥`/`$`) & percent & grouped `numFmt`s, CJK-aware column widths, optional `freezeRows`. |
| **Word (`.docx`)** | `exportToDocx(doc)` / `downloadDocx` | Valid OOXML Word document preserving pages, tables, styles, and Chinese text. |
| **HTML** | `exportToHtmlAsync(doc)` / `exportToHtml(doc)` / `downloadHtml` | Standalone print-ready HTML; async variant captures live chart snapshots as embedded PNGs. |
| **SVG** | `exportToSvgAsync(doc, pageIndex)` / `exportToSvg` / `downloadSvg` | Vector page SVG including `<image>` elements for images and resolved chart snapshots. |
| **CSV** | `exportToCsv(doc)` / `downloadCsv` | UTF-8 BOM encoded CSV so Excel opens Chinese characters cleanly without mojibake. |

## Optional Chart & Barcode Plugins

- **Charts**: install and register `@report-designer/chart` (`import '@report-designer/chart/register'`) to render VisActor VChart/VSeed charts in preview, print, PDF, and async HTML/SVG exports.
- **Industrial Barcodes**: `CODE128` and `QR_CODE` work out of the box with zero third-party dependencies. Register `@report-designer/barcode` (`import '@report-designer/barcode/register'`) for full `bwip-js` symbologies (`EAN13`, `CODE39`, `ITF14`, `DATAMATRIX`, `PDF417`, `AZTEC`, etc.).

## Render Pipeline

1. **Template Normalization** — `normalizeTemplate()` fills defaults.
2. **Data Processing** — auto-infers `root` fields and array rowsets, resolves calculated columns, relations, filters, and sorting.
3. **Event: `beforeData`** — report-level structural scripts run before measurement.
4. **Band Planning & Pagination** — bands are grouped, measured, and paginated respecting `unlimitedHeight`, `keepTogether`, `canBreak`, `child`, and `emptyData`.
5. **Two-Pass & Page Number Pass** — resolves `PAGE()`, `TOTALPAGES()`, and forward summary values when `twoPass: true`.
6. **DOM / Print / Export Output** — consumes the immutable `RenderDocument` across Viewer DOM, print iframe, PDF, Excel, Word, HTML, SVG, and CSV.

## Browser Print & Chrome Silent Print

```ts
import { printReport } from '@report-designer/viewer';

// Browser print dialog (isolated print iframe matching PDF layout):
await printReport(renderDocument);

// Or Chrome extension silent print:
await printReport(renderDocument, {
  adapter: 'chrome-extension',
  chromeExtension: { backend: 'chromePrinting', printerId: 'printer-01', silent: true },
});
```

## Headless / Custom Composition

Use the lower-level pure JS factories (`createViewerToolbar`, `createRenderDocumentView`, `renderDocumentToDom`, `createEventLogPanel`) when building a bespoke preview shell:

```ts
import { createRenderDocumentView } from '@report-designer/viewer';

const view = createRenderDocumentView(container, {
  document: renderDoc,
  zoom: 100,
  interactive: true,
  onDrillDown: (payload) => console.log(payload),
});
```
