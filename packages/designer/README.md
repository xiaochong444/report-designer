# @report-designer/designer

Framework-agnostic pure JS/TS visual report designer (`createDesigner`) for **Report Designer**, with zero React, Vue, Ant Design, or Zustand dependencies.

## Features

- Ribbon toolbar with contextual tabs, dockable Report Tree / Dictionary / Component Palette, compact Property Grid with Property Help Bar, and Light / Office-Blue / Dark themes.
- **Data Source & Field Descriptions**: pass `dataDescriptions` (or edit visually via the Dictionary **Field Descriptions Manager**, per-field/group `✎` editor, or the JSON Data Source Dialog) so users see human-readable Chinese/localized names & descriptions across the Dictionary tree, Canvas DataBand headers, `{x}` Field Picker, `{` / `/` Autocomplete, Expression Editor, and Report Wizard.
- **Unified 3-in-1 Expression Binding**: every expression field and inline canvas/table-cell editor supports zero-dependency `{` / `/` / `Ctrl+Space` autocomplete (searchable by Chinese label or description), one-click `{x}` Field Picker, and the full `fx` Expression Editor with `∑` Aggregate Wizard and live multi-row preview.
- **Live Data Preview** directly on the design canvas, **60fps Ruler Cursor Hairlines**, drag-from-ruler persistent guidelines, smooth table column/row border drag-resizing, `Space+Drag` canvas pan, `Ctrl+0/+/-` zoom, and `Alt+Arrow` 0.2mm fine nudging.
- **Undo/Redo History Timeline** dropdown (`jumpToHistory`) and **One-Click Report Wizard** generating complete styled templates from JSON data.
- **Lazy Rich Text & Optional Monaco**: `@tiptap/*` loads on demand when double-clicking a RichText component; install `@report-designer/monaco` optionally for Monaco syntax highlighting & autocomplete.

## Install

```bash
pnpm add @report-designer/core @report-designer/viewer @report-designer/designer
```

## Quick Usage

```ts
import { createDesigner } from '@report-designer/designer';

const designer = createDesigner(document.getElementById('designer')!, {
  template,
  data,
  dataDescriptions: {
    root: { label: '采购入库单', description: '入库主表及明细' },
    receiptNo: '入库单号',
    items: '入库明细',
    'items.productName': { label: '商品名称', description: 'SKU 中文品名' },
  },
  locale: 'zh-CN',
  onTemplateChange: (next) => console.log(next),
});
```

## License

MIT
