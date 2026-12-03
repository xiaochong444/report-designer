# Data Binding

Data binding connects report templates to runtime JSON. In the current model, you do not manually maintain multiple template data sources. Pass JSON to `Designer`, `Viewer`, or `renderReport`; Report Designer infers a single `root` data source and exposes nested array paths for data bands, tables, and charts.

## Automatic Data Sources

```ts
// Pure JS (or pass the same `template` and `data` props to `<ReportDesigner />` / `<ReportViewer />` in React & Vue 3)
import { createDesigner } from '@report-designer/designer';
import { createViewer } from '@report-designer/viewer';

const data = {
  orderNo: 'SO-202606-001',
  customer: { name: 'Acme', phone: '13812345678' },
  items: [
    { product: { name: 'Cloud Service' }, qty: 2, amount: 1000 },
    { product: { name: 'Implementation' }, qty: 1, amount: 500 },
  ],
};

createDesigner(designerEl, { template, data });
createViewer(viewerEl, { template, data });
```

The runtime infers:

- `root` as the template data source.
- Fields such as `orderNo`, `customer.name`, `customer.phone`, `items.product.name`, `items.qty`, and `items.amount`.
- Array row sets such as `items`, which can be selected by a data band, table, or chart.

If you pass a top-level array, it is wrapped as `{ items: [...] }`, so the array path is still `items`.

A data band bound to an inferred array path such as `items` or `orders.items` needs **no** declared data source: `validateTemplate` treats a path as available when a declared source carries fields prefixed with `<path>.`, so a JSON template exported by the designer can be imported back.

## DataSource Structure

The template stores the inferred dictionary as a single `root` source:

```ts
interface DataGroupMeta {
  label?: string;
  description?: string;
}

interface DataSource {
  id: 'root';
  name: 'root';
  label?: string;       // Human-readable display name (e.g. "Purchase Receipt")
  description?: string; // Business description of the data source
  groupDescriptions?: Record<string, DataGroupMeta>; // Labels & descriptions for nested groups/arrays (e.g. "customer", "items")
  type: 'json';
  path?: 'root';
  fields?: DataField[];
  schema?: DataField[];
}
```

Field names are dot paths relative to the runtime JSON:

```ts
interface DataField {
  id?: string;
  name: string; // e.g. "customer.name" or "items.amount"
  path?: string;
  type: 'null' | 'boolean' | 'number' | 'date' | 'string';
  label?: string;       // Display label shown in Dictionary, Autocomplete, Expression Editor, and Wizard
  description?: string; // Detailed business explanation shown in tooltips and Expression Editor
  nullable?: boolean;
}
```

## Data Source & Field Descriptions (Human-Readable Labels)

To let business users see localized/Chinese names and explanations instead of raw JSON keys across the Dictionary tree, Canvas DataBand headers, `{` / `/` Autocomplete, `{x}` Field Picker, Expression Editor, and Report Wizard, pass `dataDescriptions` to `createDesigner` / `<ReportDesigner />` (or embed `label`, `description`, and `groupDescriptions` directly on `template.dataSources`):

```ts
import type { DataFieldDescriptions } from '@report-designer/core';

const dataDescriptions: DataFieldDescriptions = {
  root: { label: 'Purchase Receipt', description: 'Purchase receipt header and detail lines' },
  orderNo: 'Order No',
  customer: { label: 'Customer Info', description: 'Buyer contact profile' },
  'customer.name': 'Customer Name',
  items: { label: 'Order Items', description: 'Repeatable line item array' },
  'items.product.name': 'Product Name',
  'items.amount': { label: 'Line Amount', description: 'Tax-inclusive subtotal' },
};

// Vanilla JS
createDesigner(designerEl, { template, data, dataDescriptions });
// Or update dynamically at runtime:
designer.setDataDescriptions(dataDescriptions);
```

You can also apply or extract descriptions programmatically with `applyDataFieldDescriptions(dataSources, descriptions, { overwrite })` and `extractDataFieldDescriptions(dataSources)` from `@report-designer/core`, or edit them visually inside the Designer via:

- **Dictionary Toolbar → Field Descriptions (`Labels`)**: bulk-edit source/group/field display names & descriptions, filter unnamed fields, or batch import/export as JSON.
- **Per-Node Edit**: hover `✎` or right-click any data source, nested group/array, or field in the Dictionary tree.
- **JSON Data Dictionary Dialog → Tab 2 (`Field Labels & Descriptions`)**: edit display names and descriptions right alongside the sample JSON.

## Field Expressions

Use braces for field references:

```ts
textComponent.text = '{orderNo}';
textComponent.text = '{customer.name}';
textComponent.text = 'FORMAT("N2", {items.amount})';
textComponent.text = 'SUM({items.amount})';
```

Inside a data band bound to `items`, both `{product.name}` and `{items.product.name}` can resolve from the current item row. Prefer the fully qualified form inserted by the expression editor when authoring templates visually.

## Data Bands

A data band iterates one row set. Use `root` for a single root object row, or a nested array path such as `items` for detail rows:

```ts
band.type = 'data';
band.dataBand = {
  dataSourceId: 'items',
  filterExpression: '{items.amount} > 0',
  sort: [{ field: 'amount', direction: 'asc' }],
};
```

| Property | Description |
| --- | --- |
| `dataSourceId` | `root` or a JSON array path such as `items`, `orders`, or `orders.items`. |
| `filterExpression` | Optional expression evaluated for each row. |
| `sort` | Optional row sort configuration. Field names are relative to the selected row set. |
| `oddRowBackgroundColor` / `evenRowBackgroundColor` | Alternating row colors. |
| `columns` | Multi-column layout settings. |
| `hierarchical.childrenField` | Child array property for tree-like rows. |

## Tables

Tables can be fixed-layout or detail-bound. For detail rows, bind the table to the relevant array path:

```ts
tableComponent.binding = {
  mode: 'detail',
  dataSourceId: 'items',
};

tableComponent.columns = [
  { id: 'col1', header: 'Product', field: 'product.name', width: 100, cellType: 'text' },
  { id: 'col2', header: 'Qty', field: 'qty', width: 40, cellType: 'text' },
  { id: 'col3', header: 'Amount', field: 'amount', width: 60, cellType: 'text' },
];
```

## Charts

Charts use the same row-set concept:

```ts
chartComponent.binding = {
  dataSourceId: 'items',
  dimensions: [{ field: 'product.name' }],
  measures: [{ field: 'amount', aggregation: 'sum' }],
};
```

## JSON Data Dictionary Dialog

The designer's JSON data dictionary dialog is for inference, not manual multi-source modeling:

1. Paste or load representative JSON in Tab 1 (**JSON Data & Schema**).
2. The dialog infers the `root` field tree and array row sets.
3. Optionally switch to Tab 2 (**Field Labels & Descriptions**) to fill in or edit display labels and descriptions for the data source, nested groups/arrays, and fields (existing labels, descriptions, and calculated columns are preserved automatically).
4. Confirm to store the inferred fields and descriptions in the template and refresh design-time row sets.

Do not create separate data sources for nested arrays. Nested arrays are handled by their JSON path, for example `items` or `orders.items`.
