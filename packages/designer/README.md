# @report-designer/designer

Framework-agnostic pure JS/TS visual report designer (`createDesigner`) for **Report Designer**, with zero React, Vue, Ant Design, or Zustand dependencies.

## Features

- Ribbon toolbar with contextual tabs, dockable Report Tree / Dictionary / Component Palette, compact Property Grid with Property Help Bar, and Light / Office-Blue / Dark themes.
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
  locale: 'zh-CN',
  onTemplateChange: (next) => console.log(next),
});
```

## License

MIT
