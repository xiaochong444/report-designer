import {
  DEFAULT_REPORT_FONT_FAMILY,
  printableBorderWidthPx,
  sanitizeRichHtml,
  type BorderConfig,
  type ChartComponent,
  type ChartDataPoint,
  type Padding,
  type ReportComponent,
  type TableCell,
  type TableComponent,
} from '@report-designer/core';
import { buildGaugeSvgMarkup, buildSparklineSvgMarkup, renderCodeSymbolSvg } from '@report-designer/viewer';
import type { TableCellSelection } from '../../store/designer-store';
import {
  normalizeTable,
  resolveCollapsedCellBorder,
  resolveTableAutoRowHeights,
  resolveTableCellStyle,
  resolveTableRowCellWidths,
} from '../../table/table-structure';
import { applyStyles, h } from '../../ui/dom';

export const MM_TO_PX = 3.78;
const SVG_NS = 'http://www.w3.org/2000/svg';

export function mmToPx(mm: number): number {
  const numeric = Number(mm);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * MM_TO_PX);
}

export function safeCssNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

export interface ComponentRenderLabels {
  imagePlaceholder: string;
  subreportPlaceholder: string;
  localTemplatePlaceholder: string;
}

export interface TableEditingCallbacks {
  editingCell: TableCellSelection | null;
  editText: string;
  onStartTableCellEdit: (selection: TableCellSelection, text: string) => void;
  onEditTextChange: (text: string) => void;
  onFinishTableCellEdit: (text: string) => void;
  onCancelTableCellEdit?: () => void;
  attachAutocomplete?: (el: HTMLTextAreaElement) => void;
}

function verticalAlignToFlex(value?: string): string {
  if (value === 'top') return 'flex-start';
  if (value === 'bottom') return 'flex-end';
  return 'center';
}

function tableTextAlignToFlex(value?: string): string {
  if (value === 'center') return 'center';
  if (value === 'right') return 'flex-end';
  return 'flex-start';
}

function getFontStyle(font?: any): Record<string, string | number | undefined> {
  if (!font) return { fontFamily: DEFAULT_REPORT_FONT_FAMILY };
  const decorations = [font.underline ? 'underline' : null, font.strikethrough ? 'line-through' : null].filter(Boolean);
  return {
    fontFamily: font.family || DEFAULT_REPORT_FONT_FAMILY,
    fontSize: font.size ? `${font.size * 1.333}px` : undefined,
    fontWeight: font.bold ? '700' : '400',
    fontStyle: font.italic ? 'italic' : undefined,
    textDecoration: decorations.length > 0 ? decorations.join(' ') : undefined,
    color: font.color || undefined,
  };
}

export function getCompBoxStyle(comp: ReportComponent): Record<string, string | number | undefined> {
  const anyComp = comp as any;
  const padding: Padding | undefined = comp.type === 'table' ? undefined : anyComp.padding;
  const base: Record<string, string | number | undefined> = {
    backgroundColor: anyComp.backgroundColor || undefined,
    paddingTop: padding?.top ? `${mmToPx(padding.top)}px` : undefined,
    paddingRight: padding?.right ? `${mmToPx(padding.right)}px` : undefined,
    paddingBottom: padding?.bottom ? `${mmToPx(padding.bottom)}px` : undefined,
    paddingLeft: padding?.left ? `${mmToPx(padding.left)}px` : undefined,
    opacity: comp.opacity !== undefined ? comp.opacity : undefined,
    transform: comp.rotation ? `rotate(${comp.rotation}deg)` : undefined,
    transformOrigin: comp.rotation ? 'center center' : undefined,
  };
  if (comp.type === 'text') {
    return {
      ...base,
      ...getFontStyle(anyComp.font),
      display: 'flex',
      alignItems: verticalAlignToFlex(anyComp.verticalAlign),
      textAlign: anyComp.textAlign || 'left',
      whiteSpace: 'pre-wrap',
      lineHeight: anyComp.lineHeight ? String(anyComp.lineHeight) : '1.2',
      letterSpacing: anyComp.letterSpacing ? `${anyComp.letterSpacing}px` : undefined,
    };
  }
  return base;
}

export function hasVisibleBorder(border?: BorderConfig): boolean {
  if (!border || border.style === 'none' || border.width <= 0) return false;
  return Boolean(border.sides.top || border.sides.right || border.sides.bottom || border.sides.left);
}

export function createComponentBorderOverlay(comp: ReportComponent, zIndex = 150): HTMLDivElement | null {
  if (comp.type === 'table' || comp.type === 'line' || comp.type === 'shape') return null;
  const border: BorderConfig | undefined = (comp as any).border;
  if (!hasVisibleBorder(border) || !border) return null;
  const val = `${border.width}mm ${border.style} ${border.color}`;
  const overlay = h('div', {
    style: {
      position: 'absolute',
      inset: 0,
      pointerEvents: 'none',
      zIndex,
      boxSizing: 'border-box',
      borderTop: border.sides.top ? val : undefined,
      borderRight: border.sides.right ? val : undefined,
      borderBottom: border.sides.bottom ? val : undefined,
      borderLeft: border.sides.left ? val : undefined,
    },
  });
  return overlay;
}

export function renderComponentCanvasContent(
  comp: ReportComponent,
  bandId: string,
  selectedTableCell: TableCellSelection | null,
  labels: ComponentRenderLabels,
  tableEditing?: TableEditingCallbacks,
  resolveLiveText?: (raw: string) => string,
): Node {
  const anyComp = comp as any;
  const displayText = (raw: unknown): string => {
    const str = String(raw ?? '');
    return resolveLiveText ? resolveLiveText(str) : str;
  };
  switch (comp.type) {
    case 'text': {
      const inner = h('div', {
        text: displayText(anyComp.text),
        style: { width: '100%', textAlign: anyComp.textAlign || 'left', whiteSpace: 'pre-wrap' },
      });
      return inner;
    }
    case 'image': {
      const src = displayText(anyComp.src || '');
      const fitMode = anyComp.fitMode === 'stretch' || anyComp.fitMode === 'fill' ? 'fill' : anyComp.fitMode || 'contain';
      if (src && !src.includes('{')) {
        return h('img', {
          attrs: { src, alt: '', draggable: 'false' },
          style: { width: '100%', height: '100%', objectFit: fitMode },
        });
      }
      return h('div', {
        text: labels.imagePlaceholder,
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: '#ccc',
          fontSize: 10,
          border: '1px dashed #ddd',
        },
      });
    }
    case 'barcode': {
      const value = displayText(anyComp.value || '');
      const symbol = renderCodeSymbolSvg({
        type: 'barcode',
        value,
        format: anyComp.format || 'CODE128',
        foregroundColor: anyComp.foregroundColor,
      });
      const wrap = h('div', {
        attrs: { 'data-testid': 'designer-component-barcode-content' },
        style: { width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', backgroundColor: '#fff' },
      });
      wrap.appendChild(h('div', { html: symbol.svg, attrs: { 'aria-hidden': 'true' }, style: { flex: '1', minHeight: 0 } }));
      if (anyComp.showText) {
        wrap.appendChild(
          h('div', {
            text: value,
            style: { fontSize: 9, lineHeight: '11px', textAlign: 'center', color: '#111', fontFamily: 'monospace' },
          }),
        );
      }
      return wrap;
    }
    case 'qrcode': {
      const symbol = renderCodeSymbolSvg({
        type: 'qrcode',
        value: displayText(anyComp.value || ''),
        format: anyComp.format || 'QR_CODE',
        foregroundColor: anyComp.foregroundColor,
      });
      return h('div', {
        attrs: { 'data-testid': 'designer-component-qrcode-content' },
        html: symbol.svg,
        style: { width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#fff' },
      });
    }
    case 'checkbox': {
      const checked = readDesignBoolean(resolveLiveText ? displayText(anyComp.checked) : anyComp.checked);
      return h(
        'div',
        {
          attrs: { 'data-testid': 'designer-component-checkbox-content' },
          style: { display: 'flex', alignItems: 'center', height: '100%', gap: 4, overflow: 'hidden' },
        },
        h('span', {
          text: checked ? '✓' : '',
          style: {
            width: 13,
            height: 13,
            border: '1px solid #333',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 11,
            lineHeight: 1,
            flex: '0 0 auto',
          },
        }),
        anyComp.label
          ? h('span', { text: displayText(anyComp.label), style: { fontSize: 11, color: '#111', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } })
          : null,
      );
    }
    case 'table':
      return renderTablePreview(comp as TableComponent, bandId, selectedTableCell, tableEditing, resolveLiveText);
    case 'chart':
      return renderChartPreview(comp as ChartComponent);
    case 'crosstab':
      return renderCrossTabPreview(anyComp);
    case 'sparkline': {
      const values = Array.isArray(anyComp.values) && anyComp.values.length > 0
        ? anyComp.values.map((v: unknown) => Number(v) || 0)
        : [12, 26, 18, 38, 30, 46];
      const svgMarkup = buildSparklineSvgMarkup(
        {
          sparklineType: anyComp.sparklineType ?? 'line',
          values,
          lineColor: anyComp.lineColor ?? '#1677ff',
          fillColor: anyComp.fillColor,
          highlightMaxColor: anyComp.highlightMaxColor,
          highlightMinColor: anyComp.highlightMinColor,
          lineWidth: anyComp.lineWidth ?? 0.5,
          showPoints: Boolean(anyComp.showPoints),
        },
        comp.width,
        comp.height,
      );
      return h('div', {
        attrs: { 'data-testid': 'designer-component-sparkline-content' },
        html: svgMarkup,
        style: { width: '100%', height: '100%', overflow: 'hidden', background: anyComp.backgroundColor || 'transparent' },
      });
    }
    case 'gauge': {
      const rawGaugeVal = typeof anyComp.value === 'string' && resolveLiveText ? resolveLiveText(anyComp.value) : anyComp.value;
      const numericVal = typeof rawGaugeVal === 'number' ? rawGaugeVal : (Number(rawGaugeVal) || 72);
      const rawGaugeLabel = typeof anyComp.label === 'string' && resolveLiveText ? resolveLiveText(anyComp.label) : anyComp.label;
      const svgMarkup = buildGaugeSvgMarkup(
        {
          gaugeType: anyComp.gaugeType ?? 'semicircle',
          value: numericVal,
          min: anyComp.min ?? 0,
          max: anyComp.max ?? 100,
          target: anyComp.target,
          label: rawGaugeLabel ?? 'KPI',
          unit: anyComp.unit ?? '%',
          accentColor: anyComp.accentColor ?? '#1677ff',
          trackColor: anyComp.trackColor ?? '#e2e8f0',
          warningThreshold: anyComp.warningThreshold,
          dangerThreshold: anyComp.dangerThreshold,
        },
        comp.width,
        comp.height,
      );
      return h('div', {
        attrs: { 'data-testid': 'designer-component-gauge-content' },
        html: svgMarkup,
        style: { width: '100%', height: '100%', overflow: 'hidden', background: anyComp.backgroundColor || 'transparent' },
      });
    }
    case 'richtext': {
      const rawHtml = String(anyComp.html || '');
      const shownHtml = resolveLiveText ? resolveLiveText(rawHtml) : rawHtml;
      return h('div', {
        attrs: { 'data-testid': 'designer-component-richtext-content' },
        html: sanitizeRichHtml(shownHtml),
        style: { width: '100%', height: '100%', overflow: 'hidden' },
      });
    }
    case 'subreport':
      return h('div', {
        text: `${labels.subreportPlaceholder}: ${anyComp.templateUrl || labels.localTemplatePlaceholder}`,
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: '#64748b',
          fontSize: 10,
          border: '1px dashed #cbd5e1',
          backgroundColor: '#f8fafc',
        },
      });
    case 'panel': {
      const wrap = h('div', {
        attrs: { 'data-testid': 'designer-panel-content' },
        style: { position: 'relative', width: '100%', height: '100%', overflow: 'hidden' },
      });
      const children: ReportComponent[] = (anyComp.components ?? []).slice().sort((a: any, b: any) => (a.zOrder ?? 0) - (b.zOrder ?? 0));
      for (const child of children) {
        const childBox = h('div', {
          attrs: {
            'data-component-id': child.id,
            'data-component-type': child.type,
            'data-panel-child': comp.id,
          },
          style: {
            position: 'absolute',
            left: safeCssNumber(mmToPx(child.x)),
            top: safeCssNumber(mmToPx(child.y)),
            width: safeCssNumber(mmToPx(child.width)),
            height: safeCssNumber(mmToPx(child.height)),
            boxSizing: 'border-box',
            overflow: 'hidden',
            padding: 0,
            cursor: 'pointer',
            ...getCompBoxStyle(child),
          },
        });
        childBox.appendChild(renderComponentCanvasContent(child, bandId, selectedTableCell, labels, tableEditing, resolveLiveText));
        const borderOverlay = createComponentBorderOverlay(child, 150);
        if (borderOverlay) childBox.appendChild(borderOverlay);
        wrap.appendChild(childBox);
      }
      return wrap;
    }
    case 'line': {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      svg.style.overflow = 'visible';
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', String((anyComp.startX ?? 0) * MM_TO_PX));
      line.setAttribute('y1', String((anyComp.startY ?? comp.height / 2) * MM_TO_PX));
      line.setAttribute('x2', String((anyComp.endX ?? comp.width) * MM_TO_PX));
      line.setAttribute('y2', String((anyComp.endY ?? comp.height / 2) * MM_TO_PX));
      line.setAttribute('stroke', anyComp.lineColor || '#000');
      line.setAttribute('stroke-width', String((anyComp.lineWidth ?? 0.2) * MM_TO_PX));
      line.setAttribute('stroke-linecap', 'round');
      if (anyComp.lineStyle === 'dashed') line.setAttribute('stroke-dasharray', '6,4');
      else if (anyComp.lineStyle === 'dotted') line.setAttribute('stroke-dasharray', '2,2');
      svg.appendChild(line);
      return svg;
    }
    case 'shape': {
      const bw = (anyComp.borderWidth ?? 0) * MM_TO_PX;
      const bc = anyComp.borderColor || '#000';
      const fc = anyComp.fillColor || 'transparent';
      const dash = anyComp.borderStyle === 'dashed' ? '6,4' : anyComp.borderStyle === 'dotted' ? '2,2' : '';
      const wp = comp.width * MM_TO_PX;
      const hp = comp.height * MM_TO_PX;
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      let shapeEl: SVGElement;
      if (anyComp.shapeType === 'ellipse') {
        shapeEl = document.createElementNS(SVG_NS, 'ellipse');
        shapeEl.setAttribute('cx', String(wp / 2));
        shapeEl.setAttribute('cy', String(hp / 2));
        shapeEl.setAttribute('rx', String(Math.max(0, wp / 2 - bw / 2)));
        shapeEl.setAttribute('ry', String(Math.max(0, hp / 2 - bw / 2)));
      } else if (anyComp.shapeType === 'triangle') {
        shapeEl = document.createElementNS(SVG_NS, 'polygon');
        shapeEl.setAttribute('points', `${wp / 2},${bw} ${wp - bw},${hp - bw} ${bw},${hp - bw}`);
      } else {
        shapeEl = document.createElementNS(SVG_NS, 'rect');
        shapeEl.setAttribute('x', String(bw / 2));
        shapeEl.setAttribute('y', String(bw / 2));
        shapeEl.setAttribute('width', String(Math.max(0, wp - bw)));
        shapeEl.setAttribute('height', String(Math.max(0, hp - bw)));
        if (anyComp.shapeType === 'roundRect') {
          const r = Math.min(wp, hp) * 0.15;
          shapeEl.setAttribute('rx', String(r));
          shapeEl.setAttribute('ry', String(r));
        }
      }
      shapeEl.setAttribute('fill', fc);
      shapeEl.setAttribute('stroke', bc);
      shapeEl.setAttribute('stroke-width', String(bw));
      if (dash) shapeEl.setAttribute('stroke-dasharray', dash);
      svg.appendChild(shapeEl);
      return svg;
    }
    case 'pagenumber':
      return h('div', {
        attrs: { 'data-testid': 'designer-component-pagenumber-content' },
        text: designPageNumberText(anyComp.format),
        style: {
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          lineHeight: 1.2,
          textAlign: anyComp.textAlign || 'center',
          display: 'flex',
          alignItems: verticalAlignToFlex(anyComp.verticalAlign),
          justifyContent: tableTextAlignToFlex(anyComp.textAlign || 'center'),
          ...getFontStyle(anyComp.font),
        },
      });
    case 'datetime':
      return h('div', {
        attrs: { 'data-testid': 'designer-component-datetime-content' },
        text: formatDesignDateTime(new Date(), anyComp.format || 'yyyy-MM-dd'),
        style: {
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          lineHeight: 1.2,
          textAlign: anyComp.textAlign || 'left',
          display: 'flex',
          alignItems: verticalAlignToFlex(anyComp.verticalAlign),
          justifyContent: tableTextAlignToFlex(anyComp.textAlign || 'left'),
          ...getFontStyle(anyComp.font),
        },
      });
    default:
      return document.createTextNode('');
  }
}

function renderTablePreview(
  table: TableComponent,
  bandId: string,
  selectedTableCell: TableCellSelection | null,
  editing?: TableEditingCallbacks,
  resolveLiveText?: (raw: string) => string,
): HTMLDivElement {
  const normalized = normalizeTable(table);
  const rows = normalized.rows ?? [];
  const rowCount = rows.length;
  const rowHeights = resolveTableAutoRowHeights(normalized);
  const rowTops = rowHeights.reduce<number[]>((tops, height, index) => {
    tops[index + 1] = (tops[index] ?? 0) + height;
    return tops;
  }, [0]);
  const coveredCells = new Set<string>();
  const root = h('div', {
    attrs: { 'data-testid': 'designer-table-grid' },
    style: {
      width: '100%',
      height: '100%',
      position: 'relative',
      boxSizing: 'border-box',
      backgroundColor: normalized.backgroundColor ?? 'transparent',
    },
  });
  const borderNodes: HTMLDivElement[] = [];

  rows.forEach((row, rowIndex) => {
    const widths = resolveTableRowCellWidths(row, normalized.width);
    const columnLefts = widths.reduce<number[]>((lefts, width, index) => {
      lefts[index + 1] = (lefts[index] ?? 0) + width;
      return lefts;
    }, [0]);

    row.cells.forEach((cell, columnIndex) => {
      if (coveredCells.has(`${rowIndex}-${columnIndex}`)) return;
      const rowSpan = Math.max(1, Math.min(cell.rowSpan ?? 1, rowCount - rowIndex));
      const colSpan = Math.max(1, Math.min(cell.colSpan ?? 1, row.cells.length - columnIndex));
      for (let r = rowIndex; r < rowIndex + rowSpan; r += 1) {
        for (let c = columnIndex; c < columnIndex + colSpan; c += 1) {
          if (r === rowIndex && c === columnIndex) continue;
          coveredCells.add(`${r}-${c}`);
        }
      }

      const isSelected = Boolean(
        selectedTableCell
        && selectedTableCell.tableId === normalized.id
        && rowIndex >= selectedTableCell.startRow
        && rowIndex <= selectedTableCell.endRow
        && columnIndex >= selectedTableCell.startColumn
        && columnIndex <= selectedTableCell.endColumn,
      );
      const inheritedStyle = resolveTableCellStyle(normalized, row, cell);
      const border = resolveCollapsedCellBorder(normalized, row, cell, rowIndex, columnIndex);
      const width = widths.slice(columnIndex, columnIndex + colSpan).reduce((sum, item) => sum + item, 0);
      const height = rowHeights.slice(rowIndex, rowIndex + rowSpan).reduce((sum, item) => sum + item, 0);
      const leftPx = safeCssNumber(mmToPx(columnLefts[columnIndex] ?? 0));
      const topPx = safeCssNumber(mmToPx(rowTops[rowIndex] ?? 0));
      const widthPx = safeCssNumber(mmToPx(width));
      const heightPx = safeCssNumber(mmToPx(height));
      const isEditing = Boolean(
        editing?.editingCell
        && editing.editingCell.tableId === normalized.id
        && editing.editingCell.startRow === rowIndex
        && editing.editingCell.startColumn === columnIndex,
      );
      const cellSelection: TableCellSelection = {
        tableId: normalized.id,
        bandId,
        startRow: rowIndex,
        startColumn: columnIndex,
        endRow: rowIndex,
        endColumn: columnIndex,
      };

      if (hasVisibleBorder(border) && border) {
        const strokePx = printableBorderWidthPx(border.width, 1);
        const val = `${strokePx}px ${border.style} ${border.color}`;
        const isLastCol = columnIndex + colSpan >= row.cells.length;
        const isLastRow = rowIndex + rowSpan >= rowCount;
        const addBorderLine = (side: string, style: Record<string, string | number>) => {
          borderNodes.push(
            h('div', {
              attrs: { 'data-testid': `designer-table-border-line-${rowIndex}-${columnIndex}-${side}` },
              style: { position: 'absolute', pointerEvents: 'none', zIndex: 3, boxSizing: 'border-box', ...style },
            }),
          );
        };
        if (border.sides.top) addBorderLine('top', { left: leftPx, top: topPx, width: widthPx, height: 0, borderTop: val });
        if (border.sides.right) addBorderLine('right', { left: isLastCol ? Math.max(leftPx, leftPx + widthPx - strokePx) : leftPx + widthPx, top: topPx, width: 0, height: heightPx, borderLeft: val });
        if (border.sides.bottom) addBorderLine('bottom', { left: leftPx, top: isLastRow ? Math.max(topPx, topPx + heightPx - strokePx) : topPx + heightPx, width: widthPx, height: 0, borderTop: val });
        if (border.sides.left) addBorderLine('left', { left: leftPx, top: topPx, width: 0, height: heightPx, borderLeft: val });
      }

      const cellEl = h('div', {
        attrs: {
          'data-table-id': normalized.id,
          'data-band-id': bandId,
          'data-table-row': rowIndex,
          'data-table-column': columnIndex,
          'data-testid': `designer-table-cell-${rowIndex}-${columnIndex}`,
        },
        style: {
          position: 'absolute',
          left: leftPx,
          top: topPx,
          width: widthPx,
          height: heightPx,
          boxSizing: 'border-box',
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          justifyContent: tableTextAlignToFlex(inheritedStyle.textAlign),
          alignItems: verticalAlignToFlex(inheritedStyle.verticalAlign),
          textAlign: inheritedStyle.textAlign ?? 'left',
          backgroundColor: isSelected ? '#e6f4ff' : inheritedStyle.backgroundColor ?? 'transparent',
          padding: inheritedStyle.padding
            ? `${mmToPx(inheritedStyle.padding.top)}px ${mmToPx(inheritedStyle.padding.right)}px ${mmToPx(inheritedStyle.padding.bottom)}px ${mmToPx(inheritedStyle.padding.left)}px`
            : '2px 3px',
          color: inheritedStyle.font?.color ?? '#333',
          outline: isSelected ? '2px solid #1677ff' : undefined,
          outlineOffset: '-2px',
          fontFamily: inheritedStyle.font?.family || DEFAULT_REPORT_FONT_FAMILY,
          fontSize: `${(inheritedStyle.font?.size ?? 10) * 1.333}px`,
          fontWeight: inheritedStyle.font?.bold ? '700' : '400',
          fontStyle: inheritedStyle.font?.italic ? 'italic' : undefined,
          textDecoration: tableFontTextDecoration(inheritedStyle.font),
          lineHeight: 1.2,
          overflow: 'hidden',
          whiteSpace: inheritedStyle.wrap ? 'pre-wrap' : 'nowrap',
          textOverflow: inheritedStyle.wrap ? undefined : 'ellipsis',
          wordBreak: inheritedStyle.wrap ? 'break-word' : undefined,
        },
        on: {
          dblclick: (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            editing?.onStartTableCellEdit(cellSelection, cell.text ?? '');
          },
        },
      });

      if (isEditing && editing) {
        let settled = false;
        const input = h('textarea', {
          attrs: { 'aria-label': '单元格文本' },
          style: {
            width: '100%',
            height: '100%',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            font: 'inherit',
            color: 'inherit',
            textAlign: 'inherit',
            padding: 0,
            minWidth: 0,
            resize: 'none',
            overflow: 'hidden',
          },
          on: {
            pointerdown: e => e.stopPropagation(),
            mousedown: e => e.stopPropagation(),
          },
        }) as HTMLTextAreaElement;
        input.value = editing.editText;
        editing.attachAutocomplete?.(input);
        input.addEventListener('input', () => editing.onEditTextChange(input.value));
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopPropagation();
            settled = true;
            if (editing.onCancelTableCellEdit) editing.onCancelTableCellEdit();
            else editing.onFinishTableCellEdit(cell.text ?? '');
            return;
          }
          if (ev.key === 'Enter' && !ev.shiftKey) {
            ev.preventDefault();
            ev.stopPropagation();
            settled = true;
            editing.onFinishTableCellEdit(input.value);
          }
        });
        input.addEventListener('blur', () => {
          if (settled) return;
          settled = true;
          editing.onFinishTableCellEdit(input.value);
        });
        cellEl.appendChild(input);
        window.setTimeout(() => { input.focus(); input.select(); }, 0);
      } else {
        const rawCellText = cell.text ?? '';
        const shownText = resolveLiveText ? resolveLiveText(rawCellText) : rawCellText;
        cellEl.appendChild(
          h('span', {
            text: shownText,
            style: {
              width: inheritedStyle.wrap ? '100%' : undefined,
              overflow: 'hidden',
              textOverflow: inheritedStyle.wrap ? undefined : 'ellipsis',
              whiteSpace: inheritedStyle.wrap ? 'pre-wrap' : undefined,
              wordBreak: inheritedStyle.wrap ? 'break-word' : undefined,
            },
          }),
        );
      }

      if (columnIndex < row.cells.length - 1) {
        cellEl.appendChild(
          h('div', {
            attrs: {
              'data-table-cell-resize': '',
              'data-table-id': normalized.id,
              'data-band-id': bandId,
              'data-table-row': rowIndex,
              'data-table-column': columnIndex + colSpan - 1,
              'data-cell-width': widths[columnIndex + colSpan - 1],
            },
            style: {
              position: 'absolute',
              top: 0,
              right: -3,
              width: 6,
              height: '100%',
              cursor: 'col-resize',
              zIndex: 4,
            },
          }),
        );
      }

      cellEl.appendChild(
        h('div', {
          attrs: {
            'data-table-row-resize': '',
            'data-table-id': normalized.id,
            'data-band-id': bandId,
            'data-table-row': rowIndex + rowSpan - 1,
            'data-row-height': rowHeights[rowIndex + rowSpan - 1] ?? 8,
          },
          style: {
            position: 'absolute',
            left: 0,
            bottom: -3,
            width: '100%',
            height: 6,
            cursor: 'row-resize',
            zIndex: 3,
          },
        }),
      );

      root.appendChild(cellEl);
    });
  });

  for (const line of borderNodes) root.appendChild(line);
  return root;
}

function renderChartPreview(chart: ChartComponent): HTMLDivElement {
  const palette = chart.theme?.customPalette?.length
    ? chart.theme.customPalette
    : ['#2f6fed', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6'];
  const points: ChartDataPoint[] = chart.data?.length
    ? chart.data
    : ['Q1', 'Q2', 'Q3', 'Q4'].map((category, idx) => ({
        category,
        value: [38, 64, 48, 72][idx],
        x: idx + 1,
        y: [38, 64, 48, 72][idx],
        label: category,
        raw: {},
      }));
  const values = points.map(p => Number(p.value ?? p.y ?? 0)).filter(Number.isFinite);
  const max = Math.max(1, ...values.map(v => Math.abs(v)));
  const title = chart.title?.text;
  const ct = chart.chartType;

  const root = h('div', {
    attrs: { 'data-testid': 'designer-component-chart-content' },
    style: {
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      background: chart.backgroundColor || '#fff',
    },
  });

  if (title) {
    root.appendChild(
      h('div', {
        text: title,
        style: {
          flex: '0 0 auto',
          textAlign: 'center',
          fontSize: 10,
          color: '#1f2937',
          lineHeight: '14px',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
      }),
    );
  }

  const plotHost = h('div', { style: { flex: '1', minHeight: 0, display: 'grid', placeItems: 'center' } });
  if (ct === 'pie' || ct === 'donut' || ct === 'rose') {
    const total = values.reduce((s, v) => s + Math.max(0, v), 0) || 1;
    let angle = 0;
    const stops = values.map((v, i) => {
      const start = angle;
      angle += (Math.max(0, v) / total) * 360;
      return `${palette[i % palette.length]} ${start}deg ${angle}deg`;
    });
    const pie = h('div', {
      style: {
        width: '68%',
        aspectRatio: '1 / 1',
        borderRadius: '50%',
        background: `conic-gradient(${stops.join(', ')})`,
        position: 'relative',
      },
    });
    if (ct === 'donut') {
      pie.appendChild(h('div', { style: { position: 'absolute', inset: '30%', borderRadius: '50%', background: '#fff' } }));
    }
    plotHost.appendChild(pie);
  } else {
    const w = 180;
    const ht = 92;
    const left = 16;
    const top = 8;
    const plotW = w - left - 8;
    const plotH = ht - top - 16;
    const xFor = (i: number) => left + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const yFor = (v: number | null | undefined) => top + plotH - ((Number(v ?? 0) / max) * plotH);
    const barW = Math.max(4, (plotW / Math.max(1, points.length)) * 0.58);

    const parts: string[] = [
      `<line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" stroke="#94a3b8" stroke-width="1"/>`,
      `<line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" stroke="#94a3b8" stroke-width="1"/>`,
    ];

    if (ct === 'bar' || ct === 'barParallel' || ct === 'barPercent') {
      const rowH = plotH / Math.max(1, points.length);
      points.forEach((p, i) => {
        const bw = (Number(p.value ?? 0) / max) * plotW;
        parts.push(`<rect x="${left}" y="${top + i * rowH + rowH * 0.2}" width="${bw}" height="${Math.max(3, rowH * 0.6)}" fill="${palette[i % palette.length]}" rx="1"/>`);
      });
    } else if (ct === 'column' || ct === 'columnParallel' || ct === 'columnPercent') {
      points.forEach((p, i) => {
        const bh = (Number(p.value ?? 0) / max) * plotH;
        parts.push(`<rect x="${xFor(i) - barW / 2}" y="${top + plotH - bh}" width="${barW}" height="${bh}" fill="${palette[i % palette.length]}" rx="1"/>`);
      });
    } else if (ct === 'scatter') {
      points.forEach((p, i) => {
        parts.push(`<circle cx="${xFor(i)}" cy="${yFor(p.value)}" r="3" fill="${palette[i % palette.length]}"/>`);
      });
    } else {
      const pts = points.map((p, i) => `${xFor(i)},${yFor(p.value)}`).join(' ');
      if (ct === 'area') {
        parts.push(`<polygon points="${left},${top + plotH} ${pts} ${left + plotW},${top + plotH}" fill="${palette[0]}" opacity="0.22"/>`);
      }
      parts.push(`<polyline points="${pts}" fill="none" stroke="${palette[0]}" stroke-width="2"/>`);
      points.forEach((p, i) => {
        parts.push(`<circle cx="${xFor(i)}" cy="${yFor(p.value)}" r="2.2" fill="${palette[i % palette.length]}"/>`);
      });
    }
    const svg = h('div', {
      html: `<svg viewBox="0 0 ${w} ${ht}" width="100%" height="100%" preserveAspectRatio="none">${parts.join('')}</svg>`,
      style: { width: '100%', height: '100%' },
    });
    plotHost.appendChild(svg);
  }

  root.appendChild(plotHost);
  return root;
}

function renderCrossTabPreview(ct: any): HTMLDivElement {
  const rowLabel = ct.rowFields?.[0]?.label || ct.rowFields?.[0]?.field || '行维度';
  const colLabel = ct.columnFields?.[0]?.label || ct.columnFields?.[0]?.field || '列维度';
  const sumLabel = ct.summaries?.[0]
    ? `${String(ct.summaries[0].aggregation || 'sum').toUpperCase()}(${ct.summaries[0].label || ct.summaries[0].field})`
    : 'SUM(金额)';
  const corner = ct.cornerText || `${rowLabel} \\ ${colLabel}`;
  const headerBg = ct.headerBackgroundColor || '#eff6ff';
  const totalBg = ct.totalBackgroundColor || '#f8fafc';
  const fontSize = `${(ct.font?.size ?? 9) * 1.25}px`;

  const cellStyle = (bg?: string, bold = false): Record<string, string | number> => ({
    border: '1px solid #cbd5e1',
    padding: '2px 4px',
    fontSize,
    fontWeight: bold ? '600' : '400',
    backgroundColor: bg || '#ffffff',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  });

  const table = h('table', {
    style: {
      width: '100%',
      height: '100%',
      borderCollapse: 'collapse',
      tableLayout: 'fixed',
      fontFamily: ct.font?.family || DEFAULT_REPORT_FONT_FAMILY,
      color: ct.font?.color || '#1e293b',
    },
  });

  const rows: Array<Array<{ text: string; bg?: string; bold?: boolean }>> = [
    [
      { text: corner, bg: headerBg, bold: true },
      { text: `${colLabel} A`, bg: headerBg, bold: true },
      { text: `${colLabel} B`, bg: headerBg, bold: true },
      ...(ct.showRowTotals !== false ? [{ text: '行合计', bg: totalBg, bold: true }] : []),
    ],
    [
      { text: `${rowLabel} 1`, bg: headerBg, bold: true },
      { text: sumLabel },
      { text: sumLabel },
      ...(ct.showRowTotals !== false ? [{ text: '∑', bg: totalBg, bold: true }] : []),
    ],
    ...(ct.showColumnTotals !== false
      ? [[
          { text: '列合计', bg: totalBg, bold: true },
          { text: '∑', bg: totalBg, bold: true },
          { text: '∑', bg: totalBg, bold: true },
          ...(ct.showRowTotals !== false ? [{ text: ct.showGrandTotal !== false ? '总计' : '', bg: totalBg, bold: true }] : []),
        ]]
      : []),
  ];

  for (const row of rows) {
    const tr = h('tr');
    for (const c of row) {
      tr.appendChild(h('td', { text: c.text, style: cellStyle(c.bg, c.bold) }));
    }
    table.appendChild(tr);
  }

  return h('div', {
    attrs: { 'data-testid': 'designer-component-crosstab-content' },
    style: { width: '100%', height: '100%', overflow: 'hidden', background: ct.backgroundColor || '#ffffff' },
  }, table);
}

function tableFontTextDecoration(font?: TableCell['font']): string | undefined {
  const decorations = [
    font?.underline ? 'underline' : undefined,
    font?.strikethrough ? 'line-through' : undefined,
  ].filter(Boolean);
  return decorations.length ? decorations.join(' ') : undefined;
}

function readDesignBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  const normalized = String(value ?? '').trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', ''].includes(normalized)) return false;
  return Boolean(value);
}

function designPageNumberText(format?: string): string {
  switch (format) {
    case '1': return '1';
    case 'Page 1': return 'Page 1';
    case 'Page 1 of N': return 'Page 1 of 1';
    default: return '1/1';
  }
}

function formatDesignDateTime(date: Date, pattern: string): string {
  const parts: Record<string, string> = {
    yyyy: String(date.getFullYear()).padStart(4, '0'),
    MM: String(date.getMonth() + 1).padStart(2, '0'),
    dd: String(date.getDate()).padStart(2, '0'),
    HH: String(date.getHours()).padStart(2, '0'),
    mm: String(date.getMinutes()).padStart(2, '0'),
    ss: String(date.getSeconds()).padStart(2, '0'),
  };
  return pattern.replace(/yyyy|MM|dd|HH|mm|ss/g, token => parts[token] ?? token);
}
