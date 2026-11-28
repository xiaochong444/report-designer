# FAQ

Frequently asked questions about Report Designer.

## General

### Is Report Designer free and open source?

Yes. All publishable packages are MIT-licensed.

### What browsers are supported?

Modern evergreen browsers: Chrome, Edge, Firefox, and Safari. Internet Explorer is not supported.

### Can I use Report Designer without React (e.g., Vue 3, Angular, Svelte, or plain HTML/JS)?

Yes! `@report-designer/core`, `@report-designer/viewer`, `@report-designer/designer`, `@report-designer/chart`, `@report-designer/barcode`, and `@report-designer/monaco` are **100% framework-agnostic pure JS/TS** with zero React, Vue, Ant Design, or Zustand dependencies. Use `createDesigner` / `createViewer` directly in any stack, or use the official `@report-designer/react` and `@report-designer/vue` wrappers.

### Can I run Report Designer server-side?

Yes. `@report-designer/core` runs in Node.js for template validation, normalization, data processing, and producing `RenderDocument`.

## Bundle Size & Optional Plugins

### How do I keep my production bundle as small as possible?

1. Install only `@report-designer/core` + `@report-designer/viewer` (and `@report-designer/designer` if users edit templates).
2. Omit `@report-designer/chart`, `@report-designer/barcode`, and `@report-designer/monaco` if you don't need them:
   - Bare Viewer initial entry is only **~82 KB gzip** (`pdf-lib` and `@pdf-lib/fontkit` lazy-load only when exporting PDF).
   - `CODE128` and `QR_CODE` render out of the box with zero third-party libraries.
   - Designer uses a zero-dependency code editor by default and lazy-loads `@tiptap/*` only when double-clicking a RichText component.

### Why does my Chart show a placeholder or why is Chart missing in Designer?

Charts live in the optional `@report-designer/chart` package. Install it and import `@report-designer/chart/register` once in your application entry.

### Why are EAN-13 / Code 39 / DataMatrix barcodes falling back to basic SVG?

`@report-designer/viewer` includes a lightweight built-in `CODE128` and `QR_CODE` SVG renderer. For full industrial symbologies, install `@report-designer/barcode` and import `@report-designer/barcode/register`.

### Why does the Expression / Event editor show a plain code editor instead of Monaco?

Monaco lives in the optional `@report-designer/monaco` package (a minimal JS-only build excluding heavy TS/CSS/HTML workers). Install it and import `@report-designer/monaco/register`.

## Data & Styling

### What data sources are supported?

JSON objects and arrays passed via `data`. Nested fields and array paths are inferred automatically, and you can define `parameters`, `variables`, `calculatedColumns`, and `relations` directly in the template.

### How do I customize the Designer theme or CSS?

Built-in **Light**, **Office Blue**, and **Dark** themes are switchable via the top-right palette button or `designer.store.getState().setDesignerTheme('dark' | 'office-blue' | 'light')`. You can also override `--rd-*` CSS custom properties (`--rd-bg`, `--rd-surface`, `--rd-accent`, `--rd-border`, `--rd-text`, `--rd-muted`).

### How do I add custom fonts and embed Chinese fonts in PDF?

Register web fonts in `template.fonts` (automatically embedded in PDF when `autoEmbedDocumentFonts: true`), or pass `fontBytes: await loadPdfFontBytes('/fonts/NotoSansSC-Regular.ttf')` to `exportToPDF`. See [PDF Export](./pdf-export.md).

## Printing & Troubleshooting

### Can I print silently without the browser dialog?

Yes, via the Chrome Extension print bridge. See [Chrome Extension](./chrome-extension.md) and [Silent Printing](./silent-printing.md).

### My data band displays no rows

Check that:
- `dataBand.dataSourceId` matches an existing array path (e.g. `items` or `orders.items`).
- The runtime array is non-empty (add an `emptyData` band for a clean empty-state message).
- `filterExpression` does not filter out every row.

### My template fails validation

Run `normalizeTemplate(template)` and `validateTemplate(template)` from `@report-designer/core` (or click **Report Checker** in the Designer) to see exact paths and fixes.
