# Output Checklist

Run this checklist before returning template JSON.

## User Input

- The user supplied representative JSON.
- The user explained property names, labels, units, arrays, optional fields, and calculated values.
- Any ambiguous property name was clarified or explicitly marked as an assumption.

## Source And Docs

- `source-and-docs-audit.md` was consulted.
- Relevant repository docs were read for the requested features.
- Relevant source files were read for component shape, validation, normalization, events, charts, cross-tabs, or formatting.
- Any mismatch between examples, docs, and source was resolved by source precedence.

## Template Validity

- Root object has `version: "2.0"`.
- At least one page exists.
- Page size, orientation, margins, printable width, and `unlimitedHeight` (for continuous receipts) are coherent.
- All ids are unique across template, pages, bands, components, styles, conditional formats, parameters, variables, and relations.
- Bands are in a sensible order (`reportTitle`, `pageHeader`/`header`, `groupHeader`, `data`/`hierarchicalData`, `child`, `emptyData`, `groupFooter`/`footer`, `reportSummary`, `pageFooter`).
- `data` bands have `dataBand.dataSourceId` pointing to a real array path from the JSON.
- `groupHeader` bands have `group.conditionExpression`.
- `hierarchicalData` bands have a valid array path and `hierarchical.childrenField`.
- `twoPass: true` is set if early bands reference final totals or total page count (`{TotalPageCount}` / `TOTALPAGES()`).
- When the user provided Chinese field names or explanations, a single `root` entry in `dataSources` persists `label`, `description`, `groupDescriptions` (for nested objects/arrays), and `fields` (`name`, `type`, `label`, `description`) — or a companion `dataDescriptions` snippet is provided if the user explicitly requested `dataSources: []`.
- If `dataSources` is non-empty, every `data` / `hierarchicalData` band's `dataBand.dataSourceId` exists as a `<path>.` prefix in declared fields (or as an explicit data source id).
- `styles`, `conditionalFormats`, and `parameters` arrays exist.

## Component Validity

- Every component fits inside printable width and its band height.
- Required fields for each component type are present.
- Text components include `font`, `textAlign`, `verticalAlign`, `border`, `canGrow`, and `canShrink`.
- Tables have matching `rowCount`, `columnCount`, and `rows`.
- Table cells use valid expressions and align numeric fields to the right.
- Cross-tabs (`crosstab`) specify valid `dataSourceId`, `rowFields`, `columnFields`, and `summaries`.
- Sparklines (`sparkline`) and Gauges (`gauge`) use valid `sparklineType`/`gaugeType` and numeric/expression inputs.
- Chart components have dimensions/measures compatible with `chart-capabilities.ts`.
- Long text fields use `canGrow: true` or enough height.
- Event-mutated components have unique, readable `name` values.
- Interactive bookmarks / drill-downs use `interaction.bookmarkExpression` / `interaction.drillDownPageId`.

## Expression Validity

- Field paths exist in the supplied JSON (or in `parameters`, `variables`, `calculatedColumns`).
- Detail expressions use the correct array path.
- Totals use aggregate functions on array fields.
- Formatting strings use existing project conventions such as `FORMAT("N2", ...)`, `FORMAT("P", ...)`, and `RMBUPPER(...)`.
- Conditional expressions use the project expression syntax, not JavaScript syntax, unless inside event scripts.

## Event Validity

- Structural mutations use report-level `beforeData`.
- Per-group header relabeling uses `groupHeader.beforePrint`.
- Event scripts look up components by `name`, not internal `id`.
- Structural event scripts are idempotent or otherwise safe to run once per render.
- Dynamic table scripts handle missing metadata or missing placeholder cells with `ctx.log.warning`.
- Dynamic table scripts update row/column counts and heights.

## Final Response

- If returning JSON, wrap it in a `json` fenced code block.
- Mention assumptions briefly before the JSON if any were needed.
- If the template includes `chart` components or industrial barcode formats beyond `CODE128`/`QR_CODE`, note outside the JSON block that the host app should register `@report-designer/chart/register` or `@report-designer/barcode/register`.
- Do not include comments inside the JSON.
- If the JSON is too large, ask whether the user wants a compact full JSON or a smaller focused template fragment.
