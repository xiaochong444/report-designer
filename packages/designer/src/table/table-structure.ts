import {
  equalizeTableColumns as coreEqualizeTableColumns,
  insertTableColumn as coreInsertTableColumn,
  insertTableRow as coreInsertTableRow,
  mergeTableCellRange as coreMergeTableCellRange,
  normalizeTable as coreNormalizeTable,
  resolveTableRowCellWidths as coreResolveTableRowCellWidths,
  resolveTableRowHeights as coreResolveTableRowHeights,
  setTableCellText as coreSetTableCellText,
  setTableCellWidth as coreSetTableCellWidth,
  setTableColumnWidth as coreSetTableColumnWidth,
} from '@report-designer/core';
import type { BorderConfig, Padding, TableCell, TableComponent, TableRow, TableRowHeightCell, TableStyle } from '@report-designer/core';

const MIN_TABLE_ROWS = 1;
const MIN_TABLE_COLUMNS = 1;
const DEFAULT_ROW_HEIGHT = 8;

function roundMm(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizePositive(value: number | undefined, fallback: number): number {
  const next = Number.isFinite(value) ? Math.round(value as number) : fallback;
  return Math.max(1, next);
}

function normalizePositiveMm(value: number | undefined, fallback: number): number {
  const next = Number.isFinite(value) ? roundMm(value as number) : fallback;
  return Math.max(0.1, next);
}

function clone<T>(value: T): T {
  if (value === undefined || value === null || typeof value !== 'object') return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function styleFromTable(table: TableComponent): TableStyle {
  return cleanStyle({
    backgroundColor: table.backgroundColor,
    font: table.font,
    border: table.border,
    padding: table.padding,
    textAlign: table.textAlign,
    verticalAlign: table.verticalAlign,
    format: table.format,
    wrap: table.wrap,
  });
}

function styleFromRow(row: TableRow): TableStyle {
  return cleanStyle({
    ...row.style,
    backgroundColor: row.backgroundColor ?? row.style?.backgroundColor,
    font: row.font ?? row.style?.font,
    border: row.border ?? row.style?.border,
    padding: row.padding ?? row.style?.padding,
    textAlign: row.textAlign ?? row.style?.textAlign,
    verticalAlign: row.verticalAlign ?? row.style?.verticalAlign,
    format: row.format ?? row.style?.format,
    wrap: row.wrap ?? row.style?.wrap,
  });
}

function styleFromCell(cell: TableCell): TableStyle {
  return cleanStyle({
    ...cell.style,
    backgroundColor: cell.backgroundColor ?? cell.style?.backgroundColor,
    font: cell.font ?? cell.style?.font,
    border: cell.border ?? cell.style?.border,
    padding: cell.padding ?? cell.style?.padding,
    textAlign: cell.textAlign ?? cell.style?.textAlign,
    verticalAlign: cell.verticalAlign ?? cell.style?.verticalAlign,
    format: cell.format ?? cell.style?.format,
    wrap: cell.wrap ?? cell.style?.wrap,
  });
}

function cleanStyle(style: TableStyle): TableStyle {
  const next: TableStyle = {};
  for (const key of Object.keys(style) as Array<keyof TableStyle>) {
    const value = style[key];
    if (value !== undefined) {
      next[key] = clone(value) as never;
    }
  }
  return next;
}

function applyStyleToCell(cell: TableCell, style: TableCellStyleClipboard): TableCell {
  return {
    ...cell,
    backgroundColor: clone(style.backgroundColor),
    font: clone(style.font),
    border: clone(style.border),
    padding: clone(style.padding),
    textAlign: clone(style.textAlign),
    verticalAlign: clone(style.verticalAlign),
    format: clone(style.format),
    wrap: clone(style.wrap),
  };
}

function omitCellStyle(cell: TableCell): TableCell {
  const next = { ...cell };
  delete next.backgroundColor;
  delete next.font;
  delete next.border;
  delete next.padding;
  delete next.textAlign;
  delete next.verticalAlign;
  delete next.format;
  delete next.wrap;
  delete next.style;
  return next;
}

export interface TableStructureUpdate {
  rowCount?: number;
  columnCount?: number;
  rowHeight?: number;
  canBreak?: boolean;
  showBorder?: boolean;
  wrap?: boolean;
  dataSource?: string;
  rows?: TableRow[];
}

export type TableRowUpdate = Partial<Omit<TableRow, 'id' | 'cells'>>;

export type TableCellStyleClipboard = Pick<TableCell,
  'backgroundColor' | 'font' | 'border' | 'padding' | 'textAlign' | 'verticalAlign' | 'format' | 'wrap'
>;

export interface ResolvedTableCellLayout {
  rowIndex: number;
  columnIndex: number;
  cell: TableCell;
  x: number;
  y: number;
  width: number;
  height: number;
  style: TableStyle;
  border: BorderConfig | undefined;
}

export const normalizeTable = coreNormalizeTable;
export const insertTableColumn = coreInsertTableColumn;
export const insertTableRow = coreInsertTableRow;
export const mergeTableCellRange = coreMergeTableCellRange;
export const setTableCellText = coreSetTableCellText;
export const setTableCellWidth = coreSetTableCellWidth;
export const setTableColumnWidth = coreSetTableColumnWidth;
export const equalizeTableColumns = coreEqualizeTableColumns;
export const resolveTableRowCellWidths = coreResolveTableRowCellWidths;

export function getTableColumnCount(table: TableComponent): number {
  return normalizeTable(table).rows?.[0]?.cells.length ?? MIN_TABLE_COLUMNS;
}

export function getTableRowCount(table: TableComponent): number {
  return normalizeTable(table).rows?.length ?? MIN_TABLE_ROWS;
}

export function setTableStructure(table: TableComponent, structure: TableStructureUpdate): TableComponent {
  const normalized = normalizeTable(table);
  const rowCount = normalizePositive(structure.rowCount, normalized.rows?.length ?? MIN_TABLE_ROWS);
  const columnCount = normalizePositive(structure.columnCount, normalized.rows?.[0]?.cells.length ?? MIN_TABLE_COLUMNS);
  return normalizeTable({
    ...normalized,
    ...('canBreak' in structure ? { canBreak: structure.canBreak } : {}),
    ...('showBorder' in structure ? { showBorder: structure.showBorder } : {}),
    ...('wrap' in structure ? { wrap: structure.wrap } : {}),
    rowCount,
    columnCount,
    ...(structure.rows !== undefined ? { rows: structure.rows } : {}),
  });
}

export function getTableCell(table: TableComponent, row: number, column: number): TableCell | undefined {
  return normalizeTable(table).rows?.[row]?.cells[column];
}

function updateTableCell(table: TableComponent, row: number, column: number, updater: (cell: TableCell) => TableCell): TableComponent {
  const normalized = normalizeTable(table);
  const rows = normalized.rows!.map((nextRow, rowIndex) => rowIndex !== row
    ? nextRow
    : {
        ...nextRow,
        cells: nextRow.cells.map((cell, columnIndex) => columnIndex === column ? updater(cell) : cell),
      });
  return normalizeTable({ ...normalized, rows });
}

export function deleteTableColumn(table: TableComponent, columnIndex?: number): TableComponent {
  const normalized = normalizeTable(table);
  const columnCount = normalized.rows![0]?.cells.length ?? MIN_TABLE_COLUMNS;
  if (columnCount <= MIN_TABLE_COLUMNS) return normalized;
  const index = Math.min(Math.max(columnIndex ?? columnCount - 1, 0), columnCount - 1);
  const nextColCount = columnCount - 1;
  const rows = normalized.rows!.map(row => {
    const adjusted = row.cells.map((cell, cellIndex) => {
      const span = cell.colSpan ?? 1;
      if (span > 1 && cellIndex < index && cellIndex + span > index) {
        return { ...cell, colSpan: Math.max(1, span - 1) };
      }
      return cell;
    });
    const filtered = adjusted.filter((_, cellIndex) => cellIndex !== index);
    return {
      ...row,
      cells: filtered.map((cell, ci) => (
        (cell.colSpan ?? 1) > nextColCount - ci
          ? { ...cell, colSpan: Math.max(1, nextColCount - ci) }
          : cell
      )),
    };
  });
  return normalizeTable({ ...normalized, rows, columnCount: nextColCount });
}

export function deleteTableRow(table: TableComponent, rowIndex?: number): TableComponent {
  const normalized = normalizeTable(table);
  if (normalized.rows!.length <= MIN_TABLE_ROWS) return normalized;
  const index = Math.min(Math.max(rowIndex ?? normalized.rows!.length - 1, 0), normalized.rows!.length - 1);
  const nextRowCount = normalized.rows!.length - 1;
  const adjusted = normalized.rows!.map((row, rIdx) => {
    if (rIdx >= index) return row;
    return {
      ...row,
      cells: row.cells.map(cell => {
        const span = cell.rowSpan ?? 1;
        if (span > 1 && rIdx + span > index) {
          return { ...cell, rowSpan: Math.max(1, span - 1) };
        }
        return cell;
      }),
    };
  });
  const rows = adjusted
    .filter((_, nextIndex) => nextIndex !== index)
    .map((row, rIdx) => ({
      ...row,
      cells: row.cells.map(cell => (
        (cell.rowSpan ?? 1) > nextRowCount - rIdx
          ? { ...cell, rowSpan: Math.max(1, nextRowCount - rIdx) }
          : cell
      )),
    }));
  const rowsHeight = roundMm(rows.reduce((sum, r) => sum + (r.height ?? DEFAULT_ROW_HEIGHT), 0));
  return normalizeTable({ ...normalized, rows, rowCount: rows.length, height: rowsHeight });
}

export function updateTableRow(table: TableComponent, row: number, updates: TableRowUpdate): TableComponent {
  const normalized = normalizeTable(table);
  const rows = normalized.rows!.map((nextRow, rowIndex) => {
    if (rowIndex !== row) return nextRow;
    return {
      ...nextRow,
      ...updates,
      height: updates.height === undefined
        ? nextRow.height
        : normalizePositiveMm(updates.height, nextRow.height ?? DEFAULT_ROW_HEIGHT),
    };
  });
  const rowsHeight = roundMm(rows.reduce((sum, r) => sum + (r.height ?? DEFAULT_ROW_HEIGHT), 0));
  return normalizeTable({
    ...normalized,
    rows,
    ...(updates.height !== undefined ? { height: rowsHeight } : {}),
  });
}

export function mergeTableCellRight(table: TableComponent, row: number, column: number): TableComponent {
  const normalized = normalizeTable(table);
  const columnCount = normalized.rows![row]?.cells.length ?? 0;
  if (row < 0 || row >= normalized.rows!.length || column < 0 || column >= columnCount - 1) return normalized;
  return updateTableCell(normalized, row, column, cell => ({ ...cell, rowSpan: 1, colSpan: Math.min((cell.colSpan ?? 1) + 1, columnCount - column) }));
}

export function splitTableCell(table: TableComponent, row: number, column: number): TableComponent {
  return updateTableCell(table, row, column, cell => ({ ...cell, rowSpan: 1, colSpan: 1 }));
}

export function clearTableCell(table: TableComponent, row: number, column: number): TableComponent {
  return updateTableCell(table, row, column, cell => {
    const { text: _text, ...next } = cell;
    return next;
  });
}

export function copyTableCellStyle(table: TableComponent, row: number, column: number): TableCellStyleClipboard | null {
  const cell = getTableCell(table, row, column);
  if (!cell) return null;
  return cleanStyle(styleFromCell(cell)) as TableCellStyleClipboard;
}

export function clearTableCellStyle(table: TableComponent, row: number, column: number): TableComponent {
  return updateTableCell(table, row, column, omitCellStyle);
}

export function pasteTableCellStyle(table: TableComponent, row: number, column: number, style: TableCellStyleClipboard | null): TableComponent {
  if (!style) return normalizeTable(table);
  return updateTableCell(table, row, column, cell => applyStyleToCell(cell, style));
}

export function equalizeTableRows(table: TableComponent): TableComponent {
  const normalized = normalizeTable(table);
  const height = roundMm(normalized.height / Math.max(MIN_TABLE_ROWS, normalized.rows!.length));
  return normalizeTable({
    ...normalized,
    rows: normalized.rows!.map(row => ({ ...row, height })),
  });
}

export function resolveTableCellStyle(table: TableComponent, row: TableRow, cell: TableCell): TableStyle {
  return cleanStyle({
    ...styleFromTable(table),
    ...styleFromRow(row),
    ...styleFromCell(cell),
  });
}

export function resolveInheritedBorder(table: TableComponent, row?: TableRow): BorderConfig | undefined {
  const normalized = normalizeTable(table);
  return cleanStyle({
    ...styleFromTable(normalized),
    ...(row ? styleFromRow(row) : {}),
  }).border;
}

function isSameVisibleTableEdge(
  a: BorderConfig | undefined,
  b: BorderConfig | undefined,
  sideOnA: keyof BorderConfig['sides'],
): boolean {
  if (!a || !b || a.style === 'none' || b.style === 'none' || !a.width || !b.width) return false;
  if (!a.sides?.[sideOnA]) return false;
  return a.style === b.style
    && Math.abs(a.width - b.width) < 0.001
    && (a.color ?? '').trim().toLowerCase() === (b.color ?? '').trim().toLowerCase();
}

function resolveRawCellBorderAt(table: TableComponent, rowIndex: number, columnIndex: number): BorderConfig | undefined {
  const rows = table.rows ?? [];
  if (rowIndex < 0 || rowIndex >= rows.length) return undefined;
  const covered = new Set<string>();
  for (let r = 0; r <= rowIndex; r += 1) {
    const row = rows[r];
    if (!row) continue;
    for (let c = 0; c < row.cells.length; c += 1) {
      if (covered.has(`${r}-${c}`)) continue;
      const cell = row.cells[c];
      const rowSpan = Math.max(1, Math.min(cell.rowSpan ?? 1, rows.length - r));
      const colSpan = Math.max(1, Math.min(cell.colSpan ?? 1, row.cells.length - c));
      if (rowIndex >= r && rowIndex < r + rowSpan && columnIndex >= c && columnIndex < c + colSpan) {
        return resolveTableCellStyle(table, row, cell).border;
      }
      for (let rr = r; rr < r + rowSpan; rr += 1) {
        for (let cc = c; cc < c + colSpan; cc += 1) {
          if (rr !== r || cc !== c) covered.add(`${rr}-${cc}`);
        }
      }
    }
  }
  return undefined;
}

export function resolveCollapsedCellBorder(table: TableComponent, row: TableRow, cell: TableCell, rowIndex: number, columnIndex: number): BorderConfig | undefined {
  const style = resolveTableCellStyle(table, row, cell);
  const border = style.border;
  if (!border || border.style === 'none' || !border.width) return undefined;
  const aboveBorder = rowIndex > 0 ? resolveRawCellBorderAt(table, rowIndex - 1, columnIndex) : undefined;
  const leftBorder = columnIndex > 0 ? resolveRawCellBorderAt(table, rowIndex, columnIndex - 1) : undefined;
  const collapseTop = rowIndex > 0 && isSameVisibleTableEdge(aboveBorder, border, 'bottom');
  const collapseLeft = columnIndex > 0 && isSameVisibleTableEdge(leftBorder, border, 'right');
  return {
    ...border,
    sides: {
      top: Boolean(border.sides.top) && !collapseTop,
      left: Boolean(border.sides.left) && !collapseLeft,
      right: Boolean(border.sides.right),
      bottom: Boolean(border.sides.bottom),
    },
  };
}

export function applyBorderToTableAndCells(
  table: TableComponent,
  border: BorderConfig | undefined,
  options: { showBorder?: boolean; clearCellOverrides?: boolean } = {},
): TableComponent {
  const normalized = normalizeTable(table);
  const hasBorder = Boolean(
    border && border.style !== 'none' && border.width > 0
    && (border.sides.top || border.sides.right || border.sides.bottom || border.sides.left),
  );
  const clearOverrides = options.clearCellOverrides !== false;
  const rows = clearOverrides
    ? normalized.rows!.map(row => {
        const nextRow: TableRow = { ...row };
        delete nextRow.border;
        if (nextRow.style) {
          const { border: _rb, ...restStyle } = nextRow.style;
          nextRow.style = Object.keys(restStyle).length > 0 ? restStyle : undefined;
        }
        nextRow.cells = row.cells.map(cell => {
          const nextCell: TableCell = { ...cell };
          delete nextCell.border;
          if (nextCell.style) {
            const { border: _cb, ...restStyle } = nextCell.style;
            nextCell.style = Object.keys(restStyle).length > 0 ? restStyle : undefined;
          }
          return nextCell;
        });
        return nextRow;
      })
    : normalized.rows;
  return normalizeTable({
    ...normalized,
    border: border ? clone(border) : undefined,
    showBorder: options.showBorder ?? hasBorder,
    rows,
  });
}

export function resolveTableAutoRowHeights(table: TableComponent): number[] {
  const normalized = normalizeTable(table);
  const rows = normalized.rows ?? [];
  const covered = new Set<string>();
  const cells: TableRowHeightCell[] = [];

  rows.forEach((row, rowIndex) => {
    const widths = resolveTableRowCellWidths(row, normalized.width);
    row.cells.forEach((cell, columnIndex) => {
      if (covered.has(`${rowIndex}-${columnIndex}`)) return;
      const rowSpan = Math.max(1, Math.min(cell.rowSpan ?? 1, rows.length - rowIndex));
      const colSpan = Math.max(1, Math.min(cell.colSpan ?? 1, row.cells.length - columnIndex));
      for (let coveredRow = rowIndex; coveredRow < rowIndex + rowSpan; coveredRow += 1) {
        for (let coveredColumn = columnIndex; coveredColumn < columnIndex + colSpan; coveredColumn += 1) {
          if (coveredRow === rowIndex && coveredColumn === columnIndex) continue;
          covered.add(`${coveredRow}-${coveredColumn}`);
        }
      }

      const style = resolveTableCellStyle(normalized, row, cell);
      cells.push({
        row: rowIndex,
        content: cell.text ?? '',
        width: widths.slice(columnIndex, columnIndex + colSpan).reduce((sum, width) => sum + width, 0),
        font: style.font,
        padding: style.padding,
        wrap: style.wrap,
      });
    });
  });

  return coreResolveTableRowHeights(cells, rows.map(row => row.height ?? DEFAULT_ROW_HEIGHT));
}

export function layoutTableCells(table: TableComponent): ResolvedTableCellLayout[] {
  const normalized = normalizeTable(table);
  const rowHeights = resolveTableAutoRowHeights(normalized);
  const layouts: ResolvedTableCellLayout[] = [];
  let y = 0;
  normalized.rows!.forEach((row, rowIndex) => {
    const widths = resolveTableRowCellWidths(row, normalized.width);
    let x = 0;
    row.cells.forEach((cell, columnIndex) => {
      const width = widths[columnIndex];
      const style = resolveTableCellStyle(normalized, row, cell);
      layouts.push({
        rowIndex,
        columnIndex,
        cell,
        x: roundMm(x),
        y: roundMm(y),
        width,
        height: rowHeights[rowIndex] ?? row.height ?? DEFAULT_ROW_HEIGHT,
        style,
        border: resolveCollapsedCellBorder(normalized, row, cell, rowIndex, columnIndex),
      });
      x += width;
    });
    y += rowHeights[rowIndex] ?? row.height ?? DEFAULT_ROW_HEIGHT;
  });
  return layouts;
}
