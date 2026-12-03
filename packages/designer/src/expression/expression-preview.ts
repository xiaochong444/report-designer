import {
  AggregateRuntime,
  evalExpression,
  type JsonFieldType,
  type ReportTemplate,
} from '@report-designer/core';
import {
  getExpressionVariableValues,
  resolveExpressionCatalog,
  type ExpressionCatalogExtensions,
} from './expression-catalog';

export type ExpressionPreviewResult =
  | { ok: true; value: unknown; rowCount?: number }
  | { ok: false; message: string };

export interface PreviewExpressionOptions {
  dataSources?: Record<string, Record<string, unknown>[]>;
  rowIndex?: number;
  dataSourceId?: string;
}

export function previewReportExpression(
  expression: string,
  template: ReportTemplate,
  extensions?: ExpressionCatalogExtensions,
  options?: PreviewExpressionOptions,
): ExpressionPreviewResult {
  const trimmed = expression.trim();
  if (!trimmed) {
    return { ok: true, value: '' };
  }

  try {
    const catalog = resolveExpressionCatalog(extensions);
    const liveDataSources = options?.dataSources ?? {};
    const rowsByBand = buildRowsByBand(template, liveDataSources);
    const defaultSourceId = resolveDefaultSourceId(options?.dataSourceId, rowsByBand, template);
    const activeRows = (defaultSourceId ? rowsByBand[defaultSourceId] : undefined) ?? [];
    const safeRowIndex = activeRows.length > 0
      ? Math.max(0, Math.min(options?.rowIndex ?? 0, activeRows.length - 1))
      : 0;

    const sampleRows = buildCurrentSampleRows(template, rowsByBand, safeRowIndex);
    const variables = buildPreviewVariables(template, catalog, sampleRows, safeRowIndex);
    const aggregateRuntime = new AggregateRuntime({
      rowsByBand,
      pageRowsByBand: rowsByBand,
      defaultDataSourceId: defaultSourceId,
    });

    const resolveField = (source: string, field: string): unknown =>
      resolveSampleField(sampleRows, rowsByBand, variables, template, source, field, safeRowIndex);

    // Enrich calculated columns onto current sample rows
    enrichSampleCalculatedColumns(template, sampleRows, resolveField, safeRowIndex, variables, aggregateRuntime, catalog.runtimeFunctions);

    const evaluateSingle = (expr: string): unknown =>
      evalExpression(
        expr,
        resolveField,
        safeRowIndex,
        variables,
        aggregateRuntime,
        catalog.runtimeFunctions,
      );

    // Try direct standalone evaluation first
    try {
      const value = evaluateSingle(expression);
      return { ok: true, value, rowCount: activeRows.length };
    } catch (directError) {
      // If mixed template text (e.g. "打印日期: {Today} / 金额: {items.amount}"), resolve embedded placeholders/functions.
      // Never swallow errors from standalone function calls like UNKNOWN({Orders.Amount}).
      const isFunctionCallExpression = /^[A-Za-z_][A-Za-z0-9_]*\s*\(/.test(trimmed);
      if (!isFunctionCallExpression && expression.includes('{') && !/^\{[^{}]+\}$/.test(trimmed)) {
        let hadReplacement = false;
        const resolved = expression.replace(/\{([^{}]+)\}/g, (match, body) => {
          try {
            const val = evaluateSingle(`{${body.trim()}}`);
            hadReplacement = true;
            return val == null ? '' : String(val);
          } catch {
            return match;
          }
        });
        if (hadReplacement) {
          return { ok: true, value: resolved, rowCount: activeRows.length };
        }
      }
      throw directError;
    }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

function buildRowsByBand(
  template: ReportTemplate,
  liveDataSources: Record<string, Record<string, unknown>[]>,
): Record<string, Record<string, unknown>[]> {
  const rowsByBand: Record<string, Record<string, unknown>[]> = {};

  for (const [key, rows] of Object.entries(liveDataSources)) {
    if (Array.isArray(rows)) {
      rowsByBand[key] = rows.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object');
    }
  }

  for (const source of template.dataSources ?? []) {
    if (rowsByBand[source.id]?.length) continue;
    const rawSamples = (source as { sampleRows?: unknown[] }).sampleRows;
    if (Array.isArray(rawSamples) && rawSamples.length > 0) {
      rowsByBand[source.id] = rawSamples.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object');
      continue;
    }
    const synthetic: Record<string, unknown> = {};
    for (const field of source.schema ?? source.fields ?? []) {
      synthetic[field.name] = defaultFieldValue(field.type);
    }
    rowsByBand[source.id] = [synthetic];
  }

  return rowsByBand;
}

function resolveDefaultSourceId(
  preferred: string | undefined,
  rowsByBand: Record<string, Record<string, unknown>[]>,
  template: ReportTemplate,
): string | undefined {
  if (preferred && rowsByBand[preferred]?.length) return preferred;
  const nonRoot = Object.keys(rowsByBand).find(k => k !== 'root' && rowsByBand[k].length > 0);
  if (nonRoot) return nonRoot;
  if (rowsByBand.root?.length) return 'root';
  return template.dataSources?.[0]?.id;
}

function buildCurrentSampleRows(
  template: ReportTemplate,
  rowsByBand: Record<string, Record<string, unknown>[]>,
  rowIndex: number,
): Record<string, Record<string, unknown>> {
  const current: Record<string, Record<string, unknown>> = {};
  for (const [key, rows] of Object.entries(rowsByBand)) {
    if (rows.length > 0) {
      current[key] = { ...rows[Math.min(rowIndex, rows.length - 1)] };
    }
  }
  for (const source of template.dataSources ?? []) {
    if (!current[source.id]) {
      const synthetic: Record<string, unknown> = {};
      for (const field of source.schema ?? source.fields ?? []) {
        synthetic[field.name] = defaultFieldValue(field.type);
      }
      current[source.id] = synthetic;
    }
  }
  return current;
}

function buildPreviewVariables(
  template: ReportTemplate,
  catalog: ReturnType<typeof resolveExpressionCatalog>,
  sampleRows: Record<string, Record<string, unknown>>,
  rowIndex: number,
): Record<string, unknown> {
  const vars: Record<string, unknown> = {
    ...getExpressionVariableValues(catalog, {
      templateName: template.name,
      rowIndex,
      date: new Date(),
    }),
  };

  const params: Record<string, unknown> = {};
  for (const p of template.parameters ?? []) {
    params[p.name] = p.defaultValue ?? defaultFieldValue(p.type);
    vars[p.name] = params[p.name];
  }
  vars.parameters = params;

  for (const v of template.variables ?? []) {
    if (v.value !== undefined && v.value !== '') {
      vars[v.name] = v.value;
    } else if (v.expression) {
      try {
        vars[v.name] = evalExpression(
          v.expression,
          (src, field) => (src ? sampleRows[src]?.[field] : vars[field]),
          rowIndex,
          vars,
          undefined,
          catalog.runtimeFunctions,
        );
      } catch {
        vars[v.name] = v.expression;
      }
    } else {
      vars[v.name] = defaultFieldValue(v.type);
    }
  }
  return vars;
}

function enrichSampleCalculatedColumns(
  template: ReportTemplate,
  sampleRows: Record<string, Record<string, unknown>>,
  resolveField: (source: string, field: string) => unknown,
  rowIndex: number,
  variables: Record<string, unknown>,
  aggregateRuntime: AggregateRuntime,
  runtimeFunctions: Record<string, any>,
): void {
  for (const ds of template.dataSources ?? []) {
    for (const col of ds.calculatedColumns ?? []) {
      if (!col.name || !col.expression?.trim()) continue;
      const targetKey = col.dataSourceId && sampleRows[col.dataSourceId]
        ? col.dataSourceId
        : (col.name.includes('.') && sampleRows[col.name.slice(0, col.name.lastIndexOf('.'))]
          ? col.name.slice(0, col.name.lastIndexOf('.'))
          : ds.id);
      const row = sampleRows[targetKey];
      if (!row) continue;
      try {
        const val = evalExpression(col.expression, resolveField, rowIndex, variables, aggregateRuntime, runtimeFunctions);
        row[col.name] = val;
        const leaf = col.name.split('.').pop();
        if (leaf) row[leaf] = val;
      } catch {
        // Ignore broken calculated column during preview
      }
    }
  }
}

function getNestedValue(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  if (path in (obj as Record<string, unknown>)) return (obj as Record<string, unknown>)[path];
  return path.split('.').reduce<unknown>((acc, seg) => {
    if (acc && typeof acc === 'object' && !Array.isArray(acc)) {
      return (acc as Record<string, unknown>)[seg];
    }
    return undefined;
  }, obj);
}

function resolveSampleField(
  sampleRows: Record<string, Record<string, unknown>>,
  rowsByBand: Record<string, Record<string, unknown>[]>,
  variables: Record<string, unknown>,
  template: ReportTemplate,
  source: string,
  field: string,
  rowIndex: number,
): unknown {
  if (['Parameter', 'Parameters', 'Params'].includes(source)) {
    const params = (variables.parameters ?? {}) as Record<string, unknown>;
    return params[field];
  }

  if (source) {
    const directRow = sampleRows[source];
    if (directRow) {
      const val = getNestedValue(directRow, field);
      if (val !== undefined) return val;
      const fullKey = `${source}.${field}`;
      if (fullKey in directRow) return directRow[fullKey];
    }
    // Check nested path inside root (e.g. source='customer', field='name' -> root['customer.name'] or root.customer.name)
    const rootRow = sampleRows.root;
    if (rootRow) {
      const dotted = `${source}.${field}`;
      if (dotted in rootRow) return rootRow[dotted];
      const nested = getNestedValue(rootRow, dotted);
      if (nested !== undefined) return nested;
    }
    // Check nested array key prefix (e.g. source='items', field='product.name')
    for (const [bandKey, rows] of Object.entries(rowsByBand)) {
      if (bandKey === source && rows.length > 0) {
        const row = rows[Math.min(rowIndex, rows.length - 1)];
        const val = getNestedValue(row, field);
        if (val !== undefined) return val;
      }
    }
    return undefined;
  }

  if (field in variables) {
    return variables[field];
  }

  for (const row of Object.values(sampleRows)) {
    const val = getNestedValue(row, field);
    if (val !== undefined) return val;
  }

  const paramMatch = (template.parameters ?? []).find(p => p.name === field);
  if (paramMatch) return paramMatch.defaultValue;

  return undefined;
}

function defaultFieldValue(type: JsonFieldType | undefined): unknown {
  if (type === 'number') return 0;
  if (type === 'boolean') return false;
  if (type === 'date') return new Date().toISOString().slice(0, 10);
  if (type === 'null') return null;
  return '';
}
