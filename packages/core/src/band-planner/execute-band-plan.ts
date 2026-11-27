import { evalExpression } from '../expression-engine/evaluator';
import type { BuiltinFunction } from '../expression-engine/evaluator';
import type { Band, DataRelation } from '../template-model/types';
import { isRepeatOnEveryPageBandType } from '../template-model/types';
import type { BandPlan, DataSectionPlan, LogicalBandItem, RenderContext } from './band-plan';

type BandLogicalItem = Extract<LogicalBandItem, { kind: 'band' }>;

export interface ExecuteBandPlanOptions {
  expressionVariables?: Record<string, unknown>;
  expressionFunctions?: Record<string, BuiltinFunction>;
  relations?: DataRelation[];
}

export function executeBandPlan(plan: BandPlan, data: Record<string, Record<string, unknown>[]>, options: ExecuteBandPlanOptions = {}): LogicalBandItem[] {
  const items: LogicalBandItem[] = [];
  const rootContext = rootDataContext(data, options);

  for (const band of plan.reportBands.reportTitle) {
    items.push(createBandItem(band, rootContext));
  }

  for (const section of plan.dataSections) {
    executeDataSection(section, data, items, options);
  }

  for (const band of plan.reportBands.reportSummary) {
    items.push(createBandItem(band, rootContext));
  }

  return items;
}

function filterDetailRows(
  rawRows: Record<string, unknown>[],
  section: DataSectionPlan,
  parentContext: { row?: Record<string, unknown>; dataSourceId?: string } | undefined,
  options: ExecuteBandPlanOptions,
): Record<string, unknown>[] {
  if (!parentContext?.row) return rawRows;
  const relationId = section.dataBand.dataBand?.relationId;
  const relation = relationId
    ? options.relations?.find(item => item.id === relationId)
    : options.relations?.find(item => (
        item.parentDataSourceId === parentContext.dataSourceId
        && item.childDataSourceId === section.dataBand.dataBand?.dataSourceId
      ));
  if (!relation) return rawRows;
  const parentKey = parentContext.row[relation.parentField];
  return rawRows.filter(childRow => childRow[relation.childField] === parentKey);
}

function appendChildBands(
  section: DataSectionPlan,
  parentBandId: string,
  contextOverrides: Partial<RenderContext>,
  items: LogicalBandItem[],
): void {
  const children = section.childBandsByParentId?.[parentBandId];
  if (!children?.length) return;
  for (const childBand of children) {
    items.push(createBandItem(childBand, contextOverrides));
  }
}

function executeDataSection(
  section: DataSectionPlan,
  data: Record<string, Record<string, unknown>[]>,
  items: LogicalBandItem[],
  options: ExecuteBandPlanOptions,
  parentContext?: { row?: Record<string, unknown>; dataSourceId?: string },
): void {
  const dataSourceId = section.dataBand.dataBand?.dataSourceId;
  const sourceRows = filterDetailRows(dataSourceId ? data[dataSourceId] ?? [] : [], section, parentContext, options);
  const rows = prepareRows(sourceRows, section, dataSourceId, options);
  const scopedRowsByBand = dataSourceId && parentContext?.row ? { [dataSourceId]: rows } : undefined;

  if (rows.length === 0) {
    for (const emptyBand of section.emptyDataBands ?? []) {
      items.push(createBandItem(emptyBand, {
        ...runtimeContext(options),
        dataSourceId,
        parentRow: parentContext?.row,
        parentDataSourceId: parentContext?.dataSourceId,
      }));
    }
    return;
  }

  section.headers.forEach((band) => {
    const ctx = { ...runtimeContext(options), dataSourceId, parentRow: parentContext?.row, parentDataSourceId: parentContext?.dataSourceId, rowsByBand: scopedRowsByBand };
    items.push(createBandItem(band, ctx));
    appendChildBands(section, band.id, ctx, items);
  });
  section.columnHeaders.forEach((band) => {
    const ctx = { ...runtimeContext(options), dataSourceId, parentRow: parentContext?.row, parentDataSourceId: parentContext?.dataSourceId, rowsByBand: scopedRowsByBand };
    items.push(createBandItem(band, ctx));
    appendChildBands(section, band.id, ctx, items);
  });
  const repeatOnPageBreakBefore = repeatableSectionBands(section);

  if (section.groupPairs.length > 0) {
    executeGroupedRows(section, rows, dataSourceId, items, repeatOnPageBreakBefore, options, data, parentContext);
  } else {
    rows.forEach((row, rowIndex) => {
      const rowCtx: Partial<RenderContext> = {
        ...runtimeContext(options),
        row,
        rowIndex,
        line: rowIndex + 1,
        lineThrough: rowIndex + 1,
        groupLine: rowIndex + 1,
        dataSourceId,
        parentRow: parentContext?.row,
        parentDataSourceId: parentContext?.dataSourceId,
        rowsByBand: scopedRowsByBand,
      };
      items.push(createSectionBandItem(section.dataBand, rowCtx, repeatOnPageBreakBefore));
      appendChildBands(section, section.dataBand.id, rowCtx, items);
      for (const detailSection of section.detailSections ?? []) {
        executeDataSection(detailSection, data, items, options, { row, dataSourceId });
      }
    });
  }

  section.columnFooters.forEach((band) => {
    const ctx = { ...runtimeContext(options), dataSourceId, parentRow: parentContext?.row, parentDataSourceId: parentContext?.dataSourceId, rowsByBand: scopedRowsByBand };
    items.push(createBandItem(band, ctx));
    appendChildBands(section, band.id, ctx, items);
  });
  section.footers.forEach((band) => {
    const ctx = { ...runtimeContext(options), dataSourceId, parentRow: parentContext?.row, parentDataSourceId: parentContext?.dataSourceId, rowsByBand: scopedRowsByBand };
    items.push(createBandItem(band, ctx));
    appendChildBands(section, band.id, ctx, items);
  });
}

function executeGroupedRows(
  section: DataSectionPlan,
  rows: Record<string, unknown>[],
  dataSourceId: string | undefined,
  items: LogicalBandItem[],
  repeatOnPageBreakBefore: Band[],
  options: ExecuteBandPlanOptions,
  data: Record<string, Record<string, unknown>[]>,
  parentContext?: { row?: Record<string, unknown>; dataSourceId?: string },
): void {
  const groupedRows = sortRowsForGroups(section, rows, dataSourceId, options);
  const counter = { lineThrough: 0 };
  executeGroupDepth(section, groupedRows, dataSourceId, items, 0, {}, repeatOnPageBreakBefore, options, data, parentContext, counter);
}

function executeGroupDepth(
  section: DataSectionPlan,
  rows: Array<{ row: Record<string, unknown>; rowIndex: number }>,
  dataSourceId: string | undefined,
  items: LogicalBandItem[],
  depth: number,
  parentGroupValues: Record<string, unknown>,
  repeatOnPageBreakBefore: Band[],
  options: ExecuteBandPlanOptions,
  data: Record<string, Record<string, unknown>[]>,
  parentContext: { row?: Record<string, unknown>; dataSourceId?: string } | undefined,
  counter: { lineThrough: number },
): void {
  const pair = section.groupPairs[depth];
  if (!pair) {
    rows.forEach(({ row, rowIndex }, idxInGroup) => {
      counter.lineThrough += 1;
      const rowCtx: Partial<RenderContext> = {
        ...runtimeContext(options),
        row,
        rowIndex,
        line: idxInGroup + 1,
        lineThrough: counter.lineThrough,
        groupLine: idxInGroup + 1,
        dataSourceId,
        parentRow: parentContext?.row,
        parentDataSourceId: parentContext?.dataSourceId,
        groupValues: parentGroupValues,
      };
      items.push(createSectionBandItem(section.dataBand, rowCtx, repeatOnPageBreakBefore));
      appendChildBands(section, section.dataBand.id, rowCtx, items);
      for (const detailSection of section.detailSections ?? []) {
        executeDataSection(detailSection, data, items, options, { row, dataSourceId });
      }
    });
    return;
  }

  let currentKey: unknown = Symbol('no-group');
  let currentGroupRows: Array<{ row: Record<string, unknown>; rowIndex: number }> = [];

  const flush = () => {
    if (currentGroupRows.length === 0) {
      return;
    }

    const groupValues = { ...parentGroupValues, [groupValueKey(pair.header)]: currentKey };
    const rowsByBand = dataSourceId ? { [dataSourceId]: currentGroupRows.map(item => item.row) } : undefined;
    items.push(createBandItem(pair.header, { ...runtimeContext(options), row: currentGroupRows[0].row, rowIndex: currentGroupRows[0].rowIndex, dataSourceId, groupValues, rowsByBand }));
    executeGroupDepth(section, currentGroupRows, dataSourceId, items, depth + 1, groupValues, repeatOnPageBreakBefore, options, data, parentContext, counter);
    if (pair.footer) {
      const last = currentGroupRows[currentGroupRows.length - 1];
      items.push(createBandItem(pair.footer, { ...runtimeContext(options), row: last.row, rowIndex: last.rowIndex, dataSourceId, groupValues, rowsByBand }));
    }
    currentGroupRows = [];
  };

  rows.forEach((item) => {
    const key = evaluateRowExpression(pair.header.group?.conditionExpression, item.row, dataSourceId, item.rowIndex, options);
    if (currentGroupRows.length > 0 && key !== currentKey) {
      flush();
    }
    currentKey = key;
    currentGroupRows.push(item);
  });

  flush();
}

function sortRowsForGroups(
  section: DataSectionPlan,
  rows: Record<string, unknown>[],
  dataSourceId: string | undefined,
  options: ExecuteBandPlanOptions,
): Array<{ row: Record<string, unknown>; rowIndex: number }> {
  const indexedRows = rows.map((row, rowIndex) => ({ row, rowIndex }));
  const sortGroups = section.groupPairs.filter(pair => pair.header.group?.sortDirection && pair.header.group.sortDirection !== 'none');
  if (sortGroups.length === 0) {
    return indexedRows;
  }

  return [...indexedRows].sort((left, right) => {
    for (const pair of sortGroups) {
      const direction = pair.header.group?.sortDirection === 'desc' ? -1 : 1;
      const leftValue = evaluateRowExpression(pair.header.group?.conditionExpression, left.row, dataSourceId, left.rowIndex, options);
      const rightValue = evaluateRowExpression(pair.header.group?.conditionExpression, right.row, dataSourceId, right.rowIndex, options);
      const compared = compareValues(leftValue, rightValue) * direction;
      if (compared !== 0) {
        return compared;
      }
    }
    return left.rowIndex - right.rowIndex;
  });
}

function groupValueKey(header: Band): string {
  const expression = header.group?.conditionExpression?.trim();
  const match = expression?.match(/^\{\s*(?:(?:[\w-]+)\.)?([\w-]+)\s*\}$/);
  return match?.[1] ?? header.id;
}

function repeatableSectionBands(section: DataSectionPlan): Band[] {
  return [...section.headers, ...section.columnHeaders].filter((band) => getBandBehavior(band).printOnAllPages);
}

function prepareRows(
  rows: Record<string, unknown>[],
  section: DataSectionPlan,
  dataSourceId: string | undefined,
  options: ExecuteBandPlanOptions,
): Record<string, unknown>[] {
  let result = section.dataBand.type === 'hierarchicalData'
    ? flattenHierarchicalRows(rows, section, dataSourceId, options)
    : [...rows];
  const filterExpression = section.dataBand.dataBand?.filterExpression;
  if (filterExpression) {
    result = result.filter((row, rowIndex) => Boolean(evaluateRowExpression(filterExpression, row, dataSourceId, rowIndex, options)));
  }

  const sort = section.dataBand.dataBand?.sort ?? [];
  if (sort.length > 0 && section.dataBand.type !== 'hierarchicalData') {
    result = result
      .map((row, originalIndex) => ({ row, originalIndex }))
      .sort((a, b) => {
        for (const sortRule of sort) {
          const left = evaluateField(sortRule.field, a.row, dataSourceId, a.originalIndex, options);
          const right = evaluateField(sortRule.field, b.row, dataSourceId, b.originalIndex, options);
          const direction = sortRule.direction === 'desc' ? -1 : 1;
          const compared = compareValues(left, right) * direction;
          if (compared !== 0) {
            return compared;
          }
        }
        return a.originalIndex - b.originalIndex;
      })
      .map(item => item.row);
  }

  return result;
}

function flattenHierarchicalRows(
  rows: Record<string, unknown>[],
  section: DataSectionPlan,
  dataSourceId: string | undefined,
  options: ExecuteBandPlanOptions,
): Record<string, unknown>[] {
  const hierarchical = section.dataBand.dataBand?.hierarchical;
  const childrenField = hierarchical?.childrenField?.trim() || 'children';
  const indentChars = Math.max(0, Math.floor(hierarchical?.indentChars ?? 2));
  const result: Record<string, unknown>[] = [];

  const visit = (siblings: Record<string, unknown>[], level: number) => {
    sortRows(siblings, section, dataSourceId, options).forEach((row) => {
      const children = row[childrenField];
      const nextRow = { ...row };
      delete nextRow[childrenField];
      nextRow.HierarchyLevel = level;
      nextRow.HierarchyIndent = ' '.repeat(level * indentChars);
      result.push(nextRow);

      if (Array.isArray(children)) {
        visit(children.filter(isRecord), level + 1);
      }
    });
  };

  visit(rows, 0);
  return result;
}

function sortRows(
  rows: Record<string, unknown>[],
  section: DataSectionPlan,
  dataSourceId: string | undefined,
  options: ExecuteBandPlanOptions,
): Record<string, unknown>[] {
  const sort = section.dataBand.dataBand?.sort ?? [];
  if (sort.length === 0) {
    return [...rows];
  }

  return [...rows].sort((left, right) => {
    for (const sortRule of sort) {
      const leftValue = evaluateField(sortRule.field, left, dataSourceId, 0, options);
      const rightValue = evaluateField(sortRule.field, right, dataSourceId, 0, options);
      const direction = sortRule.direction === 'desc' ? -1 : 1;
      const compared = compareValues(leftValue, rightValue) * direction;
      if (compared !== 0) {
        return compared;
      }
    }
    return 0;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function evaluateRowExpression(
  expression: string | undefined,
  row: Record<string, unknown>,
  dataSourceId: string | undefined,
  rowIndex: number,
  options: ExecuteBandPlanOptions,
): unknown {
  if (!expression) {
    return undefined;
  }

  return evalExpression(
    expression,
    (source, field) => resolveRowField(row, source || dataSourceId, field, options),
    rowIndex,
    { row, ...(options.expressionVariables ?? {}) },
    undefined,
    options.expressionFunctions,
  );
}

function evaluateField(field: string, row: Record<string, unknown>, dataSourceId: string | undefined, rowIndex: number, options: ExecuteBandPlanOptions): unknown {
  if (field.startsWith('{') && field.endsWith('}')) {
    return evaluateRowExpression(field, row, dataSourceId, rowIndex, options);
  }
  if (field.includes('(')) {
    return evaluateRowExpression(field, row, dataSourceId, rowIndex, options);
  }
  return resolveRowField(row, dataSourceId, field, options);
}

function compareValues(left: unknown, right: unknown): number {
  if (left === right) return 0;

  const leftEmpty = isEmptySortValue(left);
  const rightEmpty = isEmptySortValue(right);
  if (leftEmpty || rightEmpty) {
    if (leftEmpty && rightEmpty) return 0;
    return leftEmpty ? 1 : -1;
  }

  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    if (leftNumber === rightNumber) return 0;
    return leftNumber > rightNumber ? 1 : -1;
  }

  const leftTime = toSortableTime(left);
  const rightTime = toSortableTime(right);
  if (leftTime !== undefined && rightTime !== undefined) {
    if (leftTime === rightTime) return 0;
    return leftTime > rightTime ? 1 : -1;
  }

  return String(left ?? '').localeCompare(String(right ?? ''));
}

function isEmptySortValue(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

function toSortableTime(value: unknown): number | undefined {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isNaN(time) ? undefined : time;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}

function resolveRowField(row: Record<string, unknown>, source: string | undefined, field: string, options: ExecuteBandPlanOptions = {}): unknown {
  const scoped = source ? row[source] : undefined;
  if (scoped && typeof scoped === 'object' && !Array.isArray(scoped)) {
    const scopedRow = scoped as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(scopedRow, field)) {
      return scopedRow[field];
    }
  }
  if (Object.prototype.hasOwnProperty.call(row, field)) {
    return row[field];
  }
  const dottedField = `${source}.${field}`;
  if (Object.prototype.hasOwnProperty.call(row, dottedField)) {
    return row[dottedField];
  }
  if (!source && options.expressionVariables && field in options.expressionVariables) {
    return options.expressionVariables[field];
  }
  return undefined;
}

function runtimeContext(options: ExecuteBandPlanOptions): Partial<RenderContext> {
  return {
    expressionVariables: options.expressionVariables,
    expressionFunctions: options.expressionFunctions,
  };
}

function rootDataContext(data: Record<string, Record<string, unknown>[]>, options: ExecuteBandPlanOptions): Partial<RenderContext> {
  const rootRow = data.root?.[0];
  return {
    ...runtimeContext(options),
    ...(rootRow ? { row: rootRow, rowIndex: 0, dataSourceId: 'root' } : {}),
  };
}

function createBandItem(
  band: Band,
  overrides: Partial<RenderContext> = {},
): BandLogicalItem {
  return {
    kind: 'band',
    band,
    context: {
      rowIndex: overrides.rowIndex ?? 0,
      groupValues: overrides.groupValues ?? {},
      ...overrides,
    },
  };
}

function createSectionBandItem(
  band: Band,
  overrides: Partial<RenderContext>,
  repeatOnPageBreakBefore: Band[],
): BandLogicalItem {
  return {
    ...createBandItem(band, overrides),
    repeatOnPageBreakBefore,
  };
}

function getBandBehavior(band: Band): NonNullable<Band['behavior']> {
  return band.behavior ?? {
    enabled: true,
    printOn: 'allPages',
    printIfEmpty: true,
    printOnAllPages: isRepeatOnEveryPageBandType(band.type),
    keepTogether: false,
    canBreak: band.type === 'data',
    printAtBottom: band.type === 'pageFooter',
    autoGrow: true,
    autoShrink: false,
  };
}
