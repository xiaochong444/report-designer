import {
  sanitizeRichHtml,
  type RenderBarcode,
  type RenderChart,
  type RenderCheckbox,
  type RenderComponentBox,
  type RenderCrossTab,
  type RenderGauge,
  type RenderImage,
  type RenderLine,
  type RenderQRCode,
  type RenderRichText,
  type RenderShape,
  type RenderSparkline,
  type RenderTable,
  type RenderText,
} from '@report-designer/core';
import { tableBorderStyle, tableCellBackgroundColor } from '../table-style';
import { getChartRenderer, type MountedChartHandle } from '../chart-registry';
import { printableBorderWidthMm, printableBorderWidthPx } from '../border-width';
import { renderCodeSymbolSvg } from '../../code-symbols';
import { buildGaugeSvgMarkup, buildSparklineSvgMarkup } from '../visual-widgets';

export const MM_TO_PX = 96 / 25.4;

const SVG_NS = 'http://www.w3.org/2000/svg';

type RenderTextStyle = NonNullable<RenderText['style']> & {
  padding?: { top: number; right: number; bottom: number; left: number };
};
type StyledRenderTableCell = RenderTable['rows'][number][number] & {
  style?: RenderTable['style'];
};

export type CssStyleMap = Record<string, string | number | undefined>;

export type MountedChartRecord = MountedChartHandle;

export interface RenderDrillDownPayload {
  pageId?: string;
  parameters?: Record<string, unknown>;
  componentId: string;
  sortField?: string;
}

export interface RenderComponentDomOptions {
  zoom: number;
  parentOriginX?: number;
  parentOriginY?: number;
  ownerDocument?: Document;
  chartKeyPrefix?: string;
  previousCharts?: Map<string, MountedChartHandle>;
  activeCharts?: Map<string, MountedChartHandle>;
  interactive?: boolean;
  onDrillDown?: (payload: RenderDrillDownPayload) => void;
}

const UNITLESS_CSS_PROPS = new Set([
  'opacity',
  'zIndex',
  'fontWeight',
  'lineHeight',
  'flex',
  'flexGrow',
  'flexShrink',
  'order',
]);

export function applyInlineStyle(element: HTMLElement | SVGElement, styles: CssStyleMap): void {
  const style = element.style as unknown as Record<string, string>;
  for (const [key, value] of Object.entries(styles)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'number' && !UNITLESS_CSS_PROPS.has(key)) {
      style[key] = `${value}px`;
    } else {
      style[key] = String(value);
    }
  }
}

export function renderComponentToDom(
  component: RenderComponentBox,
  options: RenderComponentDomOptions,
): HTMLElement | SVGElement {
  const {
    zoom,
    parentOriginX = 0,
    parentOriginY = 0,
    ownerDocument = document,
    chartKeyPrefix = '',
    previousCharts,
    activeCharts,
    interactive = false,
    onDrillDown,
  } = options;
  const scale = zoom / 100;
  const style = toAbsoluteStyle(component, scale, parentOriginX, parentOriginY);

  let rendered: HTMLElement | SVGElement;
  switch (component.type) {
    case 'panel':
    case 'subreport': {
      const el = ownerDocument.createElement('div');
      el.setAttribute('data-testid', `render-component-${component.type}`);
      el.setAttribute('data-report-component', component.id);
      applyInlineStyle(el, style);
      if ('children' in component) {
        for (const child of component.children) {
          el.appendChild(
            renderComponentToDom(child, {
              zoom,
              parentOriginX: component.x,
              parentOriginY: component.y,
              ownerDocument,
              chartKeyPrefix: `${chartKeyPrefix}${component.id}:`,
              previousCharts,
              activeCharts,
              interactive,
              onDrillDown,
            }),
          );
        }
      }
      rendered = el;
      break;
    }
    case 'text': {
      const textComp = component as RenderText;
      const el = ownerDocument.createElement('div');
      el.setAttribute('data-testid', 'render-component-text');
      el.setAttribute('data-report-component', component.id);
      applyInlineStyle(el, { ...style, ...textBoxStyle(textComp, scale) });

      const content = ownerDocument.createElement('div');
      content.setAttribute('data-testid', 'render-component-text-content');
      applyInlineStyle(content, textContentStyle(textComp));
      content.textContent = textComp.content;
      el.appendChild(content);
      rendered = el;
      break;
    }
    case 'image': {
      const imgComp = component as RenderImage;
      const img = ownerDocument.createElement('img');
      img.setAttribute('data-testid', 'render-component-image');
      img.setAttribute('data-report-component', component.id);
      img.src = imgComp.src;
      img.alt = '';
      applyInlineStyle(img, { ...style, objectFit: imageFitMode(imgComp) });
      rendered = img;
      break;
    }
    case 'chart': {
      rendered = renderChartElement(component as RenderChart, style, scale, ownerDocument, `${chartKeyPrefix}${component.id}`, previousCharts, activeCharts);
      break;
    }
    case 'richtext': {
      const richComp = component as RenderRichText;
      const el = ownerDocument.createElement('div');
      el.setAttribute('data-testid', 'render-component-richtext');
      el.setAttribute('data-report-component', component.id);
      applyInlineStyle(el, { ...style, overflow: 'hidden' });
      el.innerHTML = sanitizeRichHtml(richComp.html);
      rendered = el;
      break;
    }
    case 'line': {
      rendered = renderLineElement(component as RenderLine, style, ownerDocument);
      break;
    }
    case 'shape': {
      rendered = renderShapeElement(component as RenderShape, style, ownerDocument);
      break;
    }
    case 'checkbox': {
      rendered = renderCheckboxElement(component as RenderCheckbox, style, scale, ownerDocument);
      break;
    }
    case 'barcode': {
      rendered = renderBarcodeElement(component as RenderBarcode, style, scale, ownerDocument);
      break;
    }
    case 'qrcode': {
      rendered = renderQRCodeElement(component as RenderQRCode, style, ownerDocument);
      break;
    }
    case 'table': {
      rendered = renderTableElement(component as RenderTable, style, scale, ownerDocument, interactive);
      break;
    }
    case 'crosstab': {
      rendered = renderCrossTabElement(component as RenderCrossTab, style, scale, ownerDocument);
      break;
    }
    case 'sparkline': {
      const sp = component as RenderSparkline;
      const el = ownerDocument.createElement('div');
      el.setAttribute('data-testid', 'render-component-sparkline');
      el.setAttribute('data-report-component', component.id);
      applyInlineStyle(el, { ...style, overflow: 'hidden' });
      el.innerHTML = buildSparklineSvgMarkup(sp, sp.width, sp.height);
      rendered = el;
      break;
    }
    case 'gauge': {
      const gg = component as RenderGauge;
      const el = ownerDocument.createElement('div');
      el.setAttribute('data-testid', 'render-component-gauge');
      el.setAttribute('data-report-component', component.id);
      applyInlineStyle(el, { ...style, overflow: 'hidden' });
      el.innerHTML = buildGaugeSvgMarkup(gg, gg.width, gg.height);
      rendered = el;
      break;
    }
    default: {
      const el = ownerDocument.createElement('div');
      el.setAttribute('data-testid', 'render-component-unknown');
      el.setAttribute('data-report-component', component.id);
      applyInlineStyle(el, style);
      rendered = el;
      break;
    }
  }

  if (interactive) {
    attachInteractiveBehavior(rendered, component, ownerDocument, onDrillDown);
  }
  return rendered;
}

function attachInteractiveBehavior(
  el: HTMLElement | SVGElement,
  component: RenderComponentBox,
  ownerDocument: Document,
  onDrillDown?: (payload: RenderDrillDownPayload) => void,
): void {
  const interaction = component.interaction;
  const rawLink = interaction?.hyperlink
    ?? (component as { hyperlink?: string }).hyperlink
    ?? (typeof interaction?.drillDownParameters?.url === 'string' ? interaction.drillDownParameters.url : undefined);
  const safeUrl = rawLink && /^(https?:\/\/|mailto:)/i.test(rawLink.trim()) ? rawLink.trim() : undefined;
  const hasDrillDown = Boolean(interaction?.drillDownPageId || interaction?.sortField);
  if (!hasDrillDown && !safeUrl) return;

  el.setAttribute('data-interactive', 'true');
  el.classList.add('rd-viewer-interactive');
  el.style.cursor = 'pointer';
  if (safeUrl && !el.getAttribute('title')) {
    el.setAttribute('title', safeUrl);
  }

  el.addEventListener('click', (ev) => {
    if (hasDrillDown && onDrillDown) {
      ev.stopPropagation();
      onDrillDown({
        pageId: interaction?.drillDownPageId,
        parameters: interaction?.drillDownParameters,
        componentId: component.id,
        sortField: interaction?.sortField,
      });
      return;
    }
    if (safeUrl) {
      ev.stopPropagation();
      const win = ownerDocument.defaultView ?? (typeof window !== 'undefined' ? window : undefined);
      win?.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
  });
}

function renderChartElement(
  component: RenderChart,
  style: CssStyleMap,
  scale: number,
  ownerDocument: Document,
  chartKey: string,
  previousCharts?: Map<string, MountedChartHandle>,
  activeCharts?: Map<string, MountedChartHandle>,
): HTMLElement {
  const width = Math.max(1, Math.round(component.width * MM_TO_PX * scale));
  const height = Math.max(1, Math.round(component.height * MM_TO_PX * scale));

  if (component.imageDataUrl) {
    const img = ownerDocument.createElement('img');
    img.setAttribute('data-testid', 'render-component-chart');
    img.setAttribute('data-report-component', component.id);
    img.src = component.imageDataUrl;
    img.alt = '';
    applyInlineStyle(img, { ...style, objectFit: 'contain' });
    return img;
  }

  if (component.data.length === 0) {
    const el = ownerDocument.createElement('div');
    el.setAttribute('data-testid', 'render-component-chart');
    el.setAttribute('data-report-component', component.id);
    applyInlineStyle(el, {
      ...style,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#8c8c8c',
      fontSize: 12 * scale,
      border: style.border ?? '1px dashed #d9d9d9',
    });
    el.textContent = component.emptyMessage ?? 'No data';
    return el;
  }

  const renderer = getChartRenderer();
  if (!renderer) {
    return renderUnregisteredChartFallback(component, style, scale, ownerDocument);
  }

  const wrapper = ownerDocument.createElement('div');
  wrapper.setAttribute('data-testid', 'render-component-chart');
  wrapper.setAttribute('data-report-component', component.id);
  applyInlineStyle(wrapper, {
    ...style,
    overflow: 'hidden',
    backgroundColor: component.style?.backgroundColor ?? '#ffffff',
  });

  const existing = previousCharts?.get(chartKey);
  if (existing && existing.container.ownerDocument === ownerDocument) {
    previousCharts?.delete(chartKey);
    activeCharts?.set(chartKey, existing);
    wrapper.appendChild(existing.container);
    existing.update(component, { width, height });
    return wrapper;
  }

  const handle = renderer.mountChart(component, { width, height, ownerDocument });
  activeCharts?.set(chartKey, handle);
  wrapper.appendChild(handle.container);
  return wrapper;
}

function renderUnregisteredChartFallback(
  component: RenderChart,
  style: CssStyleMap,
  scale: number,
  ownerDocument: Document,
): HTMLDivElement {
  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'render-component-chart');
  el.setAttribute('data-report-component', component.id);
  el.setAttribute('data-chart-unregistered', 'true');
  applyInlineStyle(el, {
    ...style,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4 * scale,
    padding: 8 * scale,
    textAlign: 'center',
    color: '#64748b',
    backgroundColor: component.style?.backgroundColor ?? '#f8fafc',
    border: style.border ?? '1px dashed #cbd5e1',
    overflow: 'hidden',
  });

  const titleText = component.titleConfig?.text ?? component.title;
  if (titleText) {
    const titleEl = ownerDocument.createElement('div');
    applyInlineStyle(titleEl, {
      fontSize: Math.max(10, 12 * scale),
      fontWeight: 600,
      color: '#334155',
    });
    titleEl.textContent = titleText;
    el.appendChild(titleEl);
  }

  const hintEl = ownerDocument.createElement('div');
  applyInlineStyle(hintEl, {
    fontSize: Math.max(9, 11 * scale),
    lineHeight: 1.4,
  });
  hintEl.textContent = 'Chart renderer not registered (@report-designer/chart)';
  el.appendChild(hintEl);
  return el;
}

function imageFitMode(component: RenderImage): string {
  return component.fitMode === 'stretch' || component.fitMode === 'fill'
    ? 'fill'
    : component.fitMode ?? 'contain';
}

export function toAbsoluteStyle(
  component: RenderComponentBox,
  scale: number,
  parentOriginX = 0,
  parentOriginY = 0,
): CssStyleMap {
  const border = (component.type === 'table' || component.type === 'crosstab') ? undefined : component.style?.border;
  const padding = (component.type === 'table' || component.type === 'crosstab') ? undefined : component.style?.padding;
  return {
    position: 'absolute',
    left: (component.x - parentOriginX) * MM_TO_PX * scale,
    top: (component.y - parentOriginY) * MM_TO_PX * scale,
    width: component.width * MM_TO_PX * scale,
    height: component.height * MM_TO_PX * scale,
    boxSizing: 'border-box',
    overflow: component.overflow ? 'hidden' : 'visible',
    backgroundColor: component.style?.backgroundColor,
    borderTop: border?.sides.top ? `${printableBorderWidthPx(border.width, scale)}px ${border.style} ${border.color}` : undefined,
    borderRight: border?.sides.right ? `${printableBorderWidthPx(border.width, scale)}px ${border.style} ${border.color}` : undefined,
    borderBottom: border?.sides.bottom ? `${printableBorderWidthPx(border.width, scale)}px ${border.style} ${border.color}` : undefined,
    borderLeft: border?.sides.left ? `${printableBorderWidthPx(border.width, scale)}px ${border.style} ${border.color}` : undefined,
    paddingTop: toPaddingPx(padding?.top, scale),
    paddingRight: toPaddingPx(padding?.right, scale),
    paddingBottom: toPaddingPx(padding?.bottom, scale),
    paddingLeft: toPaddingPx(padding?.left, scale),
    opacity: component.opacity !== undefined ? component.opacity : undefined,
    transform: component.rotation ? `rotate(${component.rotation}deg)` : undefined,
    transformOrigin: component.rotation ? 'center center' : undefined,
  };
}

function textBoxStyle(component: RenderText, scale: number): CssStyleMap {
  const style = component.style as RenderTextStyle | undefined;
  const font = style?.font;
  return {
    color: font?.color,
    fontFamily: font?.family,
    fontSize: (font?.size ?? 10) * 1.333 * scale,
    fontWeight: font?.bold ? 700 : 400,
    fontStyle: font?.italic ? 'italic' : undefined,
    textDecoration: textDecorationValue(font),
    lineHeight: style?.lineHeightMm ? `${style.lineHeightMm * MM_TO_PX * scale}px` : (style?.lineHeight ?? undefined),
    letterSpacing: style?.letterSpacing ? `${style.letterSpacing * scale}px` : undefined,
    display: 'flex',
    alignItems: verticalAlignToFlex(style?.verticalAlign),
    paddingTop: toPaddingPx(style?.padding?.top, scale),
    paddingRight: toPaddingPx(style?.padding?.right, scale),
    paddingBottom: toPaddingPx(style?.padding?.bottom, scale),
    paddingLeft: toPaddingPx(style?.padding?.left, scale),
    whiteSpace: 'pre-wrap',
  };
}

function textContentStyle(component: RenderText): CssStyleMap {
  return {
    width: '100%',
    textAlign: component.style?.textAlign ?? 'left',
    whiteSpace: 'inherit',
  };
}

function verticalAlignToFlex(value?: 'top' | 'middle' | 'bottom'): string {
  if (value === 'middle') return 'center';
  if (value === 'bottom') return 'flex-end';
  return 'flex-start';
}

function textDecorationValue(font?: RenderTextStyle['font']): string | undefined {
  const values = [font?.underline ? 'underline' : null, font?.strikethrough ? 'line-through' : null].filter(Boolean);
  return values.length > 0 ? values.join(' ') : undefined;
}

function toPaddingPx(value = 0, scale: number): number {
  return value * MM_TO_PX * scale;
}

function renderLineElement(component: RenderLine, style: CssStyleMap, ownerDocument: Document): SVGSVGElement {
  const svg = ownerDocument.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('data-testid', 'render-component-line');
  svg.setAttribute('data-report-component', component.id);
  svg.setAttribute('viewBox', `0 0 ${Math.max(1, component.width)} ${Math.max(1, component.height)}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  applyInlineStyle(svg, { ...style, color: component.lineColor ?? '#000000' });

  const line = ownerDocument.createElementNS(SVG_NS, 'line');
  line.setAttribute('x1', String(component.startX ?? 0));
  line.setAttribute('y1', String(component.startY ?? component.height / 2));
  line.setAttribute('x2', String(component.endX ?? component.width));
  line.setAttribute('y2', String(component.endY ?? component.height / 2));
  line.setAttribute('stroke', 'currentColor');
  line.setAttribute('stroke-width', String(printableBorderWidthMm(component.lineWidth ?? 0.2)));
  const dash = lineDashArray(component.lineStyle);
  if (dash) line.setAttribute('stroke-dasharray', dash);
  svg.appendChild(line);
  return svg;
}

function renderShapeElement(component: RenderShape, style: CssStyleMap, ownerDocument: Document): SVGSVGElement {
  const strokeWidth = printableBorderWidthMm(component.borderWidth ?? 0.2);
  const stroke = component.borderColor ?? '#000000';
  const fill = component.fillColor ?? 'transparent';
  const dash = lineDashArray(component.borderStyle);

  const svg = ownerDocument.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('data-testid', 'render-component-shape');
  svg.setAttribute('data-report-component', component.id);
  svg.setAttribute('viewBox', `0 0 ${Math.max(1, component.width)} ${Math.max(1, component.height)}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  applyInlineStyle(svg, style);

  let shapeEl: SVGElement;
  if (component.shapeType === 'ellipse') {
    shapeEl = ownerDocument.createElementNS(SVG_NS, 'ellipse');
    shapeEl.setAttribute('cx', String(component.width / 2));
    shapeEl.setAttribute('cy', String(component.height / 2));
    shapeEl.setAttribute('rx', String(Math.max(0, component.width / 2 - strokeWidth / 2)));
    shapeEl.setAttribute('ry', String(Math.max(0, component.height / 2 - strokeWidth / 2)));
  } else if (component.shapeType === 'triangle') {
    shapeEl = ownerDocument.createElementNS(SVG_NS, 'polygon');
    shapeEl.setAttribute(
      'points',
      `${component.width / 2},${strokeWidth / 2} ${component.width - strokeWidth / 2},${component.height - strokeWidth / 2} ${strokeWidth / 2},${component.height - strokeWidth / 2}`,
    );
  } else {
    shapeEl = ownerDocument.createElementNS(SVG_NS, 'rect');
    shapeEl.setAttribute('x', String(strokeWidth / 2));
    shapeEl.setAttribute('y', String(strokeWidth / 2));
    shapeEl.setAttribute('width', String(Math.max(0, component.width - strokeWidth)));
    shapeEl.setAttribute('height', String(Math.max(0, component.height - strokeWidth)));
    shapeEl.setAttribute('rx', String(component.shapeType === 'roundRect' ? 3 : 0));
  }

  shapeEl.setAttribute('fill', fill);
  shapeEl.setAttribute('stroke', stroke);
  shapeEl.setAttribute('stroke-width', String(strokeWidth));
  if (dash) shapeEl.setAttribute('stroke-dasharray', dash);
  svg.appendChild(shapeEl);
  return svg;
}

function renderCheckboxElement(
  component: RenderCheckbox,
  style: CssStyleMap,
  scale: number,
  ownerDocument: Document,
): HTMLDivElement {
  const foregroundColor = component.foregroundColor ?? '#333333';
  const labelColor = component.font?.color ?? foregroundColor;
  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'render-component-checkbox');
  el.setAttribute('data-report-component', component.id);
  applyInlineStyle(el, { ...style, display: 'flex', alignItems: 'center', gap: 4 * scale });

  const box = ownerDocument.createElement('span');
  applyInlineStyle(box, {
    width: 12 * scale,
    height: 12 * scale,
    border: `1px solid ${foregroundColor}`,
    color: foregroundColor,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'Arial, sans-serif',
    fontSize: 3 * MM_TO_PX * scale,
    fontWeight: 400,
    fontStyle: 'normal',
    lineHeight: 1,
    textDecoration: 'none',
  });
  box.textContent = component.checked ? '✓' : '';
  el.appendChild(box);

  if (component.label) {
    const label = ownerDocument.createElement('span');
    applyInlineStyle(label, fontStyle(component.font, labelColor, scale));
    label.textContent = component.label;
    el.appendChild(label);
  }
  return el;
}

function renderBarcodeElement(
  component: RenderBarcode,
  style: CssStyleMap,
  scale: number,
  ownerDocument: Document,
): HTMLDivElement {
  const foregroundColor = component.foregroundColor ?? '#000000';
  const textColor = component.font?.color ?? foregroundColor;
  const symbol = renderCodeSymbolSvg({
    type: 'barcode',
    value: component.value,
    format: component.format ?? 'CODE128',
    foregroundColor,
  });

  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'render-component-barcode');
  el.setAttribute('data-report-component', component.id);
  applyInlineStyle(el, { ...style, display: 'flex', flexDirection: 'column', overflow: 'hidden' });

  const svgHost = ownerDocument.createElement('div');
  applyInlineStyle(svgHost, { width: '100%', height: component.showText ? '75%' : '100%', minHeight: 0 });
  svgHost.innerHTML = symbol.svg;
  el.appendChild(svgHost);

  if (component.showText) {
    const text = ownerDocument.createElement('div');
    applyInlineStyle(text, { ...fontStyle(component.font, textColor, scale, 10), lineHeight: '1.1', textAlign: 'center' });
    text.textContent = component.value;
    el.appendChild(text);
  }
  return el;
}

function renderQRCodeElement(
  component: RenderQRCode,
  style: CssStyleMap,
  ownerDocument: Document,
): HTMLDivElement {
  const symbol = renderCodeSymbolSvg({
    type: 'qrcode',
    value: component.value,
    format: component.format ?? 'QR_CODE',
    foregroundColor: component.foregroundColor,
  });
  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'render-component-qrcode');
  el.setAttribute('data-report-component', component.id);
  applyInlineStyle(el, { ...style, overflow: 'hidden' });
  el.innerHTML = symbol.svg;
  return el;
}

function fontStyle(
  font: RenderBarcode['font'] | RenderCheckbox['font'] | undefined,
  color: string,
  scale: number,
  defaultSize = 10,
): CssStyleMap {
  return {
    color,
    fontFamily: font?.family,
    fontSize: (font?.size ?? defaultSize) * 1.333 * scale,
    fontWeight: font?.bold ? 700 : 400,
    fontStyle: font?.italic ? 'italic' : undefined,
    textDecoration: textDecorationValue(font),
  };
}

function renderCrossTabElement(
  component: RenderCrossTab,
  style: CssStyleMap,
  scale: number,
  ownerDocument: Document,
): HTMLDivElement {
  const rows = component.rows ?? [];
  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'render-component-crosstab');
  el.setAttribute('data-report-component', component.id);
  applyInlineStyle(el, {
    ...style,
    display: 'grid',
    gridTemplateColumns: (component.columnWidths ?? []).map(w => `${w * MM_TO_PX * scale}px`).join(' '),
    gridTemplateRows: rows.map(row => `${(row[0]?.height ?? 7.5) * MM_TO_PX * scale}px`).join(' '),
    overflow: 'hidden',
    backgroundColor: style.backgroundColor ?? '#fff',
  });
  for (const row of rows) {
    for (const cell of row) {
      const cellEl = ownerDocument.createElement('div');
      applyInlineStyle(cellEl, tableCellStyle(cell as StyledRenderTableCell, scale));
      cellEl.textContent = cell.content;
      el.appendChild(cellEl);
    }
  }
  return el;
}

function parseSortableNumber(raw: string): number | null {
  const norm = raw.trim().replace(/[¥$€£￥,\s%]/g, '');
  if (!norm || !/^[+-]?\d+(?:\.\d+)?$/.test(norm)) return null;
  const num = Number(norm);
  return Number.isFinite(num) ? num : null;
}

function compareCellContents(a: string, b: string): number {
  const numA = parseSortableNumber(a);
  const numB = parseSortableNumber(b);
  if (numA !== null && numB !== null) return numA - numB;
  return a.localeCompare(b, 'zh-CN', { numeric: true });
}

function renderTableElement(
  component: RenderTable,
  style: CssStyleMap,
  scale: number,
  ownerDocument: Document,
  interactive = false,
): HTMLDivElement {
  const rows = component.rows ?? [];
  const el = ownerDocument.createElement('div');
  el.setAttribute('data-testid', 'render-component-table');
  el.setAttribute('data-report-component', component.id);
  applyInlineStyle(el, {
    ...style,
    display: 'grid',
    gridTemplateColumns: component.columns.map(column => `${(column.width ?? 0) * MM_TO_PX * scale}px`).join(' '),
    gridTemplateRows: rows.map(row => `${(row[0]?.height ?? 8) * MM_TO_PX * scale}px`).join(' '),
    overflow: 'hidden',
    backgroundColor: style.backgroundColor ?? '#fff',
  });

  const headerRow = rows[0];
  const isPlainRow = (r: RenderTable['rows'][number]) => (
    r.length === headerRow.length && r.every(c => c.rowSpan === 1 && c.colSpan === 1)
  );
  // Allow trailing merged footer/total rows to stay pinned at the bottom while sorting data rows above them
  let sortableEnd = 1;
  if (interactive && rows.length >= 2 && headerRow.length > 0 && isPlainRow(headerRow)) {
    while (sortableEnd < rows.length && isPlainRow(rows[sortableEnd])) {
      sortableEnd += 1;
    }
  }
  const canSort = interactive && sortableEnd >= 2 && (sortableEnd - 1) >= 2;

  if (!canSort) {
    for (const row of rows) {
      for (const cell of row) {
        const cellEl = ownerDocument.createElement('div');
        applyInlineStyle(cellEl, tableCellStyle(cell as StyledRenderTableCell, scale));
        cellEl.textContent = cell.content;
        el.appendChild(cellEl);
      }
    }
    return el;
  }

  const originalBodyRows = rows.slice(1, sortableEnd);
  const pinnedFooterRows = rows.slice(sortableEnd);
  let sortCol = -1;
  let sortDir: 'none' | 'asc' | 'desc' = 'none';

  const renderInteractiveRows = () => {
    const bodyRows = sortCol >= 0 && sortDir !== 'none'
      ? [...originalBodyRows].sort((rowA, rowB) => {
          const cmp = compareCellContents(rowA[sortCol]?.content ?? '', rowB[sortCol]?.content ?? '');
          return sortDir === 'asc' ? cmp : -cmp;
        })
      : originalBodyRows;
    const activeRows = [headerRow, ...bodyRows, ...pinnedFooterRows];
    el.style.gridTemplateRows = activeRows.map(row => `${(row[0]?.height ?? 8) * MM_TO_PX * scale}px`).join(' ');
    el.textContent = '';

    headerRow.forEach((cell, colIdx) => {
      const cellEl = ownerDocument.createElement('div');
      const dir = sortCol === colIdx ? sortDir : 'none';
      cellEl.className = 'rd-viewer-sort-header';
      cellEl.setAttribute('data-sortable-col', String(colIdx));
      cellEl.setAttribute('data-sort-dir', dir);
      cellEl.setAttribute('title', '点击按此列排序 / Click to sort');
      applyInlineStyle(cellEl, {
        ...tableCellStyle(cell as StyledRenderTableCell, scale),
        cursor: 'pointer',
        userSelect: 'none',
      });
      cellEl.textContent = dir === 'asc'
        ? `${cell.content} ▲`
        : dir === 'desc'
          ? `${cell.content} ▼`
          : cell.content;
      cellEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (sortCol !== colIdx) {
          sortCol = colIdx;
          sortDir = 'asc';
        } else if (sortDir === 'asc') {
          sortDir = 'desc';
        } else {
          sortCol = -1;
          sortDir = 'none';
        }
        renderInteractiveRows();
      });
      el.appendChild(cellEl);
    });

    for (const row of [...bodyRows, ...pinnedFooterRows]) {
      for (const cell of row) {
        const cellEl = ownerDocument.createElement('div');
        applyInlineStyle(cellEl, tableCellStyle(cell as StyledRenderTableCell, scale));
        cellEl.textContent = cell.content;
        el.appendChild(cellEl);
      }
    }
  };

  renderInteractiveRows();
  return el;
}

function tableCellStyle(cell: StyledRenderTableCell, scale: number): CssStyleMap {
  const border = cell.style?.border;
  const font = cell.style?.font;
  return {
    gridColumn: cell.colSpan > 1 ? `span ${cell.colSpan}` : undefined,
    gridRow: cell.rowSpan > 1 ? `span ${cell.rowSpan}` : undefined,
    ...tableBorderStyle(border, scale),
    backgroundColor: tableCellBackgroundColor(cell),
    color: font?.color ?? '#111',
    fontFamily: font?.family,
    fontSize: (font?.size ?? 10) * 1.333 * scale,
    fontWeight: font?.bold ? 700 : 400,
    fontStyle: font?.italic ? 'italic' : undefined,
    textDecoration: textDecorationValue(font),
    lineHeight: 1.2,
    paddingTop: `${(cell.style?.padding?.top ?? 1) * MM_TO_PX * scale}px`,
    paddingRight: `${(cell.style?.padding?.right ?? 1.5) * MM_TO_PX * scale}px`,
    paddingBottom: `${(cell.style?.padding?.bottom ?? 1) * MM_TO_PX * scale}px`,
    paddingLeft: `${(cell.style?.padding?.left ?? 1.5) * MM_TO_PX * scale}px`,
    textAlign: cell.style?.textAlign,
    alignContent: verticalAlignToContent(cell.style?.verticalAlign),
    overflow: 'hidden',
    whiteSpace: cell.style?.wrap ? 'pre-wrap' : 'nowrap',
    textOverflow: cell.style?.wrap ? undefined : 'ellipsis',
    wordBreak: cell.style?.wrap ? 'break-word' : undefined,
    boxSizing: 'border-box',
  };
}

function verticalAlignToContent(value?: 'top' | 'middle' | 'bottom'): string | undefined {
  if (value === 'middle') return 'center';
  if (value === 'bottom') return 'end';
  return undefined;
}

function lineDashArray(style?: 'solid' | 'dashed' | 'dotted'): string | undefined {
  if (style === 'dashed') return '6 4';
  if (style === 'dotted') return '1 3';
  return undefined;
}
