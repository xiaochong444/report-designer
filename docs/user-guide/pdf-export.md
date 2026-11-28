# PDF Export

`@report-designer/viewer` exports any `RenderDocument` to vector PDF with matching pagination, borders, styles, barcodes, sparklines, gauges, cross-tabs, and charts. Both `pdf-lib` and `@pdf-lib/fontkit` are **dynamically lazy-loaded on demand**, adding **0 bytes** to your initial JS bundle when users only preview reports.

## Basic Export

```ts
import { exportToPDF, downloadPDF } from '@report-designer/viewer';
import type { RenderDocument } from '@report-designer/core';

async function handleExport(document: RenderDocument) {
  const pdfBytes = await exportToPDF(document);
  await downloadPDF(pdfBytes, 'my-report.pdf');
}
```

Or use `viewer.exportPDF('my-report.pdf')` directly on a `createViewer` instance (or ref on React/Vue `<ReportViewer />`).

## PdfExportOptions

```ts
interface PdfExportOptions {
  /** Primary custom TTF/OTF/WOFF font bytes used for PDF vector text (recommended for CJK). */
  fontBytes?: Uint8Array;
  /** Per-family font bytes map (e.g. { 'Noto Sans SC': bytes, 'SimSun': bytes }). */
  fontBytesByFamily?: Record<string, Uint8Array>;
  /** Automatically discover and embed matching vector fonts from document.fonts / @font-face (default: true). */
  autoEmbedDocumentFonts?: boolean;
  /** PDF document metadata. */
  title?: string;
  author?: string;
  subject?: string;
}
```

## Automatic & Manual CJK Font Handling

Standard PDF built-in fonts (`Helvetica`, `Times-Roman`) only cover Latin characters. Report Designer handles Chinese/Japanese/Korean vector fonts in three ways:

### Option 1: Automatic Document Font Embedding (Zero Config)

When `template.fonts` registers a webfont URL/dataUrl (or your page defines `@font-face` rules loaded into `document.fonts`), `exportToPDF` automatically fetches, caches, and embeds those font bytes via `@pdf-lib/fontkit` (`autoEmbedDocumentFonts: true` by default).

### Option 2: Built-In Cached Font Loader (`loadPdfFontBytes`)

```ts
import { exportToPDF, loadPdfFontBytes } from '@report-designer/viewer';

const fontBytes = await loadPdfFontBytes('/fonts/NotoSansSC-Regular.ttf');
const pdfBytes = await exportToPDF(document, {
  fontBytes,
  title: 'Sales Summary',
  author: 'Finance Team',
});
```

`loadPdfFontBytes(url)` caches fetched bytes in memory across exports; call `clearPdfFontCache()` if you ever need to evict cached fonts.

### Option 3: Multiple Families (`fontBytesByFamily`)

```ts
const pdfBytes = await exportToPDF(document, {
  fontBytesByFamily: {
    'Noto Sans SC': notoSansBytes,
    'Microsoft YaHei': yaheiBytes,
    'SimSun': simsunBytes,
  },
});
```

## Charts & Barcodes in PDF

- **Charts**: when `@report-designer/chart` is registered (`import '@report-designer/chart/register'`), `exportToPDF` automatically captures high-resolution chart PNG snapshots via `resolveChartSnapshots`.
- **Barcodes & QR Codes**: rendered as crisp vector paths matching the browser preview (`CODE128` / `QR_CODE` built-in; full industrial symbologies via `@report-designer/barcode`).

## Performance Notes

- Because `pdf-lib` and `@pdf-lib/fontkit` are dynamically imported inside `exportRenderDocumentToPDF`, they load in async chunks only when PDF export is invoked.
- Embedded CJK fonts increase PDF file size (subsetted automatically by `fontkit`).
- For very large multi-hundred-page batch exports, consider rendering `RenderDocument` via `@report-designer/core` on Node.js.
