# Data Binding And Expressions

Use this reference when binding fields, parameters, variables, calculated columns, relations, filters, totals, conditional visibility, or formatted text.

## Input Analysis

From the user JSON, identify:

- Scalar header fields: `orderNo`, `orderDate`, `customer.name`.
- Detail arrays: `items`, `orders.items`, `payments`.
- Metadata arrays: `sizeGroups`, column definitions, approval logs.
- Calculated or display-only values: totals, amount in words, masked phones.

Ask the user to explain any unclear property name before generating JSON. For example, `S1` might mean size position 1, not literal size S.

## Data Source & Field Descriptions

Persist the user's Chinese display labels and business descriptions onto the single `root` `DataSource` (using `label`, `description`, `groupDescriptions` for nested object/array folders, and `fields[].label` / `fields[].description`), or provide an accompanying `dataDescriptions: DataFieldDescriptions` object for host apps calling `createDesigner` / `<ReportDesigner />`:

```json
{
  "root": { "label": "销售订单", "description": "销售订单主表与明细行数据" },
  "orderNo": "订单号",
  "customer": { "label": "客户信息", "description": "客户资料" },
  "customer.name": "客户名称",
  "items": { "label": "订单明细", "description": "可循环商品行列表" },
  "items.product.name": "商品名称",
  "items.amount": { "label": "行金额", "description": "含税小计金额（元）" }
}
```

Both `mergeInferredDataSources` and `normalizeTemplate` preserve `label`, `description`, and `groupDescriptions` across runtime data refreshes.

## Binding Syntax

Use `{field.path}` inside component text and table cell text:

```text
{orderNo}
{customer.name}
{items.product.name}
```

Inside a `data` band bound to `items`, both `{product.name}` and `{items.product.name}` can resolve, but prefer complete paths when clarity matters.

## Data Bands

Bind a `data` band to an array path:

```json
{
  "type": "data",
  "dataBand": {
    "dataSourceId": "items",
    "filterExpression": "{items.amount} > 0",
    "sort": [{ "field": "amount", "direction": "asc" }]
  }
}
```

Use `root` only for a single root-row report. For top-level runtime arrays, the system wraps them as `{ "items": [...] }`.

For hierarchical arrays, use a `hierarchicalData` band and:

```json
"dataBand": {
  "dataSourceId": "departments",
  "hierarchical": { "childrenField": "children", "indentChars": 2 }
}
```

Only choose this when the JSON rows really have recursive children.

## Parameters, Variables, Calculated Columns & Relations

- **Interactive Parameters (`template.parameters`)**:

```json
"parameters": [
  {
    "id": "p_region",
    "name": "Region",
    "label": "区域",
    "type": "string",
    "defaultValue": "全国",
    "requestFromUser": true,
    "options": [
      { "label": "全国", "value": "全国" },
      { "label": "华东", "value": "华东" }
    ]
  }
]
```

Parameters with `requestFromUser: true` automatically render an interactive parameter bar in Viewer. Reference parameters as `{Parameters.Region}` (or `{Region}`) in expressions.

- **Template Variables (`template.variables`)**:

```json
"variables": [
  { "id": "v_tax", "name": "TaxRate", "type": "number", "value": 0.13 }
]
```

- **Calculated Columns (`dataSources[].calculatedColumns`)**:

```json
"calculatedColumns": [
  { "id": "cc_total", "name": "lineTotal", "label": "行小计", "description": "数量乘以单价", "type": "number", "expression": "{qty} * {unitPrice}" }
]
```

- **Master-Detail Relations (`template.relations`)**:

```json
"relations": [
  {
    "id": "rel_order_items",
    "name": "OrderToItems",
    "parentDataSourceId": "orders",
    "childDataSourceId": "items",
    "parentField": "id",
    "childField": "orderId"
  }
]
```

## Expressions

Common expressions:

- Money: `FORMAT("N2", {items.amount})`
- Percent: `FORMAT("P", {items.discount})`
- Date: `FORMAT("CN_DATE", {orderDate})`
- Sum: `FORMAT("N2", SUM({items.amount}))`
- Amount in Chinese uppercase: `RMBUPPER(SUM({items.amount}))`
- Row number: `ROWINDEX()`
- Page number: `PAGE()`, `TOTALPAGES()`, or template tokens `{PageNumber}`, `{TotalPages}`, `{TotalPageCount}` (two-pass).
- Conditional: `IF({status} == "已审核", "已审核", "")`
- String concatenation: `{customer.name} + " - " + {orderNo}` or `CONCAT({customer.name}, " - ", {orderNo})`
- Null fallback: `COALESCE({remark}, "")`

Component properties that also evaluate expressions at render time include `visible`, `image.src`, `barcode.value`, `qrcode.value`, `checkbox.checked`, `checkbox.label`, `band.dataBand.filterExpression`, and `conditionRule.expression`.

Use custom functions such as `MASKPHONE` or `DISCOUNT` only after confirming the host app provides them via `expressionFunctions`, or when you are generating for an example app that already registers those functions.

Use the expression syntax documented by the project:

- Field references use braces.
- Operators include `+ - * /`, comparisons, `&&`, `||`, `!`.
- Strings may use single or double quotes.
- Built-ins include `CONCAT`, `FORMAT`, `SUM`, `AVG`, `COUNT`, `COUNTDISTINCT`, `SUMIF`, `COUNTIF`, `RUNNINGSUM`, `RMBUPPER`, `TODAY`, `NOW`, `ISNULL`, `COALESCE`.

## Visibility And Conditions

For simple component visibility:

```json
{ "visible": "{status} == \"已审核\"" }
```

For style overrides, use `conditions` on a component or `conditionalFormats` at template level when the user asks for conditional colors, warnings, or thresholds.
