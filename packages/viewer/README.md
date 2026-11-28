# @report-designer/viewer

Framework-agnostic pure JS/TS report previewer, print helper, and multi-format exporter for **Report Designer**.

## Features

- **Interactive Browser Viewer** (`createViewer`): paginated preview, zoom, thumbnails, bookmarks, search, parameter bar, client-side table sorting, collapsible group bands, and drill-down/hyperlink callbacks.
- **Multi-Format Export**:
  - **PDF** (`exportToPDF` — lazy-loads `pdf-lib` & `@pdf-lib/fontkit` on demand, auto-embeds `document.fonts` CJK vector fonts).
  - **Styled Excel** (`exportToExcel` — colored per-side borders, currency/percent/grouped `numFmt`, CJK-aware column widths, freeze panes).
  - **Word (`.docx`)**, **HTML** (`exportToHtmlAsync`), **SVG** (`exportToSvgAsync`), and **CSV**.
- **Built-In Lightweight Barcodes & QR**: zero-dependency pure-JS Code 128B & QR SVG fallback out of the box; install `@report-designer/barcode` for 100+ industrial symbologies.
- **Optional Charts**: install `@report-designer/chart` for VisActor VChart/VSeed rendering, or register your own adapter via `registerChartRenderer`.

## Install

```bash
pnpm add @report-designer/core @report-designer/viewer
```

## Quick Usage

```ts
import { createViewer } from '@report-designer/viewer';

const viewer = createViewer(document.getElementById('viewer')!, {
  template,
  data,
  locale: 'zh-CN',
  onDrillDown: (payload) => console.log('Drill-down:', payload),
});
```

## License

MIT
