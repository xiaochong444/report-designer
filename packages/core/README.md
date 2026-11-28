# @report-designer/core

Pure TypeScript, zero-UI-dependency engine for **Report Designer** — providing the template model, JSON data dictionary, expression engine, pagination & band layout engine, conditional formatting, aggregates, event runtime, and command undo/redo engine.

## Install

```bash
pnpm add @report-designer/core
```

## Quick Usage

```ts
import { createDefaultTemplate, renderReport } from '@report-designer/core';

const template = createDefaultTemplate();
const doc = renderReport(template, { company: 'Acme Corp', items: [] });
console.log(doc.pages.length);
```

## License

MIT
