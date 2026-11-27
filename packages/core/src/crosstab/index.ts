import type {
  BorderConfig,
  CrossTabComponent,
  FontConfig,
  RenderCrossTab,
  RenderStyle,
  RenderTableCell,
} from '../index';
import { formatValue } from '../text-format';

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function aggregateValues(
  values: unknown[],
  mode: 'sum' | 'avg' | 'count' | 'min' | 'max',
): number | null {
  if (mode === 'count') {
    return values.filter(v => v !== null && v !== undefined && v !== '').length;
  }
  const nums = values.map(toFiniteNumber).filter((n): n is number => n !== null);
  if (nums.length === 0) return null;
  if (mode === 'sum') return nums.reduce((acc, n) => acc + n, 0);
  if (mode === 'avg') return nums.reduce((acc, n) => acc + n, 0) / nums.length;
  if (mode === 'min') return Math.min(...nums);
  if (mode === 'max') return Math.max(...nums);
  return null;
}

function sortKeys(keys: string[], direction: 'none' | 'asc' | 'desc' | undefined): string[] {
  if (!direction || direction === 'none') return keys;
  const mult = direction === 'desc' ? -1 : 1;
  return [...keys].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }) * mult);
}

function readRowValue(row: Record<string, unknown>, field: string): unknown {
  if (!field) return undefined;
  const clean = field.replace(/^\{|\}$/g, '').trim();
  if (Object.prototype.hasOwnProperty.call(row, clean)) {
    return row[clean];
  }
  const parts = clean.split('.');
  let current: unknown = row;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else if (parts.length > 1 && part === parts[0]) {
      // Allow "DataSource.Field" format when row is already the record
      continue;
    } else {
      return undefined;
    }
  }
  return current;
}

export function buildCrossTabRenderBox(
  component: CrossTabComponent,
  rows: Record<string, unknown>[],
  x: number,
  y: number,
): RenderCrossTab {
  const rowFields = component.rowFields?.length ? component.rowFields : [];
  const colFields = component.columnFields?.length ? component.columnFields : [];
  const summaries = component.summaries?.length
    ? component.summaries
    : [{ field: '', label: '计数', aggregation: 'count' as const }];

  const primaryRowField = rowFields[0];
  const primaryColField = colFields[0];
  const primarySummary = summaries[0];

  const rowKeySet = new Set<string>();
  const colKeySet = new Set<string>();
  const buckets = new Map<string, unknown[]>();
  const rowTotalsBucket = new Map<string, unknown[]>();
  const colTotalsBucket = new Map<string, unknown[]>();
  const grandBucket: unknown[] = [];

  for (const row of rows) {
    const rKey = primaryRowField ? String(readRowValue(row, primaryRowField.field) ?? '') : '全部';
    const cKey = primaryColField ? String(readRowValue(row, primaryColField.field) ?? '') : (primarySummary.label || primarySummary.field || '合计');
    const val = primarySummary.field ? readRowValue(row, primarySummary.field) : 1;

    rowKeySet.add(rKey);
    colKeySet.add(cKey);

    const cellKey = `${rKey}\u0000${cKey}`;
    const list = buckets.get(cellKey) ?? [];
    list.push(val);
    buckets.set(cellKey, list);

    const rList = rowTotalsBucket.get(rKey) ?? [];
    rList.push(val);
    rowTotalsBucket.set(rKey, rList);

    const cList = colTotalsBucket.get(cKey) ?? [];
    cList.push(val);
    colTotalsBucket.set(cKey, cList);

    grandBucket.push(val);
  }

  const rowKeys = sortKeys(Array.from(rowKeySet), primaryRowField?.sort ?? 'asc');
  const colKeys = sortKeys(Array.from(colKeySet), primaryColField?.sort ?? 'asc');

  const showRowTotals = component.showRowTotals !== false;
  const showColumnTotals = component.showColumnTotals !== false;
  const showGrandTotal = component.showGrandTotal !== false && showRowTotals && showColumnTotals;

  const baseBorder: BorderConfig = component.border ?? {
    style: 'solid',
    width: 0.2,
    color: '#94a3b8',
    sides: { top: true, right: true, bottom: true, left: true },
  };
  const baseFont: FontConfig = {
    family: 'Microsoft YaHei',
    size: 9,
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    color: '#111827',
    ...(component.font ?? {}),
  };
  const headerBg = component.headerBackgroundColor ?? '#eff6ff';
  const totalBg = component.totalBackgroundColor ?? '#f8fafc';
  const rowHeight = Math.max(6, component.rowHeight ?? 7.5);
  const padding = component.padding ?? { top: 1, right: 1.5, bottom: 1, left: 1.5 };

  const formatMetric = (val: number | null): string => {
    if (val === null) return '';
    if (primarySummary.format) {
      return formatValue(val, primarySummary.format);
    }
    return Number.isInteger(val) ? String(val) : String(Math.round(val * 100) / 100);
  };

  const makeCellStyle = (opts: { bg?: string; bold?: boolean; align?: 'left' | 'center' | 'right'; rowIdx: number; colIdx: number }): RenderStyle => ({
    font: { ...baseFont, bold: opts.bold ?? baseFont.bold },
    backgroundColor: opts.bg,
    textAlign: opts.align ?? 'left',
    verticalAlign: 'middle',
    padding,
    border: {
      ...baseBorder,
      sides: {
        top: opts.rowIdx === 0 ? baseBorder.sides.top : false,
        left: opts.colIdx === 0 ? baseBorder.sides.left : false,
        right: baseBorder.sides.right,
        bottom: baseBorder.sides.bottom,
      },
    },
  });

  const totalColCount = 1 + Math.max(1, colKeys.length) + (showRowTotals ? 1 : 0);
  const firstColW = Math.max(22, Math.min(component.width * 0.26, 48));
  const remainCols = Math.max(1, totalColCount - 1);
  const otherColW = Math.max(12, Math.round(((component.width - firstColW) / remainCols) * 10) / 10);
  const columnWidths: number[] = [firstColW];
  for (let i = 1; i < totalColCount; i += 1) {
    columnWidths.push(otherColW);
  }
  const sumW = columnWidths.reduce((s, w) => s + w, 0);
  if (columnWidths.length > 0) {
    columnWidths[columnWidths.length - 1] = Math.max(10, Math.round((columnWidths[columnWidths.length - 1] + (component.width - sumW)) * 10) / 10);
  }

  const effectiveColKeys = colKeys.length > 0 ? colKeys : [primarySummary.label || '数值'];
  const effectiveRowKeys = rowKeys.length > 0 ? rowKeys : ['(无数据)'];

  const renderRows: RenderTableCell[][] = [];

  // Header Row
  const headerRow: RenderTableCell[] = [];
  headerRow.push({
    row: 0,
    column: 0,
    content: component.cornerText ?? `${primaryRowField?.label || primaryRowField?.field || '行'} \\ ${primaryColField?.label || primaryColField?.field || '列'}`,
    rowSpan: 1,
    colSpan: 1,
    height: rowHeight,
    style: makeCellStyle({ bg: headerBg, bold: true, align: 'center', rowIdx: 0, colIdx: 0 }),
  });
  effectiveColKeys.forEach((colKey, idx) => {
    headerRow.push({
      row: 0,
      column: idx + 1,
      content: colKey,
      rowSpan: 1,
      colSpan: 1,
      height: rowHeight,
      style: makeCellStyle({ bg: headerBg, bold: true, align: 'center', rowIdx: 0, colIdx: idx + 1 }),
    });
  });
  if (showRowTotals) {
    headerRow.push({
      row: 0,
      column: effectiveColKeys.length + 1,
      content: component.rowTotalLabel ?? '小计',
      rowSpan: 1,
      colSpan: 1,
      height: rowHeight,
      style: makeCellStyle({ bg: totalBg, bold: true, align: 'center', rowIdx: 0, colIdx: effectiveColKeys.length + 1 }),
    });
  }
  renderRows.push(headerRow);

  // Body Rows
  effectiveRowKeys.forEach((rKey, rIdx) => {
    const outRowIdx = rIdx + 1;
    const cells: RenderTableCell[] = [];
    cells.push({
      row: outRowIdx,
      column: 0,
      content: rKey,
      rowSpan: 1,
      colSpan: 1,
      height: rowHeight,
      style: makeCellStyle({ bg: headerBg, bold: true, align: 'left', rowIdx: outRowIdx, colIdx: 0 }),
    });
    effectiveColKeys.forEach((cKey, cIdx) => {
      const vals = buckets.get(`${rKey}\u0000${cKey}`) ?? [];
      const agg = rows.length > 0 ? aggregateValues(vals, primarySummary.aggregation) : null;
      cells.push({
        row: outRowIdx,
        column: cIdx + 1,
        content: formatMetric(agg),
        rowSpan: 1,
        colSpan: 1,
        height: rowHeight,
        style: makeCellStyle({ align: 'right', rowIdx: outRowIdx, colIdx: cIdx + 1 }),
      });
    });
    if (showRowTotals) {
      const rVals = rowTotalsBucket.get(rKey) ?? [];
      const agg = rows.length > 0 ? aggregateValues(rVals, primarySummary.aggregation) : null;
      cells.push({
        row: outRowIdx,
        column: effectiveColKeys.length + 1,
        content: formatMetric(agg),
        rowSpan: 1,
        colSpan: 1,
        height: rowHeight,
        style: makeCellStyle({ bg: totalBg, bold: true, align: 'right', rowIdx: outRowIdx, colIdx: effectiveColKeys.length + 1 }),
      });
    }
    renderRows.push(cells);
  });

  // Column Totals Row
  if (showColumnTotals) {
    const outRowIdx = renderRows.length;
    const totalRow: RenderTableCell[] = [];
    totalRow.push({
      row: outRowIdx,
      column: 0,
      content: component.columnTotalLabel ?? '合计',
      rowSpan: 1,
      colSpan: 1,
      height: rowHeight,
      style: makeCellStyle({ bg: totalBg, bold: true, align: 'left', rowIdx: outRowIdx, colIdx: 0 }),
    });
    effectiveColKeys.forEach((cKey, cIdx) => {
      const cVals = colTotalsBucket.get(cKey) ?? [];
      const agg = rows.length > 0 ? aggregateValues(cVals, primarySummary.aggregation) : null;
      totalRow.push({
        row: outRowIdx,
        column: cIdx + 1,
        content: formatMetric(agg),
        rowSpan: 1,
        colSpan: 1,
        height: rowHeight,
        style: makeCellStyle({ bg: totalBg, bold: true, align: 'right', rowIdx: outRowIdx, colIdx: cIdx + 1 }),
      });
    });
    if (showRowTotals) {
      const grandAgg = showGrandTotal && rows.length > 0 ? aggregateValues(grandBucket, primarySummary.aggregation) : null;
      totalRow.push({
        row: outRowIdx,
        column: effectiveColKeys.length + 1,
        content: formatMetric(grandAgg),
        rowSpan: 1,
        colSpan: 1,
        height: rowHeight,
        style: makeCellStyle({ bg: totalBg, bold: true, align: 'right', rowIdx: outRowIdx, colIdx: effectiveColKeys.length + 1 }),
      });
    }
    renderRows.push(totalRow);
  }

  const computedHeight = Math.max(component.height, renderRows.length * rowHeight);
  return {
    id: component.id,
    type: 'crosstab',
    x,
    y,
    width: component.width,
    height: computedHeight,
    columnWidths,
    rows: renderRows,
    rowHeaderCount: 1,
    colHeaderCount: 1,
    showBorder: baseBorder.style !== 'none' && baseBorder.width > 0,
    style: {
      backgroundColor: component.backgroundColor,
      border: baseBorder,
      font: baseFont,
    },
    rotation: component.rotation,
    opacity: component.opacity,
  };
}
