import {
  formatValue,
  type Band,
  type BandType,
  type ComponentType,
  type Page,
  type PanelComponent,
  type ReportComponent,
  type ReportTemplate,
  type TableComponent,
} from '@report-designer/core';
import { hasChartRenderer } from '@report-designer/viewer';
import type { TableCellSelection } from '../../store/designer-store';
import { normalizeTable } from '../../table/table-structure';
import { createDefaultComponent, createFieldExpressionComponent, createTextExpressionComponent } from '../../component-factory';
import { createArrayPathOptions } from '../../data-source-paths';
import { formatDataFieldExpression, formatGroupDisplayLabel } from '../../data-source-fields';
import { BAND_COLORS, BAND_LABEL_KEYS, SUPPORTED_INSERT_BAND_TYPES } from '../../band-metadata';
import type { ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { previewReportExpression } from '../../expression/expression-preview';
import { buildEventEditorDataContext } from '../events/event-editor-utils';
import { openEventEditorDialog } from '../events/eventEditorDialog';
import { openExpressionEditorDialog } from '../expressionEditorDialog';
import { attachExpressionAutocomplete, createExpressionFieldControl } from '../expression/expressionFieldControl';
import { openPageSetupDialog } from '../dialogs/pageSetupDialog';
import { openReportCheckerDialog } from '../dialogs/reportCheckerDialog';
import { createRichTextInlineEditor, type RichTextInlineEditorInstance } from '../richtext/richTextInlineEditor';
import { saveTemplate, type DesignerSaveHandler } from '../template-save';
import { applyStyles, DisposableStore, h, type DesignerContext } from '../../ui/dom';
import {
  createButton,
  createFormItem,
  createSelect,
  openFloatingMenu,
  openModal,
  showToast,
  type ContextMenuEntry,
} from '../../ui/controls';
import type { DesignerIconName } from '../../ui/icons';
import {
  createComponentBorderOverlay,
  getCompBoxStyle,
  MM_TO_PX,
  mmToPx,
  renderComponentCanvasContent,
  safeCssNumber,
} from './canvasPreviewRenderers';

const SNAP_THRESHOLD = 5;
const HANDLE_SIZE = 8;
const GRID_MM = 5;
const BAND_HEADER_MM = 7;
const RULER_SIZE = 24;
const DRAG_THRESHOLD = 3;

type ResizeHandle = 'nw' | 'n' | 'ne' | 'w' | 'e' | 'sw' | 's' | 'se';
const RESIZE_HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'];

type InteractionMode =
  | { type: 'idle' }
  | {
      type: 'move';
      compIds: string[];
      bandMap: Record<string, string>;
      origPositions: Record<string, { x: number; y: number }>;
      startClientX: number;
      startClientY: number;
      dragStarted: boolean;
      clickedCompId?: string;
      clickedWithoutModifier?: boolean;
      altClone?: boolean;
    }
  | { type: 'resize'; compId: string; bandId: string; handle: ResizeHandle; startX: number; startY: number; origX: number; origY: number; origW: number; origH: number }
  | { type: 'table-cell-select'; tableId: string; bandId: string; startRow: number; startColumn: number; lastRow: number; lastColumn: number }
  | { type: 'table-cell-resize'; tableId: string; bandId: string; row: number; column: number; startX: number; origWidth: number; anchorLeftPx: number; previewWidth?: number }
  | { type: 'table-row-resize'; tableId: string; bandId: string; row: number; startY: number; origHeight: number; anchorTopPx: number; previewHeight?: number }
  | { type: 'drag-guide'; orientation: 'horizontal' | 'vertical'; positionMm: number }
  | { type: 'move-guide'; guideId: string; orientation: 'horizontal' | 'vertical'; origPositionMm: number; positionMm: number }
  | { type: 'pan'; startClientX: number; startClientY: number; origScrollLeft: number; origScrollTop: number }
  | { type: 'select'; startX: number; startY: number; additive: boolean; baseSelectedIds: string[] }
  | { type: 'create-component'; compType: ComponentType; bandId: string; startX: number; startY: number; bandVisualTopPx: number; marginLeftPx: number; marginTopPx: number }
  | { type: 'band-resize'; bandId: string; startY: number; origHeight: number }
  | { type: 'band-sort'; bandId: string; startClientY: number; startPointerContentY: number; startVisualTop: number; fromIndex: number; targetIndex: number; dragStarted: boolean };

interface BandLayout {
  band: Band;
  cumY: number;
  visualY: number;
}

interface GuideLine {
  type: 'horizontal' | 'vertical';
  position: number;
}

function pxToMm(px: number, zoom = 1): number {
  return Math.round((px / (MM_TO_PX * zoom)) * 10) / 10;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable || target.closest('[contenteditable="true"]')) return true;
  if (target.closest('[role="textbox"]')) return true;
  return Boolean(target.closest('.rd-ui-modal-backdrop'));
}

function getHandlePos(handle: ResizeHandle, w: number, hVal: number): Record<string, number> {
  const half = HANDLE_SIZE / 2;
  switch (handle) {
    case 'nw': return { left: -half, top: -half };
    case 'n': return { left: w / 2 - half, top: -half };
    case 'ne': return { right: -half, top: -half };
    case 'w': return { left: -half, top: hVal / 2 - half };
    case 'e': return { right: -half, top: hVal / 2 - half };
    case 'sw': return { left: -half, bottom: -half };
    case 's': return { left: w / 2 - half, bottom: -half };
    case 'se': return { right: -half, bottom: -half };
  }
}

function getCursorForHandle(handle: ResizeHandle): string {
  return { nw: 'nw-resize', n: 'n-resize', ne: 'ne-resize', w: 'w-resize', e: 'e-resize', sw: 'sw-resize', s: 's-resize', se: 'se-resize' }[handle];
}

function findPanelDropTarget(band: Band, xMm: number, yMm: number): { panelId: string; xMm: number; yMm: number } | null {
  const panels = band.components
    .filter((component): component is PanelComponent => component.type === 'panel')
    .slice()
    .sort((a, b) => (b.zOrder ?? 0) - (a.zOrder ?? 0));

  for (const panel of panels) {
    if (xMm >= panel.x && xMm <= panel.x + panel.width && yMm >= panel.y && yMm <= panel.y + panel.height) {
      const padding = panel.padding ?? { top: 0, right: 0, bottom: 0, left: 0 };
      const contentWidth = Math.max(0, panel.width - padding.left - padding.right);
      const contentHeight = Math.max(0, panel.height - padding.top - padding.bottom);
      return {
        panelId: panel.id,
        xMm: Math.max(0, Math.min(contentWidth, Math.round((xMm - panel.x - padding.left) * 10) / 10)),
        yMm: Math.max(0, Math.min(contentHeight, Math.round((yMm - panel.y - padding.top) * 10) / 10)),
      };
    }
  }
  return null;
}

function snapMmToGrid(valueMm: number, gridSizeMm: number, enabled: boolean): number {
  if (!enabled) return Math.round(valueMm * 10) / 10;
  const step = Math.max(0.5, gridSizeMm || GRID_MM);
  return Math.round(Math.round(valueMm / step) * step * 10) / 10;
}

function computeGuides(
  compId: string,
  xMm: number,
  pageYMm: number,
  wMm: number,
  hMm: number,
  others: Array<{ id: string; x: number; pageY: number; w: number; h: number }>,
  userGuidePositions: { horizontal: number[]; vertical: number[] } = { horizontal: [], vertical: [] },
  excludeIds?: Set<string>,
): { guides: GuideLine[]; snapX?: number; snapY?: number } {
  const guides: GuideLine[] = [];
  let bestDxPx = SNAP_THRESHOLD + 1;
  let bestDyPx = SNAP_THRESHOLD + 1;
  let snapX: number | undefined;
  let snapY: number | undefined;
  let snapGuideX: number | undefined;
  let snapGuideY: number | undefined;

  const trySnapX = (targetMm: number, offsetMm: number) => {
    const diffPx = Math.abs(mmToPx(xMm + offsetMm) - mmToPx(targetMm));
    if (diffPx <= SNAP_THRESHOLD && diffPx < bestDxPx) {
      bestDxPx = diffPx;
      snapX = Math.max(0, Math.round((targetMm - offsetMm) * 10) / 10);
      snapGuideX = mmToPx(targetMm);
    }
  };
  const trySnapY = (targetMm: number, offsetMm: number) => {
    const diffPx = Math.abs(mmToPx(pageYMm + offsetMm) - mmToPx(targetMm));
    if (diffPx <= SNAP_THRESHOLD && diffPx < bestDyPx) {
      bestDyPx = diffPx;
      snapY = Math.round((targetMm - offsetMm) * 10) / 10;
      snapGuideY = mmToPx(targetMm);
    }
  };

  for (const o of others) {
    if (o.id === compId || excludeIds?.has(o.id)) continue;
    trySnapY(o.pageY, 0);
    trySnapY(o.pageY + o.h, hMm);
    trySnapY(o.pageY + o.h / 2, hMm / 2);
    trySnapY(o.pageY + o.h, 0);
    trySnapY(o.pageY, hMm);

    trySnapX(o.x, 0);
    trySnapX(o.x + o.w, wMm);
    trySnapX(o.x + o.w / 2, wMm / 2);
    trySnapX(o.x + o.w, 0);
    trySnapX(o.x, wMm);
  }

  for (const gx of userGuidePositions.vertical) {
    trySnapX(gx, 0);
    trySnapX(gx, wMm);
    trySnapX(gx, wMm / 2);
  }
  for (const gy of userGuidePositions.horizontal) {
    trySnapY(gy, 0);
    trySnapY(gy, hMm);
    trySnapY(gy, hMm / 2);
  }

  if (snapGuideX !== undefined) guides.push({ type: 'vertical', position: snapGuideX });
  if (snapGuideY !== undefined) guides.push({ type: 'horizontal', position: snapGuideY });
  return { guides, snapX, snapY };
}

function formatBandTitle(
  baseLabel: string,
  labelIndex: number,
  band: Band,
  dataSources: ReportTemplate['dataSources'] = [],
): string {
  const bandLabel = `${baseLabel}${labelIndex}`;
  if (band.type !== 'data' && band.type !== 'hierarchicalData') return bandLabel;
  const ds = band.dataBand?.dataSourceId ?? band.dataSource;
  if (!ds) return bandLabel;
  const displayDs = formatGroupDisplayLabel(dataSources, ds);
  return `${bandLabel}; 数据源: ${displayDs}`;
}

function getBandReorderTargetIndex(bandLayouts: BandLayout[], draggedBandId: string, pointerContentY: number): number {
  const withoutDragged = bandLayouts.filter(item => item.band.id !== draggedBandId);
  let targetIndex = 0;
  for (const item of withoutDragged) {
    const centerY = mmToPx(item.visualY + (BAND_HEADER_MM + item.band.height) / 2);
    if (pointerContentY > centerY) targetIndex += 1;
  }
  return targetIndex;
}

function getBandReorderLineTop(bandLayouts: BandLayout[], draggedBandId: string, targetIndex: number): number {
  const withoutDragged = bandLayouts.filter(item => item.band.id !== draggedBandId);
  if (withoutDragged.length === 0 || targetIndex <= 0) return 0;
  const previous = withoutDragged[Math.min(targetIndex - 1, withoutDragged.length - 1)];
  return mmToPx(previous.visualY + BAND_HEADER_MM + previous.band.height);
}

function updateTableCellText(table: TableComponent, rowIndex: number, columnIndex: number, text: string): TableComponent {
  const normalized = normalizeTable(table);
  return {
    ...normalized,
    rows: normalized.rows?.map((row, rIdx) => (
      rIdx !== rowIndex
        ? row
        : {
            ...row,
            cells: row.cells.map((cell, cIdx) => (cIdx === columnIndex ? { ...cell, text } : cell)),
          }
    )),
  };
}

export interface CanvasViewOptions {
  className?: string;
  enableCharts?: boolean;
  expressionExtensions?: ExpressionCatalogExtensions;
  onSave?: DesignerSaveHandler;
}

export interface CanvasViewInstance {
  readonly element: HTMLDivElement;
  update: (options: Partial<CanvasViewOptions>) => void;
  scrollToComponent: (componentId: string) => void;
  destroy: () => void;
}

export function createCanvasView(
  ctx: DesignerContext,
  initialOptions: CanvasViewOptions = {},
): CanvasViewInstance {
  const disposables = new DisposableStore();
  let options: CanvasViewOptions = { ...initialOptions };
  let mode: InteractionMode = { type: 'idle' };
  let selBox: { x: number; y: number; w: number; h: number } | null = null;
  let guides: GuideLine[] = [];
  let bandReorderTarget: { bandId: string; targetIndex: number } | null = null;
  let bandDragPreview: { bandId: string; top: number } | null = null;
  let componentMoveTargetBandId: string | null = null;
  let tableCellClipboardText: string | null = null;
  let activeDropTargetEl: HTMLElement | null = null;
  let tableResizeGuideEl: HTMLDivElement | null = null;
  let pendingRafMove: number | null = null;
  let latestMoveEvent: MouseEvent | null = null;

  // Inline editing state
  let editingCompId: string | null = null;
  let editingBandId: string | null = null;
  let editingKind: 'text' | 'richtext' | 'tableCell' | null = null;
  let editingCell: TableCellSelection | null = null;
  let editText = '';
  let editOriginalText = '';
  let activeInlineDetachAc: (() => void) | null = null;
  let activeRichTextEditor: RichTextInlineEditorInstance | null = null;
  let activeRichTextModalClose: (() => void) | null = null;

  let pageEl: HTMLDivElement | null = null;
  let rulerCursorH: HTMLDivElement | null = null;
  let rulerCursorV: HTMLDivElement | null = null;
  let dragGuidePreview: { orientation: 'horizontal' | 'vertical'; positionMm: number } | null = null;
  let spacePressed = false;

  const clearDropHighlight = () => {
    if (activeDropTargetEl) {
      activeDropTargetEl.classList.remove('rd-drop-target-active');
      activeDropTargetEl = null;
    }
  };

  const setDropHighlight = (el: HTMLElement | null) => {
    if (activeDropTargetEl === el) return;
    clearDropHighlight();
    if (el) {
      el.classList.add('rd-drop-target-active');
      activeDropTargetEl = el;
    }
  };

  const clearTableResizeGuide = () => {
    if (tableResizeGuideEl) {
      tableResizeGuideEl.remove();
      tableResizeGuideEl = null;
    }
  };

  const updateTableResizeGuide = (orientation: 'vertical' | 'horizontal', posPx: number) => {
    if (!pageEl) return;
    if (!tableResizeGuideEl || tableResizeGuideEl.parentElement !== pageEl) {
      clearTableResizeGuide();
      tableResizeGuideEl = h('div', {
        className: 'rd-table-resize-guide',
        style: { position: 'absolute', pointerEvents: 'none', zIndex: 9994 },
      });
      pageEl.appendChild(tableResizeGuideEl);
    }
    if (orientation === 'vertical') {
      applyStyles(tableResizeGuideEl, { left: `${Math.round(posPx)}px`, top: '0', bottom: '0', width: '2px', height: '100%' });
    } else {
      applyStyles(tableResizeGuideEl, { top: `${Math.round(posPx)}px`, left: '0', right: '0', height: '2px', width: '100%' });
    }
  };

  const buildLiveDataResolver = (band: Band): ((raw: string) => string) | undefined => {
    const st = ctx.store.getState();
    if (!st.liveDataPreview) return undefined;
    const dsKey = band.dataBand?.dataSourceId ?? band.dataSource;
    const cache = new Map<string, string>();

    return (raw: string) => {
      if (!raw || (!raw.includes('{') && !/\b(FORMAT|SUM|AVG|COUNT|MIN|MAX|IIF|ROUND|UPPER|LOWER|RMBUPPER|SWITCH)\s*\(/i.test(raw))) {
        return raw;
      }
      const cached = cache.get(raw);
      if (cached !== undefined) return cached;
      const result = previewReportExpression(raw, st.template, options.expressionExtensions, {
        dataSources: st.dataSources,
        rowIndex: 0,
        dataSourceId: dsKey,
      });
      const resolved = result.ok ? (result.value == null ? '' : String(result.value)) : raw;
      cache.set(raw, resolved);
      return resolved;
    };
  };

  const buildComponentLiveResolver = (
    bandResolver: ((raw: string) => string) | undefined,
    comp: ReportComponent,
  ): ((raw: string) => string) | undefined => {
    if (!bandResolver) return undefined;
    const fmt = (comp as any).format;
    if (!fmt || fmt.type === 'none') return bandResolver;
    return (raw: string) => {
      const resolved = bandResolver(raw);
      if (resolved === raw && raw.includes('{')) return resolved;
      try {
        return formatValue(resolved, fmt);
      } catch {
        return resolved;
      }
    };
  };

  const root = h('div', {
    className: options.className ? `rd-canvas-scroll ${options.className}` : 'rd-canvas-scroll',
    attrs: { 'data-testid': 'designer-canvas' },
    style: {
      position: 'relative',
      width: '100%',
      height: '100%',
      overflow: 'auto',
      backgroundColor: '#dfe4eb',
      userSelect: 'none',
    },
  });

  const getCurrentPage = (): Page | undefined => {
    const st = ctx.store.getState();
    return st.template.pages.find(p => p.id === st.currentPageId) ?? st.template.pages[0];
  };

  const getBandLayouts = (page?: Page): BandLayout[] => {
    if (!page) return [];
    let cumY = 0;
    let visualY = 0;
    return page.bands.map(band => {
      const r = { band, cumY, visualY };
      cumY += band.height;
      visualY += band.height + BAND_HEADER_MM;
      return r;
    });
  };

  const getPointerContentY = (clientY: number): number => {
    const page = getCurrentPage();
    if (!pageEl || !page) return 0;
    const zoom = ctx.store.getState().zoom;
    const rect = pageEl.getBoundingClientRect();
    const marginTop = mmToPx(page.margins?.top ?? 0);
    return (clientY - rect.top) / zoom - marginTop;
  };

  const findBandAtComponentCenter = (bandLayouts: BandLayout[], sourceBandId: string, compY: number, compH: number): BandLayout | null => {
    const src = bandLayouts.find(item => item.band.id === sourceBandId);
    if (!src) return null;
    const centerY = src.visualY + BAND_HEADER_MM + compY + compH / 2;
    return bandLayouts.find(item => {
      const bandTop = item.visualY;
      const bandBottom = item.visualY + BAND_HEADER_MM + item.band.height;
      return centerY >= bandTop && centerY <= bandBottom;
    }) ?? null;
  };

  const convertComponentYToBand = (bandLayouts: BandLayout[], sourceBandId: string, targetBandId: string, compY: number): number => {
    const src = bandLayouts.find(item => item.band.id === sourceBandId);
    const dst = bandLayouts.find(item => item.band.id === targetBandId);
    if (!src || !dst) return compY;
    const pageTop = src.visualY + BAND_HEADER_MM + compY;
    const dstBodyTop = dst.visualY + BAND_HEADER_MM;
    return Math.max(0, Math.round((pageTop - dstBodyTop) * 10) / 10);
  };

  const cleanupInlineAutocomplete = () => {
    activeInlineDetachAc?.();
    activeInlineDetachAc = null;
  };

  const cancelInlineEdit = () => {
    cleanupInlineAutocomplete();
    editingCompId = null;
    editingBandId = null;
    editingKind = null;
    editingCell = null;
    editText = '';
    editOriginalText = '';
    render();
  };

  const finishTextEdit = (bandId: string, compId: string, text: string) => {
    const wasEditing = editingCompId === compId && editingKind === 'text';
    cleanupInlineAutocomplete();
    editingCompId = null;
    editingBandId = null;
    editingKind = null;
    const prevText = editOriginalText;
    editOriginalText = '';
    if (wasEditing && text !== prevText) {
      const st = ctx.store.getState();
      if (st.currentPageId) {
        st.updateComponent(st.currentPageId, bandId, compId, { text });
      }
    }
    render();
  };

  const finishTableCellEdit = (text: string) => {
    if (!editingCell) return;
    const cellSel = editingCell;
    const prevText = editOriginalText;
    cleanupInlineAutocomplete();
    editingCompId = null;
    editingBandId = null;
    editingKind = null;
    editingCell = null;
    editOriginalText = '';
    if (text !== prevText) {
      const st = ctx.store.getState();
      const page = getCurrentPage();
      const band = page?.bands.find(b => b.id === cellSel.bandId);
      const table = band?.components.find(c => c.id === cellSel.tableId && c.type === 'table') as TableComponent | undefined;
      if (page && table) {
        const nextTable = updateTableCellText(table, cellSel.startRow, cellSel.startColumn, text);
        st.updateComponent(page.id, cellSel.bandId, table.id, { rows: nextTable.rows });
      }
    }
    render();
  };

  const commitActiveInlineEdit = () => {
    if (editingKind === 'text' && editingCompId && editingBandId) {
      finishTextEdit(editingBandId, editingCompId, editText);
    } else if (editingKind === 'tableCell' && editingCell) {
      finishTableCellEdit(editText);
    }
  };

  const startTextInlineEdit = (bandId: string, comp: ReportComponent) => {
    commitActiveInlineEdit();
    editingCompId = comp.id;
    editingBandId = bandId;
    editingKind = 'text';
    editText = (comp as any).text ?? '';
    editOriginalText = editText;
    render();
  };

  const startTableCellInlineEdit = (selection: TableCellSelection, initialText: string) => {
    commitActiveInlineEdit();
    editingCompId = selection.tableId;
    editingBandId = selection.bandId;
    editingKind = 'tableCell';
    editingCell = selection;
    editText = initialText;
    editOriginalText = initialText;
    render();
  };

  const openRichTextModal = (bandId: string, comp: ReportComponent) => {
    activeRichTextEditor?.destroy();
    activeRichTextModalClose?.();

    const st = ctx.store.getState();
    let modalClose = () => {};
    const editor = createRichTextInlineEditor({
      ctx,
      html: (comp as any).html || '',
      document: (comp as any).document,
      fonts: st.template.fonts,
      i18n: ctx.getI18n(),
      onSave: ({ html, document: richDoc }) => {
        if (st.currentPageId) {
          ctx.store.getState().updateComponent(st.currentPageId, bandId, comp.id, { html, document: richDoc });
        }
        editor.destroy();
        activeRichTextEditor = null;
        modalClose();
      },
      onCancel: () => {
        editor.destroy();
        activeRichTextEditor = null;
        modalClose();
      },
    });
    activeRichTextEditor = editor;
    const bodyHost = h('div', { style: { height: 340 } }, editor.element);
    const modal = openModal({
      title: ctx.t('richText.edit'),
      width: 680,
      body: bodyHost,
      onClose: () => {
        editor.destroy();
        activeRichTextEditor = null;
        modal.close();
      },
    });
    modalClose = () => modal.close();
    activeRichTextModalClose = modalClose;
  };

  const openBandQuickWizard = (band: Band) => {
    const isEn = ctx.getLocale() === 'en-US';
    const lbl = (zh: string, en: string) => (isEn ? en : zh);
    const stNow = ctx.store.getState();
    const page = getCurrentPage();
    if (!page) return;
    if (band.type !== 'data' && band.type !== 'hierarchicalData' && band.type !== 'groupHeader') return;
    const form = h('div', { className: 'rd-ui-form' });
    let nextDs = band.dataBand?.dataSourceId ?? band.dataSource ?? '';
    let nextFilter = band.dataBand?.filterExpression ?? '';
    let nextGroupExpr = band.group?.conditionExpression ?? band.groupField ?? '';
    let nextGroupSort: 'none' | 'asc' | 'desc' = band.group?.sortDirection ?? 'none';

    if (band.type === 'data' || band.type === 'hierarchicalData') {
      const dsOptions = createArrayPathOptions(stNow.template.dataSources, stNow.dataSources, nextDs ? [nextDs] : []);
      form.appendChild(
        createFormItem(
          lbl('数据源', 'Data Source'),
          createSelect({
            ariaLabel: lbl('数据源', 'Data Source'),
            value: nextDs || undefined,
            allowClear: true,
            options: dsOptions,
            onChange: v => { nextDs = v ?? ''; },
          }),
        ),
      );
      const filterCtrl = createExpressionFieldControl({
        ctx,
        value: nextFilter,
        title: lbl('过滤表达式', 'Filter Expression'),
        ariaLabel: lbl('过滤表达式', 'Filter Expression'),
        placeholder: 'e.g. {amount} > 100',
        mode: 'expression',
        preferredDataSourceId: nextDs || undefined,
        expressionExtensions: options.expressionExtensions,
        onChange: v => { nextFilter = v; },
      });
      form.appendChild(createFormItem(lbl('过滤表达式', 'Filter Expression'), filterCtrl));
    } else {
      const groupCtrl = createExpressionFieldControl({
        ctx,
        value: nextGroupExpr,
        title: lbl('分组表达式', 'Group Expression'),
        ariaLabel: lbl('分组表达式', 'Group Expression'),
        placeholder: 'e.g. {category}',
        mode: 'expression',
        expressionExtensions: options.expressionExtensions,
        onChange: v => { nextGroupExpr = v; },
      });
      form.appendChild(createFormItem(lbl('分组表达式', 'Group Expression'), groupCtrl));
      form.appendChild(
        createFormItem(
          lbl('分组排序', 'Group Sort'),
          createSelect<'none' | 'asc' | 'desc'>({
            ariaLabel: lbl('分组排序', 'Group Sort'),
            value: nextGroupSort,
            searchable: false,
            options: [
              { value: 'none', label: lbl('不排序', 'None') },
              { value: 'asc', label: lbl('升序', 'Ascending') },
              { value: 'desc', label: lbl('降序', 'Descending') },
            ],
            onChange: v => { if (v) nextGroupSort = v; },
          }),
        ),
      );
    }

    const modal = openModal({
      title: band.type === 'groupHeader' ? lbl('分组带快速配置', 'Group Band Setup') : lbl('数据带快速配置', 'Data Band Setup'),
      width: 420,
      body: form,
      onClose: () => modal.close(),
      footer: [
        createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
        createButton({
          label: lbl('确定', 'Apply'),
          variant: 'primary',
          onClick: () => {
            if (band.type === 'groupHeader') {
              ctx.store.getState().updateBand(page.id, band.id, {
                group: { ...(band.group ?? {}), conditionExpression: nextGroupExpr || undefined, sortDirection: nextGroupSort },
              });
            } else {
              ctx.store.getState().updateBand(page.id, band.id, {
                dataSource: nextDs || undefined,
                dataBand: { ...(band.dataBand ?? {}), dataSourceId: nextDs || undefined, filterExpression: nextFilter || undefined },
              });
            }
            modal.close();
          },
        }),
      ],
    });
  };

  const openComponentContextMenu = (
    x: number,
    y: number,
    selectedComp?: ReportComponent,
    tableCell?: { row: number; column: number },
    bandIdForComp?: string,
    canvasPointMm?: { bandId: string; xMm: number; yMm: number },
  ) => {
    const t = ctx.t;
    const isEn = ctx.getLocale() === 'en-US';
    const lbl = (zh: string, en: string) => (isEn ? en : zh);
    const st = ctx.store.getState();
    const page = getCurrentPage();
    const hasSelection = st.selectedComponentIds.length > 0;
    const hasMulti = st.selectedComponentIds.length >= 2;
    const hasDist = st.selectedComponentIds.length >= 3;
    const hasClipboard = st.clipboard.length > 0;
    const hasFormatPainter = Boolean(st.formatPainterStyle);
    const isTableCellMenu = selectedComp?.type === 'table' && Boolean(tableCell);
    const fontInfo = st.getSelectedFont();
    const textAlign = st.getSelectedTextAlign();

    const commonEdit: ContextMenuEntry[] = [
      { key: 'cut', label: t('contextMenu.cut'), icon: 'cut', shortcut: 'Ctrl+X', disabled: !hasSelection, onClick: () => st.cutSelected() },
      { key: 'copy', label: t('contextMenu.copy'), icon: 'copy', shortcut: 'Ctrl+C', disabled: !hasSelection, onClick: () => st.copySelected() },
      { key: 'paste', label: t('contextMenu.paste'), icon: 'paste', shortcut: 'Ctrl+V', disabled: !hasClipboard, onClick: () => st.pasteClipboard() },
    ];

    // Empty page / band area right-click menu
    if (!selectedComp && !isTableCellMenu) {
      const targetBandId = canvasPointMm?.bandId ?? page?.bands.find(b => b.type === 'data')?.id ?? page?.bands[0]?.id;
      const insertAtPoint = (type: ComponentType) => {
        if (!page || !targetBandId) return;
        const comp = createDefaultComponent(type, canvasPointMm?.xMm ?? 10, canvasPointMm?.yMm ?? 6);
        st.addComponent(page.id, targetBandId, comp);
        st.selectBand(null);
        st.selectComponents([comp.id]);
      };
      const chartsEnabled = options.enableCharts ?? hasChartRenderer();
      const quickCompEntries: ContextMenuEntry[] = [
        { key: 'ins-text', label: lbl('文本框', 'Text'), icon: 'fontSize', onClick: () => insertAtPoint('text') },
        { key: 'ins-table', label: lbl('表格', 'Table'), icon: 'table', onClick: () => insertAtPoint('table') },
        { key: 'ins-image', label: lbl('图片', 'Image'), icon: 'picture', onClick: () => insertAtPoint('image') },
        ...(chartsEnabled
          ? [{ key: 'ins-chart', label: lbl('图表', 'Chart'), icon: 'barChart' as DesignerIconName, onClick: () => insertAtPoint('chart') }]
          : []),
        { key: 'ins-crosstab', label: lbl('交叉透视表', 'Cross-Tab'), icon: 'crosstab', onClick: () => insertAtPoint('crosstab') },
        { key: 'ins-sparkline', label: lbl('迷你图', 'Sparkline'), icon: 'sparkline', onClick: () => insertAtPoint('sparkline') },
        { key: 'ins-gauge', label: lbl('仪表盘', 'Gauge'), icon: 'gauge', onClick: () => insertAtPoint('gauge') },
        { type: 'divider', key: 'ins-d1' },
        { key: 'ins-barcode', label: lbl('条形码', 'Barcode'), icon: 'barcode', onClick: () => insertAtPoint('barcode') },
        { key: 'ins-qrcode', label: lbl('二维码', 'QR Code'), icon: 'qrcode', onClick: () => insertAtPoint('qrcode') },
        { key: 'ins-line', label: lbl('线条', 'Line'), icon: 'line', onClick: () => insertAtPoint('line') },
        { key: 'ins-shape', label: lbl('形状', 'Shape'), icon: 'border', onClick: () => insertAtPoint('shape') },
      ];
      const bandInsertEntries: ContextMenuEntry[] = SUPPORTED_INSERT_BAND_TYPES.map((type: BandType) => ({
        key: `ins-band-${type}`,
        label: t(BAND_LABEL_KEYS[type]),
        onClick: () => {
          if (!page) return;
          const afterId = targetBandId ?? page.bands[page.bands.length - 1]?.id ?? '';
          st.insertBandAfter(page.id, afterId, type);
        },
      }));
      const emptyItems: ContextMenuEntry[] = [
        { key: 'paste', label: t('contextMenu.paste'), icon: 'paste', shortcut: 'Ctrl+V', disabled: !hasClipboard, onClick: () => st.pasteClipboard() },
        { type: 'divider', key: 'ed1' },
        { key: 'insertComp', label: lbl('在此处插入组件', 'Insert Component Here'), icon: 'plus', children: quickCompEntries },
        { key: 'insertBand', label: lbl('插入带区', 'Insert Band'), icon: 'apartment', children: bandInsertEntries },
        { type: 'divider', key: 'ed2' },
        {
          key: 'selectAll',
          label: lbl('全选当前页组件', 'Select All'),
          icon: 'appstore',
          shortcut: 'Ctrl+A',
          onClick: () => { if (page) st.selectComponents(page.bands.flatMap(b => b.components.map(c => c.id))); },
        },
        { key: 'grid', label: lbl('显示画布网格', 'Show Grid'), checked: st.gridVisible !== false, onClick: () => st.setGridVisible(!(st.gridVisible !== false)) },
        { key: 'snap', label: lbl('开启网格吸附', 'Snap to Grid'), checked: st.snapToGrid !== false, onClick: () => st.setSnapToGrid(!(st.snapToGrid !== false)) },
        { type: 'divider', key: 'ed3' },
        { key: 'pageSetup', label: lbl('页面设置...', 'Page Setup...'), icon: 'setting', onClick: () => openPageSetupDialog(ctx) },
        { key: 'checker', label: lbl('报表体检...', 'Report Checker...'), icon: 'checker', onClick: () => openReportCheckerDialog(ctx) },
      ];
      openFloatingMenu({ x, y, items: emptyItems, testId: 'designer-context-menu' });
      return;
    }

    const items: ContextMenuEntry[] = isTableCellMenu && tableCell
      ? [
          {
            key: 'editCellText',
            label: lbl('编辑单元格文本', 'Edit Cell Text'),
            icon: 'edit',
            shortcut: 'F2',
            onClick: () => {
              const tbl = selectedComp as TableComponent;
              const cell = normalizeTable(tbl).rows?.[tableCell.row]?.cells[tableCell.column];
              startTableCellInlineEdit(
                { tableId: tbl.id, bandId: bandIdForComp ?? '', startRow: tableCell.row, startColumn: tableCell.column, endRow: tableCell.row, endColumn: tableCell.column },
                cell?.text ?? '',
              );
            },
          },
          {
            key: 'editCellExpr',
            label: lbl('编辑单元格表达式...', 'Cell Expression...'),
            icon: 'fontSize',
            onClick: () => {
              const tbl = selectedComp as TableComponent;
              const cell = normalizeTable(tbl).rows?.[tableCell.row]?.cells[tableCell.column];
              openExpressionEditorDialog({
                ctx,
                title: lbl('单元格表达式', 'Cell Expression'),
                value: cell?.text ?? '',
                expressionExtensions: options.expressionExtensions,
                onConfirm: text => ctx.store.getState().updateSelectedTableCell({ text }),
              });
            },
          },
          { type: 'divider', key: 'd0' },
          {
            key: 'cutCell',
            label: lbl('剪切单元格文本', 'Cut Cell Text'),
            icon: 'cut',
            shortcut: 'Ctrl+X',
            onClick: () => {
              const tbl = selectedComp as TableComponent;
              const cell = normalizeTable(tbl).rows?.[tableCell.row]?.cells[tableCell.column];
              tableCellClipboardText = cell?.text ?? '';
              st.clearSelectedTableCellRange();
            },
          },
          {
            key: 'copyCell',
            label: lbl('复制单元格文本', 'Copy Cell Text'),
            icon: 'copy',
            shortcut: 'Ctrl+C',
            onClick: () => {
              const tbl = selectedComp as TableComponent;
              const cell = normalizeTable(tbl).rows?.[tableCell.row]?.cells[tableCell.column];
              tableCellClipboardText = cell?.text ?? '';
            },
          },
          {
            key: 'pasteCell',
            label: lbl('粘贴单元格文本', 'Paste Cell Text'),
            icon: 'paste',
            shortcut: 'Ctrl+V',
            disabled: tableCellClipboardText === null,
            onClick: () => {
              if (tableCellClipboardText !== null) {
                st.updateSelectedTableCell({ text: tableCellClipboardText });
              }
            },
          },
          { key: 'clearCell', label: t('contextMenu.table.clearContent'), icon: 'clear', shortcut: 'Del', onClick: () => st.clearSelectedTableCellRange() },
          { type: 'divider', key: 'd2' },
          {
            key: 'insert',
            label: t('contextMenu.table.insert'),
            icon: 'plus',
            children: [
              { key: 'insertRowAbove', label: t('contextMenu.table.insertRowAboveExcel'), onClick: () => st.insertSelectedTableRow(tableCell.row - 1) },
              { key: 'insertRowBelow', label: t('contextMenu.table.insertRowBelowExcel'), onClick: () => st.insertSelectedTableRow(tableCell.row) },
              { key: 'insertColLeft', label: t('contextMenu.table.insertColumnLeftExcel'), onClick: () => st.insertSelectedTableColumn(tableCell.column - 1) },
              { key: 'insertColRight', label: t('contextMenu.table.insertColumnRightExcel'), onClick: () => st.insertSelectedTableColumn(tableCell.column) },
            ],
          },
          {
            key: 'deletePart',
            label: t('contextMenu.table.delete'),
            icon: 'delete',
            children: [
              { key: 'delRow', label: t('contextMenu.table.deleteCurrentRow'), onClick: () => st.deleteSelectedTableRow() },
              { key: 'delCol', label: t('contextMenu.table.deleteCurrentColumn'), onClick: () => st.deleteSelectedTableColumn() },
              { key: 'delTable', label: t('contextMenu.table.deleteTable'), danger: true, onClick: () => st.deleteSelected() },
            ],
          },
          {
            key: 'mergeCells',
            label: t('contextMenu.table.mergeCells'),
            icon: 'appstore',
            onClick: () => {
              const sel = ctx.store.getState().selectedTableCell;
              if (sel && (sel.startRow !== sel.endRow || sel.startColumn !== sel.endColumn)) {
                ctx.store.getState().mergeSelectedTableCellRange();
              } else {
                ctx.store.getState().mergeSelectedTableCellRight(tableCell.row, tableCell.column);
              }
            },
          },
          { key: 'splitCell', label: t('contextMenu.table.splitCell'), icon: 'partition', onClick: () => st.splitSelectedTableCell(tableCell.row, tableCell.column) },
          { type: 'divider', key: 'd3' },
          {
            key: 'cellAlign',
            label: lbl('对齐方式', 'Alignment'),
            icon: 'alignLeft',
            children: [
              { key: 'al-l', label: lbl('水平靠左', 'Align Left'), icon: 'alignLeft', checked: textAlign === 'left', onClick: () => st.updateSelectedTableCell({ textAlign: 'left' }) },
              { key: 'al-c', label: lbl('水平居中', 'Align Center'), icon: 'alignCenter', checked: textAlign === 'center', onClick: () => st.updateSelectedTableCell({ textAlign: 'center' }) },
              { key: 'al-r', label: lbl('水平靠右', 'Align Right'), icon: 'alignRight', checked: textAlign === 'right', onClick: () => st.updateSelectedTableCell({ textAlign: 'right' }) },
              { type: 'divider', key: 'al-d' },
              { key: 'va-t', label: lbl('顶端对齐', 'Top'), icon: 'valignTop', onClick: () => st.updateSelectedTableCell({ verticalAlign: 'top' }) },
              { key: 'va-m', label: lbl('垂直居中', 'Middle'), icon: 'valignMiddle', onClick: () => st.updateSelectedTableCell({ verticalAlign: 'middle' }) },
              { key: 'va-b', label: lbl('底端对齐', 'Bottom'), icon: 'valignBottom', onClick: () => st.updateSelectedTableCell({ verticalAlign: 'bottom' }) },
            ],
          },
          {
            key: 'cellBorder',
            label: lbl('快速边框', 'Quick Borders'),
            icon: 'borderOuter',
            children: [
              { key: 'cb-all', label: lbl('单元格全框线', 'All Borders'), onClick: () => st.updateSelectedTableCell({ border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } } }) },
              { key: 'cb-bottom', label: lbl('仅下边框', 'Bottom Border'), onClick: () => st.updateSelectedTableCell({ border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: false, right: false, bottom: true, left: false } } }) },
              { key: 'cb-none', label: lbl('无边框', 'No Border'), onClick: () => st.updateSelectedTableCell({ border: { style: 'none', width: 0, color: '#333333', sides: { top: false, right: false, bottom: false, left: false } } }) },
              { key: 'cb-inherit', label: lbl('恢复继承边框', 'Inherit Border'), onClick: () => st.updateSelectedTableCell({ border: undefined }) },
            ],
          },
          {
            key: 'cellFormat',
            label: lbl('数据格式', 'Data Format'),
            icon: 'fieldNumber',
            children: [
              { key: 'cf-none', label: lbl('常规 (无格式)', 'General'), onClick: () => st.updateSelectedTableCell({ format: { type: 'none' } }) },
              { key: 'cf-currency', label: lbl('货币 (¥1,234.56)', 'Currency'), onClick: () => st.updateSelectedTableCell({ format: { type: 'currency', currencySymbol: '¥', decimalDigits: 2, useGroupSeparator: true } }) },
              { key: 'cf-number', label: lbl('千分位数字 (1,234.56)', 'Number'), onClick: () => st.updateSelectedTableCell({ format: { type: 'number', decimalDigits: 2, useGroupSeparator: true } }) },
              { key: 'cf-percent', label: lbl('百分比 (25.6%)', 'Percent'), onClick: () => st.updateSelectedTableCell({ format: { type: 'percent', decimalDigits: 1, percentMultiplier: 100 } }) },
              { key: 'cf-date', label: lbl('日期 (yyyy-MM-dd)', 'Date'), onClick: () => st.updateSelectedTableCell({ format: { type: 'date', dateFormat: 'yyyy-MM-dd' } }) },
            ],
          },
          {
            key: 'cellStyle',
            label: t('contextMenu.table.cellStyle'),
            icon: 'formatPainter',
            children: [
              { key: 'copyStyle', label: t('contextMenu.table.copyStyle'), onClick: () => st.copySelectedTableCellStyle(tableCell.row, tableCell.column) },
              { key: 'pasteStyle', label: t('contextMenu.table.pasteStyle'), onClick: () => st.pasteSelectedTableCellStyle(tableCell.row, tableCell.column) },
              { key: 'clearStyle', label: t('contextMenu.table.clearStyle'), onClick: () => st.clearSelectedTableCellStyle(tableCell.row, tableCell.column) },
            ],
          },
          {
            key: 'tableTools',
            label: t('contextMenu.table.table'),
            icon: 'table',
            children: [
              { key: 'selWholeTable', label: lbl('选中整张表格', 'Select Whole Table'), icon: 'table', onClick: () => { st.selectTableCell(null); st.selectComponents([selectedComp.id]); } },
              { type: 'divider', key: 'tt-d1' },
              { key: 'eqCols', label: t('contextMenu.table.distributeColumns'), icon: 'colWidth', onClick: () => st.equalizeSelectedTableColumns() },
              { key: 'eqRows', label: t('contextMenu.table.distributeRows'), icon: 'colHeight', onClick: () => st.equalizeSelectedTableRows() },
              {
                key: 'toggleBorder',
                label: t('contextMenu.table.toggleBorder'),
                icon: 'borderOuter',
                onClick: () => {
                  const tbl = selectedComp as TableComponent;
                  const hasVisibleBorder = Boolean(
                    tbl.border && tbl.border.style !== 'none' && tbl.border.width > 0
                    && (tbl.border.sides.top || tbl.border.sides.right || tbl.border.sides.bottom || tbl.border.sides.left),
                  ) || (tbl.rows ?? []).some(row => (
                    (row.border && row.border.style !== 'none' && row.border.width > 0)
                    || row.cells.some(cell => cell.border && cell.border.style !== 'none' && cell.border.width > 0)
                  ));
                  const nextShow = !hasVisibleBorder;
                  const nextBorder = nextShow
                    ? {
                        style: (tbl.border?.style && tbl.border.style !== 'none' ? tbl.border.style : 'solid') as 'solid' | 'dashed' | 'dotted' | 'double',
                        width: tbl.border?.width && tbl.border.width > 0 ? tbl.border.width : 0.2,
                        color: tbl.border?.color || '#333333',
                        sides: { top: true, right: true, bottom: true, left: true },
                      }
                    : {
                        style: 'none' as const,
                        width: 0,
                        color: tbl.border?.color || '#333333',
                        sides: { top: false, right: false, bottom: false, left: false },
                      };
                  st.applySelectedTableBorder(nextBorder, { showBorder: nextShow, clearCellOverrides: true });
                },
              },
            ],
          },
        ]
      : [
          ...(selectedComp?.type === 'text' && page && bandIdForComp
            ? [
                {
                  key: 'editText',
                  label: lbl('编辑文本', 'Edit Text'),
                  icon: 'edit' as const,
                  shortcut: 'F2',
                  onClick: () => {
                    startTextInlineEdit(bandIdForComp, selectedComp);
                  },
                },
                {
                  key: 'editExpr',
                  label: lbl('编辑表达式...', 'Expression Editor...'),
                  icon: 'fontSize' as const,
                  onClick: () => openExpressionEditorDialog({
                    ctx,
                    title: lbl('文本表达式', 'Text Expression'),
                    value: (selectedComp as any).text ?? '',
                    expressionExtensions: options.expressionExtensions,
                    onConfirm: text => ctx.store.getState().updateComponent(page.id, bandIdForComp, selectedComp.id, { text }),
                  }),
                },
                { type: 'divider' as const, key: 'd-edit' },
              ]
            : selectedComp?.type === 'richtext' && bandIdForComp
              ? [
                  { key: 'editRich', label: t('richText.edit'), icon: 'edit' as const, onClick: () => openRichTextModal(bandIdForComp, selectedComp) },
                  { type: 'divider' as const, key: 'd-edit' },
                ]
              : []),
          ...commonEdit,
          { key: 'duplicate', label: t('contextMenu.duplicate'), icon: 'duplicate', shortcut: 'Ctrl+D', disabled: !hasSelection, onClick: () => st.duplicateSelected() },
          { type: 'divider', key: 'd1' },
          {
            key: 'formatPainterCopy',
            label: lbl('复制格式 (格式刷)', 'Copy Format'),
            icon: 'formatPainter',
            onClick: () => st.copyFormatPainter(),
          },
          ...(hasFormatPainter
            ? [{ key: 'formatPainterApply', label: lbl('粘贴格式到选中项', 'Paste Format'), icon: 'check' as const, onClick: () => st.applyFormatPainter() }]
            : []),
          {
            key: 'quickStyle',
            label: lbl('快速外观', 'Quick Style'),
            icon: 'palette',
            children: [
              { key: 'qs-bold', label: lbl('加粗', 'Bold'), icon: 'bold', shortcut: 'Ctrl+B', checked: Boolean(fontInfo?.bold), onClick: () => st.setFontBold(!fontInfo?.bold) },
              { key: 'qs-italic', label: lbl('斜体', 'Italic'), icon: 'italic', shortcut: 'Ctrl+I', checked: Boolean(fontInfo?.italic), onClick: () => st.toggleSelectedFontStyle('italic') },
              { key: 'qs-underline', label: lbl('下划线', 'Underline'), icon: 'underline', shortcut: 'Ctrl+U', checked: Boolean(fontInfo?.underline), onClick: () => st.toggleSelectedFontStyle('underline') },
              { type: 'divider', key: 'qs-d1' },
              { key: 'qs-al', label: lbl('左对齐', 'Align Left'), icon: 'alignLeft', checked: textAlign === 'left', onClick: () => st.setTextAlign('left') },
              { key: 'qs-ac', label: lbl('水平居中', 'Align Center'), icon: 'alignCenter', checked: textAlign === 'center', onClick: () => st.setTextAlign('center') },
              { key: 'qs-ar', label: lbl('右对齐', 'Align Right'), icon: 'alignRight', checked: textAlign === 'right', onClick: () => st.setTextAlign('right') },
              { type: 'divider', key: 'qs-d2' },
              { key: 'qs-border-on', label: lbl('添加全框线', 'All Borders'), icon: 'borderOuter', onClick: () => st.setBorderAll(true) },
              { key: 'qs-border-off', label: lbl('清除边框', 'Clear Borders'), icon: 'clear', onClick: () => st.setBorderAll(false) },
              ...(selectedComp?.style
                ? [
                    { type: 'divider' as const, key: 'qs-d3' },
                    { key: 'qs-unbind', label: lbl('解除样式锁定', 'Unbind Style'), icon: 'disconnect' as const, onClick: () => st.unbindSelectedStyle() },
                  ]
                : []),
            ],
          },
          {
            key: 'condFmt',
            label: lbl('条件格式...', 'Conditional Formatting...'),
            icon: 'partition',
            onClick: () => st.openConditionalFormatLibrary(),
          },
          { type: 'divider', key: 'd-arr' },
          {
            key: 'arrange',
            label: t('contextMenu.table.arrange'),
            icon: 'layout',
            disabled: !hasSelection,
            children: [
              { key: 'front', label: t('contextMenu.bringToFront'), icon: 'arrowUp', shortcut: 'Ctrl+Alt+↑', onClick: () => st.bringToFront() },
              { key: 'back', label: t('contextMenu.sendToBack'), icon: 'arrowDown', shortcut: 'Ctrl+Alt+↓', onClick: () => st.sendToBack() },
            ],
          },
          ...(hasMulti
            ? [{
                key: 'alignGroup',
                label: lbl('对齐与等大', 'Align & Size'),
                icon: 'alignLeft' as const,
                children: [
                  { key: 'al-left', label: lbl('左对齐', 'Align Left'), icon: 'alignLeft' as const, onClick: () => st.alignComponents('left') },
                  { key: 'al-ch', label: lbl('水平居中', 'Center Horizontally'), icon: 'alignCenter' as const, onClick: () => st.alignComponents('center-h') },
                  { key: 'al-right', label: lbl('右对齐', 'Align Right'), icon: 'alignRight' as const, onClick: () => st.alignComponents('right') },
                  { type: 'divider' as const, key: 'al-d1' },
                  { key: 'al-top', label: lbl('顶端对齐', 'Align Top'), icon: 'valignTop' as const, onClick: () => st.alignComponents('top') },
                  { key: 'al-cv', label: lbl('垂直居中', 'Center Vertically'), icon: 'valignMiddle' as const, onClick: () => st.alignComponents('center-v') },
                  { key: 'al-bottom', label: lbl('底端对齐', 'Align Bottom'), icon: 'valignBottom' as const, onClick: () => st.alignComponents('bottom') },
                  { type: 'divider' as const, key: 'al-d2' },
                  { key: 'sz-w', label: lbl('等宽', 'Same Width'), icon: 'colWidth' as const, onClick: () => st.sizeComponents('same-width') },
                  { key: 'sz-h', label: lbl('等高', 'Same Height'), icon: 'colHeight' as const, onClick: () => st.sizeComponents('same-height') },
                  { key: 'sz-b', label: lbl('相同尺寸', 'Same Size'), icon: 'compress' as const, onClick: () => st.sizeComponents('same-size') },
                  ...(hasDist
                    ? [
                        { type: 'divider' as const, key: 'al-d3' },
                        { key: 'dist-h', label: lbl('水平等距分布', 'Distribute Horizontally'), onClick: () => st.alignComponents('distribute-h') },
                        { key: 'dist-v', label: lbl('垂直等距分布', 'Distribute Vertically'), onClick: () => st.alignComponents('distribute-v') },
                      ]
                    : []),
                ],
              }]
            : []),
          ...(selectedComp
            ? [{
                key: 'toggleLock',
                label: selectedComp.locked ? lbl('解锁组件', 'Unlock Component') : lbl('锁定组件位置', 'Lock Component'),
                icon: (selectedComp.locked ? 'unlock' : 'lock') as DesignerIconName,
                onClick: () => st.updateSelectedComponentsBatch({ locked: !selectedComp.locked }),
              }]
            : []),
          ...(selectedComp && page && bandIdForComp
            ? [{
                key: 'compEvents',
                label: lbl('编辑脚本事件...', 'Edit Events...'),
                icon: 'edit' as const,
                onClick: () => openEventEditorDialog({
                  ctx,
                  targetType: 'component',
                  events: selectedComp.events,
                  dataContext: buildEventEditorDataContext(ctx.store.getState().template, { targetType: 'component', pageId: page.id, bandId: bandIdForComp, componentId: selectedComp.id }),
                  onSave: events => ctx.store.getState().replaceComponentEvents(page.id, bandIdForComp, selectedComp.id, events as any),
                }),
              }]
            : []),
          { type: 'divider', key: 'd2' },
          { key: 'delete', label: t('contextMenu.delete'), icon: 'delete', shortcut: 'Del', disabled: !hasSelection, danger: true, onClick: () => st.deleteSelected() },
        ];

    openFloatingMenu({ x, y, items, testId: 'designer-context-menu' });
  };

  const openBandContextMenu = (x: number, y: number, bandId: string) => {
    const t = ctx.t;
    const isEn = ctx.getLocale() === 'en-US';
    const lbl = (zh: string, en: string) => (isEn ? en : zh);
    const st = ctx.store.getState();
    const page = getCurrentPage();
    if (!page) return;
    const bandIndex = page.bands.findIndex(b => b.id === bandId);
    const band = page.bands[bandIndex];
    if (!band) return;

    const isConfigurable = band.type === 'data' || band.type === 'hierarchicalData' || band.type === 'groupHeader';
    const isEnabled = band.behavior?.enabled !== false;

    const insertAfterEntries: ContextMenuEntry[] = SUPPORTED_INSERT_BAND_TYPES.map((type: BandType) => ({
      key: `after-${type}`,
      label: t(BAND_LABEL_KEYS[type]),
      onClick: () => st.insertBandAfter(page.id, bandId, type),
    }));

    openFloatingMenu({
      x,
      y,
      testId: 'designer-band-context-menu',
      items: [
        ...(isConfigurable
          ? [
              { key: 'quickSetup', label: lbl('快速配置数据源/分组...', 'Quick Setup...'), icon: 'setting' as const, shortcut: '双击', onClick: () => openBandQuickWizard(band) },
              { type: 'divider' as const, key: 'bd0' },
            ]
          : []),
        { key: 'insertAfter', label: lbl('在下方插入带区', 'Insert Band Below'), icon: 'apartment', children: insertAfterEntries },
        { key: 'moveUp', label: lbl('上移带区', 'Move Band Up'), icon: 'arrowUp', disabled: bandIndex <= 0, onClick: () => st.moveBand(page.id, bandId, bandIndex - 1) },
        { key: 'moveDown', label: lbl('下移带区', 'Move Band Down'), icon: 'arrowDown', disabled: bandIndex >= page.bands.length - 1, onClick: () => st.moveBand(page.id, bandId, bandIndex + 1) },
        { type: 'divider', key: 'bd1' },
        { key: 'duplicate', label: t('contextMenu.band.copy'), icon: 'duplicate', onClick: () => st.duplicateBandAfter(page.id, bandId) },
        {
          key: 'fitHeight',
          label: lbl('自适应内容高度', 'Fit Height to Content'),
          icon: 'colHeight',
          disabled: band.components.length === 0,
          onClick: () => {
            const maxBottom = band.components.reduce((max, c) => Math.max(max, c.y + c.height), 6);
            st.resizeBand(page.id, bandId, Math.max(6, Math.round((maxBottom + 2) * 10) / 10), band.height);
          },
        },
        {
          key: 'toggleEnable',
          label: isEnabled ? lbl('禁用此带区', 'Disable Band') : lbl('启用此带区', 'Enable Band'),
          checked: isEnabled,
          onClick: () => st.updateBand(page.id, bandId, {
            behavior: {
              printOn: 'allPages',
              printIfEmpty: false,
              printOnAllPages: false,
              printAtBottom: false,
              ...(band.behavior ?? {}),
              enabled: !isEnabled,
            },
          }),
        },
        {
          key: 'bandEvents',
          label: lbl('编辑带区事件...', 'Edit Band Events...'),
          icon: 'edit',
          onClick: () => openEventEditorDialog({
            ctx,
            targetType: 'band',
            events: band.events,
            dataContext: buildEventEditorDataContext(ctx.store.getState().template, { targetType: 'band', pageId: page.id, bandId }),
            onSave: events => ctx.store.getState().replaceBandEvents(page.id, bandId, events as any),
          }),
        },
        { type: 'divider', key: 'bd2' },
        {
          key: 'clearBand',
          label: lbl('清空带区内组件', 'Clear Band Components'),
          icon: 'clear',
          disabled: band.components.length === 0,
          danger: true,
          onClick: () => st.updateBand(page.id, bandId, { components: [] }),
        },
        { key: 'delete', label: t('contextMenu.band.delete'), icon: 'delete', danger: true, onClick: () => st.deleteBand(page.id, bandId) },
      ],
    });
  };

  // Drag & Drop handlers on canvas
  const getDropPosition = (event: DragEvent) => {
    const page = getCurrentPage();
    if (!pageEl || !page) return null;
    const zoom = ctx.store.getState().zoom;
    const rect = pageEl.getBoundingClientRect();
    const pageX = pxToMm(event.clientX - rect.left, zoom);
    const pageY = pxToMm(event.clientY - rect.top, zoom);
    const margins = page.margins ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const printableWidth = Math.max(0, page.width - margins.left - margins.right);
    const xMm = Math.max(0, Math.min(printableWidth, Math.round((pageX - margins.left) * 10) / 10));
    const yMm = Math.round((pageY - margins.top) * 10) / 10;

    const bandLayouts = getBandLayouts(page);
    for (const { band, visualY } of bandLayouts) {
      const bodyTop = visualY + BAND_HEADER_MM;
      if (yMm >= visualY && yMm <= bodyTop + band.height) {
        const bandY = Math.max(0, Math.min(band.height, Math.round((yMm - bodyTop) * 10) / 10));
        const panelTarget = findPanelDropTarget(band, xMm, bandY);
        if (panelTarget) {
          return { targetBandId: band.id, targetPanelId: panelTarget.panelId, xMm: panelTarget.xMm, yMm: panelTarget.yMm };
        }
        return { targetBandId: band.id, xMm, yMm: bandY };
      }
    }
    const fallbackBand = page.bands.find(b => b.type === 'data') ?? page.bands[0];
    return fallbackBand ? { targetBandId: fallbackBand.id, xMm, yMm: 0 } : null;
  };

  const bindExpressionToExistingComponent = (
    pageId: string,
    bandId: string,
    comp: ReportComponent,
    expr: string,
    fieldType?: string,
  ): boolean => {
    const st = ctx.store.getState();
    switch (comp.type) {
      case 'text':
        st.updateComponent(pageId, bandId, comp.id, {
          text: expr,
          ...(fieldType === 'number' ? { textAlign: 'right' } : {}),
        });
        return true;
      case 'image':
        st.updateComponent(pageId, bandId, comp.id, { src: expr });
        return true;
      case 'barcode':
      case 'qrcode':
      case 'gauge':
        st.updateComponent(pageId, bandId, comp.id, { value: expr });
        return true;
      case 'checkbox':
        st.updateComponent(pageId, bandId, comp.id, { checked: expr });
        return true;
      case 'richtext': {
        const curHtml = String((comp as any).html || '');
        const nextHtml = curHtml ? `${curHtml} ${expr}` : `<p>${expr}</p>`;
        st.updateComponent(pageId, bandId, comp.id, { html: nextHtml });
        return true;
      }
      default:
        return false;
    }
  };

  disposables.on(root, 'dragover', (event: DragEvent) => {
    const types = Array.from(event.dataTransfer?.types ?? []).map(s => s.toLowerCase());
    if (types.includes('componenttype') || types.includes('fieldbinding') || types.includes('expressionbinding') || types.includes('arraypath')) {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      const targetEl = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(event.clientX, event.clientY) : null;
      if (types.includes('arraypath')) {
        const bandEl = targetEl?.closest('[data-band-type="data"], [data-band-type="hierarchicalData"]') as HTMLElement | null;
        setDropHighlight(bandEl);
      } else if (types.includes('fieldbinding') || types.includes('expressionbinding')) {
        const cellEl = targetEl?.closest('[data-table-row][data-table-column]') as HTMLElement | null;
        const compEl = targetEl?.closest('[data-component-id]') as HTMLElement | null;
        const compType = compEl?.dataset.componentType;
        const bindableComp = compEl && compType && !['table', 'panel', 'line', 'shape'].includes(compType) ? compEl : null;
        const bandEl = targetEl?.closest('[data-band-id]') as HTMLElement | null;
        setDropHighlight(cellEl ?? bindableComp ?? bandEl);
      } else {
        const bandEl = targetEl?.closest('[data-band-id]') as HTMLElement | null;
        setDropHighlight(bandEl);
      }
    }
  });

  disposables.on(root, 'dragleave', (event: DragEvent) => {
    const related = event.relatedTarget as Node | null;
    if (!related || !root.contains(related)) {
      clearDropHighlight();
    }
  });

  disposables.on(root, 'drop', (event: DragEvent) => {
    clearDropHighlight();
    const pos = getDropPosition(event);
    const st = ctx.store.getState();
    const page = getCurrentPage();
    if (!pos || !st.currentPageId || !page) return;
    const arrayPath = event.dataTransfer?.getData('arrayPath') || event.dataTransfer?.getData('arraypath');
    const fieldBinding = event.dataTransfer?.getData('fieldBinding') || event.dataTransfer?.getData('fieldbinding');
    const exprBinding = event.dataTransfer?.getData('expressionBinding') || event.dataTransfer?.getData('expressionbinding');
    const compType = event.dataTransfer?.getData('componentType') || event.dataTransfer?.getData('componenttype');
    if (!arrayPath && !fieldBinding && !exprBinding && !compType) return;

    event.preventDefault();
    const isEn = ctx.getLocale() === 'en-US';
    const targetEl = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(event.clientX, event.clientY) : null;
    const snapX = snapMmToGrid(pos.xMm, st.gridSizeMm, st.snapToGrid !== false);
    const snapY = snapMmToGrid(pos.yMm, st.gridSizeMm, st.snapToGrid !== false);

    if (arrayPath) {
      const bandEl = targetEl?.closest('[data-band-id]') as HTMLElement | null;
      const targetBandId = bandEl?.dataset.bandId ?? pos.targetBandId;
      const targetBand = page.bands.find(b => b.id === targetBandId)
        ?? page.bands.find(b => b.type === 'data' || b.type === 'hierarchicalData');
      if (targetBand && (targetBand.type === 'data' || targetBand.type === 'hierarchicalData')) {
        st.updateBand(st.currentPageId, targetBand.id, {
          dataSource: arrayPath,
          dataBand: { ...(targetBand.dataBand ?? {}), dataSourceId: arrayPath },
        });
        st.selectComponents([]);
        st.selectBand(targetBand.id);
        showToast(
          isEn ? `Bound "${arrayPath}" to ${targetBand.name || 'DataBand'}` : `已将数据源 "${arrayPath}" 绑定到数据带`,
          'success',
        );
      } else {
        showToast(
          isEn ? 'Drop array fields onto a DataBand to bind it' : '请将数组数据源拖放到数据带（DataBand）以绑定',
          'info',
        );
      }
      return;
    }

    const cellEl = targetEl?.closest('[data-table-row][data-table-column]') as HTMLElement | null;
    const compEl = targetEl?.closest('[data-component-id]') as HTMLElement | null;

    if (fieldBinding) {
      try {
        const field = JSON.parse(fieldBinding);
        const expr = formatDataFieldExpression(field.dataSourceId, field.fieldName);
        if (cellEl) {
          const tableId = cellEl.dataset.tableId!;
          const bandId = cellEl.dataset.bandId!;
          const row = Number(cellEl.dataset.tableRow);
          const col = Number(cellEl.dataset.tableColumn);
          st.selectComponents([tableId]);
          st.selectTableCell({ tableId, bandId, startRow: row, startColumn: col, endRow: row, endColumn: col });
          st.updateSelectedTableCell({
            text: expr,
            ...(field.fieldType === 'number' ? { textAlign: 'right' } : {}),
          });
          return;
        }
        if (compEl?.dataset.componentId) {
          const hitCompId = compEl.dataset.componentId;
          const hitBandEl = compEl.closest('[data-band-id]') as HTMLElement | null;
          const hitBand = page.bands.find(b => b.id === hitBandEl?.dataset.bandId);
          const hitComp = hitBand?.components.find(c => c.id === hitCompId);
          if (hitBand && hitComp && bindExpressionToExistingComponent(st.currentPageId, hitBand.id, hitComp, expr, field.fieldType)) {
            st.selectComponents([hitComp.id]);
            showToast(isEn ? `Bound ${expr}` : `已绑定 ${expr}`, 'success');
            return;
          }
        }
        const comp = createFieldExpressionComponent(field, snapX, snapY);
        if ('targetPanelId' in pos && pos.targetPanelId) st.addComponentToPanel(st.currentPageId, pos.targetBandId, pos.targetPanelId, comp);
        else st.addComponent(st.currentPageId, pos.targetBandId, comp);
        return;
      } catch {
        return;
      }
    }

    if (exprBinding) {
      if (cellEl) {
        const tableId = cellEl.dataset.tableId!;
        const bandId = cellEl.dataset.bandId!;
        const row = Number(cellEl.dataset.tableRow);
        const col = Number(cellEl.dataset.tableColumn);
        st.selectComponents([tableId]);
        st.selectTableCell({ tableId, bandId, startRow: row, startColumn: col, endRow: row, endColumn: col });
        st.updateSelectedTableCell({ text: exprBinding });
        return;
      }
      if (compEl?.dataset.componentId) {
        const hitCompId = compEl.dataset.componentId;
        const hitBandEl = compEl.closest('[data-band-id]') as HTMLElement | null;
        const hitBand = page.bands.find(b => b.id === hitBandEl?.dataset.bandId);
        const hitComp = hitBand?.components.find(c => c.id === hitCompId);
        if (hitBand && hitComp && bindExpressionToExistingComponent(st.currentPageId, hitBand.id, hitComp, exprBinding)) {
          st.selectComponents([hitComp.id]);
          showToast(isEn ? `Bound ${exprBinding}` : `已绑定 ${exprBinding}`, 'success');
          return;
        }
      }
      const comp = createTextExpressionComponent(exprBinding, snapX, snapY);
      if ('targetPanelId' in pos && pos.targetPanelId) st.addComponentToPanel(st.currentPageId, pos.targetBandId, pos.targetPanelId, comp);
      else st.addComponent(st.currentPageId, pos.targetBandId, comp);
      return;
    }

    if (compType) {
      const comp = createDefaultComponent(compType as any, snapX, snapY);
      if ('targetPanelId' in pos && pos.targetPanelId) st.addComponentToPanel(st.currentPageId, pos.targetBandId, pos.targetPanelId, comp);
      else st.addComponent(st.currentPageId, pos.targetBandId, comp);
    }
  });

  // Delegated dblclick on persistent root so inline editing never gets lost across canvas re-renders
  disposables.on(root, 'dblclick', (rawEv: Event) => {
    const ev = rawEv as MouseEvent;
    const target = ev.target as HTMLElement | null;
    if (!target || target.closest('textarea, input, [data-band-sort-handle]')) return;
    const page = getCurrentPage();
    if (!page) return;

    const cellEl = target.closest('[data-table-row][data-table-column]') as HTMLElement | null;
    if (cellEl) {
      ev.stopPropagation();
      const tableId = cellEl.dataset.tableId!;
      const bandId = cellEl.dataset.bandId!;
      const row = Number(cellEl.dataset.tableRow);
      const col = Number(cellEl.dataset.tableColumn);
      const table = page.bands.find(b => b.id === bandId)?.components.find(c => c.id === tableId && c.type === 'table') as TableComponent | undefined;
      if (table) {
        const cell = normalizeTable(table).rows?.[row]?.cells[col];
        startTableCellInlineEdit(
          { tableId, bandId, startRow: row, startColumn: col, endRow: row, endColumn: col },
          cell?.text ?? '',
        );
      }
      return;
    }

    const compEl = target.closest('[data-component-id]') as HTMLElement | null;
    if (compEl?.dataset.componentId) {
      const compId = compEl.dataset.componentId;
      const bandEl = compEl.closest('[data-band-id]') as HTMLElement | null;
      const band = page.bands.find(b => b.id === bandEl?.dataset.bandId)
        ?? page.bands.find(b => b.components.some(c => c.id === compId));
      const comp = band?.components.find(c => c.id === compId);
      if (band && comp) {
        if (comp.type === 'text') {
          ev.stopPropagation();
          startTextInlineEdit(band.id, comp);
        } else if (comp.type === 'richtext') {
          ev.stopPropagation();
          openRichTextModal(band.id, comp);
        }
      }
    }
  });

  // Ctrl + Wheel Zoom (cursor-centered)
  disposables.on(root, 'wheel', (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const prevZoom = ctx.store.getState().zoom;
      const nextZoom = Math.round(Math.min(4, Math.max(0.25, prevZoom + (e.deltaY > 0 ? -0.1 : 0.1))) * 100) / 100;
      if (nextZoom === prevZoom) return;
      const rootRect = root.getBoundingClientRect();
      const cursorX = e.clientX - rootRect.left;
      const cursorY = e.clientY - rootRect.top;
      const contentX = (root.scrollLeft + cursorX) / prevZoom;
      const contentY = (root.scrollTop + cursorY) / prevZoom;
      ctx.store.getState().setZoom(nextZoom);
      root.scrollLeft = Math.max(0, Math.round(contentX * nextZoom - cursorX));
      root.scrollTop = Math.max(0, Math.round(contentY * nextZoom - cursorY));
    }
  }, { passive: false });

  const processMouseMove = (e: MouseEvent) => {
    if (mode.type === 'idle') return;
    if (mode.type === 'pan') {
      root.scrollLeft = mode.origScrollLeft - (e.clientX - mode.startClientX);
      root.scrollTop = mode.origScrollTop - (e.clientY - mode.startClientY);
      return;
    }

    const st = ctx.store.getState();
    const zoom = st.zoom;
    const page = getCurrentPage();
    if (!page) return;
    const bandLayouts = getBandLayouts(page);
    const margins = page.margins ?? { top: 0, right: 0, bottom: 0, left: 0 };

    if (mode.type === 'drag-guide' && pageEl) {
      const rect = pageEl.getBoundingClientRect();
      const posMm = mode.orientation === 'horizontal'
        ? Math.max(0, Math.round(pxToMm(e.clientY - rect.top, zoom) * 10) / 10)
        : Math.max(0, Math.round(pxToMm(e.clientX - rect.left, zoom) * 10) / 10);
      mode.positionMm = posMm;
      dragGuidePreview = { orientation: mode.orientation, positionMm: posMm };
      render();
      return;
    }

    if (mode.type === 'move-guide' && pageEl) {
      const rect = pageEl.getBoundingClientRect();
      const posMm = mode.orientation === 'horizontal'
        ? Math.max(0, Math.round(pxToMm(e.clientY - rect.top, zoom) * 10) / 10)
        : Math.max(0, Math.round(pxToMm(e.clientX - rect.left, zoom) * 10) / 10);
      mode.positionMm = posMm;
      st.updateUserGuide(mode.guideId, posMm);
      return;
    }

    if (mode.type === 'table-cell-select') {
      const targetEl = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(e.clientX, e.clientY) : null;
      const cellEl = targetEl?.closest('[data-table-row][data-table-column]') as HTMLElement | null;
      if (cellEl && cellEl.dataset.tableId === mode.tableId) {
        const r = Number(cellEl.dataset.tableRow);
        const c = Number(cellEl.dataset.tableColumn);
        if (r !== mode.lastRow || c !== mode.lastColumn) {
          mode.lastRow = r;
          mode.lastColumn = c;
          st.selectTableCell({
            tableId: mode.tableId,
            bandId: mode.bandId,
            startRow: mode.startRow,
            startColumn: mode.startColumn,
            endRow: r,
            endColumn: c,
          });
        }
      }
      return;
    }

    if (mode.type === 'table-cell-resize') {
      const width = Math.max(3, Math.round((mode.origWidth + pxToMm(e.clientX - mode.startX, zoom)) * 10) / 10);
      mode.previewWidth = width;
      updateTableResizeGuide('vertical', mode.anchorLeftPx + mmToPx(width - mode.origWidth));
      return;
    }

    if (mode.type === 'table-row-resize') {
      const height = Math.max(3, Math.round((mode.origHeight + pxToMm(e.clientY - mode.startY, zoom)) * 10) / 10);
      mode.previewHeight = height;
      updateTableResizeGuide('horizontal', mode.anchorTopPx + mmToPx(height - mode.origHeight));
      return;
    }

    if (mode.type === 'move') {
      const moveMode = mode;
      const dxPx = e.clientX - moveMode.startClientX;
      const dyPx = e.clientY - moveMode.startClientY;
      if (!moveMode.dragStarted && Math.hypot(dxPx, dyPx) < DRAG_THRESHOLD) return;
      moveMode.dragStarted = true;
      let dxMm = pxToMm(dxPx, zoom);
      let dyMm = pxToMm(dyPx, zoom);
      if (e.shiftKey) {
        if (Math.abs(dxMm) >= Math.abs(dyMm)) dyMm = 0;
        else dxMm = 0;
      }

      const firstId = moveMode.compIds[0];
      const firstOrig = moveMode.origPositions[firstId];
      const firstBandId = moveMode.bandMap[firstId];
      const firstLayout = bandLayouts.find(item => item.band.id === firstBandId);
      const firstComp = firstLayout?.band.components.find(c => c.id === firstId);

      if (firstComp && firstOrig && firstLayout) {
        let targetFirstX = Math.max(0, firstOrig.x + dxMm);
        let targetFirstY = firstOrig.y + dyMm;
        const firstPageY = firstLayout.visualY + BAND_HEADER_MM + targetFirstY;

        const bypassSnap = e.altKey;
        if (!bypassSnap) {
          const movingSet = new Set(moveMode.compIds);
          const others = bandLayouts.flatMap(bl => bl.band.components.map(c => ({
            id: c.id,
            x: c.x,
            pageY: bl.visualY + BAND_HEADER_MM + c.y,
            w: c.width,
            h: c.height,
          })));
          const ugHorizontal = (st.userGuides ?? [])
            .filter(g => g.orientation === 'horizontal')
            .map(g => g.positionMm - (margins.top ?? 0));
          const ugVertical = (st.userGuides ?? [])
            .filter(g => g.orientation === 'vertical')
            .map(g => g.positionMm - (margins.left ?? 0));

          const guideRes = computeGuides(
            firstId,
            targetFirstX,
            firstPageY,
            firstComp.width,
            firstComp.height,
            others,
            { horizontal: ugHorizontal, vertical: ugVertical },
            movingSet,
          );
          guides = guideRes.guides;
          if (guideRes.snapX !== undefined) {
            targetFirstX = guideRes.snapX;
          } else if (st.snapToGrid !== false) {
            targetFirstX = Math.max(0, snapMmToGrid(targetFirstX, st.gridSizeMm, true));
          }
          if (guideRes.snapY !== undefined) {
            targetFirstY = Math.round((guideRes.snapY - firstLayout.visualY - BAND_HEADER_MM) * 10) / 10;
          } else if (st.snapToGrid !== false) {
            targetFirstY = snapMmToGrid(targetFirstY, st.gridSizeMm, true);
          }
          dxMm = Math.round((targetFirstX - firstOrig.x) * 10) / 10;
          dyMm = Math.round((targetFirstY - firstOrig.y) * 10) / 10;
        } else {
          guides = [];
        }

        const targetBand = findBandAtComponentCenter(bandLayouts, firstBandId, firstOrig.y + dyMm, firstComp.height);
        componentMoveTargetBandId = targetBand && targetBand.band.id !== firstBandId ? targetBand.band.id : null;
      }

      const moves: Array<{ bandId: string; componentId: string; x: number; y: number }> = [];
      for (const compId of moveMode.compIds) {
        const orig = moveMode.origPositions[compId];
        if (!orig) continue;
        moves.push({
          bandId: moveMode.bandMap[compId],
          componentId: compId,
          x: Math.max(0, Math.round((orig.x + dxMm) * 10) / 10),
          y: Math.round((orig.y + dyMm) * 10) / 10,
        });
      }
      st.moveComponentsSilent(page.id, moves);
    } else if (mode.type === 'resize') {
      const dx = pxToMm(e.clientX - mode.startX, zoom);
      const dy = pxToMm(e.clientY - mode.startY, zoom);
      const useSnap = st.snapToGrid !== false && !e.altKey;
      const snapVal = (v: number) => snapMmToGrid(v, st.gridSizeMm, useSnap);

      let nx = mode.origX;
      let ny = mode.origY;
      let nw = mode.origW;
      let nh = mode.origH;
      if (mode.handle.includes('e')) {
        nw = Math.max(5, snapVal(mode.origW + dx));
      }
      if (mode.handle.includes('w')) {
        const rightEdge = mode.origX + mode.origW;
        const nextLeft = Math.max(0, Math.min(rightEdge - 5, snapVal(mode.origX + dx)));
        nx = nextLeft;
        nw = Math.max(5, Math.round((rightEdge - nextLeft) * 10) / 10);
      }
      if (mode.handle.includes('s')) {
        nh = Math.max(5, snapVal(mode.origH + dy));
      }
      if (mode.handle.includes('n')) {
        const bottomEdge = mode.origY + mode.origH;
        const nextTop = Math.max(0, Math.min(bottomEdge - 5, snapVal(mode.origY + dy)));
        ny = nextTop;
        nh = Math.max(5, Math.round((bottomEdge - nextTop) * 10) / 10);
      }
      // Shift+resize corner handle preserves aspect ratio
      const isCorner = mode.handle.length === 2;
      if (e.shiftKey && isCorner && mode.origW > 0 && mode.origH > 0) {
        const ratio = mode.origW / mode.origH;
        if (Math.abs(nw - mode.origW) >= Math.abs(nh - mode.origH)) {
          const lockedH = Math.max(5, Math.round((nw / ratio) * 10) / 10);
          if (mode.handle.includes('n')) {
            ny = Math.max(0, Math.round((mode.origY + mode.origH - lockedH) * 10) / 10);
          }
          nh = lockedH;
        } else {
          const lockedW = Math.max(5, Math.round((nh * ratio) * 10) / 10);
          if (mode.handle.includes('w')) {
            nx = Math.max(0, Math.round((mode.origX + mode.origW - lockedW) * 10) / 10);
          }
          nw = lockedW;
        }
      }

      const resizeMode = mode;
      const band = page.bands.find(b => b.id === resizeMode.bandId);
      const comp = band?.components.find(c => c.id === resizeMode.compId);
      const resizeUpdates: Record<string, any> = { x: nx, y: ny, width: nw, height: nh };
      if (comp?.type === 'line') {
        resizeUpdates.endX = nw;
      }
      st.updateComponentSilent(page.id, resizeMode.bandId, resizeMode.compId, resizeUpdates);
    } else if (mode.type === 'band-resize') {
      const dy = pxToMm(e.clientY - mode.startY, zoom);
      const nh = Math.max(5, Math.round((mode.origHeight + dy) * 10) / 10);
      st.resizeBandSilent(page.id, mode.bandId, nh);
    } else if (mode.type === 'band-sort') {
      if (!mode.dragStarted && Math.abs(e.clientY - mode.startClientY) < DRAG_THRESHOLD) return;
      mode.dragStarted = true;
      const pointerContentY = getPointerContentY(e.clientY);
      mode.targetIndex = getBandReorderTargetIndex(bandLayouts, mode.bandId, pointerContentY);
      bandReorderTarget = { bandId: mode.bandId, targetIndex: mode.targetIndex };
      bandDragPreview = { bandId: mode.bandId, top: mode.startVisualTop + pointerContentY - mode.startPointerContentY };
      render();
    } else if (mode.type === 'select' && pageEl) {
      const rect = pageEl.getBoundingClientRect();
      const cx = (e.clientX - rect.left) / zoom;
      const cy = (e.clientY - rect.top) / zoom;
      selBox = { x: Math.min(mode.startX, cx), y: Math.min(mode.startY, cy), w: Math.abs(cx - mode.startX), h: Math.abs(cy - mode.startY) };
      render();
    } else if (mode.type === 'create-component' && pageEl) {
      const rect = pageEl.getBoundingClientRect();
      const cx = (e.clientX - rect.left) / zoom;
      const cy = (e.clientY - rect.top) / zoom;
      selBox = { x: Math.min(mode.startX, cx), y: Math.min(mode.startY, cy), w: Math.abs(cx - mode.startX), h: Math.abs(cy - mode.startY) };
      render();
    }
  };

  // Global mousemove / mouseup for drag/resize/select/band-sort/ruler-guides/pan
  disposables.on(window, 'mousemove', (e: MouseEvent) => {
    // 60fps ruler cursor tracking without re-rendering DOM
    if (pageEl && (rulerCursorH || rulerCursorV)) {
      const rect = pageEl.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      if (rulerCursorH) {
        if (relX >= 0 && relX <= rect.width) {
          rulerCursorH.style.display = 'block';
          rulerCursorH.style.left = `${Math.round(relX)}px`;
        } else {
          rulerCursorH.style.display = 'none';
        }
      }
      if (rulerCursorV) {
        if (relY >= 0 && relY <= rect.height) {
          rulerCursorV.style.display = 'block';
          rulerCursorV.style.top = `${Math.round(relY)}px`;
        } else {
          rulerCursorV.style.display = 'none';
        }
      }
    }

    if (mode.type === 'idle') return;
    if (mode.type === 'pan' || mode.type === 'table-cell-resize' || mode.type === 'table-row-resize' || mode.type === 'table-cell-select') {
      processMouseMove(e);
      return;
    }
    latestMoveEvent = e;
    if (pendingRafMove === null) {
      if (typeof window.requestAnimationFrame === 'function') {
        pendingRafMove = window.requestAnimationFrame(() => {
          pendingRafMove = null;
          const ev = latestMoveEvent;
          latestMoveEvent = null;
          if (ev) processMouseMove(ev);
        });
      } else {
        const ev = latestMoveEvent;
        latestMoveEvent = null;
        if (ev) processMouseMove(ev);
      }
    }
  });

  disposables.on(window, 'mouseup', (e: MouseEvent) => {
    if (pendingRafMove !== null) {
      window.cancelAnimationFrame(pendingRafMove);
      pendingRafMove = null;
    }
    if (latestMoveEvent) {
      const pendingEv = latestMoveEvent;
      latestMoveEvent = null;
      processMouseMove(pendingEv);
    }
    if (mode.type === 'idle') return;
    const m = mode;
    mode = { type: 'idle' };
    clearTableResizeGuide();
    const st = ctx.store.getState();
    const page = getCurrentPage();
    if (page) {
      const bandLayouts = getBandLayouts(page);
      if (m.type === 'select' && selBox) {
        const ids: string[] = [];
        let visualY = 0;
        const marginLeft = mmToPx(page.margins?.left ?? 0);
        const marginTop = mmToPx(page.margins?.top ?? 0);
        for (const band of page.bands) {
          for (const comp of band.components) {
            const l = marginLeft + mmToPx(comp.x);
            const t = marginTop + mmToPx(visualY) + mmToPx(BAND_HEADER_MM) + mmToPx(comp.y);
            const r = l + mmToPx(comp.width);
            const b = t + mmToPx(comp.height);
            if (selBox.x < r && selBox.x + selBox.w > l && selBox.y < b && selBox.y + selBox.h > t) {
              ids.push(comp.id);
            }
          }
          visualY += band.height + BAND_HEADER_MM;
        }
        const finalIds = m.additive ? Array.from(new Set([...m.baseSelectedIds, ...ids])) : ids;
        if (finalIds.length > 0) {
          st.selectBand(null);
          st.selectComponents(finalIds);
        }
      } else if (m.type === 'create-component') {
        const box = selBox ?? { x: m.startX, y: m.startY, w: 0, h: 0 };
        const useSnap = st.snapToGrid !== false && !e.altKey;
        const xMm = Math.max(0, snapMmToGrid(pxToMm(box.x - m.marginLeftPx, 1), st.gridSizeMm, useSnap));
        const yMm = Math.max(0, snapMmToGrid(pxToMm(box.y - m.marginTopPx - m.bandVisualTopPx - mmToPx(BAND_HEADER_MM), 1), st.gridSizeMm, useSnap));
        const comp = createDefaultComponent(m.compType, xMm, yMm);
        const wMm = pxToMm(box.w, 1);
        const hMm = pxToMm(box.h, 1);
        if (wMm >= 4 && hMm >= 3) {
          comp.width = snapMmToGrid(wMm, st.gridSizeMm, useSnap);
          comp.height = snapMmToGrid(hMm, st.gridSizeMm, useSnap);
        }
        st.addComponent(page.id, m.bandId, comp);
        st.selectBand(null);
        st.selectComponents([comp.id]);
        st.cancelComponentInsert();
      } else if (m.type === 'move') {
        if (!m.dragStarted) {
          if (m.clickedWithoutModifier && m.clickedCompId) {
            st.selectBand(null);
            st.selectTableCell(null);
            st.selectComponents([m.clickedCompId]);
          }
        } else if (m.altClone) {
          const cloneItems: Array<{ fromBandId: string; toBandId: string; componentId: string; x: number; y: number }> = [];
          const restoreMoves: Array<{ bandId: string; componentId: string; x: number; y: number }> = [];
          for (const compId of m.compIds) {
            const band = page.bands.find(b => b.id === m.bandMap[compId]);
            const comp = band?.components.find(c => c.id === compId);
            const orig = m.origPositions[compId];
            if (comp && orig) {
              restoreMoves.push({ bandId: m.bandMap[compId], componentId: compId, x: orig.x, y: orig.y });
              if (comp.x !== orig.x || comp.y !== orig.y) {
                const targetBand = findBandAtComponentCenter(bandLayouts, m.bandMap[compId], comp.y, comp.height);
                const toBandId = targetBand ? targetBand.band.id : m.bandMap[compId];
                const targetY = toBandId !== m.bandMap[compId]
                  ? convertComponentYToBand(bandLayouts, m.bandMap[compId], toBandId, comp.y)
                  : comp.y;
                cloneItems.push({ fromBandId: m.bandMap[compId], toBandId, componentId: compId, x: comp.x, y: targetY });
              }
            }
          }
          if (restoreMoves.length > 0) st.moveComponentsSilent(page.id, restoreMoves);
          if (cloneItems.length > 0) st.duplicateComponentsAt(page.id, cloneItems);
        } else {
          const batchMoves: Array<{ fromBandId: string; toBandId: string; componentId: string; x: number; y: number; prevX: number; prevY: number }> = [];
          for (const compId of m.compIds) {
            const band = page.bands.find(b => b.id === m.bandMap[compId]);
            const comp = band?.components.find(c => c.id === compId);
            const orig = m.origPositions[compId];
            if (comp && orig && (comp.x !== orig.x || comp.y !== orig.y)) {
              const targetBand = findBandAtComponentCenter(bandLayouts, m.bandMap[compId], comp.y, comp.height);
              const toBandId = targetBand ? targetBand.band.id : m.bandMap[compId];
              const targetY = toBandId !== m.bandMap[compId]
                ? convertComponentYToBand(bandLayouts, m.bandMap[compId], toBandId, comp.y)
                : comp.y;
              batchMoves.push({
                fromBandId: m.bandMap[compId],
                toBandId,
                componentId: compId,
                x: comp.x,
                y: targetY,
                prevX: orig.x,
                prevY: orig.y,
              });
            }
          }
          if (batchMoves.length > 0) {
            st.moveComponentsBatch(page.id, batchMoves);
          }
        }
      } else if (m.type === 'resize') {
        const band = page.bands.find(b => b.id === m.bandId);
        const comp = band?.components.find(c => c.id === m.compId);
        if (comp) {
          const nextUpdates: Record<string, any> = { x: comp.x, y: comp.y, width: comp.width, height: comp.height };
          const prevUpdates: Record<string, any> = { x: m.origX, y: m.origY, width: m.origW, height: m.origH };
          if (comp.type === 'line') {
            nextUpdates.endX = comp.width;
            prevUpdates.endX = m.origW;
          }
          st.updateComponent(page.id, m.bandId, m.compId, nextUpdates, prevUpdates);
        }
      } else if (m.type === 'table-cell-resize') {
        const width = Math.max(3, Math.round((m.origWidth + pxToMm(e.clientX - m.startX, st.zoom)) * 10) / 10);
        st.selectComponents([m.tableId]);
        st.selectTableCell({ tableId: m.tableId, bandId: m.bandId, startRow: m.row, startColumn: m.column, endRow: m.row, endColumn: m.column });
        st.setSelectedTableColumnWidth(m.column, width);
      } else if (m.type === 'table-row-resize') {
        const height = Math.max(3, Math.round((m.origHeight + pxToMm(e.clientY - m.startY, st.zoom)) * 10) / 10);
        st.setTableRowHeight(m.tableId, m.bandId, m.row, height);
      } else if (m.type === 'drag-guide') {
        if (m.positionMm > 0) {
          st.addUserGuide(m.orientation, m.positionMm);
        }
      } else if (m.type === 'band-resize') {
        const band = page.bands.find(b => b.id === m.bandId);
        if (band && band.height !== m.origHeight) {
          st.resizeBand(page.id, m.bandId, band.height, m.origHeight);
        }
      } else if (m.type === 'band-sort') {
        if (m.dragStarted && m.targetIndex !== m.fromIndex) {
          st.moveBand(page.id, m.bandId, m.targetIndex);
        }
      }
    }
    const shouldSkipRender = (
      (m.type === 'move' && !m.dragStarted && !m.clickedWithoutModifier)
      || (m.type === 'table-cell-select' && m.startRow === m.lastRow && m.startColumn === m.lastColumn)
      || (m.type === 'select' && (!selBox || (selBox.w < 3 && selBox.h < 3)))
    );
    selBox = null;
    guides = [];
    dragGuidePreview = null;
    bandReorderTarget = null;
    bandDragPreview = null;
    componentMoveTargetBandId = null;
    if (!shouldSkipRender) {
      render();
    }
  });

  disposables.on(window, 'keyup', (e: KeyboardEvent) => {
    if (e.code === 'Space' && spacePressed) {
      spacePressed = false;
      if (pageEl) pageEl.style.cursor = 'default';
    }
  });

  disposables.on(window, 'blur', () => {
    if (spacePressed) {
      spacePressed = false;
      if (pageEl) pageEl.style.cursor = 'default';
    }
  });

  const cancelActiveInteraction = (): boolean => {
    if (mode.type === 'idle') return false;
    if (pendingRafMove !== null) {
      window.cancelAnimationFrame(pendingRafMove);
      pendingRafMove = null;
    }
    latestMoveEvent = null;
    const m = mode;
    mode = { type: 'idle' };
    clearTableResizeGuide();
    const st = ctx.store.getState();
    const page = getCurrentPage();
    if (page) {
      if (m.type === 'move' && m.dragStarted) {
        st.moveComponentsSilent(
          page.id,
          m.compIds
            .map(id => (m.origPositions[id] ? { bandId: m.bandMap[id], componentId: id, x: m.origPositions[id].x, y: m.origPositions[id].y } : null))
            .filter((item): item is { bandId: string; componentId: string; x: number; y: number } => Boolean(item)),
        );
      } else if (m.type === 'resize') {
        st.updateComponentSilent(page.id, m.bandId, m.compId, { x: m.origX, y: m.origY, width: m.origW, height: m.origH });
      } else if (m.type === 'band-resize') {
        st.resizeBandSilent(page.id, m.bandId, m.origHeight);
      } else if (m.type === 'move-guide') {
        st.updateUserGuide(m.guideId, m.origPositionMm);
      }
    }
    selBox = null;
    guides = [];
    dragGuidePreview = null;
    bandReorderTarget = null;
    bandDragPreview = null;
    componentMoveTargetBandId = null;
    render();
    return true;
  };

  // Keyboard shortcuts
  disposables.on(window, 'keydown', (e: KeyboardEvent) => {
    if (!root.isConnected || isEditableKeyboardTarget(e.target)) return;
    const st = ctx.store.getState();
    const isCtrl = e.ctrlKey || e.metaKey;

    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      spacePressed = true;
      if (pageEl) pageEl.style.cursor = 'grab';
      return;
    }
    if (isCtrl && e.key === '0') { e.preventDefault(); st.setZoom(1); return; }
    if (isCtrl && (e.key === '=' || e.key === '+')) { e.preventDefault(); st.setZoom(Math.min(4, Math.round((st.zoom + 0.1) * 100) / 100)); return; }
    if (isCtrl && e.key === '-') { e.preventDefault(); st.setZoom(Math.max(0.25, Math.round((st.zoom - 0.1) * 100) / 100)); return; }

    if (e.key === 'Escape') {
      if (cancelActiveInteraction()) return;
      if (st.pendingBandInsertType) {
        st.cancelBandInsert();
        return;
      }
      if (st.pendingComponentType) {
        st.cancelComponentInsert();
        return;
      }
      if (st.formatPainterStyle) {
        st.clearFormatPainter();
        return;
      }
      st.selectComponents([]);
      st.selectBand(null);
      return;
    }

    if (e.key === 'F2') {
      const page = getCurrentPage();
      if (!page) return;
      if (st.selectedTableCell) {
        const sel = st.selectedTableCell;
        const band = page.bands.find(b => b.id === sel.bandId);
        const table = band?.components.find(c => c.id === sel.tableId && c.type === 'table') as TableComponent | undefined;
        if (table) {
          e.preventDefault();
          const cell = normalizeTable(table).rows?.[sel.startRow]?.cells[sel.startColumn];
          startTableCellInlineEdit(sel, cell?.text ?? '');
        }
        return;
      }
      if (st.selectedComponentIds.length === 1) {
        for (const band of page.bands) {
          const comp = band.components.find(c => c.id === st.selectedComponentIds[0]);
          if (comp) {
            if (comp.type === 'text') {
              e.preventDefault();
              startTextInlineEdit(band.id, comp);
            } else if (comp.type === 'richtext') {
              e.preventDefault();
              openRichTextModal(band.id, comp);
            }
            return;
          }
        }
      }
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (st.selectedTableCell) {
        st.clearSelectedTableCellRange();
        return;
      }
      st.deleteSelected();
      return;
    }

    if (isCtrl && e.key.toLowerCase() === 's') {
      e.preventDefault();
      const isEn = ctx.getLocale() === 'en-US';
      void saveTemplate(st.template, options.onSave, {
        onSuccess: () => {
          ctx.store.getState().markSaved();
          showToast(isEn ? 'Report saved' : '报表已保存', 'success');
        },
        onError: (err) => {
          showToast(isEn ? `Save failed: ${String(err)}` : `保存失败：${String(err)}`, 'error');
        },
      });
      return;
    }

    if (isCtrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); st.undo(); return; }
    if (isCtrl && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); st.redo(); return; }

    // Table cell clipboard shortcuts
    if (st.selectedTableCell && isCtrl && ['c', 'x', 'v'].includes(e.key.toLowerCase())) {
      const page = getCurrentPage();
      const sel = st.selectedTableCell;
      const band = page?.bands.find(b => b.id === sel.bandId);
      const table = band?.components.find(c => c.id === sel.tableId && c.type === 'table') as TableComponent | undefined;
      if (table) {
        const k = e.key.toLowerCase();
        const cell = normalizeTable(table).rows?.[sel.startRow]?.cells[sel.startColumn];
        if (k === 'c') {
          e.preventDefault();
          tableCellClipboardText = cell?.text ?? '';
          return;
        }
        if (k === 'x') {
          e.preventDefault();
          tableCellClipboardText = cell?.text ?? '';
          st.clearSelectedTableCellRange();
          return;
        }
        if (k === 'v' && tableCellClipboardText !== null) {
          e.preventDefault();
          st.updateSelectedTableCell({ text: tableCellClipboardText });
          return;
        }
      }
    }

    if (isCtrl && e.key.toLowerCase() === 'c') { e.preventDefault(); st.copySelected(); return; }
    if (isCtrl && e.key.toLowerCase() === 'x') { e.preventDefault(); st.cutSelected(); return; }
    if (isCtrl && e.key.toLowerCase() === 'v') { e.preventDefault(); st.pasteClipboard(); return; }
    if (isCtrl && e.key.toLowerCase() === 'd') { e.preventDefault(); st.duplicateSelected(); return; }
    if (isCtrl && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      const page = getCurrentPage();
      if (page) st.selectComponents(page.bands.flatMap(b => b.components.map(c => c.id)));
      return;
    }
    if (e.key === 'F5') { e.preventDefault(); st.setMode('preview'); return; }
    if (isCtrl && e.shiftKey && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      st.toggleSelectedFontStyle('strikethrough');
      return;
    }
    if (isCtrl && ['b', 'i', 'u'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      const k = e.key.toLowerCase();
      if (k === 'b') st.toggleSelectedFontStyle('bold');
      if (k === 'i') st.toggleSelectedFontStyle('italic');
      if (k === 'u') st.toggleSelectedFontStyle('underline');
      return;
    }
    if (isCtrl && ['l', 'e', 'r'].includes(e.key.toLowerCase())) {
      if (st.selectedComponentIds.length > 0 || st.selectedTableCell) {
        e.preventDefault();
        const k = e.key.toLowerCase();
        if (k === 'l') st.setTextAlign('left');
        if (k === 'e') st.setTextAlign('center');
        if (k === 'r') st.setTextAlign('right');
      }
      return;
    }

    // Table cell keyboard navigation (Tab / Enter / Arrows)
    if (st.selectedTableCell && !isCtrl && !e.altKey) {
      const sel = st.selectedTableCell;
      const page = getCurrentPage();
      const band = page?.bands.find(b => b.id === sel.bandId);
      const table = band?.components.find(c => c.id === sel.tableId && c.type === 'table') as TableComponent | undefined;
      if (table) {
        const normalized = normalizeTable(table);
        const rowCount = normalized.rows?.length ?? 1;
        const colCount = normalized.rows?.[0]?.cells.length ?? 1;
        if (e.key === 'Tab') {
          e.preventDefault();
          const idx = sel.startRow * colCount + sel.startColumn + (e.shiftKey ? -1 : 1);
          const wrapped = ((idx % (rowCount * colCount)) + rowCount * colCount) % (rowCount * colCount);
          const nr = Math.floor(wrapped / colCount);
          const nc = wrapped % colCount;
          st.selectTableCell({ tableId: sel.tableId, bandId: sel.bandId, startRow: nr, startColumn: nc, endRow: nr, endColumn: nc });
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          const cell = normalized.rows?.[sel.startRow]?.cells[sel.startColumn];
          startTableCellInlineEdit(sel, cell?.text ?? '');
          return;
        }
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          const dr = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
          const dc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (e.shiftKey) {
            const nr = Math.max(0, Math.min(rowCount - 1, sel.endRow + dr));
            const nc = Math.max(0, Math.min(colCount - 1, sel.endColumn + dc));
            st.selectTableCell({ ...sel, endRow: nr, endColumn: nc });
          } else {
            const nr = Math.max(0, Math.min(rowCount - 1, sel.startRow + dr));
            const nc = Math.max(0, Math.min(colCount - 1, sel.startColumn + dc));
            st.selectTableCell({ tableId: sel.tableId, bandId: sel.bandId, startRow: nr, startColumn: nc, endRow: nr, endColumn: nc });
          }
          return;
        }
      }
    }

    if (isCtrl && e.shiftKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && st.selectedComponentIds.length >= 2) {
      e.preventDefault();
      if (e.key === 'ArrowLeft') st.alignComponents('left');
      if (e.key === 'ArrowRight') st.alignComponents('right');
      if (e.key === 'ArrowUp') st.alignComponents('top');
      if (e.key === 'ArrowDown') st.alignComponents('bottom');
      return;
    }
    if (isCtrl && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && st.selectedComponentIds.length > 0) {
      e.preventDefault();
      if (e.key === 'ArrowUp') st.bringToFront();
      else st.sendToBack();
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && st.selectedComponentIds.length > 0) {
      e.preventDefault();
      const step = e.altKey ? 0.2 : isCtrl ? (st.gridSizeMm || GRID_MM) : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      if (e.shiftKey) st.resizeSelectedBy(dx, dy);
      else st.moveSelectedBy(dx, dy);
    }
  });

  const buildRuler = (direction: 'horizontal' | 'vertical', lengthMm: number, printableOffsetPx: number, offsetPx: number, crossOffsetPx: number, zoom: number) => {
    const isH = direction === 'horizontal';
    const isDark = ctx.store.getState().designerTheme === 'dark';
    const lengthPx = Math.max(1, Math.round(mmToPx(lengthMm) * zoom));
    const stepPx = MM_TO_PX * zoom;
    const majorColor = isDark ? '#94a3b8' : '#555';
    const minorColor = isDark ? '#475569' : '#8f8f8f';
    const labelColor = isDark ? '#cbd5e1' : '#444';
    const borderColor = isDark ? '#334155' : '#b9b9b9';
    const bgColor = isDark ? '#172033' : '#f1f1f1';
    const svgParts: string[] = [];
    for (let mm = 0; mm <= lengthMm; mm += 1) {
      const pos = printableOffsetPx + mm * stepPx;
      if (pos < 0 || pos > lengthPx) continue;
      const major = mm % 10 === 0;
      const medium = mm % 5 === 0;
      const tickLen = major ? 16 : medium ? 11 : 6;
      const stroke = major ? majorColor : minorColor;
      const sw = major ? 1 : 0.5;
      if (isH) {
        svgParts.push(`<line x1="${pos}" y1="${RULER_SIZE}" x2="${pos}" y2="${RULER_SIZE - tickLen}" stroke="${stroke}" stroke-width="${sw}"/>`);
        if (major) svgParts.push(`<text x="${pos + 4}" y="11" font-size="8" fill="${labelColor}" font-family="Arial">${mm / 10}</text>`);
      } else {
        svgParts.push(`<line x1="${RULER_SIZE}" y1="${pos}" x2="${RULER_SIZE - tickLen}" y2="${pos}" stroke="${stroke}" stroke-width="${sw}"/>`);
        if (major) svgParts.push(`<text x="2" y="${pos + 3}" font-size="8" fill="${labelColor}" font-family="Arial">${mm / 10}</text>`);
      }
    }

    const cursorLine = h('div', {
      attrs: { 'data-testid': isH ? 'ruler-cursor-h' : 'ruler-cursor-v' },
      style: {
        position: 'absolute',
        display: 'none',
        pointerEvents: 'none',
        backgroundColor: '#ef4444',
        zIndex: 5,
        ...(isH ? { top: 0, bottom: 0, width: 1 } : { left: 0, right: 0, height: 1 }),
      },
    });
    if (isH) rulerCursorH = cursorLine;
    else rulerCursorV = cursorLine;

    const rulerEl = h('div', {
      attrs: { 'data-testid': `designer-ruler-${direction}`, 'data-printable-offset-px': Math.round(printableOffsetPx) },
      title: ctx.getLocale() === 'en-US' ? 'Drag from ruler to create a guide line' : '从标尺拖出可创建持久化辅助参考线',
      html: `<svg width="${isH ? lengthPx : RULER_SIZE}" height="${isH ? RULER_SIZE : lengthPx}" style="display:block">${svgParts.join('')}</svg>`,
      style: {
        position: 'absolute',
        ...(isH
          ? { left: offsetPx, top: crossOffsetPx, width: lengthPx, height: RULER_SIZE, borderBottom: `1px solid ${borderColor}`, cursor: 'ns-resize' }
          : { left: crossOffsetPx, top: offsetPx, width: RULER_SIZE, height: lengthPx, borderRight: `1px solid ${borderColor}`, cursor: 'ew-resize' }),
        overflow: 'hidden',
        backgroundColor: bgColor,
        zIndex: 1000,
        userSelect: 'none',
      },
      on: {
        mousedown: (rawEv: Event) => {
          const ev = rawEv as MouseEvent;
          if (ev.button !== 0) return;
          ev.preventDefault();
          ev.stopPropagation();
          mode = { type: 'drag-guide', orientation: direction, positionMm: 0 };
        },
      },
    });
    rulerEl.appendChild(cursorLine);
    return rulerEl;
  };

  const render = () => {
    const t = ctx.t;
    const st = ctx.store.getState();
    const page = getCurrentPage();
    root.textContent = '';

    if (!page) {
      root.appendChild(h('div', { className: 'rd-ui-empty', text: t('canvas.noPageSelected') }));
      return;
    }

    const zoom = st.zoom;
    const bandLayouts = getBandLayouts(page);
    const margins = page.margins ?? { top: 20, right: 20, bottom: 20, left: 20 };
    const pageW = safeCssNumber(mmToPx(page.width));
    const totalBandsH = bandLayouts.reduce((s, item) => s + mmToPx(item.band.height + BAND_HEADER_MM), 0);
    const pageH = Math.max(safeCssNumber(mmToPx(page.height)), mmToPx(margins.top + margins.bottom) + totalBandsH + 24);
    const marginLeftPx = mmToPx(margins.left);
    const marginTopPx = mmToPx(margins.top);
    const contentW = Math.max(10, pageW - marginLeftPx - mmToPx(margins.right));

    const bandCounters: Record<string, number> = {};
    const bandLabelIndexes: Record<string, number> = {};
    for (const { band } of bandLayouts) {
      bandCounters[band.type] = (bandCounters[band.type] ?? 0) + 1;
      bandLabelIndexes[band.id] = bandCounters[band.type];
    }

    const stage = h('div', {
      style: {
        position: 'relative',
        minWidth: pageW * zoom + RULER_SIZE + 80,
        minHeight: pageH * zoom + RULER_SIZE + 80,
        paddingTop: RULER_SIZE + 20,
        paddingLeft: RULER_SIZE + 20,
        paddingBottom: 60,
        paddingRight: 60,
      },
    });

    // Rulers
    stage.appendChild(buildRuler('horizontal', page.width, marginLeftPx * zoom, RULER_SIZE + 20, 0, zoom));
    stage.appendChild(buildRuler('vertical', page.height, marginTopPx * zoom, RULER_SIZE + 20, 0, zoom));

    // Page paper
    const paper = h('div', {
      attrs: { 'data-page': page.id, 'data-testid': 'designer-page' },
      style: {
        position: 'relative',
        width: pageW,
        height: pageH,
        backgroundColor: page.backgroundColor ?? '#ffffff',
        boxShadow: '0 2px 10px rgba(15, 23, 42, 0.2)',
        transform: `scale(${zoom})`,
        transformOrigin: 'top left',
        cursor: st.pendingBandInsertType || st.pendingComponentType ? 'crosshair' : st.formatPainterStyle ? 'copy' : 'default',
        backgroundImage: st.gridVisible ? `radial-gradient(circle, #cbd5e1 0.8px, transparent 0.8px)` : 'none',
        backgroundSize: `${mmToPx(st.gridSizeMm || GRID_MM)}px ${mmToPx(st.gridSizeMm || GRID_MM)}px`,
      },
      on: {
        mousedown: (rawEv: Event) => {
          const ev = rawEv as MouseEvent;
          if (ev.button === 1 || (ev.button === 0 && spacePressed)) {
            ev.preventDefault();
            mode = {
              type: 'pan',
              startClientX: ev.clientX,
              startClientY: ev.clientY,
              origScrollLeft: root.scrollLeft,
              origScrollTop: root.scrollTop,
            };
            return;
          }
          if (ev.button !== 0) return;
          const target = ev.target as HTMLElement;

          // Commit any active inline edit before switching selection or starting a drag
          if (editingCompId && !target.closest('textarea, input')) {
            commitActiveInlineEdit();
          }

          if (st.pendingBandInsertType) {
            const bandEl = target.closest('[data-band-id]') as HTMLElement | null;
            const afterBandId = bandEl?.dataset.bandId ?? page.bands[page.bands.length - 1]?.id ?? '';
            st.insertBandAfter(page.id, afterBandId, st.pendingBandInsertType);
            return;
          }

          if (st.pendingComponentType) {
            const bandEl = target.closest('[data-band-id]') as HTMLElement | null;
            const targetBandId = bandEl?.dataset.bandId ?? page.bands.find(b => b.type === 'data')?.id ?? page.bands[0]?.id;
            const targetLayout = bandLayouts.find(item => item.band.id === targetBandId);
            if (targetBandId && targetLayout) {
              const rect = paper.getBoundingClientRect();
              const sx = (ev.clientX - rect.left) / zoom;
              const sy = (ev.clientY - rect.top) / zoom;
              selBox = { x: sx, y: sy, w: 0, h: 0 };
              mode = {
                type: 'create-component',
                compType: st.pendingComponentType,
                bandId: targetBandId,
                startX: sx,
                startY: sy,
                bandVisualTopPx: mmToPx(targetLayout.visualY),
                marginLeftPx,
                marginTopPx,
              };
            }
            return;
          }

          // Check resize handle
          const resizeEl = target.closest('[data-resize-handle]') as HTMLElement | null;
          if (resizeEl) {
            ev.stopPropagation();
            const compId = resizeEl.dataset.compId!;
            const bandId = resizeEl.dataset.bandId!;
            const band = page.bands.find(b => b.id === bandId);
            const comp = band?.components.find(c => c.id === compId);
            if (comp && !comp.locked) {
              mode = {
                type: 'resize',
                compId,
                bandId,
                handle: resizeEl.dataset.handleName as ResizeHandle,
                startX: ev.clientX,
                startY: ev.clientY,
                origX: comp.x,
                origY: comp.y,
                origW: comp.width,
                origH: comp.height,
              };
            }
            return;
          }

          // Check table cell column resize
          const cellResize = target.closest('[data-table-cell-resize]') as HTMLElement | null;
          if (cellResize) {
            ev.stopPropagation();
            const paperRect = paper.getBoundingClientRect();
            const anchorLeftPx = (ev.clientX - paperRect.left) / zoom;
            mode = {
              type: 'table-cell-resize',
              tableId: cellResize.dataset.tableId!,
              bandId: cellResize.dataset.bandId!,
              row: Number(cellResize.dataset.tableRow),
              column: Number(cellResize.dataset.tableColumn),
              startX: ev.clientX,
              origWidth: Number(cellResize.dataset.cellWidth) || 20,
              anchorLeftPx,
            };
            updateTableResizeGuide('vertical', anchorLeftPx);
            return;
          }

          // Check table row height resize
          const rowResize = target.closest('[data-table-row-resize]') as HTMLElement | null;
          if (rowResize) {
            ev.stopPropagation();
            const paperRect = paper.getBoundingClientRect();
            const anchorTopPx = (ev.clientY - paperRect.top) / zoom;
            mode = {
              type: 'table-row-resize',
              tableId: rowResize.dataset.tableId!,
              bandId: rowResize.dataset.bandId!,
              row: Number(rowResize.dataset.tableRow),
              startY: ev.clientY,
              origHeight: Number(rowResize.dataset.rowHeight) || 8,
              anchorTopPx,
            };
            updateTableResizeGuide('horizontal', anchorTopPx);
            return;
          }

          // Check band resize handle
          const bandResize = target.closest('[data-band-resize]') as HTMLElement | null;
          if (bandResize) {
            ev.stopPropagation();
            const bandId = bandResize.dataset.bandId!;
            const band = page.bands.find(b => b.id === bandId);
            if (band) {
              mode = { type: 'band-resize', bandId, startY: ev.clientY, origHeight: band.height };
            }
            return;
          }

          // Check band sort header
          const bandHeader = target.closest('[data-band-sort-handle]') as HTMLElement | null;
          if (bandHeader) {
            ev.stopPropagation();
            const bandId = bandHeader.dataset.bandId!;
            st.selectComponents([]);
            st.selectBand(bandId);
            const fromIndex = bandLayouts.findIndex(item => item.band.id === bandId);
            if (fromIndex >= 0) {
              const startPointerContentY = getPointerContentY(ev.clientY);
              mode = {
                type: 'band-sort',
                bandId,
                startClientY: ev.clientY,
                startPointerContentY,
                startVisualTop: mmToPx(bandLayouts[fromIndex].visualY),
                fromIndex,
                targetIndex: fromIndex,
                dragStarted: false,
              };
            }
            return;
          }

          // Check table cell click & drag-select range
          const tableCellEl = target.closest('[data-table-row][data-table-column]') as HTMLElement | null;
          if (tableCellEl) {
            ev.stopPropagation();
            const tableId = tableCellEl.dataset.tableId!;
            const bandId = tableCellEl.dataset.bandId!;
            const row = Number(tableCellEl.dataset.tableRow);
            const col = Number(tableCellEl.dataset.tableColumn);
            const prevSel = st.selectedTableCell;
            const startRow = ev.shiftKey && prevSel && prevSel.tableId === tableId ? prevSel.startRow : row;
            const startColumn = ev.shiftKey && prevSel && prevSel.tableId === tableId ? prevSel.startColumn : col;
            const sameCellSelected = Boolean(
              prevSel
              && prevSel.tableId === tableId
              && prevSel.startRow === startRow
              && prevSel.startColumn === startColumn
              && prevSel.endRow === row
              && prevSel.endColumn === col
              && st.selectedComponentIds.length === 1
              && st.selectedComponentIds[0] === tableId,
            );
            if (!sameCellSelected) {
              st.selectComponents([tableId]);
              st.selectTableCell({ tableId, bandId, startRow, startColumn, endRow: row, endColumn: col });
            }
            if (st.formatPainterStyle) {
              ctx.store.getState().applyFormatPainter();
              return;
            }
            if (!ev.shiftKey && ev.detail >= 2) {
              const tbl = page.bands.find(b => b.id === bandId)?.components.find(c => c.id === tableId && c.type === 'table') as TableComponent | undefined;
              if (tbl) {
                ev.preventDefault();
                const cell = normalizeTable(tbl).rows?.[row]?.cells[col];
                startTableCellInlineEdit({ tableId, bandId, startRow: row, startColumn: col, endRow: row, endColumn: col }, cell?.text ?? '');
                return;
              }
            }
            mode = {
              type: 'table-cell-select',
              tableId,
              bandId,
              startRow,
              startColumn,
              lastRow: row,
              lastColumn: col,
            };
            return;
          }

          // Check component click & move start
          const compEl = target.closest('[data-component-id]') as HTMLElement | null;
          if (compEl) {
            ev.stopPropagation();
            const compId = compEl.dataset.componentId!;
            const bandEl = compEl.closest('[data-band-id]') as HTMLElement | null;
            const bandId = bandEl?.dataset.bandId ?? '';
            const hasModifier = ev.ctrlKey || ev.metaKey || ev.shiftKey;
            const wasAlreadyMultiSelected = !hasModifier && st.selectedComponentIds.length > 1 && st.selectedComponentIds.includes(compId);
            let nextSelected = st.selectedComponentIds;
            if (hasModifier) {
              nextSelected = nextSelected.includes(compId)
                ? nextSelected.filter(id => id !== compId)
                : [...nextSelected, compId];
            } else if (!nextSelected.includes(compId)) {
              nextSelected = [compId];
            }
            const selectionUnchanged = (
              st.selectedBandId === null
              && st.selectedTableCell === null
              && st.selectedComponentIds.length === nextSelected.length
              && st.selectedComponentIds.every((id, i) => id === nextSelected[i])
            );
            if (!selectionUnchanged) {
              st.selectBand(null);
              st.selectTableCell(null);
              st.selectComponents(nextSelected);
            }

            if (st.formatPainterStyle) {
              ctx.store.getState().applyFormatPainter();
              return;
            }

            if (!hasModifier && ev.detail >= 2) {
              const hitBand = page.bands.find(b => b.id === bandId)
                ?? page.bands.find(b => b.components.some(c => c.id === compId));
              const hitComp = hitBand?.components.find(c => c.id === compId);
              if (hitBand && hitComp) {
                if (hitComp.type === 'text') {
                  ev.preventDefault();
                  startTextInlineEdit(hitBand.id, hitComp);
                  return;
                }
                if (hitComp.type === 'richtext') {
                  ev.preventDefault();
                  openRichTextModal(hitBand.id, hitComp);
                  return;
                }
              }
            }

            const bandMap: Record<string, string> = {};
            const origPositions: Record<string, { x: number; y: number }> = {};
            for (const b of page.bands) {
              for (const c of b.components) {
                if (nextSelected.includes(c.id) && !c.locked) {
                  bandMap[c.id] = b.id;
                  origPositions[c.id] = { x: c.x, y: c.y };
                }
              }
            }
            if (Object.keys(origPositions).length === 0 && bandId) {
              const comp = page.bands.find(b => b.id === bandId)?.components.find(c => c.id === compId);
              if (comp && !comp.locked) {
                bandMap[compId] = bandId;
                origPositions[compId] = { x: comp.x, y: comp.y };
              }
            }
            if (Object.keys(origPositions).length > 0) {
              mode = {
                type: 'move',
                compIds: Object.keys(origPositions),
                bandMap,
                origPositions,
                startClientX: ev.clientX,
                startClientY: ev.clientY,
                dragStarted: false,
                clickedCompId: compId,
                clickedWithoutModifier: wasAlreadyMultiSelected,
                altClone: Boolean(ev.altKey),
              };
            }
            return;
          }

          // Empty page or band click -> start rubber-band marquee select
          const bandEl = target.closest('[data-band-id]') as HTMLElement | null;
          const additive = Boolean(ev.shiftKey);
          const baseSelectedIds = additive ? [...st.selectedComponentIds] : [];
          if (!additive) {
            st.selectComponents([]);
            st.selectTableCell(null);
            st.selectBand(bandEl?.dataset.bandId ?? null);
          }
          const rect = paper.getBoundingClientRect();
          mode = {
            type: 'select',
            startX: (ev.clientX - rect.left) / zoom,
            startY: (ev.clientY - rect.top) / zoom,
            additive,
            baseSelectedIds,
          };
        },
        contextmenu: (rawEv: Event) => {
          const ev = rawEv as MouseEvent;
          ev.preventDefault();
          const target = ev.target as HTMLElement;
          const bandHeader = target.closest('[data-band-sort-handle]') as HTMLElement | null;
          if (bandHeader?.dataset.bandId) {
            st.selectComponents([]);
            st.selectBand(bandHeader.dataset.bandId);
            openBandContextMenu(ev.clientX, ev.clientY, bandHeader.dataset.bandId);
            return;
          }
          const cellEl = target.closest('[data-table-row][data-table-column]') as HTMLElement | null;
          const compEl = target.closest('[data-component-id]') as HTMLElement | null;
          if (cellEl) {
            const tableId = cellEl.dataset.tableId!;
            const bandId = cellEl.dataset.bandId!;
            const row = Number(cellEl.dataset.tableRow);
            const column = Number(cellEl.dataset.tableColumn);
            const existing = st.selectedTableCell;
            const inExistingRange = Boolean(
              existing
              && existing.tableId === tableId
              && row >= Math.min(existing.startRow, existing.endRow)
              && row <= Math.max(existing.startRow, existing.endRow)
              && column >= Math.min(existing.startColumn, existing.endColumn)
              && column <= Math.max(existing.startColumn, existing.endColumn),
            );
            if (!inExistingRange) {
              st.selectComponents([tableId]);
              st.selectTableCell({ tableId, bandId, startRow: row, startColumn: column, endRow: row, endColumn: column });
            }
            const tableComp = page.bands.find(b => b.id === bandId)?.components.find(c => c.id === tableId);
            openComponentContextMenu(ev.clientX, ev.clientY, tableComp, { row, column }, bandId);
            return;
          }
          if (compEl?.dataset.componentId) {
            const compId = compEl.dataset.componentId;
            if (!st.selectedComponentIds.includes(compId)) {
              st.selectComponents([compId]);
            }
            let foundBandId = '';
            let comp: ReportComponent | undefined;
            for (const b of page.bands) {
              const hit = b.components.find(c => c.id === compId);
              if (hit) { foundBandId = b.id; comp = hit; break; }
            }
            openComponentContextMenu(ev.clientX, ev.clientY, comp, undefined, foundBandId);
            return;
          }
          const bandWrapEl = target.closest('[data-band-id]') as HTMLElement | null;
          const clickedBandId = bandWrapEl?.dataset.bandId ?? page.bands.find(b => b.type === 'data')?.id ?? page.bands[0]?.id ?? '';
          const rect = paper.getBoundingClientRect();
          const pageXMm = pxToMm(ev.clientX - rect.left, zoom);
          const pageYMm = pxToMm(ev.clientY - rect.top, zoom);
          const hitLayout = bandLayouts.find(item => item.band.id === clickedBandId);
          const localXMm = Math.max(0, Math.round((pageXMm - (margins.left ?? 0)) * 10) / 10);
          const localYMm = hitLayout
            ? Math.max(0, Math.round((pageYMm - (margins.top ?? 0) - hitLayout.visualY - BAND_HEADER_MM) * 10) / 10)
            : 4;
          openComponentContextMenu(ev.clientX, ev.clientY, undefined, undefined, undefined, { bandId: clickedBandId, xMm: localXMm, yMm: localYMm });
        },
      },
    });
    pageEl = paper;

    // Watermark overlay
    if (page.watermark?.enabled && page.watermark.text) {
      const wm = page.watermark;
      const wmEl = h(
        'div',
        {
          attrs: { 'data-testid': 'designer-page-watermark' },
          style: {
            position: 'absolute',
            inset: 0,
            display: 'flex',
            justifyContent: wm.horizontalAlign === 'left' ? 'flex-start' : wm.horizontalAlign === 'right' ? 'flex-end' : 'center',
            alignItems: wm.verticalAlign === 'top' ? 'flex-start' : wm.verticalAlign === 'bottom' ? 'flex-end' : 'center',
            color: wm.color,
            opacity: wm.opacity,
            fontFamily: wm.fontFamily,
            fontSize: `${wm.fontSize * MM_TO_PX}px`,
            fontWeight: '600',
            lineHeight: 1,
            whiteSpace: 'pre-wrap',
            pointerEvents: 'none',
            userSelect: 'none',
            zIndex: wm.showBehind === false ? 20 : 1,
          },
        },
        h('span', { text: wm.text, style: { display: 'inline-block', transform: `rotate(${wm.angle}deg)`, transformOrigin: 'center' } }),
      );
      paper.appendChild(wmEl);
    }

    // Page border overlay
    if (page.pageBorder?.enabled && page.pageBorder.style !== 'none' && page.pageBorder.width > 0) {
      const pb = page.pageBorder;
      const bStr = `${pb.width}mm ${pb.style} ${pb.color}`;
      paper.appendChild(
        h('div', {
          attrs: { 'data-testid': 'designer-page-border' },
          style: {
            position: 'absolute',
            inset: `${pb.offset ?? 0}mm`,
            boxSizing: 'border-box',
            borderTop: pb.sides.top ? bStr : 'none',
            borderRight: pb.sides.right ? bStr : 'none',
            borderBottom: pb.sides.bottom ? bStr : 'none',
            borderLeft: pb.sides.left ? bStr : 'none',
            pointerEvents: 'none',
            zIndex: 25,
          },
        }),
      );
    }

    // Printable area container
    const contentArea = h('div', {
      style: {
        position: 'absolute',
        left: marginLeftPx,
        top: marginTopPx,
        width: contentW,
        minHeight: Math.max(100, totalBandsH),
        zIndex: 5,
      },
    });

    const labels = {
      imagePlaceholder: t('canvas.imagePlaceholder'),
      subreportPlaceholder: t('canvas.subreportPlaceholder'),
      localTemplatePlaceholder: t('canvas.localTemplatePlaceholder'),
    };

    for (const { band, visualY } of bandLayouts) {
      const baseColor = BAND_COLORS[band.type] || '#757575';
      const baseLabel = BAND_LABEL_KEYS[band.type] ? t(BAND_LABEL_KEYS[band.type]) : band.type;
      const bandTitle = formatBandTitle(baseLabel, bandLabelIndexes[band.id] ?? 1, band, st.template.dataSources);
      const headerH = mmToPx(BAND_HEADER_MM);
      const bodyH = mmToPx(band.height);
      const isBandSelected = st.selectedBandId === band.id && st.selectedComponentIds.length === 0;
      const isMoveTarget = componentMoveTargetBandId === band.id;

      const bandWrap = h('div', {
        attrs: { 'data-band-id': band.id, 'data-band-type': band.type, 'data-testid': `designer-band-${band.id}` },
        style: {
          position: 'absolute',
          left: 0,
          right: 0,
          top: mmToPx(visualY),
          height: headerH + bodyH,
          border: isBandSelected ? `1.5px solid #1677ff` : `1px dashed ${baseColor}88`,
          boxSizing: 'border-box',
          backgroundColor: isMoveTarget ? `${baseColor}18` : 'transparent',
        },
      });

      const headerBar = h('div', {
        text: bandTitle,
        attrs: {
          'data-band-sort-handle': '',
          'data-band-id': band.id,
          'data-testid': `designer-band-header-${band.id}`,
        },
        style: {
          position: 'relative',
          height: headerH,
          backgroundColor: `${baseColor}44`,
          borderBottom: `1px solid ${baseColor}88`,
          color: '#111827',
          fontSize: 11,
          fontWeight: isBandSelected ? '700' : '500',
          lineHeight: `${headerH}px`,
          padding: '0 6px',
          cursor: 'grab',
          zIndex: 30,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        },
        on: {
          dblclick: (ev) => {
            ev.stopPropagation();
            openBandQuickWizard(band);
          },
        },
      });
      bandWrap.appendChild(headerBar);

      const bandBody = h('div', {
        style: {
          position: 'relative',
          height: bodyH,
          backgroundColor: 'transparent',
        },
      });

      const bandLiveResolver = buildLiveDataResolver(band);
      const bandDsId = band.dataBand?.dataSourceId ?? band.dataSource;
      const sortedComps = band.components.slice().sort((a, b) => (a.zOrder ?? 0) - (b.zOrder ?? 0));
      for (const comp of sortedComps) {
        const isSelected = st.selectedComponentIds.includes(comp.id);
        const isEditing = editingCompId === comp.id;
        const cx = safeCssNumber(mmToPx(comp.x));
        const cy = safeCssNumber(mmToPx(comp.y));
        const cw = safeCssNumber(mmToPx(comp.width));
        const ch = safeCssNumber(mmToPx(comp.height));

        const compOuter = h('div', {
          style: {
            position: 'absolute',
            left: cx,
            top: cy,
            width: cw,
            height: ch,
            outline: isSelected ? '2px solid #1890ff' : 'none',
            borderRadius: 2,
          },
        });

        const compInner = h('div', {
          attrs: { 'data-component-id': comp.id, 'data-component-type': comp.type },
          style: {
            position: 'absolute',
            inset: 0,
            boxSizing: 'border-box',
            cursor: isEditing ? 'text' : 'grab',
            overflow: 'hidden',
            padding: 0,
            backgroundColor: isSelected ? 'rgba(24,144,255,0.06)' : 'transparent',
            zIndex: isSelected ? 100 : 10,
            ...getCompBoxStyle(comp),
          },
          on: {
            dblclick: (ev) => {
              ev.stopPropagation();
              if (comp.type === 'text') {
                startTextInlineEdit(band.id, comp);
              } else if (comp.type === 'richtext') {
                openRichTextModal(band.id, comp);
              }
            },
          },
        });

        if (isEditing && editingKind === 'text') {
          let cancelled = false;
          const textarea = h('textarea', {
            style: {
              width: '100%',
              height: '100%',
              border: 'none',
              outline: 'none',
              resize: 'none',
              background: 'rgba(255,255,255,0.92)',
              fontFamily: 'inherit',
              fontSize: 'inherit',
              fontWeight: 'inherit',
              fontStyle: 'inherit',
              textAlign: (comp as any).textAlign || 'left',
              color: (comp as any).font?.color || '#111827',
              lineHeight: 'inherit',
              padding: 0,
              margin: 0,
              boxSizing: 'border-box',
            },
            on: {
              pointerdown: e => e.stopPropagation(),
              mousedown: e => e.stopPropagation(),
            },
          });
          textarea.value = editText;
          textarea.addEventListener('input', () => { editText = textarea.value; });
          textarea.addEventListener('keydown', (ev) => {
            if (ev.defaultPrevented) return;
            if (ev.key === 'Escape') {
              ev.preventDefault();
              cancelled = true;
              cancelInlineEdit();
            } else if (ev.key === 'Enter' && !ev.shiftKey) {
              ev.preventDefault();
              finishTextEdit(band.id, comp.id, textarea.value);
            }
          });
          textarea.addEventListener('blur', () => {
            if (!cancelled && editingCompId === comp.id && editingKind === 'text') {
              finishTextEdit(band.id, comp.id, textarea.value);
            }
          });
          cleanupInlineAutocomplete();
          activeInlineDetachAc = attachExpressionAutocomplete(textarea, {
            getTemplate: () => ctx.store.getState().template,
            getDataSources: () => ctx.store.getState().dataSources,
            getLocale: () => ctx.getLocale(),
            expressionExtensions: options.expressionExtensions,
            preferredDataSourceId: bandDsId,
            onValueUpdated: val => { editText = val; },
          });
          compInner.appendChild(textarea);
          window.setTimeout(() => { textarea.focus(); textarea.select(); }, 0);
        } else {
          const liveResolver = buildComponentLiveResolver(bandLiveResolver, comp);
          compInner.appendChild(
            renderComponentCanvasContent(comp, band.id, st.selectedTableCell, labels, {
              editingCell,
              editText,
              onStartTableCellEdit: (selection, initialText) => startTableCellInlineEdit(selection, initialText),
              onEditTextChange: text => { editText = text; },
              onFinishTableCellEdit: text => finishTableCellEdit(text),
              onCancelTableCellEdit: () => cancelInlineEdit(),
              attachAutocomplete: el => {
                cleanupInlineAutocomplete();
                activeInlineDetachAc = attachExpressionAutocomplete(el, {
                  getTemplate: () => ctx.store.getState().template,
                  getDataSources: () => ctx.store.getState().dataSources,
                  getLocale: () => ctx.getLocale(),
                  expressionExtensions: options.expressionExtensions,
                  preferredDataSourceId: bandDsId,
                  onValueUpdated: val => { editText = val; },
                });
              },
            }, liveResolver),
          );
        }

        compOuter.appendChild(compInner);
        const borderOverlay = createComponentBorderOverlay(comp, 150);
        if (borderOverlay) compOuter.appendChild(borderOverlay);

        if (isSelected && !isEditing) {
          if (comp.locked) {
            compOuter.appendChild(
              h('div', {
                text: '🔒',
                title: ctx.getLocale() === 'en-US' ? 'Locked' : '已锁定（请在属性面板解除锁定）',
                attrs: { 'data-testid': 'designer-locked-badge' },
                style: {
                  position: 'absolute',
                  right: -8,
                  top: -10,
                  fontSize: 11,
                  lineHeight: 1,
                  background: '#fff7ed',
                  border: '1px solid #fb923c',
                  borderRadius: 3,
                  padding: '1px 3px',
                  zIndex: 230,
                  pointerEvents: 'none',
                },
              }),
            );
          } else {
            for (const handle of RESIZE_HANDLES) {
              const handleEl = h('div', {
                attrs: {
                  'data-resize-handle': '',
                  'data-comp-id': comp.id,
                  'data-band-id': band.id,
                  'data-handle-name': handle,
                },
                style: {
                  position: 'absolute',
                  width: HANDLE_SIZE,
                  height: HANDLE_SIZE,
                  backgroundColor: '#1890ff',
                  border: '1.5px solid #fff',
                  borderRadius: 1,
                  zIndex: 200,
                  cursor: getCursorForHandle(handle),
                },
              });
              applyStyles(handleEl, getHandlePos(handle, cw, ch));
              compOuter.appendChild(handleEl);
            }
          }

          if (comp.type === 'table') {
            compOuter.appendChild(
              h('button', {
                text: '⊞',
                title: ctx.getLocale() === 'en-US'
                  ? 'Click to select whole table, drag to move table'
                  : '点击选中整张表格，按住拖拽可整体移动表格',
                attrs: { type: 'button', 'data-testid': 'table-select-all-handle' },
                className: 'rd-table-select-handle',
                on: {
                  mousedown: rawEv => {
                    const ev = rawEv as MouseEvent;
                    if (ev.button !== 0) return;
                    ev.preventDefault();
                    ev.stopPropagation();
                    const cur = ctx.store.getState();
                    cur.selectBand(null);
                    cur.selectTableCell(null);
                    cur.selectComponents([comp.id]);
                    if (!comp.locked) {
                      mode = {
                        type: 'move',
                        compIds: [comp.id],
                        bandMap: { [comp.id]: band.id },
                        origPositions: { [comp.id]: { x: comp.x, y: comp.y } },
                        startClientX: ev.clientX,
                        startClientY: ev.clientY,
                        dragStarted: false,
                        altClone: Boolean(ev.altKey),
                      };
                    }
                  },
                  click: ev => {
                    ev.preventDefault();
                    ev.stopPropagation();
                  },
                },
              }),
            );
          }

          if (comp.type === 'richtext') {
            compOuter.appendChild(
              createButton({
                ariaLabel: t('richText.edit'),
                title: t('richText.edit'),
                testId: 'designer-richtext-edit-action',
                icon: 'edit',
                variant: 'primary',
                circle: true,
                style: { position: 'absolute', right: -12, top: -12, zIndex: 220 },
                onMouseDown: ev => { ev.preventDefault(); ev.stopPropagation(); },
                onClick: ev => { ev.preventDefault(); ev.stopPropagation(); openRichTextModal(band.id, comp); },
              }),
            );
          }
        }

        bandBody.appendChild(compOuter);
      }

      // Band resize handle
      const resizeHandle = h('div', {
        attrs: { 'data-band-resize': '', 'data-band-id': band.id },
        style: {
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: -4,
          height: 8,
          cursor: 'ns-resize',
          backgroundColor: 'transparent',
          zIndex: 300,
        },
        on: {
          mouseenter: (ev) => { (ev.currentTarget as HTMLElement).style.backgroundColor = '#1890ff44'; },
          mouseleave: (ev) => { (ev.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; },
        },
      });
      bandBody.appendChild(resizeHandle);
      bandWrap.appendChild(bandBody);
      contentArea.appendChild(bandWrap);
    }

    // Band reorder guide & drag preview
    if (bandReorderTarget) {
      const topLine = getBandReorderLineTop(bandLayouts, bandReorderTarget.bandId, bandReorderTarget.targetIndex);
      contentArea.appendChild(
        h('div', {
          style: { position: 'absolute', left: 0, right: 0, top: topLine - 1, height: 3, backgroundColor: '#1677ff', zIndex: 9999, pointerEvents: 'none' },
        }),
      );
    }
    if (bandDragPreview) {
      const dragged = bandLayouts.find(item => item.band.id === bandDragPreview!.bandId)?.band;
      if (dragged) {
        const baseColor = BAND_COLORS[dragged.type] || '#757575';
        contentArea.appendChild(
          h('div', {
            attrs: { 'data-testid': 'designer-band-drag-preview' },
            style: {
              position: 'absolute',
              left: 0,
              right: 0,
              top: safeCssNumber(bandDragPreview.top),
              height: safeCssNumber(mmToPx(BAND_HEADER_MM + dragged.height)),
              border: `1px solid ${baseColor}`,
              backgroundColor: `${baseColor}18`,
              boxShadow: '0 8px 18px rgba(0,0,0,0.22)',
              opacity: 0.85,
              pointerEvents: 'none',
              zIndex: 9998,
            },
          }),
        );
      }
    }

    // Alignment guides
    for (const g of guides) {
      contentArea.appendChild(
        h('div', {
          style: {
            position: 'absolute',
            pointerEvents: 'none',
            zIndex: 9990,
            backgroundColor: '#ef4444',
            ...(g.type === 'horizontal'
              ? { left: 0, right: 0, top: g.position, height: 1 }
              : { top: 0, bottom: 0, left: g.position, width: 1 }),
          },
        }),
      );
    }

    paper.appendChild(contentArea);

    // Persistent user guidelines (drag to reposition, double-click or right-click to delete)
    const allUserGuides = [
      ...(st.userGuides ?? []),
      ...(dragGuidePreview ? [{ id: '__preview__', ...dragGuidePreview }] : []),
    ];
    for (const ug of allUserGuides) {
      const isH = ug.orientation === 'horizontal';
      const posPx = mmToPx(ug.positionMm);
      const isPreview = ug.id === '__preview__';
      const isEn = ctx.getLocale() === 'en-US';
      const lineInner = h('div', {
        style: {
          position: 'absolute',
          pointerEvents: 'none',
          ...(isH
            ? { left: 0, right: 0, top: 3, height: 1, borderTop: '1px dashed #06b6d4' }
            : { top: 0, bottom: 0, left: 3, width: 1, borderLeft: '1px dashed #06b6d4' }),
        },
      });
      paper.appendChild(
        h(
          'div',
          {
            attrs: { 'data-testid': `designer-user-guide-${ug.orientation}`, 'data-guide-id': ug.id },
            title: isEn
              ? `Guide ${ug.positionMm} mm (drag to move, double-click to delete)`
              : `参考线 ${ug.positionMm} mm（拖拽移动，双击或右键删除）`,
            style: {
              position: 'absolute',
              zIndex: 9992,
              ...(isH
                ? { left: 0, right: 0, top: posPx - 3, height: 7, cursor: 'ns-resize' }
                : { top: 0, bottom: 0, left: posPx - 3, width: 7, cursor: 'ew-resize' }),
              pointerEvents: isPreview ? 'none' : 'auto',
            },
            on: isPreview ? undefined : {
              mousedown: (rawEv: Event) => {
                const ev = rawEv as MouseEvent;
                if (ev.button !== 0) return;
                ev.preventDefault();
                ev.stopPropagation();
                mode = {
                  type: 'move-guide',
                  guideId: ug.id,
                  orientation: ug.orientation,
                  origPositionMm: ug.positionMm,
                  positionMm: ug.positionMm,
                };
              },
              dblclick: (ev: Event) => {
                ev.stopPropagation();
                ctx.store.getState().removeUserGuide(ug.id);
              },
              contextmenu: (rawEv: Event) => {
                const ev = rawEv as MouseEvent;
                ev.preventDefault();
                ev.stopPropagation();
                openFloatingMenu({
                  x: ev.clientX,
                  y: ev.clientY,
                  items: [
                    {
                      key: 'del-guide',
                      label: isEn ? 'Delete This Guide' : '删除此参考线',
                      icon: 'delete',
                      danger: true,
                      onClick: () => ctx.store.getState().removeUserGuide(ug.id),
                    },
                    {
                      key: 'clear-guides',
                      label: isEn ? 'Clear All Guides' : '清除所有参考线',
                      icon: 'clear',
                      danger: true,
                      onClick: () => ctx.store.getState().clearUserGuides(),
                    },
                  ],
                });
              },
            },
          },
          lineInner,
        ),
      );
    }

    // Marquee selection box
    if (selBox) {
      paper.appendChild(
        h('div', {
          style: {
            position: 'absolute',
            left: selBox.x,
            top: selBox.y,
            width: selBox.w,
            height: selBox.h,
            border: '1px solid #1677ff',
            backgroundColor: 'rgba(22, 119, 255, 0.1)',
            pointerEvents: 'none',
            zIndex: 9995,
          },
        }),
      );
    }

    stage.appendChild(paper);
    root.appendChild(stage);

    // Floating Zoom bar
    const isDarkTheme = st.designerTheme === 'dark';
    const isEnZoom = ctx.getLocale() === 'en-US';
    const zoomBtn = (label: string, title: string, onClick: () => void, width = 24) => h('button', {
      text: label,
      title,
      attrs: { type: 'button' },
      style: {
        width,
        height: 24,
        border: `1px solid ${isDarkTheme ? '#475569' : '#d9d9d9'}`,
        borderRadius: 3,
        backgroundColor: isDarkTheme ? '#1e293b' : '#fff',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: width > 24 ? 10 : 13,
        padding: 0,
        color: isDarkTheme ? '#e2e8f0' : '#555',
      },
      on: { click: onClick },
    });

    const fitWidth = () => {
      const availW = Math.max(200, root.clientWidth - RULER_SIZE - 80);
      if (pageW > 0) st.setZoom(Math.max(0.25, Math.min(4, Math.round((availW / pageW) * 100) / 100)));
    };
    const fitPage = () => {
      const availW = Math.max(200, root.clientWidth - RULER_SIZE - 80);
      const availH = Math.max(200, root.clientHeight - RULER_SIZE - 80);
      if (pageW > 0 && pageH > 0) {
        st.setZoom(Math.max(0.25, Math.min(4, Math.round(Math.min(availW / pageW, availH / pageH) * 100) / 100)));
      }
    };

    const zoomBar = h(
      'div',
      {
        attrs: { 'data-testid': 'designer-zoom-bar' },
        style: {
          position: 'sticky',
          float: 'right',
          right: 16,
          bottom: 16,
          backgroundColor: isDarkTheme ? '#172033' : '#fff',
          border: `1px solid ${isDarkTheme ? '#334155' : '#d9d9d9'}`,
          borderRadius: 4,
          boxShadow: isDarkTheme ? '0 4px 12px rgba(0,0,0,0.45)' : '0 2px 8px rgba(0,0,0,0.12)',
          zIndex: 10000,
          display: 'inline-flex',
          alignItems: 'center',
          padding: '2px 4px',
          gap: 2,
          marginTop: -40,
          marginRight: 16,
        },
      },
      zoomBtn('−', t('canvas.zoomOut'), () => st.setZoom(Math.max(0.25, Math.round((zoom - 0.1) * 100) / 100))),
      h('span', {
        text: `${Math.round(zoom * 100)}%`,
        title: t('canvas.zoomReset'),
        style: { fontSize: 11, color: isDarkTheme ? '#cbd5e1' : '#555', cursor: 'pointer', padding: '0 6px', minWidth: 40, textAlign: 'center' },
        on: { click: () => st.setZoom(1) },
      }),
      zoomBtn('+', t('canvas.zoomIn'), () => st.setZoom(Math.min(4, Math.round((zoom + 0.1) * 100) / 100))),
      h('div', { style: { width: 1, height: 18, backgroundColor: isDarkTheme ? '#334155' : '#d9d9d9', margin: '0 2px' } }),
      zoomBtn(isEnZoom ? 'Fit W' : '适宽', isEnZoom ? 'Fit Width' : '适应画布宽度', fitWidth, 38),
      zoomBtn(isEnZoom ? 'Fit P' : '整页', isEnZoom ? 'Fit Whole Page' : '适应整页', fitPage, 36),
      zoomBtn('100%', '100%', () => st.setZoom(1), 36),
    );
    root.appendChild(zoomBar);
  };

  disposables.add(ctx.store.subscribe(render));
  disposables.add(ctx.onLocaleChange(render));
  render();

  return {
    element: root,
    update(next) {
      options = { ...options, ...next };
    },
    scrollToComponent(componentId: string) {
      const target = root.querySelector(`[data-component-id="${CSS?.escape ? CSS.escape(componentId) : componentId}"]`) as HTMLElement | null;
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      }
    },
    destroy() {
      if (pendingRafMove !== null) {
        window.cancelAnimationFrame(pendingRafMove);
        pendingRafMove = null;
      }
      cleanupInlineAutocomplete();
      clearTableResizeGuide();
      clearDropHighlight();
      activeRichTextEditor?.destroy();
      activeRichTextModalClose?.();
      disposables.dispose();
      root.remove();
    },
  };
}
