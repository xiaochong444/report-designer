# @report-designer/core

Pure TypeScript, zero-UI-dependency engine for **Report Designer** — providing the template model, JSON data dictionary, expression engine, pagination & band layout engine, conditional formatting, aggregates, event runtime, and command undo/redo engine.

## Install

```bash
pnpm add @report-designer/core
```

## Quick Usage

```ts
import {
  applyDataFieldDescriptions,
  createDefaultTemplate,
  inferJsonDictionary,
  renderReport,
} from '@report-designer/core';

const data = { company: 'Acme Corp', items: [{ productName: 'Widget', amount: 100 }] };
const template = createDefaultTemplate();
template.dataSources = applyDataFieldDescriptions(inferJsonDictionary(data).dataSources, {
  root: { label: 'Sales Order', description: 'Order header and line items' },
  company: 'Company Name',
  items: 'Order Items',
  'items.productName': { label: 'Product Name', description: 'SKU title' },
});
const doc = renderReport(template, data);
console.log(doc.pages.length);
```

## License

MIT
