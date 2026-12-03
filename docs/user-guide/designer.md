# Designer

`@report-designer/designer` is a pure JS/TS visual report designer with zero framework or UI library dependencies. It can be mounted directly via `createDesigner(container, options)`, or used declaratively through `@report-designer/react` (`<ReportDesigner />`) and `@report-designer/vue` (`<ReportDesigner />`).

## Mounting the Designer

### Pure JS / TS

```ts
import { createDesigner } from '@report-designer/designer';
import type { ReportTemplate } from '@report-designer/core';

const designer = createDesigner(document.getElementById('designer')!, {
  template,
  data,
  locale: 'en-US',
  onTemplateChange: (updated: ReportTemplate) => {
    // Persist or sync draft template
  },
  onSave: (tpl) => {
    // Custom persistence (falls back to JSON download if omitted)
  },
});

// Imperative helpers:
designer.setLocale('zh-CN');
designer.setMode('preview');
designer.undo();
designer.redo();
designer.destroy();
```

### React / Vue 3

- **React**: `import { ReportDesigner } from '@report-designer/react';` (`<ReportDesigner template={template} data={data} onTemplateChange={setTemplate} />`)
- **Vue 3**: `import { ReportDesigner } from '@report-designer/vue';` (`<ReportDesigner v-model:template="template" :data="data" />`)

### Options (`DesignerOptions`)

| Option | Type | Description |
| --- | --- | --- |
| `template` | `ReportTemplate` | Initial report template. |
| `data` | `unknown` | Runtime JSON object or array. Fields and array paths are auto-inferred. |
| `dataDescriptions` | `DataFieldDescriptions` | Optional display labels and descriptions (e.g. Chinese field names) keyed by dataSource id (`root`), group/array path (`supplier`, `items`), or field path (`receiptNo`, `items.productName`). |
| `subreports` | `Record<string, ReportTemplate>` | Local subreport templates keyed by `templateUrl`. |
| `locale` | `'zh-CN' \| 'en-US'` | UI locale (default `'zh-CN'`). |
| `enableCharts` | `boolean` | Controls Chart entry visibility; defaults to auto-detecting `hasChartRenderer()` (auto-enabled when `@report-designer/chart` is registered). |
| `expressionVariables` | `Record<string, unknown>` | Host runtime variables surfaced in Dictionary & Expression Editor. |
| `expressionFunctions` | `Record<string, BuiltinFunction>` | Host runtime expression functions. |
| `expressionExtensions` | `ExpressionCatalogExtensions` | Additional catalog entries/snippets for Expression Editor. |
| `onTemplateChange` | `(template: ReportTemplate) => void` | Fires whenever the template changes. |
| `onSave` | `DesignerSaveHandler` | Custom save handler (downloads JSON by default). |
| `showClose` / `onClose` | `boolean` / `() => void` | Controls and handles the quick-access Close button. |
| `store` | `DesignerStore` | Optional external store instance (isolated per designer by default). |

## Commercial Workbench Features

### Quick Access Bar & History Timeline

- Open / Save / Save As JSON / Undo / Redo.
- **History Timeline Dropdown**: inspect every recorded edit step and jump directly to any past or future state (`jumpToHistory`).
- **One-Click Report Wizard**: auto-detects master fields and detail arrays from your current JSON data, lets you pick paper size (A4 Portrait/Landscape, A5, 80mm Receipt), color theme, columns, and totals, and generates a complete styled report in one click (100% undoable with `Ctrl+Z`).
- **Live Data Preview Toggle**: evaluate `{...}` expressions directly on the design canvas (texts, table cells, images, barcodes/QR codes, checkboxes) without switching to Preview mode.
- **Report Checker**: one-click diagnostics checking missing bindings, out-of-bounds components, duplicate IDs, and broken groups.
- **Theme Switcher**: switch smoothly between **Light**, **Office Blue**, and **Dark** themes — automatically synchronized across all floating modals, context menus, select popovers, color pickers, rulers, and toasts.

### Ribbon & Contextual Tabs

- **Home**: file actions, history, clipboard, format painter, rich font & color pickers (including localized Chinese fonts), borders, alignment, text style library, conditional formats, report checker, and Report Wizard.
- **Insert**: bands and components (auto-hides Chart when `@report-designer/chart` is not registered).
- **Page / Layout**: paper preset, orientation, margins, watermark, page border, multi-component alignment & distribution.
- **Preview**: switch between Design and interactive Preview mode.
- **Contextual Tabs**: selecting a **Table** automatically reveals **Table Tools** (row/column insert & delete, merge/split, border presets, cell wrap); selecting a **Chart** reveals **Chart Tools**; selecting a **Band** reveals **Band Tools**.

### Left Dock (Components / Dictionary / Report Tree)

- **Components Palette**: grouped draggable toolbox (`Text`, `Data`, `Visual`, `Layout`, `Advanced`).
- **Mature Data Dictionary & Field Descriptions**: displays human-readable localized labels (for data sources, nested object/array groups, and leaf fields) alongside muted raw field names, color-coded type badges (`Abc`, `123`, `Date`, `Bool`, `Arr`), detailed description tooltips, and live sample previews from your runtime JSON. Search matches Chinese/display labels, descriptions, and raw paths. Click **Field Descriptions** (`Labels`) in the Dictionary toolbar (or the hover `✎` / right-click menu on any node) to edit labels and descriptions individually or in bulk (with JSON import/export). Drag onto the canvas to create bound components, or double-click a field to insert/replace the selected component's expression. Also includes CRUD managers for **Parameters**, **Variables**, **Relations**, and **Calculated Columns**.
- **Report Tree**: hierarchical page/band/component browser with drag-reorder and right-click context menus.
- Both left and right docks support **Pin / Auto-Hide** modes.

### Canvas, Rulers & Guides

- **60fps Ruler Cursor Hairlines**: real-time red tracking hairlines follow your pointer along top and left rulers.
- **Drag-From-Ruler Persistent Guidelines**: drag straight out of the top or left ruler onto the paper to place dashed alignment guides (double-click a guide to remove, or clear all from the status bar).
- **Smooth Table Border Drag-Resize**: drag any table column border (`col-resize`) or row bottom border (`row-resize`) directly on the canvas with full undo support.
- **Commercial Right-Click Context Menus**: distinct context menus for components (Edit Expression, Format Painter, Quick Appearance, Layer/Align, Lock, Edit Event), bands (Auto-Fit Height, Band Wizard, Edit Band Event), and empty canvas (Insert at Cursor, Grid/Snap, Page Setup).
- **Bottom Multi-Page Tab Bar**: add, switch, rename (double-click), duplicate, and delete report pages.

### Property Inspector, Unified Expression Control & Help Bar

- **Object Selector** with localized component type & name.
- **Categorized / A-Z Mode**, **Property Search**, and **Standard / Professional** complexity toggle.
- **Unified 3-in-1 Expression Field Control**: every expression input (Text content, Table cell, Filter, Group, Visibility, Conditional Format, Calculated Column, Image/Barcode/QR/Checkbox/Gauge bindings) includes zero-dependency **`{` / `/` / `Ctrl+Space` inline autocomplete** (searchable by display label, description, or field path), a one-click **`{x}` Field Picker**, and the **`fx` Full Expression Editor** (with operator shortcuts, **`∑` Aggregate Wizard**, multi-row live preview, and fullscreen toggle). Inline double-click editing on canvas texts and table cells supports the same `{` / `/` / `Ctrl+Space` autocomplete.
- **Multi-Select Bulk Editing**: selecting multiple components opens batch property editing committed as a single undoable step.
- **Bottom Property Help Bar**: hover or focus any property row to see contextual documentation and tips.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Z` / `Ctrl+Y` (or `Ctrl+Shift+Z`) | Undo / Redo |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` / `Ctrl+D` | Copy / Cut / Paste / Duplicate |
| `Delete` / `Backspace` | Delete selected components or band |
| `Arrow` | Move selected components by `1 mm` |
| `Alt+Arrow` | Ultra-fine nudge by `0.2 mm` |
| `Ctrl+Arrow` | Move by current grid step (default `5 mm`) |
| `Shift+Arrow` | Resize selected components |
| `Space + Drag` (or Middle Mouse Drag) | Pan canvas smoothly |
| `Ctrl+0` / `Ctrl++` / `Ctrl+-` | Reset / Zoom In / Zoom Out |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+U` | Toggle Bold / Italic / Underline |

## Lazy Editors & Optional Monaco

- **Rich Text (`@tiptap/*`)**: double-clicking a RichText component dynamically lazy-loads Tiptap on demand (falling back seamlessly to an instant `contenteditable` editor if needed).
- **Expression & Event Script Editors**: ships with a zero-dependency built-in code textarea editor (with Tab indentation). To enable Monaco syntax highlighting and autocomplete, install and register `@report-designer/monaco`:

```ts
import '@report-designer/monaco/register';
```

## Internationalization

Switch language via the `locale` option (`'zh-CN'` or `'en-US'`) or at runtime via `designer.setLocale('en-US')`.
