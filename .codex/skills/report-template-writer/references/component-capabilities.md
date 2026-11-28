# Component Capabilities

Use this reference when selecting components or writing component JSON.

## Common Base Fields

All components have:

- `id`, unique across the template.
- `name`, optional but required for event lookup.
- `type`.
- `x`, `y`, `width`, `height` in millimeters.
- Optional `zOrder`, `locked`, `rotation` (degrees), `opacity` (`0-1`), `backgroundColor`, `border`, `padding`, `style`, `conditionalFormat`, `visible`, `printableExpression`, `enabledExpression`, `conditions`, `events`, `interaction`, `anchor`.

### Interactive Viewer Config (`interaction`)

Any component may declare:

```json
"interaction": {
  "bookmarkExpression": "{customer.name}",
  "drillDownPageId": "detail-page",
  "drillDownParameters": { "orderNo": "{orderNo}" },
  "sortField": "amount"
}
```

- `bookmarkExpression`: populates the Viewer sidebar Bookmarks tree for one-click page navigation.
- `drillDownPageId` / `drillDownParameters`: makes the component clickable in interactive Viewer, triggering the host `onDrillDown` callback (or opening safe `http(s):`/`mailto:` URLs passed in `drillDownParameters.url`).

## Text

Required:

- `text`
- `font`
- `textAlign`
- `verticalAlign`
- `border`
- `canGrow`
- `canShrink`

Optional layout/typography fields:

- `format`: structured `TextFormatConfig`.
- `processingDuplicates`: `"none" | "merge" | "hide"` (suppresses or merges consecutive identical values in data bands).
- `shrinkFontToFit`: boolean.
- `lineHeight`, `letterSpacing`.

Use `format` for structured output when a single field should be formatted by type. Use expression functions such as `FORMAT("N2", ...)` for formulas/totals or when matching examples.

## Table

Prefer explicit `rows`:

- `rowCount`
- `columnCount`
- `rows`
- `showBorder`
- `canBreak`
- optional `border`, `padding`, `font`, `textAlign`, `verticalAlign`, `format`

Normalization clears legacy `binding`, `dataSource`, `columns`, `cells`, and `rowHeight` in favor of normalized `rows`. For generated templates, use `rows` directly.

In interactive Viewer, multi-row tables with an unmerged header row automatically support click-to-sort on header cells (numeric, currency, and Chinese locale aware), while keeping any trailing merged totals row pinned at the bottom.

## Cross-Tab (`crosstab`)

Pivot matrix component aggregating a rowset by row dimensions × column dimensions:

```json
{
  "id": "sales-crosstab",
  "name": "SalesCrossTab",
  "type": "crosstab",
  "x": 0,
  "y": 0,
  "width": 190,
  "height": 42,
  "dataSourceId": "sales",
  "rowFields": [{ "field": "region", "label": "区域" }],
  "columnFields": [{ "field": "quarter", "label": "季度" }],
  "summaries": [{ "field": "amount", "label": "金额", "aggregation": "sum" }],
  "showRowTotals": true,
  "showColumnTotals": true,
  "showGrandTotal": true,
  "showBorder": true,
  "headerBackgroundColor": "#f1f5f9",
  "totalBackgroundColor": "#eff6ff"
}
```

Supported summary aggregations: `sum`, `avg`, `count`, `min`, `max`. Renders identically in Viewer DOM, print, PDF, Excel, Word, HTML, CSV, and SVG.

## Sparkline (`sparkline`)

Compact inline trend chart (zero third-party dependency, pure vector SVG in preview/print/PDF/HTML/SVG):

```json
{
  "id": "trend-sparkline",
  "name": "SalesSparkline",
  "type": "sparkline",
  "x": 0,
  "y": 0,
  "width": 50,
  "height": 14,
  "sparklineType": "area",
  "dataSourceId": "monthly",
  "valueField": "amount",
  "lineColor": "#2563eb",
  "fillColor": "rgba(37, 99, 235, 0.16)",
  "highlightMaxColor": "#16a34a",
  "highlightMinColor": "#dc2626",
  "showPoints": true
}
```

- `sparklineType`: `"line" | "bar" | "area" | "winLoss"`.
- Accepts static `values: number[]` or bound `dataSourceId` + `valueField`.

## Gauge (`gauge`)

KPI gauge / progress dial (zero third-party dependency, pure vector SVG):

```json
{
  "id": "kpi-gauge",
  "name": "CompletionGauge",
  "type": "gauge",
  "x": 60,
  "y": 0,
  "width": 48,
  "height": 26,
  "gaugeType": "semicircle",
  "value": "{kpi.rate}",
  "min": 0,
  "max": 100,
  "target": 85,
  "label": "目标达成率",
  "unit": "%",
  "accentColor": "#2563eb",
  "warningThreshold": 70,
  "dangerThreshold": 50
}
```

- `gaugeType`: `"radial" | "semicircle" | "linear"`.
- `value`, `min`, `max`, `target` accept numbers or expressions.

## Chart (`chart`)

> **Optional Plugin Prerequisite**: Runtime chart rendering and PDF/print/HTML/SVG chart snapshots require `@report-designer/chart` (`import '@report-designer/chart/register'`). Without it, Viewer shows a graceful placeholder and Designer hides the Chart tool unless `enableCharts: true` is passed.

Required:

- `chartType`
- `binding`

Common binding:

```json
{
  "dataSourceId": "items",
  "dimensions": [{ "field": "category" }],
  "measures": [{ "field": "amount", "aggregation": "sum" }],
  "sort": []
}
```

Use `theme: { "baseTheme": "light" }` unless the user asks for dark charts. Add `title`, `legend`, `axes`, and `labels` only when useful. Check `chart-capabilities.ts` before choosing dimensions/measures.

Supported chart types:

- Stable: `column`, `columnParallel`, `columnPercent`, `bar`, `barParallel`, `barPercent`, `line`, `area`, `areaPercent`, `pie`, `donut`, `rose`, `scatter`, `radar`, `funnel`, `dualAxis`, `heatmap`.
- Advanced: `histogram`, `boxPlot`, `sankey`, `treeMap`, `sunburst`, `circlePacking`.

## Image

Required:

- `src`: expression or URL/base64 string.
- `fitMode`: `fill`, `contain`, `cover`, or `stretch`.

Ask the user for image source fields or static URLs; do not invent remote assets.

## Barcode And QR Code

> **Optional Plugin Note**: `@report-designer/viewer` ships a built-in zero-dependency pure-JS SVG generator for `CODE128` and `QR_CODE`. For full industrial symbologies (`EAN13`, `EAN8`, `UPC`, `CODE39`, `ITF14`, `CODE93`, `CODABAR`, `DATAMATRIX`, `PDF417`, `AZTEC`, `GS1-128`, etc.), host apps should register `@report-designer/barcode` (`import '@report-designer/barcode/register'`).

Barcode:

- `value`
- `format`: `CODE128` (zero-dep built-in), `EAN13`, `EAN8`, `UPC`, `CODE39`, `ITF14`, etc.
- `showText`
- optional `foregroundColor`, `font`

QR code:

- `value`
- `format`: `QR_CODE` (zero-dep built-in), or `DATAMATRIX` / `PDF417` / `AZTEC` with `@report-designer/barcode`
- optional `foregroundColor`

Use order numbers, SKU codes, shipment numbers, URLs, or other explicit fields from JSON.

## Checkbox

Required:

- `checked`: expression string or boolean.
- optional `label`, `foregroundColor`, `font`.

Use for boolean JSON fields.

## Rich Text

Required:

- `html`
- optional `document` for Tiptap JSON (Tiptap editor loads lazily in Designer on double-click).

Use only when the user wants formatted paragraphs, contract clauses, or HTML content.

## Subreport

Required:

- `templateUrl`
- `parameters`

Ask for the nested template key/URL before generating. Parameter values are expressions.

## Panel

Required:

- `components`
- `border`

Use panel for grouping nested components or event-mutated nested areas. Component names inside panels still participate in report-wide event lookup.

## Line And Shape

Line:

- `startX`, `startY`, `endX`, `endY`
- `lineColor`, `lineWidth`, `lineStyle`

Shape:

- `shapeType`: `rectangle`, `ellipse`, `roundRect`, `triangle`
- `fillColor`, `borderColor`, `borderWidth`, `borderStyle`

Use these for separators, stamps, boxes, and backgrounds.

## Page Number And Date Time

Page number:

- `format`: `1`, `1/N`, `Page 1 of N`, or `Page 1`
- `font`, `textAlign`, optional `verticalAlign`

Date time:

- `format`, such as `yyyy-MM-dd` or `yyyy-MM-dd HH:mm:ss`
- `font`, `textAlign`, optional `verticalAlign`

Existing examples often use text expressions like `{PageNumber}/{TotalPages}` in page footers; use whichever matches the requested style and current project behavior.

## Conditional Formats

Use `ConditionRule` with either:

- `conditionType: "expression"` and `expression`, or
- `conditionType: "value"` with `field`, `operator`, `dataType`, `value`, and optional `valueTo`.

Supported value operators include `equalTo`, `notEqualTo`, `between`, `notBetween`, `greaterThan`, `greaterThanOrEqualTo`, `lessThan`, `lessThanOrEqualTo`, `containing`, `notContaining`, `beginningWith`, and `endingWith`.

Overrides may include `font`, `fontWeight`, `bold`, `fontStyle`, `italic`, `underline`, `strikethrough`, `fontColor`, `fontSize`, `backgroundColor`, `border`, `textAlign`, `verticalAlign`, `enabled`, and `textExpression`.

The `textExpression` override replaces the text component's display content when the condition is met. It accepts an expression string (same syntax as `TextComponent.text`): static text like `"Approved"`, field references like `{Orders.Remark}`, or function calls like `IF({Orders.Amount} > 1000, "Large", "Small")`. When multiple rules match, the last matching rule's `textExpression` wins. Event script values take highest priority over conditional text replacement.

## Text Format Config

Supported `format.type` values:

- `none`
- `text`
- `number`
- `currency`
- `date`
- `time`
- `dateTime`
- `percent`
- `boolean`
- `custom`

Use structured `format` for field formatting in components or table cells. Use expression functions when combining multiple fields or aggregating totals.
