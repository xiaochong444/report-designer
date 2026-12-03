# Template Model

Use this reference for every Report Designer template.

## Root Object

Generate a complete `ReportTemplate`:

```json
{
  "id": "sales-order-print",
  "name": "销售订单打印",
  "version": "2.0",
  "pages": [],
  "dataSources": [],
  "styles": [],
  "conditionalFormats": [],
  "parameters": [],
  "variables": [],
  "relations": [],
  "twoPass": false
}
```

Core rules:

- `version` is always `"2.0"`.
- `pages` must contain at least one page.
- `dataSources`: runtime inference creates `root` and array rowsets automatically, **and preserves** `label`, `description`, `groupDescriptions`, `fields[].label`, `fields[].description`, and `calculatedColumns` declared on the `root` data source. Whenever the user supplies Chinese field names or explanations, populate a single `root` `DataSource` so the Designer displays Chinese names/descriptions out of the box:

```json
"dataSources": [
  {
    "id": "root",
    "name": "root",
    "label": "采购入库单",
    "description": "采购入库主单据与明细行数据",
    "type": "json",
    "path": "root",
    "groupDescriptions": {
      "supplier": { "label": "供应商信息", "description": "供货商基础资料" },
      "items": { "label": "入库明细", "description": "本次入库的商品行列表" }
    },
    "fields": [
      { "name": "receiptNo", "type": "string", "label": "入库单号", "description": "采购入库唯一单号" },
      { "name": "supplier.name", "type": "string", "label": "供应商名称" },
      { "name": "items.productName", "type": "string", "label": "商品名称", "description": "SKU 对应品名" },
      { "name": "items.amount", "type": "number", "label": "行金额", "description": "含税小计金额（元）" }
    ]
  }
]
```

- Note: host applications can also pass `dataDescriptions` (`DataFieldDescriptions`) directly to `createDesigner` / `<ReportDesigner />` or call `applyDataFieldDescriptions(dataSources, descriptions)` from `@report-designer/core`.
- If `dataSources` is non-empty, `validateTemplate` requires `data` and `hierarchicalData` bands to reference a valid `dataBand.dataSourceId` (an explicit source id or a `<path>.` prefix present in declared fields).
- Optional root collections:
  - `parameters`: user-promptable runtime parameters (`id`, `name`, `label`, `type`, `defaultValue`, `requestFromUser`, `options`).
  - `variables`: report-scoped variables (`id`, `name`, `type`, `value`, `expression`).
  - `relations`: master-detail links (`id`, `name`, `parentDataSourceId`, `childDataSourceId`, `parentField`, `childField`).
  - `fonts`: custom web/PDF fonts (`id`, `name`, `family`, `source: { url | dataUrl, format }`).
  - `twoPass`: set `true` when header/title bands need final `TOTALPAGES()` or report-wide totals computed in pass 1.
- All ids should be unique across template, pages, bands, components, styles, conditional formats, parameters, variables, and relations.
- Component `name` is the human-readable event lookup key. Use stable names on any component that an event script will mutate.

## Page

Use A4 portrait unless the user asks otherwise:

```json
{
  "id": "sales-order-page",
  "name": "页面 1",
  "width": 210,
  "height": 297,
  "margins": { "top": 8, "right": 10, "bottom": 8, "left": 10 },
  "orientation": "portrait",
  "unlimitedHeight": false,
  "bands": []
}
```

- Printable content width is `page.width - margins.left - margins.right`. With the common margins above, use `190` mm wide content.
- For continuous thermal receipts or long single-scroll sheets (e.g. 80mm receipt), set `"width": 80`, `"margins": { "top": 4, "right": 4, "bottom": 4, "left": 4 }`, and `"unlimitedHeight": true` so pagination does not force arbitrary page breaks.

## Bands

Common band order:

1. `reportTitle`: title and document header fields (printed once at start).
2. `pageHeader` or `header` / `columnHeader`: repeated page labels or section/table headers.
3. `groupHeader`: grouping label/header for grouped lists (automatically collapsible in interactive Viewer).
4. `data` or `hierarchicalData`: one rendered instance per row of an array rowset.
5. `child`: secondary chained band attached after a band (e.g. extra row details / sub-notes).
6. `emptyData`: fallback band rendered automatically when the bound data source has 0 rows.
7. `groupFooter`, `columnFooter`, or `footer`: group/section totals.
8. `reportSummary`: final totals and remarks (printed once at end).
9. `pageFooter`: page numbers and print metadata.
10. `overlay`: free-floating overlay band across the page.

Recommended behavior defaults:

```json
{
  "enabled": true,
  "printOn": "allPages",
  "printIfEmpty": true,
  "printOnAllPages": false,
  "keepTogether": false,
  "canBreak": false,
  "printAtBottom": false,
  "autoGrow": true,
  "autoShrink": false
}
```

For `data` bands, set `canBreak: true`. For `pageFooter`, set `printAtBottom: true`. For repeating headers, set `printOnAllPages: true`.

`normalizeTemplate` fills missing band behavior using project defaults. Still generate explicit behavior for important bands so the result is inspectable and stable.

## Components

All components require:

```json
{
  "id": "component-id",
  "name": "ReadableName",
  "type": "text",
  "x": 0,
  "y": 0,
  "width": 40,
  "height": 6
}
```

Common component types:

- `text`: `text`, `font`, `textAlign`, `verticalAlign`, `border`, `canGrow`, `canShrink`, optional `processingDuplicates`, `shrinkFontToFit`, `lineHeight`, `letterSpacing`.
- `table`: `rows`, `rowCount`, `columnCount`, `showBorder`, `canBreak`.
- `crosstab`: `dataSourceId`, `rowFields`, `columnFields`, `summaries`, `showRowTotals`, `showColumnTotals`, `showGrandTotal`.
- `chart`: `chartType`, `binding`, optional title/legend/axes/labels/theme (requires optional `@report-designer/chart`).
- `sparkline`: `sparklineType`, `values` or `dataSourceId` + `valueField`.
- `gauge`: `gaugeType`, `value`, `min`, `max`, optional `target`, `label`, `unit`, thresholds.
- `barcode`: `value`, `format: "CODE128"`, `showText`.
- `qrcode`: `value`, `format: "QR_CODE"`.
- `image`: `src`, `fitMode`.
- `richtext`: `html`, optional `document`.
- `checkbox`: `checked`, optional `label`.
- `panel`, `subreport`, `line`, `shape`, `pagenumber`, `datetime`.

For a complete component capability table, read `component-capabilities.md` and the current source files listed in `source-and-docs-audit.md`.

## Page Appearance

Pages may include:

```json
"backgroundColor": "#ffffff",
"watermark": {
  "enabled": false,
  "text": "",
  "fontSize": 48,
  "color": "#8c8c8c",
  "opacity": 0.18,
  "angle": -35,
  "horizontalAlign": "center",
  "verticalAlign": "middle",
  "showBehind": true
},
"pageBorder": {
  "enabled": false,
  "style": "solid",
  "width": 0.2,
  "color": "#000000",
  "sides": { "top": true, "right": true, "bottom": true, "left": true },
  "offset": 0
}
```

Use these only when requested or when matching a business form that needs watermark, page frame, or background.

## Minimal Text Component

```json
{
  "id": "order-no",
  "name": "OrderNoText",
  "type": "text",
  "x": 20,
  "y": 14,
  "width": 42,
  "height": 6,
  "text": "{orderNo}",
  "font": { "family": "Microsoft YaHei", "size": 9, "bold": false, "italic": false, "underline": false, "strikethrough": false, "color": "#1f2937" },
  "textAlign": "left",
  "verticalAlign": "middle",
  "border": { "style": "none", "width": 0, "color": "#cfd6df", "sides": { "top": false, "right": false, "bottom": false, "left": false } },
  "canGrow": false,
  "canShrink": false
}
```

Use `canGrow: true` for long addresses, remarks, contract terms, and multiline descriptions.
