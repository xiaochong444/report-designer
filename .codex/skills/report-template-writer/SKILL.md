---
name: report-template-writer
description: Generate Report Designer template JSON for this repository from user-provided sample JSON, field-name descriptions, and a report/layout request. Use when the user asks Codex to write, draft, convert, design, or repair a Report Designer template, print template, report template, document template, order form, receipt, statement, dashboard report, cross-tab pivot report, KPI dashboard, dynamic-size clothing order, grouped table, event-scripted template, or any `ReportTemplate` JSON for `@report-designer/core`. Require the user to provide the runtime JSON data shape and describe the meaning of its property names before generating a template.
---

# Report Template Writer

## Required Input Gate

Before generating a template, ensure the user has provided both:

- A representative runtime JSON sample.
- A description of the JSON property names, especially business meaning, units, display labels, arrays used as detail rows, and fields that are optional or calculated.

If either is missing, ask for it first. Do not invent business fields. You may infer obvious nested paths from JSON, but ask when labels, meanings, or row-array intent are ambiguous.

## Workflow

1. Read `references/source-and-docs-audit.md` and identify which repository docs/source files apply to the requested template features. Load those files before designing the JSON.
2. Parse the user JSON shape and identify the root object, nested objects, row arrays, summary fields, and dynamic metadata arrays.
3. Map each requested display field to a JSON path using `{field.path}` expression syntax.
4. Choose the report pattern:
   - Simple document: title/header bands, fixed fields, optional footer.
   - Continuous thermal receipt: `page.unlimitedHeight: true` (e.g. `80mm` width, narrow margins `4mm`).
   - Detail list: `header` table plus `data` band bound to an array path, with optional `emptyData` fallback band or `child` follow-up band.
   - Grouped detail: `groupHeader` with `group.conditionExpression`, sorted `data` band, optional `groupFooter` (automatically collapsible in interactive Viewer).
   - Hierarchical list: `hierarchicalData` band with `dataBand.hierarchical.childrenField`.
   - Summary / two-pass report: `reportSummary` or `footer` bands with `SUM`, `COUNT`, `RMBUPPER`, `FORMAT`; enable `twoPass: true` when early bands reference `TOTALPAGES()` or final totals.
   - Pivot & KPI dashboard: `crosstab` (pivot matrix), `sparkline`, `gauge`, and `chart` components (note: `chart` requires optional `@report-designer/chart` plugin in host apps).
   - Master-detail / calculated schema: use template `parameters`, `variables`, `relations`, and `dataSources[].calculatedColumns` when requested.
   - Interactive preview: configure `interaction` (`bookmarkExpression`, `drillDownPageId`, `drillDownParameters`, `sortField`) for Viewer sidebar bookmarks and click callbacks.
   - Advanced dynamic layout: report-level `beforeData` event mutates named components before measurement.
5. Generate a complete `ReportTemplate` JSON object, not a partial snippet, unless the user explicitly asks for a fragment.
6. Validate consistency against both the references and source-derived rules: unique ids, component names for event lookup, valid band order, printable bounds, table row/column counts, chart binding roles, cross-tab dimensions/summaries, text formats, conditional formats, and array data bindings.

## References

Load only the reference files needed for the request:

- `references/source-and-docs-audit.md`: required before every template generation task; maps features to source/docs that must be checked.
- `references/template-model.md`: required for every template generation task.
- `references/component-capabilities.md`: required when using any component beyond plain text, or when uncertain about required component fields.
- `references/data-binding-expressions.md`: required when binding JSON fields, parameters, variables, calculated columns, relations, formulas, totals, conditions, or formats.
- `references/tables-and-bands.md`: required for detail tables, grouped reports, child/emptyData bands, continuous receipts, summaries, or pagination-sensitive layouts.
- `references/events-dynamic-layout.md`: required for event scripts, dynamic columns/rows, dynamic size tables, component mutation, or runtime-created content.
- `references/output-checklist.md`: required before returning final JSON.

## Output Rules

- Output JSON that conforms to `ReportTemplate` version `"2.0"` (works identically across pure JS `@report-designer/designer`/`@report-designer/viewer`, `@report-designer/react`, and `@report-designer/vue`).
- **Persist human-readable Data Source & Field Descriptions whenever the user provides Chinese labels or business meanings**: populate a single `root` entry in `dataSources` with `label`, `description`, `groupDescriptions` (for nested objects/arrays like `supplier`, `items`), and `fields` (`name`, `type`, `label`, `description`). That way, opening the template in the Designer immediately displays Chinese names & descriptions across the Dictionary tree, Canvas DataBand headers, `{` / `/` Autocomplete, `{x}` Field Picker, Expression Editor, and Report Wizard. Use `dataSources: []` only when the user explicitly requests omitting schema metadata or plans to supply `dataDescriptions` exclusively at host mount time.
- Use millimeters for coordinates and sizes. A4 portrait defaults are `width: 210`, `height: 297`, margins around `8-10`; 80mm thermal receipts use `width: 80`, `margins: 4`, `unlimitedHeight: true`.
- Use stable, readable ids and component `name` values. Event scripts must look up components by `name`, not `id`.
- Keep generated event scripts idempotent when they mutate structure.
- If the generated template uses `chart` components or non-Code128/QR industrial barcode formats (`EAN13`, `CODE39`, `ITF14`, `DATAMATRIX`, etc.), briefly remind the user outside the JSON block to register `@report-designer/chart/register` or `@report-designer/barcode/register` in their host app.
- Include comments only outside JSON. JSON itself must be parseable.
