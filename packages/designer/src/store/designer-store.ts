import { createVanillaStore, type VanillaStore } from './vanilla-store';
import type {
  Band,
  BandType,
  BorderConfig,
  BandEventName,
  CalculatedColumn,
  ComponentEventName,
  ComponentType,
  ConditionalFormat,
  DataFieldDescriptions,
  DataGroupMeta,
  DataRelation,
  EventMap,
  EventScript,
  FontConfig,
  JsonFieldType,
  PageEventName,
  Page,
  ReportComponent,
  ReportEventName,
  ReportParameter,
  ReportStyle,
  ReportTemplate,
  ReportVariable,
  TableCell,
  TableComponent,
  TextComponent,
} from '@report-designer/core';
import {
  applyDataFieldDescriptions,
  createDefaultTemplate,
  getDefaultTextStyle,
  isRepeatOnEveryPageBandType,
  normalizeTemplate,
} from '@report-designer/core';
import { CommandDispatcher, registerCommand } from '@report-designer/core';
import type { ReportUnit } from '../page-settings';
import {
  collectComponentNames,
  ensureTemplateBandNames,
  ensureTemplateComponentNames,
  getNextBandName,
  getNextComponentName,
  isComponentNameAvailable,
  normalizeComponentName,
  prepareBandForInsert,
  prepareComponentForInsert,
} from '../report-structure';
import {
  applyDefaultTextStyle,
  applyTextStyleToComponent,
  canUseTextStyle,
  clearTextStyleReference,
  applyLocalTextComponentUpdates,
  normalizeLocalTextComponentUpdates,
  unbindTextStyleFromComponent,
  syncTextComponentStyle,
} from '../text-style-application';
import {
  applyBorderToTableAndCells,
  clearTableCell,
  clearTableCellStyle,
  copyTableCellStyle,
  deleteTableColumn,
  deleteTableRow,
  equalizeTableColumns,
  equalizeTableRows,
  insertTableColumn,
  insertTableRow,
  mergeTableCellRange,
  mergeTableCellRight,
  pasteTableCellStyle,
  setTableCellWidth,
  setTableColumnWidth,
  setTableStructure,
  splitTableCell,
  normalizeTable,
  resolveTableCellStyle,
  updateTableRow,
  type TableCellStyleClipboard,
  type TableRowUpdate,
} from '../table/table-structure';

export interface TableCellSelection {
  tableId: string;
  bandId: string;
  startRow: number;
  startColumn: number;
  endRow: number;
  endColumn: number;
}

export interface TableRowSelection {
  tableId: string;
  bandId: string;
  row: number;
}

export interface DesignerEventNavigationTarget {
  ownerType: 'report' | 'page' | 'band' | 'component';
  ownerId: string;
  eventName: string;
  line?: number;
  column?: number;
  nonce?: number;
}

export interface PendingEventEditorTarget extends DesignerEventNavigationTarget {
  requestId: number;
}

export type PropertyGridMode = 'categorized' | 'alphabetical';
export type PropertyGridLevel = 'basic' | 'standard' | 'professional';
export type DesignerTheme = 'light' | 'dark' | 'office-blue';

export interface CanvasUserGuide {
  id: string;
  orientation: 'horizontal' | 'vertical';
  positionMm: number;
}

export interface HistoryTimelineEntry {
  index: number;
  type: string;
  label: string;
}

export interface FormatPainterPayload {
  font?: FontConfig;
  backgroundColor?: string;
  border?: BorderConfig;
  textAlign?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
}

export interface DesignerState {
  template: ReportTemplate;
  currentPageId: string;
  mode: 'design' | 'preview';
  gridVisible: boolean;
  gridSizeMm: number;
  snapToGrid: boolean;
  liveDataPreview: boolean;
  userGuides: CanvasUserGuide[];
  pendingComponentType: ComponentType | null;
  formatPainterStyle: FormatPainterPayload | null;
  propertyGridMode: PropertyGridMode;
  propertyGridLevel: PropertyGridLevel;
  propertyGridSearch: string;
  designerTheme: DesignerTheme;
  textStyleLibraryOpen: boolean;
  conditionalFormatLibraryOpen: boolean;
  selectedComponentIds: string[];
  selectedBandId: string | null;
  pendingBandInsertType: BandType | null;
  selectedTableRow: TableRowSelection | null;
  selectedTableCell: TableCellSelection | null;
  tableCellStyleClipboard: TableCellStyleClipboard | null;
  pendingEventEditorTarget: PendingEventEditorTarget | null;
  dataSources: Record<string, Record<string, unknown>[]>;
  dispatcher: CommandDispatcher;
  clipboard: ReportComponent[];
  reportUnit: ReportUnit;
  zoom: number;
  isDirty: boolean;

  // Actions
  loadTemplate: (template: ReportTemplate) => void;
  markSaved: () => void;
  updateTemplate: (updater: (template: ReportTemplate) => ReportTemplate) => void;
  replaceReportEvents: (events: EventMap<ReportEventName>) => void;
  replacePageEvents: (pageId: string, events: EventMap<PageEventName>) => void;
  replaceBandEvents: (pageId: string, bandId: string, events: EventMap<BandEventName>) => void;
  replaceComponentEvents: (pageId: string, bandId: string, componentId: string, events: EventMap<ComponentEventName>) => void;
  updateReportEvent: (eventName: ReportEventName, event: EventScript) => void;
  updatePageEvent: (pageId: string, eventName: PageEventName, event: EventScript) => void;
  updateBandEvent: (pageId: string, bandId: string, eventName: BandEventName, event: EventScript) => void;
  updateComponentEvent: (pageId: string, bandId: string, componentId: string, eventName: ComponentEventName, event: EventScript) => void;
  setCurrentPage: (pageId: string) => void;
  setMode: (mode: 'design' | 'preview') => void;
  openTextStyleLibrary: () => void;
  closeTextStyleLibrary: () => void;
  openConditionalFormatLibrary: () => void;
  closeConditionalFormatLibrary: () => void;
  selectComponents: (componentIds: string[]) => void;
  selectBand: (bandId: string | null) => void;
  beginBandInsert: (bandType: BandType) => void;
  cancelBandInsert: () => void;
  insertBandAfter: (pageId: string, afterBandId: string, bandType?: BandType) => void;
  duplicateBandAfter: (pageId: string, bandId: string) => void;
  moveBand: (pageId: string, bandId: string, targetIndex: number) => void;
  selectTableRow: (selection: TableRowSelection | null) => void;
  selectTableCell: (selection: TableCellSelection | null) => void;
  openEventEditorTarget: (target: DesignerEventNavigationTarget) => void;
  consumeEventEditorTarget: (requestId: number) => void;
  setDataSources: (data: Record<string, Record<string, unknown>[]>) => void;
  setReportUnit: (unit: ReportUnit) => void;
  setZoom: (zoom: number) => void;

  // Command-dispatched actions
  addComponent: (pageId: string, bandId: string, component: ReportComponent) => void;
  addComponentToPanel: (pageId: string, bandId: string, panelId: string, component: ReportComponent) => void;
  removeComponent: (pageId: string, bandId: string, componentId: string) => void;
  updateComponent: (pageId: string, bandId: string, componentId: string, updates: Record<string, any>, previous?: Record<string, any>) => void;
  updateComponentSilent: (pageId: string, bandId: string, componentId: string, updates: Record<string, any>) => void;
  moveComponent: (pageId: string, bandId: string, componentId: string, x: number, y: number, prevX?: number, prevY?: number) => void;
  moveComponentToBand: (pageId: string, fromBandId: string, toBandId: string, componentId: string, x: number, y: number, prevX?: number, prevY?: number) => void;
  moveComponentSilent: (pageId: string, bandId: string, componentId: string, x: number, y: number) => void;
  moveComponentsSilent: (pageId: string, moves: Array<{ bandId: string; componentId: string; x: number; y: number }>) => void;
  moveComponentsBatch: (
    pageId: string,
    moves: Array<{ fromBandId: string; toBandId: string; componentId: string; x: number; y: number; prevX: number; prevY: number }>,
  ) => void;
  duplicateComponentsAt: (
    pageId: string,
    items: Array<{ fromBandId: string; toBandId: string; componentId: string; x: number; y: number }>,
  ) => string[];
  resizeBand: (pageId: string, bandId: string, newHeight: number, oldHeight?: number) => void;
  resizeBandSilent: (pageId: string, bandId: string, newHeight: number) => void;

  // Undo/Redo
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  getHistoryTimeline: () => { past: HistoryTimelineEntry[]; future: HistoryTimelineEntry[] };
  jumpToHistory: (targetPastLength: number) => void;
  applyWizardTemplate: (template: ReportTemplate) => void;

  // Alignment / Size / Layer
  alignComponents: (alignment: string) => void;
  sizeComponents: (sizeMode: string) => void;
  bringToFront: () => void;
  sendToBack: () => void;

  // Component operations
  deleteSelected: () => void;
  copySelected: () => void;
  cutSelected: () => void;
  duplicateSelected: () => void;
  pasteClipboard: () => void;
  getClipboard: () => ReportComponent[];
  moveSelectedBy: (dx: number, dy: number) => void;
  resizeSelectedBy: (dw: number, dh: number) => void;
  toggleSelectedFontStyle: (style: 'bold' | 'italic' | 'underline' | 'strikethrough') => void;
  updateSelectedTable: (updates: Parameters<typeof setTableStructure>[1]) => void;
  applySelectedTableBorder: (border: BorderConfig | undefined, options?: { showBorder?: boolean; clearCellOverrides?: boolean }) => void;
  updateSelectedTableRow: (updates: TableRowUpdate) => void;
  updateSelectedTableCell: (updates: Partial<TableCell>) => void;
  setSelectedTableCellWidth: (row: number, column: number, width: number | undefined) => void;
  setSelectedTableColumnWidth: (column: number, width: number | undefined) => void;
  applySelectedStyle: (styleId: string | undefined) => void;
  unbindSelectedStyle: () => void;
  createTextStyle: (style?: Partial<ReportStyle> & { name?: string }) => string;
  duplicateTextStyle: (styleId: string) => string | undefined;
  renameTextStyle: (styleId: string, name: string) => void;
  updateTextStyle: (styleId: string, updates: Partial<ReportStyle>) => void;
  deleteTextStyle: (styleId: string) => void;
  setDefaultTextStyle: (styleId: string | undefined) => void;
  syncTextStyleReferences: (styleId?: string) => void;
  getTextStyleUsageCount: (styleId: string) => number;
  applySelectedConditionalFormat: (formatId: string | undefined) => void;
  createConditionalFormat: (format?: Partial<ConditionalFormat> & { name?: string }) => string;
  duplicateConditionalFormat: (formatId: string) => string | undefined;
  updateConditionalFormat: (formatId: string, updates: Partial<ConditionalFormat>) => void;
  deleteConditionalFormat: (formatId: string) => void;
  insertSelectedTableColumn: (afterColumn?: number) => void;
  deleteSelectedTableColumn: (columnIndex?: number) => void;
  insertSelectedTableRow: (afterRow?: number) => void;
  deleteSelectedTableRow: (rowIndex?: number) => void;
  mergeSelectedTableCellRight: (row: number, column: number) => void;
  mergeSelectedTableCellRange: () => void;
  splitSelectedTableCell: (row: number, column: number) => void;
  clearSelectedTableCell: (row: number, column: number) => void;
  clearSelectedTableCellRange: () => void;
  clearSelectedTableCellStyle: (row: number, column: number) => void;
  copySelectedTableCellStyle: (row: number, column: number) => void;
  pasteSelectedTableCellStyle: (row: number, column: number) => void;
  equalizeSelectedTableColumns: () => void;
  equalizeSelectedTableRows: () => void;

  // Band management
  addBand: (pageId: string, band: Omit<Band, 'id'>) => void;
  updateBand: (pageId: string, bandId: string, updates: Partial<Band>) => void;
  deleteBand: (pageId: string, bandId: string) => void;

  // Page management
  addPage: () => void;
  duplicatePage: (pageId: string) => void;
  renamePage: (pageId: string, name: string) => void;
  deletePage: (pageId: string) => void;
  setPageSettings: (pageId: string, settings: Partial<Page>) => void;

  // Systematic Designer UX & Dictionary actions
  setGridVisible: (visible: boolean) => void;
  setGridSizeMm: (sizeMm: number) => void;
  setSnapToGrid: (snap: boolean) => void;
  setLiveDataPreview: (enabled: boolean) => void;
  addUserGuide: (orientation: 'horizontal' | 'vertical', positionMm: number) => string;
  updateUserGuide: (id: string, positionMm: number) => void;
  removeUserGuide: (id: string) => void;
  clearUserGuides: () => void;
  setTableRowHeight: (tableId: string, bandId: string, rowIndex: number, heightMm: number) => void;
  beginComponentInsert: (type: ComponentType) => void;
  cancelComponentInsert: () => void;
  copyFormatPainter: () => void;
  applyFormatPainter: () => void;
  clearFormatPainter: () => void;
  setPropertyGridMode: (mode: PropertyGridMode) => void;
  setPropertyGridLevel: (level: PropertyGridLevel) => void;
  setPropertyGridSearch: (query: string) => void;
  setDesignerTheme: (theme: DesignerTheme) => void;
  updateSelectedComponentsBatch: (updates: Record<string, any>) => void;
  upsertParameter: (param: ReportParameter) => void;
  deleteParameter: (paramId: string) => void;
  upsertVariable: (variable: ReportVariable) => void;
  deleteVariable: (variableId: string) => void;
  upsertRelation: (relation: DataRelation) => void;
  deleteRelation: (relationId: string) => void;
  upsertCalculatedColumn: (dataSourceId: string, column: CalculatedColumn) => void;
  deleteCalculatedColumn: (dataSourceId: string, columnId: string) => void;
  updateDataSourceMeta: (
    dataSourceId: string,
    updates: { name?: string; label?: string; description?: string },
  ) => void;
  updateDataGroupMeta: (
    dataSourceId: string,
    groupPath: string,
    updates: { label?: string; description?: string },
  ) => void;
  updateDataFieldMeta: (
    dataSourceId: string,
    fieldName: string,
    updates: { label?: string; description?: string; type?: JsonFieldType },
  ) => void;
  batchUpdateDataSourceDescriptions: (
    dataSourceId: string,
    payload: {
      label?: string;
      description?: string;
      groupDescriptions?: Record<string, DataGroupMeta>;
      fields?: Record<string, { label?: string; description?: string; type?: JsonFieldType }>;
    },
  ) => void;
  applyDataDescriptions: (descriptions: DataFieldDescriptions, overwrite?: boolean) => void;

  // Font / text helpers (for toolbar)
  setFontFamily: (family: string) => void;
  setFontBold: (bold: boolean) => void;
  setFontSize: (size: number) => void;
  setFontColor: (color: string) => void;
  setBackgroundColor: (color: string | undefined) => void;
  setTextAlign: (align: 'left' | 'center' | 'right') => void;
  setBorderAll: (enabled: boolean) => void;
  getSelectedFont: () => { family?: string; size?: number; bold?: boolean; italic?: boolean; underline?: boolean; strikethrough?: boolean; color?: string } | null;
  getSelectedTextAlign: () => ('left' | 'center' | 'right') | null;
  getSelectedBackgroundColor: () => string | null;
}

const DEFAULT_PAGE_WIDTH = 210; // A4
const DEFAULT_PAGE_HEIGHT = 297;

const UPDATE_COMPONENTS_COMMAND = 'update-components';
const INSERT_BAND_COMMAND = 'insert-band';
const DELETE_BAND_COMMAND = 'delete-band';
const MOVE_BAND_COMMAND = 'move-band';
const MOVE_COMPONENT_TO_BAND_COMMAND = 'move-component-to-band';
const TEMPLATE_SNAPSHOT_COMMAND = 'template-snapshot';

const DEFAULT_BAND_HEIGHTS: Record<BandType, number> = {
  reportTitle: 40,
  reportSummary: 30,
  pageHeader: 20,
  pageFooter: 20,
  header: 20,
  footer: 20,
  columnHeader: 18,
  columnFooter: 18,
  groupHeader: 25,
  groupFooter: 25,
  data: 20,
  hierarchicalData: 20,
  child: 14,
  emptyData: 16,
  overlay: 20,
};

if (!CommandDispatcher.isAllowed(TEMPLATE_SNAPSHOT_COMMAND)) {
  registerCommand(
    TEMPLATE_SNAPSHOT_COMMAND,
    (_state, payload) => payload.next as ReportTemplate,
    (_state, payload) => payload.previous as ReportTemplate,
  );
}

if (!CommandDispatcher.isAllowed(UPDATE_COMPONENTS_COMMAND)) {
  registerCommand(
    UPDATE_COMPONENTS_COMMAND,
    (state, payload) => applyComponentUpdates(state, payload.updates ?? []),
    (state, payload) => applyComponentUpdates(state, payload.previous ?? []),
  );
}

if (!CommandDispatcher.isAllowed(INSERT_BAND_COMMAND)) {
  registerCommand(
    INSERT_BAND_COMMAND,
    (state, payload) => insertBandInTemplate(state, payload.pageId, payload.afterBandId, payload.band),
    (state, payload) => ({
      ...state,
      pages: state.pages.map(page => page.id === payload.pageId
        ? { ...page, bands: page.bands.filter(band => band.id !== payload.band.id) }
        : page),
    }),
  );
}

if (!CommandDispatcher.isAllowed(DELETE_BAND_COMMAND)) {
  registerCommand(
    DELETE_BAND_COMMAND,
    (state, payload) => ({
      ...state,
      pages: state.pages.map(page => page.id === payload.pageId
        ? { ...page, bands: page.bands.filter(band => band.id !== payload.band.id) }
        : page),
    }),
    (state, payload) => ({
      ...state,
      pages: state.pages.map(page => {
        if (page.id !== payload.pageId) return page;
        const index = Math.max(0, Math.min(payload.index ?? page.bands.length, page.bands.length));
        return {
          ...page,
          bands: [
            ...page.bands.slice(0, index),
            payload.band,
            ...page.bands.slice(index),
          ],
        };
      }),
    }),
  );
}

if (!CommandDispatcher.isAllowed(MOVE_BAND_COMMAND)) {
  registerCommand(
    MOVE_BAND_COMMAND,
    (state, payload) => moveBandInTemplate(state, payload.pageId, payload.bandId, payload.targetIndex),
    (state, payload) => moveBandInTemplate(state, payload.pageId, payload.bandId, payload.fromIndex),
  );
}

if (!CommandDispatcher.isAllowed(MOVE_COMPONENT_TO_BAND_COMMAND)) {
  registerCommand(
    MOVE_COMPONENT_TO_BAND_COMMAND,
    (state, payload) => moveComponentBetweenBandsInTemplate(state, {
      pageId: payload.pageId,
      fromBandId: payload.fromBandId,
      toBandId: payload.toBandId,
      componentId: payload.componentId,
      x: payload.x,
      y: payload.y,
    }),
    (state, payload) => moveComponentBetweenBandsInTemplate(state, {
      pageId: payload.pageId,
      fromBandId: payload.toBandId,
      toBandId: payload.fromBandId,
      componentId: payload.componentId,
      x: payload.prevX,
      y: payload.prevY,
      fallbackComponent: payload.component,
    }),
  );
}

export type DesignerStore = VanillaStore<DesignerState>;

export function createDesignerStore(initialTemplate?: ReportTemplate): DesignerStore {
  const seedTemplate = ensureTemplateComponentNames(
    ensureTemplateBandNames(initialTemplate ? normalizeTemplate(initialTemplate) : createDefaultTemplate()),
  );
  return createVanillaStore<DesignerState>((rawSet, get) => {
  let savedTemplateRef: ReportTemplate = seedTemplate;
  const set: typeof rawSet = (partial) => {
    rawSet((state) => {
      const next = typeof partial === 'function' ? partial(state) : partial;
      if (next && 'template' in next && next.template !== undefined && !('isDirty' in next)) {
        return { ...next, isDirty: next.template !== savedTemplateRef };
      }
      return next;
    });
  };
  const dispatcher = new CommandDispatcher();
  const updateSelectedTableComponents = (updater: (table: TableComponent) => TableComponent) => {
    const { template, currentPageId, selectedComponentIds, dispatcher } = get();
    if (selectedComponentIds.length === 0) return;
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;

    const selected = new Set(selectedComponentIds);
    const updates: ComponentUpdatePayload[] = [];
    const previous: ComponentUpdatePayload[] = [];

    for (const band of page.bands) {
      for (const component of band.components) {
        if (!selected.has(component.id) || component.type !== 'table') continue;
        const nextTable = updater(component as TableComponent);
        if (JSON.stringify(nextTable) === JSON.stringify(component)) continue;

        const target = {
          pageId: currentPageId,
          bandId: band.id,
          componentId: component.id,
        };
        updates.push({
          ...target,
          updates: tableHistorySnapshot(nextTable),
        });
        previous.push({
          ...target,
          updates: tableHistorySnapshot(component as TableComponent),
        });
      }
    }

    if (updates.length === 0) return;

    const nextTemplate = dispatcher.execute(template, {
      type: UPDATE_COMPONENTS_COMMAND,
      payload: {
        pageId: currentPageId,
        updates,
        previous,
      },
      execute: () => template,
      undo: () => template,
    });
    set({ template: nextTemplate });
  };

  const updateSelectedTableCellComponent = (updates: Partial<TableCell>) => {
    const { template, currentPageId, selectedTableCell, dispatcher } = get();
    if (!selectedTableCell) return;

    const normalizedSelection = normalizeTableCellSelection(selectedTableCell);
    const band = findBand(template, currentPageId, normalizedSelection.bandId);
    const component = band?.components.find(item => item.id === normalizedSelection.tableId);
    if (!component || component.type !== 'table') return;

    const nextTable = updateTableCell(component as TableComponent, normalizedSelection, updates);
    if (JSON.stringify(nextTable) === JSON.stringify(component)) return;

    const nextTemplate = dispatcher.execute(template, {
      type: 'update-component',
      payload: {
        pageId: currentPageId,
        bandId: normalizedSelection.bandId,
        componentId: normalizedSelection.tableId,
        updates: tableHistorySnapshot(nextTable),
        previous: tableHistorySnapshot(component as TableComponent),
      },
      execute: () => template,
      undo: () => template,
    });
    set({ template: nextTemplate });
  };

  const getSelectedTableCellContext = () => {
    const { template, currentPageId, selectedTableCell } = get();
    if (!selectedTableCell) return null;
    const normalizedSel = normalizeTableCellSelection(selectedTableCell);
    const band = findBand(template, currentPageId, normalizedSel.bandId);
    const comp = band?.components.find(item => item.id === normalizedSel.tableId);
    if (!comp || comp.type !== 'table') return null;
    const table = normalizeTable(comp as TableComponent);
    const row = table.rows?.[normalizedSel.startRow];
    const cell = row?.cells[normalizedSel.startColumn];
    if (!row || !cell) return null;
    return {
      selection: normalizedSel,
      table,
      row,
      cell,
      style: resolveTableCellStyle(table, row, cell),
    };
  };

  const updateSelectedTableCellFont = (
    updater: (currentFont: NonNullable<TableCell['font']>) => NonNullable<TableCell['font']>,
  ): boolean => {
    const { template, currentPageId, selectedTableCell, dispatcher } = get();
    if (!selectedTableCell) return false;
    const normalizedSel = normalizeTableCellSelection(selectedTableCell);
    const band = findBand(template, currentPageId, normalizedSel.bandId);
    const comp = band?.components.find(item => item.id === normalizedSel.tableId);
    if (!comp || comp.type !== 'table') return false;
    const table = normalizeTable(comp as TableComponent);
    const rows = (table.rows ?? []).map((row, rowIndex) => ({
      ...row,
      cells: row.cells.map((cell, columnIndex) => {
        const inRange = rowIndex >= normalizedSel.startRow
          && rowIndex <= normalizedSel.endRow
          && columnIndex >= normalizedSel.startColumn
          && columnIndex <= normalizedSel.endColumn;
        if (!inRange) return cell;
        const resolvedFont = resolveTableCellStyle(table, row, cell).font;
        const baseFont = {
          family: 'Microsoft YaHei',
          size: 10,
          bold: false,
          italic: false,
          underline: false,
          strikethrough: false,
          color: '#000000',
          ...(resolvedFont ?? {}),
          ...(cell.font ?? {}),
        };
        return { ...cell, font: updater(baseFont) };
      }),
    }));
    const nextTable = normalizeTable({ ...table, rows });
    if (JSON.stringify(nextTable) === JSON.stringify(comp)) return true;
    const nextTemplate = dispatcher.execute(template, {
      type: 'update-component',
      payload: {
        pageId: currentPageId,
        bandId: normalizedSel.bandId,
        componentId: normalizedSel.tableId,
        updates: tableHistorySnapshot(nextTable),
        previous: tableHistorySnapshot(comp as TableComponent),
      },
      execute: () => template,
      undo: () => template,
    });
    set({ template: nextTemplate });
    return true;
  };

  const defaultFontForComponent = (comp: ReportComponent) => ({
    family: 'Microsoft YaHei',
    size: 10,
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    color: '#000000',
    ...((comp as any).font ?? {}),
  });

  const commitTemplate = (nextTemplate: ReportTemplate, extraState: Partial<DesignerState> = {}) => {
    const { template, dispatcher } = get();
    if (nextTemplate === template) {
      if (Object.keys(extraState).length > 0) set(extraState);
      return;
    }
    const executed = dispatcher.execute(template, {
      type: TEMPLATE_SNAPSHOT_COMMAND,
      payload: { previous: template, next: nextTemplate },
      execute: () => nextTemplate,
      undo: () => template,
    });
    set({ template: executed, ...extraState });
  };

  return {
    template: seedTemplate,
    currentPageId: seedTemplate.pages[0]?.id || '',
    mode: 'design',
    gridVisible: true,
    gridSizeMm: 5,
    snapToGrid: true,
    liveDataPreview: false,
    userGuides: [],
    pendingComponentType: null,
    formatPainterStyle: null,
    propertyGridMode: 'categorized',
    propertyGridLevel: 'standard',
    propertyGridSearch: '',
    designerTheme: 'light',
    textStyleLibraryOpen: false,
  conditionalFormatLibraryOpen: false,
  selectedComponentIds: [],
  selectedBandId: null,
  pendingBandInsertType: null,
  selectedTableRow: null,
  selectedTableCell: null,
    tableCellStyleClipboard: null,
    pendingEventEditorTarget: null,
    dataSources: {},
    dispatcher,
    clipboard: [],
    reportUnit: 'mm',
    zoom: 1,
    isDirty: false,

  loadTemplate: (template) => {
    const normalizedTemplate = ensureTemplateComponentNames(ensureTemplateBandNames(normalizeTemplate(template)));
    dispatcher.clear();
    savedTemplateRef = normalizedTemplate;
    set({
      template: normalizedTemplate,
      currentPageId: normalizedTemplate.pages[0]?.id || '',
      mode: 'design',
      textStyleLibraryOpen: false,
      conditionalFormatLibraryOpen: false,
      selectedComponentIds: [],
      selectedBandId: null,
      pendingBandInsertType: null,
      pendingComponentType: null,
      formatPainterStyle: null,
      propertyGridSearch: '',
      selectedTableRow: null,
      selectedTableCell: null,
      tableCellStyleClipboard: null,
      pendingEventEditorTarget: null,
      userGuides: [],
      clipboard: [],
      reportUnit: 'mm',
      zoom: 1,
      isDirty: false,
    });
  },

  markSaved: () => {
    savedTemplateRef = get().template;
    set({ isDirty: false });
  },

  updateTemplate: (updater) => set(state => ({ template: updater(state.template) })),

  replaceReportEvents: (events) => set(state => ({
    template: { ...state.template, events: cleanEventMap(events) as EventMap<ReportEventName> },
  })),

  replacePageEvents: (pageId, events) => set(state => ({
    template: {
      ...state.template,
      pages: state.template.pages.map(page => page.id === pageId
        ? { ...page, events: cleanEventMap(events) as EventMap<PageEventName> }
        : page),
    },
  })),

  replaceBandEvents: (pageId, bandId, events) => set(state => ({
    template: {
      ...state.template,
      pages: state.template.pages.map(page => page.id === pageId ? {
        ...page,
        bands: page.bands.map(band => band.id === bandId ? {
          ...band,
          events: cleanEventMap(events) as EventMap<BandEventName>,
        } : band),
      } : page),
    },
  })),

  replaceComponentEvents: (pageId, bandId, componentId, events) => set(state => ({
    template: {
      ...state.template,
      pages: state.template.pages.map(page => page.id === pageId ? {
        ...page,
        bands: page.bands.map(band => band.id === bandId ? {
          ...band,
          components: band.components.map(component => (
            component.id === componentId
              ? { ...component, events: cleanEventMap(events) as EventMap<ComponentEventName> }
              : component
          )),
        } : band),
      } : page),
    },
  })),

  updateReportEvent: (eventName, event) => {
    const events = { ...(get().template.events ?? {}), [eventName]: event };
    get().replaceReportEvents(events);
  },

  updatePageEvent: (pageId, eventName, event) => {
    const page = get().template.pages.find(item => item.id === pageId);
    const events = { ...(page?.events ?? {}), [eventName]: event };
    get().replacePageEvents(pageId, events);
  },

  updateBandEvent: (pageId, bandId, eventName, event) => {
    const band = findBand(get().template, pageId, bandId);
    const events = { ...(band?.events ?? {}), [eventName]: event };
    get().replaceBandEvents(pageId, bandId, events);
  },

  updateComponentEvent: (pageId, bandId, componentId, eventName, event) => {
    const band = findBand(get().template, pageId, bandId);
    const component = band?.components.find(item => item.id === componentId);
    const events = { ...(component?.events ?? {}), [eventName]: event };
    get().replaceComponentEvents(pageId, bandId, componentId, events);
  },

  setCurrentPage: (pageId) => set({ currentPageId: pageId }),

  setMode: (mode) => set({ mode }),

  openTextStyleLibrary: () => set({ textStyleLibraryOpen: true }),

  closeTextStyleLibrary: () => set({ textStyleLibraryOpen: false }),

  openConditionalFormatLibrary: () => set({ conditionalFormatLibraryOpen: true }),

  closeConditionalFormatLibrary: () => set({ conditionalFormatLibraryOpen: false }),

  selectComponents: (componentIds) => set({ selectedComponentIds: componentIds, selectedTableRow: null, selectedTableCell: null }),

  selectBand: (bandId) => set({ selectedBandId: bandId, selectedTableRow: null, selectedTableCell: null }),

  beginBandInsert: (bandType) => set({
    pendingBandInsertType: bandType,
    selectedComponentIds: [],
    selectedBandId: null,
    selectedTableRow: null,
    selectedTableCell: null,
  }),

  cancelBandInsert: () => set({ pendingBandInsertType: null }),

  insertBandAfter: (pageId, afterBandId, bandType) => {
    const { template, dispatcher, pendingBandInsertType } = get();
    const page = template.pages.find(item => item.id === pageId);
    const type = bandType ?? pendingBandInsertType;
    if (!page || !type) return;

    const band = createBandForInsert(page.bands, type);
    const newTemplate = dispatcher.execute(template, {
      type: INSERT_BAND_COMMAND,
      payload: { pageId, afterBandId, band },
      execute: () => template,
      undo: () => template,
    });
    set({
      template: newTemplate,
      selectedComponentIds: [],
      selectedBandId: band.id,
      selectedTableRow: null,
      selectedTableCell: null,
      pendingBandInsertType: null,
    });
  },

  duplicateBandAfter: (pageId, bandId) => {
    const { template, dispatcher } = get();
    const page = template.pages.find(item => item.id === pageId);
    const source = page?.bands.find(band => band.id === bandId);
    if (!page || !source) return;

    const band = cloneBandForInsert(page.bands, source, template);
    const newTemplate = dispatcher.execute(template, {
      type: INSERT_BAND_COMMAND,
      payload: { pageId, afterBandId: bandId, band },
      execute: () => template,
      undo: () => template,
    });
    set({
      template: newTemplate,
      selectedComponentIds: [],
      selectedBandId: band.id,
      selectedTableCell: null,
      pendingBandInsertType: null,
    });
  },

  moveBand: (pageId, bandId, targetIndex) => {
    const { template, dispatcher } = get();
    const page = template.pages.find(item => item.id === pageId);
    const fromIndex = page?.bands.findIndex(band => band.id === bandId) ?? -1;
    if (!page || fromIndex < 0) return;
    const normalizedTargetIndex = clampBandIndex(targetIndex, page.bands.length);
    if (fromIndex === normalizedTargetIndex) {
      set({
        selectedBandId: bandId,
        selectedComponentIds: [],
        selectedTableRow: null,
        selectedTableCell: null,
      });
      return;
    }

    const newTemplate = dispatcher.execute(template, {
      type: MOVE_BAND_COMMAND,
      payload: { pageId, bandId, fromIndex, targetIndex: normalizedTargetIndex },
      execute: () => template,
      undo: () => template,
    });
    set({
      template: newTemplate,
      selectedBandId: bandId,
      selectedComponentIds: [],
      selectedTableRow: null,
      selectedTableCell: null,
      pendingBandInsertType: null,
    });
  },

  selectTableRow: (selection) => set({
    selectedTableRow: selection,
    selectedTableCell: null,
    selectedComponentIds: selection ? [selection.tableId] : get().selectedComponentIds,
    selectedBandId: selection ? null : get().selectedBandId,
  }),

  selectTableCell: (selection) => set({
    selectedTableCell: selection ? normalizeTableCellSelection(selection) : null,
    selectedTableRow: null,
    selectedComponentIds: selection ? [selection.tableId] : get().selectedComponentIds,
    selectedBandId: selection ? null : get().selectedBandId,
  }),

  openEventEditorTarget: (target) => set(state => ({
    pendingEventEditorTarget: {
      ...target,
      requestId: target.nonce ?? Date.now(),
    },
  })),

  consumeEventEditorTarget: (requestId) => set(state => (
    state.pendingEventEditorTarget?.requestId === requestId
      ? { pendingEventEditorTarget: null }
      : {}
  )),

  setDataSources: (data) => set({ dataSources: data }),

  setReportUnit: (reportUnit) => set({ reportUnit }),

  setZoom: (zoom) => set({ zoom }),

  addComponent: (pageId, bandId, component) => {
    const { template, dispatcher } = get();
    const styledComponent = isTextComponent(component)
      ? applyDefaultTextStyle(component, template.styles)
      : component;
    const normalizedComponent = prepareComponentForInsert(template, styledComponent);
    const newTemplate = dispatcher.execute(template, {
      type: 'add-component',
      payload: { pageId, bandId, component: normalizedComponent },
      execute: () => template,
      undo: () => template,
    });
    set({ template: newTemplate, selectedComponentIds: [normalizedComponent.id], selectedBandId: undefined });
  },

  addComponentToPanel: (pageId, bandId, panelId, component) => {
    const { template, dispatcher } = get();
    const band = findBand(template, pageId, bandId);
    const panel = band?.components.find(item => item.id === panelId && item.type === 'panel') as (ReportComponent & { components?: ReportComponent[] }) | undefined;
    if (!panel) return;
    const styledComponent = isTextComponent(component)
      ? applyDefaultTextStyle(component, template.styles)
      : component;
    const normalizedComponent = prepareComponentForInsert(template, styledComponent);
    const previous = { ...panel, components: [...(panel.components ?? [])] };
    const nextComponents = [...(panel.components ?? []), normalizedComponent];
    const newTemplate = dispatcher.execute(template, {
      type: 'update-component',
      payload: { pageId, bandId, componentId: panelId, updates: { components: nextComponents }, previous },
      execute: () => template,
      undo: () => template,
    });
    set({ template: newTemplate, selectedComponentIds: [panelId], selectedBandId: undefined });
  },

  removeComponent: (pageId, bandId, componentId) => {
    const { template, dispatcher } = get();
    const band = findBand(template, pageId, bandId);
    const comp = band?.components.find(c => c.id === componentId);
    const newTemplate = dispatcher.execute(template, {
      type: 'remove-component',
      payload: { pageId, bandId, componentId, component: comp },
      execute: () => template,
      undo: () => template,
    });
    set({ template: newTemplate });
  },

  updateComponent: (pageId, bandId, componentId, updates, previous) => {
    const { template, dispatcher } = get();
    const band = findBand(template, pageId, bandId);
    const comp = band ? findComponentInTree(band.components, componentId) : undefined;
    if (!comp) return;
    const normalizedUpdates = comp && isTextComponent(comp)
      ? normalizeLocalTextComponentUpdates(comp, updates)
      : updates;
    const sanitizedUpdates = sanitizeComponentUpdates(template, componentId, normalizedUpdates);
    const compareBase = previous ? ({ ...comp, ...previous } as ReportComponent) : comp;
    const changedUpdates = getChangedComponentUpdates(compareBase, sanitizedUpdates);
    if (Object.keys(changedUpdates).length === 0) return;
    const prevData = previous || (comp ? { ...comp } : undefined);
    const newTemplate = dispatcher.execute(template, {
      type: UPDATE_COMPONENTS_COMMAND,
      payload: {
        updates: [{ pageId, bandId, componentId, updates: changedUpdates }],
        previous: prevData ? [{ pageId, bandId, componentId, updates: prevData }] : [],
      },
      execute: () => template,
      undo: () => template,
    });
    if (newTemplate !== template) set({ template: newTemplate });
  },

  moveComponent: (pageId, bandId, componentId, x, y, prevX, prevY) => {
    const { template, dispatcher } = get();
    const newTemplate = dispatcher.execute(template, {
      type: 'move-component',
      payload: { pageId, bandId, componentId, x, y, prevX, prevY },
      execute: () => template,
      undo: () => template,
    });
    set({ template: newTemplate });
  },

  moveComponentToBand: (pageId, fromBandId, toBandId, componentId, x, y, prevX, prevY) => {
    const { template, dispatcher } = get();
    if (fromBandId === toBandId) {
      get().moveComponent(pageId, fromBandId, componentId, x, y, prevX, prevY);
      return;
    }
    const sourceBand = findBand(template, pageId, fromBandId);
    const component = sourceBand?.components.find(item => item.id === componentId);
    if (!component) return;
    const newTemplate = dispatcher.execute(template, {
      type: MOVE_COMPONENT_TO_BAND_COMMAND,
      payload: { pageId, fromBandId, toBandId, componentId, component, x, y, prevX, prevY },
      execute: () => template,
      undo: () => template,
    });
    set({
      template: newTemplate,
      selectedComponentIds: [componentId],
      selectedBandId: null,
      selectedTableRow: null,
      selectedTableCell: null,
    });
  },

  updateComponentSilent: (pageId, bandId, componentId, updates) => {
    const { template } = get();
    const newTemplate = applyComponentUpdates(template, [{ pageId, bandId, componentId, updates }]);
    if (newTemplate !== template) set({ template: newTemplate });
  },

  moveComponentSilent: (pageId, bandId, componentId, x, y) => {
    const { template } = get();
    const newTemplate = {
      ...template,
      pages: template.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          bands: p.bands.map(b => {
            if (b.id !== bandId) return b;
            return {
              ...b,
              components: b.components.map(c => {
                if (c.id !== componentId) return c;
                return { ...c, x, y };
              }),
            };
          }),
        };
      }),
    };
    set({ template: newTemplate });
  },

  moveComponentsSilent: (pageId, moves) => {
    if (moves.length === 0) return;
    const { template } = get();
    const byBand = new Map<string, Map<string, { x: number; y: number }>>();
    for (const move of moves) {
      let map = byBand.get(move.bandId);
      if (!map) {
        map = new Map();
        byBand.set(move.bandId, map);
      }
      map.set(move.componentId, { x: move.x, y: move.y });
    }
    const newTemplate = {
      ...template,
      pages: template.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          bands: p.bands.map(b => {
            const bandMoves = byBand.get(b.id);
            if (!bandMoves) return b;
            return {
              ...b,
              components: b.components.map(c => {
                const pos = bandMoves.get(c.id);
                return pos ? { ...c, x: pos.x, y: pos.y } : c;
              }),
            };
          }),
        };
      }),
    };
    set({ template: newTemplate });
  },

  moveComponentsBatch: (pageId, moves) => {
    if (moves.length === 0) return;
    if (moves.length === 1) {
      const m = moves[0];
      if (m.fromBandId !== m.toBandId) {
        get().moveComponentToBand(pageId, m.fromBandId, m.toBandId, m.componentId, m.x, m.y, m.prevX, m.prevY);
      } else {
        get().moveComponent(pageId, m.fromBandId, m.componentId, m.x, m.y, m.prevX, m.prevY);
      }
      return;
    }
    const { template, dispatcher } = get();
    const hasCrossBand = moves.some(m => m.fromBandId !== m.toBandId);
    if (!hasCrossBand) {
      const updates: ComponentUpdatePayload[] = moves.map(m => ({
        pageId,
        bandId: m.fromBandId,
        componentId: m.componentId,
        updates: { x: m.x, y: m.y },
      }));
      const previous: ComponentUpdatePayload[] = moves.map(m => ({
        pageId,
        bandId: m.fromBandId,
        componentId: m.componentId,
        updates: { x: m.prevX, y: m.prevY },
      }));
      const nextTemplate = dispatcher.execute(template, {
        type: UPDATE_COMPONENTS_COMMAND,
        payload: { pageId, updates, previous },
        execute: () => template,
        undo: () => template,
      });
      set({ template: nextTemplate });
      return;
    }
    // Cross-band multi-component move: restore prev positions for snapshot base, then apply moves atomically
    let baseTemplate = template;
    for (const m of moves) {
      baseTemplate = applyComponentUpdates(baseTemplate, [{
        pageId,
        bandId: m.fromBandId,
        componentId: m.componentId,
        updates: { x: m.prevX, y: m.prevY },
      }]);
    }
    let nextTemplate = baseTemplate;
    for (const m of moves) {
      if (m.fromBandId !== m.toBandId) {
        nextTemplate = moveComponentBetweenBandsInTemplate(nextTemplate, {
          pageId,
          fromBandId: m.fromBandId,
          toBandId: m.toBandId,
          componentId: m.componentId,
          x: m.x,
          y: m.y,
        });
      } else {
        nextTemplate = applyComponentUpdates(nextTemplate, [{
          pageId,
          bandId: m.fromBandId,
          componentId: m.componentId,
          updates: { x: m.x, y: m.y },
        }]);
      }
    }
    const executed = dispatcher.execute(baseTemplate, {
      type: TEMPLATE_SNAPSHOT_COMMAND,
      payload: { previous: baseTemplate, next: nextTemplate },
      execute: () => nextTemplate,
      undo: () => baseTemplate,
    });
    set({
      template: executed,
      selectedComponentIds: moves.map(m => m.componentId),
      selectedBandId: null,
      selectedTableRow: null,
      selectedTableCell: null,
    });
  },

  duplicateComponentsAt: (pageId, items) => {
    if (items.length === 0) return [];
    const { template } = get();
    const page = template.pages.find(p => p.id === pageId);
    if (!page) return [];
    let nextTemplate = template;
    const newIds: string[] = [];
    for (const item of items) {
      const sourceBand = nextTemplate.pages.find(p => p.id === pageId)?.bands.find(b => b.id === item.fromBandId);
      const sourceComp = sourceBand?.components.find(c => c.id === item.componentId);
      if (!sourceComp) continue;
      const prepared = prepareComponentForInsert(nextTemplate, { ...sourceComp, name: sourceComp.name });
      const cloned = cloneComponentTreeWithNewIds(prepared);
      const placed: ReportComponent = { ...cloned, x: item.x, y: item.y };
      nextTemplate = {
        ...nextTemplate,
        pages: nextTemplate.pages.map(p => (
          p.id !== pageId
            ? p
            : {
                ...p,
                bands: p.bands.map(b => (
                  b.id !== item.toBandId ? b : { ...b, components: [...b.components, placed] }
                )),
              }
        )),
      };
      newIds.push(placed.id);
    }
    if (newIds.length > 0) {
      commitTemplate(nextTemplate, {
        selectedComponentIds: newIds,
        selectedBandId: null,
        selectedTableRow: null,
        selectedTableCell: null,
      });
    }
    return newIds;
  },

  resizeBand: (pageId, bandId, newHeight, oldHeight) => {
    const { template, dispatcher } = get();
    const band = findBand(template, pageId, bandId);
    const normalizedHeight = normalizeBandHeight(newHeight, band);
    const newTemplate = dispatcher.execute(template, {
      type: 'resize-band',
      payload: { pageId, bandId, newHeight: normalizedHeight, oldHeight },
      execute: () => template,
      undo: () => template,
    });
    set({ template: newTemplate });
  },

  resizeBandSilent: (pageId, bandId, newHeight) => {
    const { template } = get();
    const newTemplate = {
      ...template,
      pages: template.pages.map(p => {
        if (p.id !== pageId) return p;
        return {
          ...p,
          bands: p.bands.map(b => {
            if (b.id !== bandId) return b;
            return { ...b, height: normalizeBandHeight(newHeight, b) };
          }),
        };
      }),
    };
    set({ template: newTemplate });
  },

  undo: () => {
    const { template, dispatcher, currentPageId, selectedComponentIds, selectedBandId, selectedTableCell } = get();
    const newTemplate = dispatcher.undo(template);
    if (!newTemplate) return;
    const nextPage = newTemplate.pages.find(p => p.id === currentPageId) ?? newTemplate.pages[0];
    const nextPageId = nextPage?.id ?? '';
    const existingBandIds = new Set(nextPage?.bands.map(b => b.id) ?? []);
    const existingCompIds = new Set(
      (nextPage?.bands ?? []).flatMap(b => b.components.map(c => c.id)),
    );
    const nextSelectedCompIds = selectedComponentIds.filter(id => existingCompIds.has(id));
    const nextBandId = selectedBandId && existingBandIds.has(selectedBandId) ? selectedBandId : null;
    const nextCell = selectedTableCell && existingCompIds.has(selectedTableCell.tableId) ? selectedTableCell : null;
    set({
      template: newTemplate,
      currentPageId: nextPageId,
      selectedComponentIds: nextSelectedCompIds,
      selectedBandId: nextBandId,
      selectedTableCell: nextCell,
      selectedTableRow: null,
    });
  },

  redo: () => {
    const { template, dispatcher, currentPageId, selectedComponentIds, selectedBandId, selectedTableCell } = get();
    const newTemplate = dispatcher.redo(template);
    if (!newTemplate) return;
    const nextPage = newTemplate.pages.find(p => p.id === currentPageId) ?? newTemplate.pages[0];
    const nextPageId = nextPage?.id ?? '';
    const existingBandIds = new Set(nextPage?.bands.map(b => b.id) ?? []);
    const existingCompIds = new Set(
      (nextPage?.bands ?? []).flatMap(b => b.components.map(c => c.id)),
    );
    const nextSelectedCompIds = selectedComponentIds.filter(id => existingCompIds.has(id));
    const nextBandId = selectedBandId && existingBandIds.has(selectedBandId) ? selectedBandId : null;
    const nextCell = selectedTableCell && existingCompIds.has(selectedTableCell.tableId) ? selectedTableCell : null;
    set({
      template: newTemplate,
      currentPageId: nextPageId,
      selectedComponentIds: nextSelectedCompIds,
      selectedBandId: nextBandId,
      selectedTableCell: nextCell,
      selectedTableRow: null,
    });
  },

  canUndo: () => get().dispatcher.canUndo(),

  canRedo: () => get().dispatcher.canRedo(),

  alignComponents: (alignment) => {
    const { template, currentPageId, selectedComponentIds, dispatcher } = get();
    if (selectedComponentIds.length < 2) return;

    // Find all selected components in the same band
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;

    // Group by band
    const byBand = new Map<string, string[]>();
    for (const id of selectedComponentIds) {
      for (const band of page.bands) {
        if (band.components.some(c => c.id === id)) {
          if (!byBand.has(band.id)) byBand.set(band.id, []);
          byBand.get(band.id)!.push(id);
          break;
        }
      }
    }

    let newTemplate = template;
    for (const [bandId, compIds] of byBand) {
      const band = page.bands.find(b => b.id === bandId);
      if (!band) continue;
      const comps = compIds.map(id => band.components.find(c => c.id === id)!).filter(c => Boolean(c) && !c.locked);
      if (comps.length < 2) continue;
      const unlockedIds = comps.map(c => c.id);

      const updates: Record<string, any>[] = [];
      const previous: Record<string, any>[] = [];

      switch (alignment) {
        case 'left': {
          const minX = Math.min(...comps.map(c => c.x));
          for (const c of comps) {
            previous.push({ x: c.x });
            updates.push({ x: minX });
          }
          break;
        }
        case 'right': {
          const maxX = Math.max(...comps.map(c => c.x + c.width));
          for (const c of comps) {
            previous.push({ x: c.x });
            updates.push({ x: maxX - c.width });
          }
          break;
        }
        case 'center-h': {
          const minX = Math.min(...comps.map(c => c.x));
          const maxX = Math.max(...comps.map(c => c.x + c.width));
          const center = (minX + maxX) / 2;
          for (const c of comps) {
            previous.push({ x: c.x });
            updates.push({ x: center - c.width / 2 });
          }
          break;
        }
        case 'top': {
          const minY = Math.min(...comps.map(c => c.y));
          for (const c of comps) {
            previous.push({ y: c.y });
            updates.push({ y: minY });
          }
          break;
        }
        case 'bottom': {
          const maxY = Math.max(...comps.map(c => c.y + c.height));
          for (const c of comps) {
            previous.push({ y: c.y });
            updates.push({ y: maxY - c.height });
          }
          break;
        }
        case 'center-v': {
          const minY = Math.min(...comps.map(c => c.y));
          const maxY = Math.max(...comps.map(c => c.y + c.height));
          const center = (minY + maxY) / 2;
          for (const c of comps) {
            previous.push({ y: c.y });
            updates.push({ y: center - c.height / 2 });
          }
          break;
        }
        case 'distribute-h': {
          if (comps.length < 3) continue;
          const sorted = [...comps].sort((a, b) => a.x - b.x);
          const minLeft = sorted[0].x;
          const maxRight = sorted[sorted.length - 1].x + sorted[sorted.length - 1].width;
          const totalWidth = sorted.reduce((sum, c) => sum + c.width, 0);
          const gap = (maxRight - minLeft - totalWidth) / (sorted.length - 1);
          let cursor = minLeft;
          const sortedIds = sorted.map(c => c.id);
          for (let i = 0; i < sorted.length; i += 1) {
            const c = sorted[i];
            previous.push({ x: c.x });
            updates.push({ x: Math.round(cursor * 10) / 10 });
            cursor += c.width + gap;
          }
          if (updates.length > 0) {
            newTemplate = dispatcher.execute(newTemplate, {
              type: 'align-components',
              payload: { pageId: currentPageId, bandId, componentIds: sortedIds, alignment, updates, previous },
              execute: () => newTemplate,
              undo: () => newTemplate,
            });
          }
          continue;
        }
        case 'distribute-v': {
          if (comps.length < 3) continue;
          const sorted = [...comps].sort((a, b) => a.y - b.y);
          const minTop = sorted[0].y;
          const maxBottom = sorted[sorted.length - 1].y + sorted[sorted.length - 1].height;
          const totalHeight = sorted.reduce((sum, c) => sum + c.height, 0);
          const gap = (maxBottom - minTop - totalHeight) / (sorted.length - 1);
          let cursor = minTop;
          const sortedIds = sorted.map(c => c.id);
          for (let i = 0; i < sorted.length; i += 1) {
            const c = sorted[i];
            previous.push({ y: c.y });
            updates.push({ y: Math.round(cursor * 10) / 10 });
            cursor += c.height + gap;
          }
          if (updates.length > 0) {
            newTemplate = dispatcher.execute(newTemplate, {
              type: 'align-components',
              payload: { pageId: currentPageId, bandId, componentIds: sortedIds, alignment, updates, previous },
              execute: () => newTemplate,
              undo: () => newTemplate,
            });
          }
          continue;
        }
      }

      if (updates.length > 0) {
        newTemplate = dispatcher.execute(newTemplate, {
          type: 'align-components',
          payload: { pageId: currentPageId, bandId, componentIds: unlockedIds, alignment, updates, previous },
          execute: () => newTemplate,
          undo: () => newTemplate,
        });
      }
    }

    set({ template: newTemplate });
  },

  sizeComponents: (sizeMode) => {
    const { template, currentPageId, selectedComponentIds, dispatcher } = get();
    if (selectedComponentIds.length < 2) return;

    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;

    // Group by band
    const byBand = new Map<string, string[]>();
    for (const id of selectedComponentIds) {
      for (const band of page.bands) {
        if (band.components.some(c => c.id === id)) {
          if (!byBand.has(band.id)) byBand.set(band.id, []);
          byBand.get(band.id)!.push(id);
          break;
        }
      }
    }

    let newTemplate = template;
    for (const [bandId, compIds] of byBand) {
      const band = page.bands.find(b => b.id === bandId);
      if (!band) continue;
      const comps = compIds.map(id => band.components.find(c => c.id === id)!).filter(c => Boolean(c) && !c.locked);
      if (comps.length < 2) continue;
      const unlockedIds = comps.map(c => c.id);

      const first = comps[0];
      const updates: Record<string, any>[] = [];
      const previous: Record<string, any>[] = [];

      switch (sizeMode) {
        case 'same-width':
          for (const c of comps) {
            previous.push({ width: c.width });
            updates.push({ width: first.width });
          }
          break;
        case 'same-height':
          for (const c of comps) {
            previous.push({ height: c.height });
            updates.push({ height: first.height });
          }
          break;
        case 'same-size':
          for (const c of comps) {
            previous.push({ width: c.width, height: c.height });
            updates.push({ width: first.width, height: first.height });
          }
          break;
      }

      if (updates.length > 0) {
        newTemplate = dispatcher.execute(newTemplate, {
          type: 'size-components',
          payload: { pageId: currentPageId, bandId, componentIds: unlockedIds, sizeMode, updates, previous },
          execute: () => newTemplate,
          undo: () => newTemplate,
        });
      }
    }

    set({ template: newTemplate });
  },

  bringToFront: () => {
    const { template, currentPageId, selectedComponentIds, dispatcher } = get();
    if (selectedComponentIds.length === 0) return;

    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;

    let newTemplate = template;
    for (const band of page.bands) {
      const bandComps = band.components.filter(c => selectedComponentIds.includes(c.id));
      if (bandComps.length === 0) continue;

      const orderedComps = [...bandComps].sort((a, b) => selectedComponentIds.indexOf(a.id) - selectedComponentIds.indexOf(b.id));
      const zOrders = band.components.map(c => c.zOrder ?? 0);
      const maxZ = zOrders.length > 0 ? Math.max(...zOrders) : 0;
      newTemplate = dispatcher.execute(newTemplate, {
        type: 'align-components',
        payload: {
          pageId: currentPageId,
          bandId: band.id,
          componentIds: orderedComps.map(comp => comp.id),
          alignment: 'bring-to-front',
          updates: orderedComps.map((comp, index) => ({ zOrder: maxZ + index + 1 })),
          previous: orderedComps.map(comp => ({ zOrder: comp.zOrder })),
        },
        execute: () => newTemplate,
        undo: () => newTemplate,
      });
    }

    set({ template: newTemplate });
  },

  sendToBack: () => {
    const { template, currentPageId, selectedComponentIds, dispatcher } = get();
    if (selectedComponentIds.length === 0) return;

    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;

    let newTemplate = template;
    for (const band of page.bands) {
      const bandComps = band.components.filter(c => selectedComponentIds.includes(c.id));
      if (bandComps.length === 0) continue;

      const orderedComps = [...bandComps].sort((a, b) => selectedComponentIds.indexOf(a.id) - selectedComponentIds.indexOf(b.id));
      const zOrders = band.components.map(c => c.zOrder ?? 0);
      const minZ = zOrders.length > 0 ? Math.min(...zOrders) : 0;
      newTemplate = dispatcher.execute(newTemplate, {
        type: 'align-components',
        payload: {
          pageId: currentPageId,
          bandId: band.id,
          componentIds: orderedComps.map(comp => comp.id),
          alignment: 'send-to-back',
          updates: orderedComps.map((comp, index) => ({ zOrder: minZ - orderedComps.length + index })),
          previous: orderedComps.map(comp => ({ zOrder: comp.zOrder })),
        },
        execute: () => newTemplate,
        undo: () => newTemplate,
      });
    }

    set({ template: newTemplate });
  },

  deleteSelected: () => {
    const { template, currentPageId, selectedComponentIds, selectedBandId, dispatcher } = get();
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;

    if (selectedBandId && selectedComponentIds.length === 0) {
      const bandIndex = page.bands.findIndex(band => band.id === selectedBandId);
      const band = bandIndex >= 0 ? page.bands[bandIndex] : undefined;
      if (!band) return;
      const newTemplate = dispatcher.execute(template, {
        type: DELETE_BAND_COMMAND,
        payload: { pageId: currentPageId, band, index: bandIndex },
        execute: () => template,
        undo: () => template,
      });
      set({
        template: newTemplate,
        selectedBandId: null,
        selectedComponentIds: [],
        selectedTableRow: null,
        selectedTableCell: null,
      });
      return;
    }

    const removable: Array<{ bandId: string; component: ReportComponent }> = [];
    const remainingLockedIds: string[] = [];
    for (const band of page.bands) {
      for (const component of band.components) {
        if (!selectedComponentIds.includes(component.id)) continue;
        if (component.locked) {
          remainingLockedIds.push(component.id);
        } else {
          removable.push({ bandId: band.id, component });
        }
      }
    }
    if (removable.length === 0) return;

    if (removable.length === 1) {
      const target = removable[0];
      const newTemplate = dispatcher.execute(template, {
        type: 'remove-component',
        payload: { pageId: currentPageId, bandId: target.bandId, componentId: target.component.id, component: target.component },
        execute: () => template,
        undo: () => template,
      });
      set({ template: newTemplate, selectedComponentIds: remainingLockedIds });
      return;
    }

    const removeSet = new Set(removable.map(item => item.component.id));
    const nextTemplate: ReportTemplate = {
      ...template,
      pages: template.pages.map(p => (
        p.id !== currentPageId
          ? p
          : {
              ...p,
              bands: p.bands.map(b => ({
                ...b,
                components: b.components.filter(c => !removeSet.has(c.id)),
              })),
            }
      )),
    };
    commitTemplate(nextTemplate, { selectedComponentIds: remainingLockedIds });
  },

  copySelected: () => {
    const { template, currentPageId, selectedComponentIds } = get();
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;
    const comps: ReportComponent[] = [];
    for (const band of page.bands) {
      for (const comp of band.components) {
        if (selectedComponentIds.includes(comp.id)) {
          comps.push({ ...comp });
        }
      }
    }
    set({ clipboard: comps });
  },

  cutSelected: () => {
    get().copySelected();
    get().deleteSelected();
  },

  duplicateSelected: () => {
    get().copySelected();
    get().pasteClipboard();
  },

  pasteClipboard: () => {
    const { template, currentPageId, selectedComponentIds, clipboard, dispatcher } = get();
    if (clipboard.length === 0) return;
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return;
    const pasteBandId = selectedComponentIds.length > 0
      ? page.bands.find(b => b.components.some(c => c.id === selectedComponentIds[0]))?.id
      : page.bands.find(b => b.type === 'data')?.id ?? page.bands[0]?.id;
    if (!pasteBandId) return;
    if (clipboard.length === 1) {
      const comp = clipboard[0];
      const preparedComp = prepareComponentForInsert(template, { ...comp, name: comp.name });
      const clonedComp = cloneComponentTreeWithNewIds(preparedComp);
      const component = { ...clonedComp, x: comp.x + 5, y: comp.y + 5 };
      const newTemplate = dispatcher.execute(template, {
        type: 'add-component',
        payload: { pageId: currentPageId, bandId: pasteBandId, component },
        execute: () => template,
        undo: () => template,
      });
      set({ template: newTemplate, selectedComponentIds: [component.id] });
      return;
    }

    const newIds: string[] = [];
    let workingTemplate = template;
    for (const comp of clipboard) {
      const preparedComp = prepareComponentForInsert(workingTemplate, { ...comp, name: comp.name });
      const clonedComp = cloneComponentTreeWithNewIds(preparedComp);
      const component = { ...clonedComp, x: comp.x + 5, y: comp.y + 5 };
      workingTemplate = {
        ...workingTemplate,
        pages: workingTemplate.pages.map(p => (
          p.id !== currentPageId
            ? p
            : {
                ...p,
                bands: p.bands.map(b => (b.id !== pasteBandId ? b : { ...b, components: [...b.components, component] })),
              }
        )),
      };
      newIds.push(component.id);
    }
    commitTemplate(workingTemplate, { selectedComponentIds: newIds });
  },

  getClipboard: () => get().clipboard,

  moveSelectedBy: (dx, dy) => {
    const { template, currentPageId, selectedComponentIds, dispatcher } = get();
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page || selectedComponentIds.length === 0) return;

    let newTemplate = template;
    for (const band of page.bands) {
      const comps = band.components.filter(comp => selectedComponentIds.includes(comp.id) && !comp.locked);
      if (comps.length === 0) continue;
      const updates = comps.map(comp => ({
        x: Math.round((comp.x + dx) * 10) / 10,
        y: Math.round((comp.y + dy) * 10) / 10,
      }));
      const previous = comps.map(comp => ({ x: comp.x, y: comp.y }));
      newTemplate = dispatcher.execute(newTemplate, {
        type: 'align-components',
        payload: { pageId: currentPageId, bandId: band.id, componentIds: comps.map(comp => comp.id), alignment: 'move', updates, previous },
        execute: () => newTemplate,
        undo: () => newTemplate,
      });
    }
    set({ template: newTemplate });
  },

  resizeSelectedBy: (dw, dh) => {
    const { template, currentPageId, selectedComponentIds, dispatcher } = get();
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page || selectedComponentIds.length === 0) return;

    let newTemplate = template;
    for (const band of page.bands) {
      const comps = band.components.filter(comp => selectedComponentIds.includes(comp.id) && !comp.locked);
      if (comps.length === 0) continue;
      const updates = comps.map(comp => ({
        width: Math.max(1, Math.round((comp.width + dw) * 10) / 10),
        height: Math.max(1, Math.round((comp.height + dh) * 10) / 10),
      }));
      const previous = comps.map(comp => ({ width: comp.width, height: comp.height }));
      newTemplate = dispatcher.execute(newTemplate, {
        type: 'size-components',
        payload: { pageId: currentPageId, bandId: band.id, componentIds: comps.map(comp => comp.id), sizeMode: 'nudge-size', updates, previous },
        execute: () => newTemplate,
        undo: () => newTemplate,
      });
    }
    set({ template: newTemplate });
  },

  toggleSelectedFontStyle: (style) => {
    const cellCtx = getSelectedTableCellContext();
    if (cellCtx) {
      const nextValue = !cellCtx.style.font?.[style];
      updateSelectedTableCellFont(font => ({ ...font, [style]: nextValue }));
      return;
    }
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      const font = (comp as any).font;
      if (!font && comp.type !== 'table') return comp;
      const base = defaultFontForComponent(comp);
      const fontUpdates = { [style]: !base[style] };
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { font: fontUpdates });
      }
      return { ...comp, font: { ...base, ...fontUpdates } };
    });
    commitTemplate(newTemplate);
  },

  updateSelectedTable: (updates) => {
    updateSelectedTableComponents(table => setTableStructure(table, updates));
  },

  applySelectedTableBorder: (border, options) => {
    updateSelectedTableComponents(table => applyBorderToTableAndCells(table, border, options));
  },

  updateSelectedTableRow: (updates) => {
    const { selectedTableRow } = get();
    if (!selectedTableRow) return;
    updateSelectedTableComponents(table => updateTableRow(table, selectedTableRow.row, updates));
  },

  updateSelectedTableCell: (updates) => {
    updateSelectedTableCellComponent(updates);
  },

  setSelectedTableCellWidth: (row, column, width) => {
    updateSelectedTableComponents(table => setTableCellWidth(table, row, column, width));
  },

  setSelectedTableColumnWidth: (column, width) => {
    updateSelectedTableComponents(table => setTableColumnWidth(table, column, width));
  },

  applySelectedStyle: (styleId) => {
    const { template, currentPageId, selectedComponentIds } = get();
    const style = styleId ? template.styles.find(item => item.id === styleId) : undefined;
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      if (!canUseTextStyle(comp)) return comp;
      if (!styleId || !style) {
        return clearTextStyleReference(comp);
      }
      return applyTextStyleToComponent(comp, style);
    });
    commitTemplate(newTemplate);
  },

  unbindSelectedStyle: () => {
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      if (!canUseTextStyle(comp)) return comp;
      return unbindTextStyleFromComponent(comp, template.styles);
    });
    commitTemplate(newTemplate);
  },

  createTextStyle: (style) => {
    const { template } = get();
    const nextStyle = createTextStyleDraft(template, style);
    set({ template: { ...template, styles: [...template.styles, nextStyle] } });
    return nextStyle.id;
  },

  duplicateTextStyle: (styleId) => {
    const { template } = get();
    const style = template.styles.find(item => item.id === styleId);
    if (!style) return undefined;

    const duplicate = cloneTextStyle(style, {
      id: createTextStyleId(),
      name: `${style.name} Copy`,
      isDefault: false,
    });

    set({ template: { ...template, styles: [...template.styles, duplicate] } });
    return duplicate.id;
  },

  renameTextStyle: (styleId, name) => {
    const { template } = get();
    set({
      template: {
        ...template,
        styles: template.styles.map(style => (
          style.id === styleId ? { ...style, name } : style
        )),
      },
    });
  },

  updateTextStyle: (styleId, updates) => {
    const { template } = get();
    const styles = template.styles.map(style => (
      style.id === styleId ? mergeTextStyle(style, updates) : style
    ));
    const nextTemplate = syncTextStyleReferencesInTemplate({ ...template, styles }, styleId);
    set({ template: nextTemplate });
  },

  deleteTextStyle: (styleId) => {
    const { template } = get();
    const nextTemplate = clearTextStyleReferencesInTemplate({
      ...template,
      styles: template.styles.filter(style => style.id !== styleId),
    }, styleId);
    set({ template: nextTemplate });
  },

  setDefaultTextStyle: (styleId) => {
    const { template } = get();
    set({
      template: {
        ...template,
        styles: template.styles.map(style => ({
          ...style,
          isDefault: styleId ? style.id === styleId : false,
        })),
      },
    });
  },

  syncTextStyleReferences: (styleId) => {
    const { template } = get();
    set({ template: syncTextStyleReferencesInTemplate(template, styleId) });
  },

  getTextStyleUsageCount: (styleId) => {
    const { template } = get();
    return countTextStyleUsage(template, styleId);
  },

  applySelectedConditionalFormat: (formatId) => {
    const { template, currentPageId, selectedComponentIds } = get();
    const exists = formatId ? template.conditionalFormats.some(item => item.id === formatId) : false;
    const nextFormatId = exists ? formatId : undefined;
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, component => {
      const nextComponent = { ...component } as ReportComponent;
      if (nextFormatId) {
        nextComponent.conditionalFormat = nextFormatId;
      } else {
        delete nextComponent.conditionalFormat;
      }
      return nextComponent;
    });
    set({ template: newTemplate });
  },

  createConditionalFormat: (format) => {
    const { template } = get();
    const nextFormat = createConditionalFormatDraft(template, format);
    set({ template: { ...template, conditionalFormats: [...template.conditionalFormats, nextFormat] } });
    return nextFormat.id;
  },

  duplicateConditionalFormat: (formatId) => {
    const { template } = get();
    const format = template.conditionalFormats.find(item => item.id === formatId);
    if (!format) return undefined;

    const duplicate = cloneConditionalFormat(format, {
      id: createConditionalFormatId(),
      name: `${format.name} Copy`,
    });
    set({ template: { ...template, conditionalFormats: [...template.conditionalFormats, duplicate] } });
    return duplicate.id;
  },

  updateConditionalFormat: (formatId, updates) => {
    const { template } = get();
    set({
      template: {
        ...template,
        conditionalFormats: template.conditionalFormats.map(format => (
          format.id === formatId ? mergeConditionalFormat(format, updates) : format
        )),
      },
    });
  },

  deleteConditionalFormat: (formatId) => {
    const { template } = get();
    const nextTemplate = clearConditionalFormatReferencesInTemplate({
      ...template,
      conditionalFormats: template.conditionalFormats.filter(format => format.id !== formatId),
    }, formatId);
    set({ template: nextTemplate });
  },

  insertSelectedTableColumn: (afterColumn) => {
    updateSelectedTableComponents(table => insertTableColumn(table, afterColumn));
  },

  deleteSelectedTableColumn: (columnIndex) => {
    const sel = get().selectedTableCell;
    const targetCol = columnIndex ?? sel?.startColumn;
    updateSelectedTableComponents(table => deleteTableColumn(table, targetCol));
    if (sel) {
      const page = get().template.pages.find(p => p.id === get().currentPageId);
      const band = page?.bands.find(b => b.id === sel.bandId);
      const tbl = band?.components.find(c => c.id === sel.tableId) as TableComponent | undefined;
      const maxCol = Math.max(0, (tbl?.rows?.[0]?.cells.length ?? 1) - 1);
      const nextCol = Math.min(sel.startColumn, maxCol);
      set({ selectedTableCell: { ...sel, startColumn: nextCol, endColumn: nextCol } });
    }
  },

  insertSelectedTableRow: (afterRow) => {
    const sel = get().selectedTableCell;
    const targetRow = afterRow ?? sel?.endRow ?? sel?.startRow;
    updateSelectedTableComponents(table => insertTableRow(table, targetRow));
  },

  deleteSelectedTableRow: (rowIndex) => {
    const sel = get().selectedTableCell;
    const targetRow = rowIndex ?? sel?.startRow;
    updateSelectedTableComponents(table => deleteTableRow(table, targetRow));
    if (sel) {
      const page = get().template.pages.find(p => p.id === get().currentPageId);
      const band = page?.bands.find(b => b.id === sel.bandId);
      const tbl = band?.components.find(c => c.id === sel.tableId) as TableComponent | undefined;
      const maxRow = Math.max(0, (tbl?.rows?.length ?? 1) - 1);
      const nextRow = Math.min(sel.startRow, maxRow);
      set({ selectedTableCell: { ...sel, startRow: nextRow, endRow: nextRow } });
    }
  },

  mergeSelectedTableCellRight: (row, column) => {
    updateSelectedTableComponents(table => mergeTableCellRight(table, row, column));
  },

  mergeSelectedTableCellRange: () => {
    const { selectedTableCell } = get();
    if (!selectedTableCell) return;
    const selection = normalizeTableCellSelection(selectedTableCell);
    updateSelectedTableComponents(table => mergeTableCellRange(
      table,
      selection.startRow,
      selection.startColumn,
      selection.endRow,
      selection.endColumn,
    ));
  },

  splitSelectedTableCell: (row, column) => {
    updateSelectedTableComponents(table => splitTableCell(table, row, column));
  },

  clearSelectedTableCell: (row, column) => {
    updateSelectedTableComponents(table => clearTableCell(table, row, column));
  },

  clearSelectedTableCellRange: () => {
    updateSelectedTableCellComponent({ text: '' });
  },

  clearSelectedTableCellStyle: (row, column) => {
    updateSelectedTableComponents(table => clearTableCellStyle(table, row, column));
  },

  copySelectedTableCellStyle: (row, column) => {
    const { template, currentPageId, selectedComponentIds } = get();
    const page = template.pages.find(item => item.id === currentPageId);
    const selected = new Set(selectedComponentIds);
    const table = page?.bands
      .flatMap(band => band.components)
      .find(component => selected.has(component.id) && component.type === 'table') as TableComponent | undefined;
    if (!table) return;

    set({ tableCellStyleClipboard: copyTableCellStyle(table, row, column) });
  },

  pasteSelectedTableCellStyle: (row, column) => {
    const { tableCellStyleClipboard } = get();
    updateSelectedTableComponents(table => pasteTableCellStyle(table, row, column, tableCellStyleClipboard));
  },

  equalizeSelectedTableColumns: () => {
    updateSelectedTableComponents(table => equalizeTableColumns(table));
  },

  equalizeSelectedTableRows: () => {
    updateSelectedTableComponents(table => equalizeTableRows(table));
  },

  addBand: (pageId, band) => {
    const { template } = get();
    const newBand: Band = prepareBandForInsert(template, {
      ...band,
      id: `band_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      components: [],
    });
    const newTemplate = {
      ...template,
      pages: template.pages.map(p => {
        if (p.id !== pageId) return p;
        return { ...p, bands: [...p.bands, newBand] };
      }),
    };
    commitTemplate(newTemplate);
  },

  updateBand: (pageId, bandId, updates) => {
    const { template } = get();
    const newTemplate = {
      ...template,
      pages: template.pages.map(p => (
        p.id !== pageId
          ? p
          : {
              ...p,
              bands: p.bands.map(b => (b.id === bandId ? { ...b, ...updates } : b)),
            }
      )),
    };
    commitTemplate(newTemplate);
  },

  deleteBand: (pageId, bandId) => {
    const { template, dispatcher } = get();
    const page = template.pages.find(item => item.id === pageId);
    const bandIndex = page?.bands.findIndex(band => band.id === bandId) ?? -1;
    const band = page && bandIndex >= 0 ? page.bands[bandIndex] : undefined;
    if (!band) return;
    const newTemplate = dispatcher.execute(template, {
      type: DELETE_BAND_COMMAND,
      payload: { pageId, band, index: bandIndex },
      execute: () => template,
      undo: () => template,
    });
    set({
      template: newTemplate,
      selectedBandId: get().selectedBandId === bandId ? null : get().selectedBandId,
      selectedComponentIds: [],
      selectedTableRow: null,
      selectedTableCell: null,
    });
  },

  addPage: () => {
    const { template } = get();
    const existingBands = template.pages.flatMap(page => page.bands);
    const pageHeaderBand = { ...createBandForInsert(existingBands, 'pageHeader'), height: 20 };
    const dataBand = { ...createBandForInsert([...existingBands, pageHeaderBand], 'data'), height: 50 };
    const pageFooterBand = { ...createBandForInsert([...existingBands, pageHeaderBand, dataBand], 'pageFooter'), height: 20 };
    const newPage: Page = {
      id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `Page${template.pages.length + 1}`,
      width: DEFAULT_PAGE_WIDTH,
      height: DEFAULT_PAGE_HEIGHT,
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
      orientation: 'portrait',
      bands: [pageHeaderBand, dataBand, pageFooterBand],
    };
    commitTemplate(
      { ...template, pages: [...template.pages, newPage] },
      { currentPageId: newPage.id, selectedComponentIds: [], selectedBandId: null, selectedTableCell: null },
    );
  },

  duplicatePage: (pageId) => {
    const { template } = get();
    const source = template.pages.find(p => p.id === pageId);
    if (!source) return;
    const existingBands = template.pages.flatMap(p => p.bands);
    const clonedBands: Band[] = [];
    for (const band of source.bands) {
      clonedBands.push(cloneBandForInsert([...existingBands, ...clonedBands], band, template));
    }
    const copyPage: Page = {
      ...JSON.parse(JSON.stringify(source)),
      id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name || 'Page'} Copy`,
      bands: clonedBands,
    };
    const idx = template.pages.findIndex(p => p.id === pageId);
    const nextPages = [...template.pages.slice(0, idx + 1), copyPage, ...template.pages.slice(idx + 1)];
    commitTemplate(
      { ...template, pages: nextPages },
      { currentPageId: copyPage.id, selectedComponentIds: [], selectedBandId: null, selectedTableCell: null },
    );
  },

  renamePage: (pageId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const { template } = get();
    commitTemplate({
      ...template,
      pages: template.pages.map(p => (p.id === pageId ? { ...p, name: trimmed } : p)),
    });
  },

  deletePage: (pageId) => {
    const { template, currentPageId } = get();
    if (template.pages.length <= 1) return;
    const newPages = template.pages.filter(p => p.id !== pageId);
    commitTemplate(
      { ...template, pages: newPages },
      {
        currentPageId: currentPageId === pageId ? newPages[0].id : currentPageId,
        selectedComponentIds: [],
        selectedBandId: null,
        selectedTableCell: null,
      },
    );
  },

  setPageSettings: (pageId, settings) => {
    const { template } = get();
    const newTemplate = {
      ...template,
      pages: template.pages.map(p => {
        if (p.id !== pageId) return p;
        return { ...p, ...settings } as Page;
      }),
    };
    commitTemplate(newTemplate);
  },

  setGridVisible: (gridVisible) => set({ gridVisible }),
  setGridSizeMm: (gridSizeMm) => set({ gridSizeMm: Math.max(1, gridSizeMm) }),
  setSnapToGrid: (snapToGrid) => set({ snapToGrid }),
  beginComponentInsert: (pendingComponentType) => set({ pendingComponentType, pendingBandInsertType: null }),
  cancelComponentInsert: () => set({ pendingComponentType: null }),
  copyFormatPainter: () => {
    const font = get().getSelectedFont();
    const backgroundColor = get().getSelectedBackgroundColor() ?? undefined;
    const textAlign = get().getSelectedTextAlign() ?? undefined;
    const cellCtx = getSelectedTableCellContext();
    let border: BorderConfig | undefined = cellCtx?.style.border;
    let verticalAlign: 'top' | 'middle' | 'bottom' | undefined = cellCtx?.style.verticalAlign;
    if (!cellCtx) {
      const { template, currentPageId, selectedComponentIds } = get();
      const page = template.pages.find(p => p.id === currentPageId);
      const comp = selectedComponentIds.length === 1
        ? page?.bands.map(b => findComponentInTree(b.components, selectedComponentIds[0])).find(Boolean)
        : undefined;
      border = (comp as any)?.border;
      verticalAlign = (comp as any)?.verticalAlign;
    }
    if (!font && !backgroundColor && !border && !textAlign) return;
    set({
      formatPainterStyle: {
        font: font ? { ...font } : undefined,
        backgroundColor,
        border: border ? JSON.parse(JSON.stringify(border)) : undefined,
        textAlign,
        verticalAlign,
      },
    });
  },
  applyFormatPainter: () => {
    const painter = get().formatPainterStyle;
    if (!painter) return;
    if (get().selectedTableCell) {
      updateSelectedTableCellComponent({
        ...(painter.font ? { font: { ...painter.font } } : {}),
        ...(painter.backgroundColor !== undefined ? { backgroundColor: painter.backgroundColor } : {}),
        ...(painter.border ? { border: JSON.parse(JSON.stringify(painter.border)) } : {}),
        ...(painter.textAlign ? { textAlign: painter.textAlign } : {}),
        ...(painter.verticalAlign ? { verticalAlign: painter.verticalAlign } : {}),
      });
      set({ formatPainterStyle: null });
      return;
    }
    get().updateSelectedComponentsBatch({
      ...(painter.font ? { font: { ...painter.font } } : {}),
      ...(painter.backgroundColor !== undefined ? { backgroundColor: painter.backgroundColor } : {}),
      ...(painter.border ? { border: JSON.parse(JSON.stringify(painter.border)) } : {}),
      ...(painter.textAlign ? { textAlign: painter.textAlign } : {}),
      ...(painter.verticalAlign ? { verticalAlign: painter.verticalAlign } : {}),
    });
    set({ formatPainterStyle: null });
  },
  clearFormatPainter: () => set({ formatPainterStyle: null }),
  setPropertyGridMode: (propertyGridMode) => set({ propertyGridMode }),
  setPropertyGridLevel: (propertyGridLevel) => set({ propertyGridLevel }),
  setPropertyGridSearch: (propertyGridSearch) => set({ propertyGridSearch }),
  setDesignerTheme: (designerTheme) => set({ designerTheme }),

  updateSelectedComponentsBatch: (updates) => {
    const { template, currentPageId, selectedComponentIds } = get();
    if (selectedComponentIds.length === 0) return;
    const nextTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, updates);
      }
      const next = { ...comp, ...updates } as any;
      if (updates.font && (comp as any).font) {
        next.font = { ...(comp as any).font, ...updates.font };
      }
      return next;
    });
    commitTemplate(nextTemplate);
  },

  upsertParameter: (param) => {
    const { template } = get();
    const list = template.parameters ?? [];
    const exists = list.some(p => p.id === param.id);
    const parameters = exists ? list.map(p => (p.id === param.id ? param : p)) : [...list, param];
    commitTemplate({ ...template, parameters });
  },

  deleteParameter: (paramId) => {
    const { template } = get();
    commitTemplate({ ...template, parameters: (template.parameters ?? []).filter(p => p.id !== paramId) });
  },

  upsertVariable: (variable) => {
    const { template } = get();
    const list = template.variables ?? [];
    const exists = list.some(v => v.id === variable.id);
    const variables = exists ? list.map(v => (v.id === variable.id ? variable : v)) : [...list, variable];
    commitTemplate({ ...template, variables });
  },

  deleteVariable: (variableId) => {
    const { template } = get();
    commitTemplate({ ...template, variables: (template.variables ?? []).filter(v => v.id !== variableId) });
  },

  upsertRelation: (relation) => {
    const { template } = get();
    const list = template.relations ?? [];
    const exists = list.some(r => r.id === relation.id);
    const relations = exists ? list.map(r => (r.id === relation.id ? relation : r)) : [...list, relation];
    commitTemplate({ ...template, relations });
  },

  deleteRelation: (relationId) => {
    const { template } = get();
    commitTemplate({ ...template, relations: (template.relations ?? []).filter(r => r.id !== relationId) });
  },

  upsertCalculatedColumn: (dataSourceId, column) => {
    const { template } = get();
    const hasDs = template.dataSources.some(ds => ds.id === dataSourceId);
    const dataSources = hasDs
      ? template.dataSources.map(ds => {
          if (ds.id !== dataSourceId) return ds;
          const cols = ds.calculatedColumns ?? [];
          const exists = cols.some(c => c.id === column.id);
          return {
            ...ds,
            calculatedColumns: exists ? cols.map(c => (c.id === column.id ? column : c)) : [...cols, column],
          };
        })
      : [...template.dataSources, { id: dataSourceId, name: dataSourceId, type: 'json' as const, fields: [], calculatedColumns: [column] }];
    commitTemplate({ ...template, dataSources });
  },

  deleteCalculatedColumn: (dataSourceId, columnId) => {
    const { template } = get();
    const dataSources = template.dataSources.map(ds => (
      ds.id === dataSourceId
        ? { ...ds, calculatedColumns: (ds.calculatedColumns ?? []).filter(c => c.id !== columnId) }
        : ds
    ));
    commitTemplate({ ...template, dataSources });
  },

  updateDataSourceMeta: (dataSourceId, updates) => {
    const { template } = get();
    const dataSources = template.dataSources.map(ds => {
      if (ds.id !== dataSourceId) return ds;
      const nextName = updates.name !== undefined ? (updates.name.trim() || ds.name) : ds.name;
      const nextLabel = updates.label !== undefined ? (updates.label.trim() || undefined) : ds.label;
      const nextDesc = updates.description !== undefined ? (updates.description.trim() || undefined) : ds.description;
      return {
        ...ds,
        name: nextName,
        label: nextLabel,
        description: nextDesc,
      };
    });
    commitTemplate({ ...template, dataSources });
  },

  updateDataGroupMeta: (dataSourceId, groupPath, updates) => {
    const cleanPath = groupPath.trim();
    if (!cleanPath) return;
    const { template } = get();
    const dataSources = template.dataSources.map(ds => {
      if (ds.id !== dataSourceId) return ds;
      const nextGroups: Record<string, DataGroupMeta> = { ...(ds.groupDescriptions ?? {}) };
      const existing = nextGroups[cleanPath];
      const nextLabel = updates.label !== undefined ? (updates.label.trim() || undefined) : existing?.label;
      const nextDesc = updates.description !== undefined ? (updates.description.trim() || undefined) : existing?.description;
      if (nextLabel || nextDesc) {
        nextGroups[cleanPath] = {
          ...(nextLabel ? { label: nextLabel } : {}),
          ...(nextDesc ? { description: nextDesc } : {}),
        };
      } else {
        delete nextGroups[cleanPath];
      }
      return {
        ...ds,
        groupDescriptions: Object.keys(nextGroups).length > 0 ? nextGroups : undefined,
      };
    });
    commitTemplate({ ...template, dataSources });
  },

  updateDataFieldMeta: (dataSourceId, fieldName, updates) => {
    const { template } = get();
    const dataSources = template.dataSources.map(ds => {
      if (ds.id !== dataSourceId) return ds;
      const baseFields = ds.fields?.length ? ds.fields : (ds.schema ?? []);
      const updatedFields = baseFields.map(f => {
        if (f.name !== fieldName) return f;
        const nextLabel = updates.label !== undefined ? (updates.label.trim() || undefined) : f.label;
        const nextDesc = updates.description !== undefined ? (updates.description.trim() || undefined) : f.description;
        const nextType = updates.type ?? f.type;
        return {
          ...f,
          label: nextLabel,
          description: nextDesc,
          type: nextType,
        };
      });
      return {
        ...ds,
        fields: updatedFields,
        schema: updatedFields.map(f => ({ ...f })),
      };
    });
    commitTemplate({ ...template, dataSources });
  },

  batchUpdateDataSourceDescriptions: (dataSourceId, payload) => {
    const { template } = get();
    const dataSources = template.dataSources.map(ds => {
      if (ds.id !== dataSourceId) return ds;
      const nextLabel = payload.label !== undefined ? (payload.label.trim() || undefined) : ds.label;
      const nextDesc = payload.description !== undefined ? (payload.description.trim() || undefined) : ds.description;

      let nextGroups = ds.groupDescriptions ? { ...ds.groupDescriptions } : {};
      if (payload.groupDescriptions) {
        nextGroups = {};
        for (const [k, meta] of Object.entries(payload.groupDescriptions)) {
          const cleanKey = k.trim();
          const l = meta?.label?.trim() || undefined;
          const d = meta?.description?.trim() || undefined;
          if (cleanKey && (l || d)) {
            nextGroups[cleanKey] = { ...(l ? { label: l } : {}), ...(d ? { description: d } : {}) };
          }
        }
      }

      const baseFields = ds.fields?.length ? ds.fields : (ds.schema ?? []);
      const updatedFields = baseFields.map(f => {
        const patch = payload.fields?.[f.name];
        if (!patch) return f;
        const l = patch.label !== undefined ? (patch.label.trim() || undefined) : f.label;
        const d = patch.description !== undefined ? (patch.description.trim() || undefined) : f.description;
        return {
          ...f,
          label: l,
          description: d,
          type: patch.type ?? f.type,
        };
      });

      return {
        ...ds,
        label: nextLabel,
        description: nextDesc,
        groupDescriptions: Object.keys(nextGroups).length > 0 ? nextGroups : undefined,
        fields: updatedFields,
        schema: updatedFields.map(f => ({ ...f })),
      };
    });
    commitTemplate({ ...template, dataSources });
  },

  applyDataDescriptions: (descriptions, overwrite = true) => {
    const { template } = get();
    const dataSources = applyDataFieldDescriptions(template.dataSources, descriptions, { overwrite });
    commitTemplate({ ...template, dataSources });
  },

  setLiveDataPreview: (enabled) => set({ liveDataPreview: enabled }),

  addUserGuide: (orientation, positionMm) => {
    const id = `guide_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const rounded = Math.max(0, Math.round(positionMm * 10) / 10);
    set(state => ({ userGuides: [...state.userGuides, { id, orientation, positionMm: rounded }] }));
    return id;
  },

  updateUserGuide: (id, positionMm) => {
    const rounded = Math.max(0, Math.round(positionMm * 10) / 10);
    set(state => ({
      userGuides: state.userGuides.map(g => (g.id === id ? { ...g, positionMm: rounded } : g)),
    }));
  },

  removeUserGuide: (id) => set(state => ({ userGuides: state.userGuides.filter(g => g.id !== id) })),

  clearUserGuides: () => set({ userGuides: [] }),

  setTableRowHeight: (tableId, bandId, rowIndex, heightMm) => {
    const { template, currentPageId } = get();
    const clamped = Math.max(3, Math.round(heightMm * 10) / 10);
    const nextTemplate: ReportTemplate = {
      ...template,
      pages: template.pages.map(page => (
        page.id !== currentPageId
          ? page
          : {
              ...page,
              bands: page.bands.map(band => (
                band.id !== bandId
                  ? band
                  : {
                      ...band,
                      components: band.components.map(comp => {
                        if (comp.id !== tableId || comp.type !== 'table') return comp;
                        const updated = updateTableRow(comp as TableComponent, rowIndex, { height: clamped });
                        return updated;
                      }),
                    }
              )),
            }
      )),
    };
    commitTemplate(nextTemplate);
  },

  getHistoryTimeline: () => {
    const { dispatcher } = get();
    const labelForType = (type: string): string => ({
      'add-component': '添加组件',
      'remove-component': '删除组件',
      'update-component': '修改组件属性',
      'update-components': '批量修改组件',
      'move-component': '移动组件',
      'move-component-to-band': '跨带区移动组件',
      'resize-band': '调整带区高度',
      'insert-band': '插入带区',
      'delete-band': '删除带区',
      'move-band': '调整带区顺序',
      'align-components': '对齐组件',
      'size-components': '统一组件尺寸',
      'bring-to-front': '置于顶层',
      'send-to-back': '置于底层',
      'template-snapshot': '编辑报表结构/样式',
      'set-template': '更新报表设置',
    }[type] ?? type);
    return {
      past: dispatcher.getHistoryEntries().map(e => ({ index: e.index, type: e.type, label: e.label ?? labelForType(e.type) })),
      future: dispatcher.getFutureEntries().map(e => ({ index: e.index, type: e.type, label: e.label ?? labelForType(e.type) })),
    };
  },

  jumpToHistory: (targetPastLength) => {
    const { template, dispatcher } = get();
    const next = dispatcher.jumpToHistoryIndex(targetPastLength, template);
    if (next !== template) {
      const nextPageId = next.pages.some(p => p.id === get().currentPageId)
        ? get().currentPageId
        : (next.pages[0]?.id ?? '');
      set({
        template: next,
        currentPageId: nextPageId,
        selectedComponentIds: [],
        selectedBandId: null,
        selectedTableRow: null,
        selectedTableCell: null,
      });
    }
  },

  applyWizardTemplate: (wizardTemplate) => {
    const normalized = ensureTemplateComponentNames(ensureTemplateBandNames(normalizeTemplate(wizardTemplate)));
    commitTemplate(normalized);
    set({
      currentPageId: normalized.pages[0]?.id ?? '',
      selectedComponentIds: [],
      selectedBandId: null,
      selectedTableRow: null,
      selectedTableCell: null,
    });
  },

  setFontFamily: (family) => {
    if (updateSelectedTableCellFont(font => ({ ...font, family }))) return;
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      const font = (comp as any).font;
      if (!font && comp.type !== 'table') return comp;
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { font: { family } });
      }
      return { ...comp, font: { ...defaultFontForComponent(comp), family } };
    });
    commitTemplate(newTemplate);
  },

  setFontBold: (bold) => {
    if (updateSelectedTableCellFont(font => ({ ...font, bold }))) return;
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      const font = (comp as any).font;
      if (!font && comp.type !== 'table') return comp;
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { font: { bold } });
      }
      return { ...comp, font: { ...defaultFontForComponent(comp), bold } };
    });
    commitTemplate(newTemplate);
  },

  setFontSize: (size) => {
    if (updateSelectedTableCellFont(font => ({ ...font, size }))) return;
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      const font = (comp as any).font;
      if (!font && comp.type !== 'table') return comp;
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { font: { size } });
      }
      return { ...comp, font: { ...defaultFontForComponent(comp), size } };
    });
    commitTemplate(newTemplate);
  },

  setFontColor: (color) => {
    if (updateSelectedTableCellFont(font => ({ ...font, color }))) return;
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      const font = (comp as any).font;
      if (!font && comp.type !== 'table') return comp;
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { font: { color } });
      }
      return { ...comp, font: { ...defaultFontForComponent(comp), color } };
    });
    commitTemplate(newTemplate);
  },

  setBackgroundColor: (color) => {
    if (get().selectedTableCell) {
      updateSelectedTableCellComponent({ backgroundColor: color || undefined });
      return;
    }
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      if (comp.type === 'line') return comp;
      if (comp.type === 'shape') {
        return { ...comp, fillColor: color || 'transparent' };
      }
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { backgroundColor: color || undefined });
      }
      return { ...comp, backgroundColor: color || undefined };
    });
    commitTemplate(newTemplate);
  },

  setTextAlign: (align) => {
    if (get().selectedTableCell) {
      updateSelectedTableCellComponent({ textAlign: align });
      return;
    }
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      if ((comp as any).textAlign === undefined && comp.type !== 'table') return comp;
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { textAlign: align });
      }
      return { ...comp, textAlign: align };
    });
    commitTemplate(newTemplate);
  },

  setBorderAll: (enabled) => {
    const cellCtx = getSelectedTableCellContext();
    if (cellCtx) {
      const prevBorder = cellCtx.cell.border ?? cellCtx.style.border;
      const nextBorder: BorderConfig = enabled
        ? {
            style: prevBorder?.style && prevBorder.style !== 'none' ? prevBorder.style : 'solid',
            width: prevBorder?.width && prevBorder.width > 0 ? prevBorder.width : 0.2,
            color: prevBorder?.color || '#333333',
            sides: { top: true, right: true, bottom: true, left: true },
          }
        : {
            style: 'none',
            width: 0,
            color: prevBorder?.color || '#333333',
            sides: { top: false, right: false, bottom: false, left: false },
          };
      updateSelectedTableCellComponent({ border: nextBorder });
      return;
    }
    const { template, currentPageId, selectedComponentIds } = get();
    const newTemplate = mapSelectedComponents(template, currentPageId, selectedComponentIds, comp => {
      if (comp.type === 'line' || comp.type === 'shape') return comp;
      if (comp.type === 'table') {
        const prevBorder = comp.border;
        const nextBorder: BorderConfig = enabled
          ? {
              style: prevBorder?.style && prevBorder.style !== 'none' ? prevBorder.style : 'solid',
              width: prevBorder?.width && prevBorder.width > 0 ? prevBorder.width : 0.2,
              color: prevBorder?.color || '#333333',
              sides: { top: true, right: true, bottom: true, left: true },
            }
          : {
              style: 'none',
              width: 0,
              color: prevBorder?.color || '#333333',
              sides: { top: false, right: false, bottom: false, left: false },
            };
        return applyBorderToTableAndCells(comp as TableComponent, nextBorder, { showBorder: enabled, clearCellOverrides: true });
      }
      const border = (comp as any).border as BorderConfig | undefined;
      const borderUpdates: BorderConfig = {
        style: enabled ? (border?.style && border.style !== 'none' ? border.style : 'solid') : 'none',
        width: enabled ? (border?.width && border.width > 0 ? border.width : 0.2) : 0,
        color: border?.color || '#000000',
        sides: { top: enabled, right: enabled, bottom: enabled, left: enabled },
      };
      if (isTextComponent(comp)) {
        return applyLocalTextComponentUpdates(comp, { border: borderUpdates });
      }
      return {
        ...comp,
        border: borderUpdates,
      };
    });
    commitTemplate(newTemplate);
  },

  getSelectedFont: () => {
    const cellCtx = getSelectedTableCellContext();
    if (cellCtx) {
      const f = cellCtx.style.font;
      return {
        family: f?.family ?? 'Microsoft YaHei',
        size: f?.size ?? 10,
        bold: f?.bold ?? false,
        italic: f?.italic ?? false,
        underline: f?.underline ?? false,
        strikethrough: f?.strikethrough ?? false,
        color: f?.color ?? '#000000',
      };
    }
    const { template, currentPageId, selectedComponentIds } = get();
    if (selectedComponentIds.length === 0) return null;
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return null;
    for (const band of page.bands) {
      const comp = findComponentInTree(band.components, selectedComponentIds[0]);
      if (comp) {
        if ((comp as any).font) {
          const f = (comp as any).font;
          return { family: f.family, size: f.size, bold: f.bold, italic: f.italic, underline: f.underline, strikethrough: f.strikethrough, color: f.color };
        }
        if (comp.type === 'table') {
          return { family: 'Microsoft YaHei', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' };
        }
      }
    }
    return null;
  },

  getSelectedTextAlign: () => {
    const cellCtx = getSelectedTableCellContext();
    if (cellCtx) {
      return (cellCtx.style.textAlign ?? 'left') as 'left' | 'center' | 'right';
    }
    const { template, currentPageId, selectedComponentIds } = get();
    if (selectedComponentIds.length === 0) return null;
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return null;
    for (const band of page.bands) {
      const comp = findComponentInTree(band.components, selectedComponentIds[0]);
      if (comp) {
        if ((comp as any).textAlign !== undefined) {
          return (comp as any).textAlign as 'left' | 'center' | 'right';
        }
        if (comp.type === 'table') {
          return 'left';
        }
      }
    }
    return null;
  },

  getSelectedBackgroundColor: () => {
    const cellCtx = getSelectedTableCellContext();
    if (cellCtx) {
      return cellCtx.style.backgroundColor ?? null;
    }
    const { template, currentPageId, selectedComponentIds } = get();
    if (selectedComponentIds.length === 0) return null;
    const page = template.pages.find(p => p.id === currentPageId);
    if (!page) return null;
    for (const band of page.bands) {
      const comp = findComponentInTree(band.components, selectedComponentIds[0]);
      if (comp) {
        if (comp.type === 'shape') return (comp as any).fillColor ?? null;
        return (comp as any).backgroundColor ?? null;
      }
    }
    return null;
  },
  };
  });
}

export const designerStore = createDesignerStore();
export const useDesignerStore = designerStore;

function findBand(template: ReportTemplate, pageId: string, bandId: string): Band | undefined {
  const page = template.pages.find(p => p.id === pageId);
  if (!page) return undefined;
  return page.bands.find(b => b.id === bandId);
}

function findComponentInTree(components: ReportComponent[], componentId: string): ReportComponent | undefined {
  for (const component of components) {
    if (component.id === componentId) return component;
    const children = getNestedComponents(component);
    if (!children) continue;
    const child = findComponentInTree(children, componentId);
    if (child) return child;
  }
  return undefined;
}

function getNestedComponents(component: ReportComponent): ReportComponent[] | undefined {
  if (!('components' in component)) return undefined;
  const children = (component as ReportComponent & { components?: ReportComponent[] }).components;
  return Array.isArray(children) ? children : undefined;
}

function withNestedComponents(component: ReportComponent, components: ReportComponent[]) {
  return { ...component, components } as ReportComponent;
}

function cloneComponentTreeWithNewIds(component: ReportComponent): ReportComponent {
  let cloned = {
    ...component,
    id: createComponentInstanceId(component.type),
  };
  const children = getNestedComponents(component);
  if (!children) return cloned;
  cloned = withNestedComponents(cloned, children.map(cloneComponentTreeWithNewIds));
  return cloned;
}

function createComponentInstanceId(type: ReportComponent['type']) {
  return `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getMinimumBandHeight(band?: Band): number {
  if (!band || band.components.length === 0) return 5;
  const componentBottom = Math.max(...band.components.map(component => component.y + component.height));
  return Math.max(5, Math.round(componentBottom * 10) / 10);
}

function normalizeBandHeight(height: number, band?: Band): number {
  const numericHeight = Number.isFinite(height) ? height : 5;
  return Math.max(getMinimumBandHeight(band), Math.round(numericHeight * 10) / 10);
}

function insertBandInTemplate(template: ReportTemplate, pageId: string, afterBandId: string, band: Band): ReportTemplate {
  return {
    ...template,
    pages: template.pages.map(page => {
      if (page.id !== pageId) return page;
      const targetIndex = page.bands.findIndex(item => item.id === afterBandId);
      if (targetIndex < 0) return { ...page, bands: [...page.bands, band] };
      return {
        ...page,
        bands: [
          ...page.bands.slice(0, targetIndex + 1),
          band,
          ...page.bands.slice(targetIndex + 1),
        ],
      };
    }),
  };
}

function clampBandIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(index)) return length - 1;
  return Math.max(0, Math.min(Math.round(index), length - 1));
}

function moveBandInTemplate(template: ReportTemplate, pageId: string, bandId: string, targetIndex: number): ReportTemplate {
  return {
    ...template,
    pages: template.pages.map(page => {
      if (page.id !== pageId) return page;
      const fromIndex = page.bands.findIndex(band => band.id === bandId);
      if (fromIndex < 0) return page;
      const normalizedTargetIndex = clampBandIndex(targetIndex, page.bands.length);
      if (fromIndex === normalizedTargetIndex) return page;
      const bands = [...page.bands];
      const [band] = bands.splice(fromIndex, 1);
      bands.splice(normalizedTargetIndex, 0, band);
      return { ...page, bands };
    }),
  };
}

function moveComponentBetweenBandsInTemplate(
  template: ReportTemplate,
  payload: {
    pageId: string;
    fromBandId: string;
    toBandId: string;
    componentId: string;
    x: number;
    y: number;
    fallbackComponent?: ReportComponent;
  },
): ReportTemplate {
  return {
    ...template,
    pages: template.pages.map(page => {
      if (page.id !== payload.pageId) return page;

      const sourceBand = page.bands.find(band => band.id === payload.fromBandId);
      const targetBand = page.bands.find(band => band.id === payload.toBandId);
      const sourceComponent = sourceBand?.components.find(component => component.id === payload.componentId);
      const component = sourceComponent ?? payload.fallbackComponent;
      if (!targetBand || !component) return page;

      const movedComponent = { ...component, x: payload.x, y: payload.y };
      return {
        ...page,
        bands: page.bands.map(band => {
          const withoutMoved = band.components.filter(item => item.id !== payload.componentId);
          if (band.id !== payload.toBandId) {
            return band.components.length === withoutMoved.length ? band : { ...band, components: withoutMoved };
          }
          return { ...band, components: [...withoutMoved, movedComponent] };
        }),
      };
    }),
  };
}

function createBandForInsert(existingBands: Band[], type: BandType): Band {
  const takenNames = new Set(existingBands.map(band => band.name?.trim()).filter(Boolean) as string[]);
  const band: Band = {
    id: `band_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    name: getNextBandName(type, takenNames),
    height: DEFAULT_BAND_HEIGHTS[type] ?? 20,
    components: [],
    behavior: createBandBehavior(type),
  };

  if (type === 'data' || type === 'hierarchicalData') {
    band.dataBand = {};
  }

  if (type === 'groupHeader' || type === 'groupFooter') {
    band.group = {};
  }

  return band;
}

function cloneBandForInsert(existingBands: Band[], source: Band, template: ReportTemplate): Band {
  const nextBand = createBandForInsert(existingBands, source.type);
  const takenNames = collectComponentNames(template);
  return {
    ...source,
    id: nextBand.id,
    name: nextBand.name,
    components: source.components.map(component => cloneComponentForBandCopy(component, takenNames)),
    behavior: source.behavior ? { ...source.behavior } : nextBand.behavior,
    dataBand: source.dataBand ? { ...source.dataBand, sort: source.dataBand.sort ? [...source.dataBand.sort] : undefined } : nextBand.dataBand,
    group: source.group ? { ...source.group } : nextBand.group,
    events: source.events ? { ...source.events } : undefined,
  };
}

function cloneComponentForBandCopy(component: ReportComponent, takenNames: Set<string>): ReportComponent {
  const cloned = JSON.parse(JSON.stringify(component)) as ReportComponent;
  cloned.id = `component_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  cloned.name = getNextComponentName(cloned.type, takenNames);

  if ('components' in cloned && Array.isArray((cloned as ReportComponent & { components?: ReportComponent[] }).components)) {
    (cloned as ReportComponent & { components?: ReportComponent[] }).components = (cloned as ReportComponent & { components?: ReportComponent[] }).components
      ?.map(child => cloneComponentForBandCopy(child, takenNames));
  }

  return cloned;
}

function sanitizeComponentUpdates(
  template: ReportTemplate,
  componentId: string,
  updates: Record<string, any>,
): Record<string, any> {
  if (!Object.prototype.hasOwnProperty.call(updates, 'name')) {
    return updates;
  }

  const name = normalizeComponentName(updates.name);
  const { name: _ignoredName, ...restUpdates } = updates;
  if (!isComponentNameAvailable(template, name, componentId)) {
    return restUpdates;
  }

  return { ...updates, name };
}

function createBandBehavior(type: BandType): NonNullable<Band['behavior']> {
  return {
    enabled: true,
    printOn: 'allPages',
    printIfEmpty: true,
    printOnAllPages: isRepeatOnEveryPageBandType(type),
    keepTogether: false,
    canBreak: type === 'data' || type === 'hierarchicalData',
    breakIfLessThan: undefined,
    printAtBottom: type === 'pageFooter',
    autoGrow: true,
    autoShrink: false,
  };
}

interface ComponentUpdatePayload {
  pageId: string;
  bandId: string;
  componentId: string;
  updates: Record<string, any>;
}

function applyComponentUpdates(template: ReportTemplate, updates: ComponentUpdatePayload[]): ReportTemplate {
  if (updates.length === 0) return template;
  const updatesByBand = new Map<string, Map<string, ComponentUpdatePayload[]>>();
  for (const update of updates) {
    let bandUpdates = updatesByBand.get(update.pageId);
    if (!bandUpdates) {
      bandUpdates = new Map();
      updatesByBand.set(update.pageId, bandUpdates);
    }
    const componentUpdates = bandUpdates.get(update.bandId) ?? [];
    componentUpdates.push(update);
    bandUpdates.set(update.bandId, componentUpdates);
  }

  let nextPages = template.pages;
  for (const [pageId, bandUpdates] of updatesByBand) {
    const pageIndex = nextPages.findIndex(page => page.id === pageId);
    if (pageIndex < 0) continue;

    const page = nextPages[pageIndex];
    let nextBands = page.bands;
    for (const [bandId, componentUpdates] of bandUpdates) {
      const bandIndex = nextBands.findIndex(band => band.id === bandId);
      if (bandIndex < 0) continue;

      const band = nextBands[bandIndex];
      const updatesByComponent = new Map(componentUpdates.map(update => [update.componentId, update]));
      const nextComponents = applyComponentUpdatesInTree(band.components, updatesByComponent);
      if (nextComponents === band.components) continue;

      if (nextBands === page.bands) nextBands = page.bands.slice();
      nextBands[bandIndex] = { ...band, components: nextComponents };
    }

    if (nextBands === page.bands) continue;
    if (nextPages === template.pages) nextPages = template.pages.slice();
    nextPages[pageIndex] = { ...page, bands: nextBands };
  }

  return nextPages === template.pages ? template : { ...template, pages: nextPages };
}

function applyComponentUpdatesInTree(
  components: ReportComponent[],
  updatesByComponent: Map<string, ComponentUpdatePayload>,
): ReportComponent[] {
  let componentsChanged = false;
  const nextComponents = components.map(component => {
    const update = updatesByComponent.get(component.id);
    let nextComponent = component;
    if (update) {
      const changedUpdates = getChangedComponentUpdates(component, update.updates);
      if (Object.keys(changedUpdates).length > 0) {
        nextComponent = { ...component, ...changedUpdates } as ReportComponent;
        componentsChanged = true;
      }
    }
    const children = getNestedComponents(nextComponent);
    if (!children) return nextComponent;
    const nextChildren = applyComponentUpdatesInTree(children, updatesByComponent);
    if (nextChildren !== children) {
      nextComponent = withNestedComponents(nextComponent, nextChildren);
      componentsChanged = true;
    }
    return nextComponent;
  });
  return componentsChanged ? nextComponents : components;
}

function getChangedComponentUpdates(component: ReportComponent, updates: Record<string, any>): Record<string, any> {
  const changed: Record<string, any> = {};
  for (const [field, value] of Object.entries(updates)) {
    if (!Object.is((component as Record<string, any>)[field], value)) {
      changed[field] = value;
    }
  }
  return changed;
}

function cleanEventMap<TName extends string>(events: EventMap<TName>): EventMap<TName> | undefined {
  const next: EventMap<TName> = {};
  for (const [key, event] of Object.entries(events) as Array<[TName, EventScript]>) {
    if (event.enabled || event.script.trim()) {
      next[key] = event;
    }
  }
  return Object.keys(next).length ? next : undefined;
}

function isTextComponent(component: ReportComponent): component is TextComponent {
  return component.type === 'text';
}

function createTextStyleId() {
  return `text-style_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const FALLBACK_TEXT_STYLE_FONT = {
  family: 'Arial',
  size: 10,
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  color: '#000000',
};

const FALLBACK_TEXT_STYLE_BORDER = {
  style: 'none' as const,
  width: 0,
  color: '#000000',
  sides: { top: false, right: false, bottom: false, left: false },
};

function cloneTextStyle(style: ReportStyle, overrides?: Partial<ReportStyle>): ReportStyle {
  const baseFont = style.font ?? FALLBACK_TEXT_STYLE_FONT;
  const baseBorder = style.border ?? FALLBACK_TEXT_STYLE_BORDER;
  const overrideBorder = overrides?.border;

  return {
    ...style,
    ...overrides,
    font: { ...baseFont, ...overrides?.font },
    border: {
      ...baseBorder,
      ...overrideBorder,
      sides: {
        ...FALLBACK_TEXT_STYLE_BORDER.sides,
        ...baseBorder.sides,
        ...overrideBorder?.sides,
      },
    },
    padding: overrides && 'padding' in overrides
      ? (overrides.padding ? { ...overrides.padding } : undefined)
      : (style.padding ? { ...style.padding } : undefined),
    format: overrides && 'format' in overrides
      ? (overrides.format ? { ...(style.format ?? { type: 'none' }), ...overrides.format } : undefined)
      : (style.format ? { ...style.format } : undefined),
  };
}

function createTextStyleDraft(
  template: ReportTemplate,
  style?: Partial<ReportStyle> & { name?: string },
): ReportStyle {
  const baseStyle = getDefaultTextStyle(template.styles)
    ?? template.styles[0]
    ?? {
      id: 'text-normal',
      name: 'Normal',
      category: 'text' as const,
      font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
      border: { style: 'none' as const, width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
      backgroundColor: 'transparent',
      textAlign: 'left' as const,
      verticalAlign: 'top' as const,
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      canGrow: false,
      canShrink: false,
      isDefault: false,
    };

  return cloneTextStyle(baseStyle, {
    ...style,
    id: createTextStyleId(),
    name: style?.name ?? 'Text Style',
    category: 'text',
    isDefault: false,
  });
}

function mergeTextStyle(style: ReportStyle, updates: Partial<ReportStyle>): ReportStyle {
  return cloneTextStyle(style, updates);
}

function mapAllStyleComponents(
  template: ReportTemplate,
  mapper: (component: ReportComponent) => ReportComponent,
): ReportTemplate {
  return {
    ...template,
    pages: template.pages.map(page => ({
      ...page,
      bands: page.bands.map(band => ({
        ...band,
        components: band.components.map(component => (
          canUseTextStyle(component) ? mapper(component) : component
        )),
      })),
    })),
  };
}

function syncTextStyleReferencesInTemplate(template: ReportTemplate, styleId?: string): ReportTemplate {
  const stylesById = new Map(template.styles.map(style => [style.id, style]));

  return mapAllStyleComponents(template, component => {
    if (!component.style) return component;
    if (styleId && component.style !== styleId) return component;

    const style = stylesById.get(component.style);
    if (!style) {
      return clearTextStyleReference(component);
    }

    return syncTextComponentStyle(component, style);
  });
}

function clearTextStyleReferencesInTemplate(template: ReportTemplate, styleId: string): ReportTemplate {
  return mapAllStyleComponents(template, component => (
    component.style === styleId ? clearTextStyleReference(component) : component
  ));
}

function countTextStyleUsage(template: ReportTemplate, styleId: string): number {
  let count = 0;

  for (const page of template.pages) {
    for (const band of page.bands) {
      for (const component of band.components) {
        if (canUseTextStyle(component) && component.style === styleId) {
          count += 1;
        }
      }
    }
  }

  return count;
}

function createConditionalFormatId() {
  return `cf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createConditionRuleId() {
  return `rule_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function cloneConditionRule(rule: ConditionalFormat['rules'][number]): ConditionalFormat['rules'][number] {
  return {
    ...rule,
    overrides: { ...(rule.overrides ?? {}) },
  };
}

function cloneConditionalFormat(
  format: ConditionalFormat,
  overrides?: Partial<ConditionalFormat>,
): ConditionalFormat {
  return {
    ...format,
    ...overrides,
    applyTo: overrides?.applyTo ? [...overrides.applyTo] : [...(format.applyTo ?? [])],
    rules: (overrides?.rules ?? format.rules ?? []).map(cloneConditionRule),
  };
}

function createConditionalFormatDraft(
  template: ReportTemplate,
  format?: Partial<ConditionalFormat> & { name?: string },
): ConditionalFormat {
  const nextIndex = template.conditionalFormats.length + 1;
  return cloneConditionalFormat({
    id: createConditionalFormatId(),
    name: format?.name ?? `Conditional Format ${nextIndex}`,
    applyTo: [],
    rules: [{
      id: createConditionRuleId(),
      expression: 'true',
      conditionType: 'expression',
      enabled: true,
      breakIfTrue: false,
      overrides: {},
    }],
  }, format);
}

function mergeConditionalFormat(
  format: ConditionalFormat,
  updates: Partial<ConditionalFormat>,
): ConditionalFormat {
  return cloneConditionalFormat(format, updates);
}

function clearConditionalFormatReferencesInTemplate(template: ReportTemplate, formatId: string): ReportTemplate {
  return {
    ...template,
    pages: template.pages.map(page => ({
      ...page,
      bands: page.bands.map(band => ({
        ...band,
        components: band.components.map(component => {
          if (component.conditionalFormat !== formatId) return component;
          const nextComponent = { ...component } as ReportComponent;
          delete nextComponent.conditionalFormat;
          return nextComponent;
        }),
      })),
    })),
  };
}

function mapSelectedComponents(
  template: ReportTemplate,
  pageId: string,
  selectedComponentIds: string[],
  mapper: (component: ReportComponent) => ReportComponent,
): ReportTemplate {
  if (selectedComponentIds.length === 0) return template;
  const selected = new Set(selectedComponentIds);
  return {
    ...template,
    pages: template.pages.map(page => {
      if (page.id !== pageId) return page;
      return {
        ...page,
        bands: page.bands.map(band => ({
          ...band,
          components: band.components.map(component => (
            selected.has(component.id) ? mapper(component) : component
          )),
        })),
      };
    }),
  };
}

function normalizeTableCellSelection(selection: TableCellSelection): TableCellSelection {
  const startRow = Math.min(selection.startRow, selection.endRow);
  const endRow = Math.max(selection.startRow, selection.endRow);
  const startColumn = Math.min(selection.startColumn, selection.endColumn);
  const endColumn = Math.max(selection.startColumn, selection.endColumn);
  return { ...selection, startRow, startColumn, endRow, endColumn };
}

function updateTableCell(
  table: TableComponent,
  selection: TableCellSelection,
  updates: Partial<TableCell>,
): TableComponent {
  const normalized = normalizeTable(table);
  const normalizedSelection = normalizeTableCellSelection(selection);
  const rows = (normalized.rows ?? []).map((row, rowIndex) => ({
    ...row,
    cells: row.cells.map((cell, columnIndex) => {
      const selected = rowIndex >= normalizedSelection.startRow
        && rowIndex <= normalizedSelection.endRow
        && columnIndex >= normalizedSelection.startColumn
        && columnIndex <= normalizedSelection.endColumn;
      if (!selected) return cell;
      return clampTableCellSpan({ ...cell, ...updates }, cell, updates, normalized, rowIndex, columnIndex);
    }),
  }));
  return normalizeTable({ ...normalized, rows });
}

function tableHistorySnapshot(table: TableComponent): TableComponent {
  return {
    ...table,
    rows: table.rows,
    cells: table.cells,
    columns: table.columns,
    binding: table.binding,
    dataSource: table.dataSource,
    rowHeight: table.rowHeight,
  };
}

function clampTableCellSpan(
  cell: TableCell,
  existing: TableCell,
  updates: Partial<TableCell>,
  table: TableComponent,
  rowIndex: number,
  columnIndex: number,
): TableCell {
  const rowCount = table.rows?.length ?? table.rowCount ?? 1;
  const columnCount = table.rows?.[rowIndex]?.cells.length ?? table.columnCount ?? 1;
  const shouldWriteRowSpan = existing.rowSpan !== undefined || updates.rowSpan !== undefined;
  const shouldWriteColSpan = existing.colSpan !== undefined || updates.colSpan !== undefined;
  return {
    ...cell,
    ...(shouldWriteRowSpan ? { rowSpan: Math.max(1, Math.min(cell.rowSpan ?? 1, rowCount - rowIndex)) } : {}),
    ...(shouldWriteColSpan ? { colSpan: Math.max(1, Math.min(cell.colSpan ?? 1, columnCount - columnIndex)) } : {}),
  };
}
