import {
  getReportFontOptions,
  type Band,
  type BandType,
  type ChartComponent,
  type ChartType,
  type ComponentType,
  type Margins,
  type Page,
  type ReportComponent,
  type TableComponent,
  type TextComponent,
} from '@report-designer/core';
import { hasChartRenderer, onChartRendererChange } from '@report-designer/viewer';
import type { DesignerMessageKey } from '../../i18n';
import { isTextStylePropertyLocked } from '../../text-style-application';
import { checkReportTemplateCached } from '../../report-checker-cache';
import { normalizeTable } from '../../table/table-structure';
import { BAND_COLORS, BAND_DESCRIPTION_KEYS, BAND_GLYPH_KEYS, BAND_LABEL_KEYS, SUPPORTED_INSERT_BAND_TYPES } from '../../band-metadata';
import { createDefaultComponent } from '../../component-factory';
import { COMPONENT_TYPES } from '../../component-palette-model';
import { createArrayPathOptions } from '../../data-source-paths';
import { saveTemplate, saveTemplateAsJson, type DesignerSaveHandler } from '../template-save';
import { openTemplate } from '../template-open';
import { openPageSetupDialog } from '../dialogs/pageSetupDialog';
import { openReportCheckerDialog } from '../dialogs/reportCheckerDialog';
import { openReportWizardDialog } from '../dialogs/reportWizardDialog';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';
import { createButton, createColorPicker, createSelect, openFloatingMenu, showToast, type ContextMenuEntry } from '../../ui/controls';
import { createIcon, type DesignerIconName } from '../../ui/icons';

const BASE_TAB_KEYS = ['home', 'insert', 'pageLayout', 'layout', 'preview'] as const;
type BaseRibbonTab = typeof BASE_TAB_KEYS[number];
type ContextualRibbonTab = 'tableTools' | 'chartTools' | 'dataBandTools';
type RibbonTab = BaseRibbonTab | ContextualRibbonTab;

const TAB_LABEL_KEYS: Record<BaseRibbonTab, DesignerMessageKey> = {
  home: 'ribbon.home',
  insert: 'ribbon.insert',
  pageLayout: 'ribbon.pageLayout',
  layout: 'ribbon.layout',
  preview: 'ribbon.preview',
};

function componentIconName(type: ComponentType): DesignerIconName {
  switch (type) {
    case 'text': return 'fontSize';
    case 'richtext': return 'fileText';
    case 'image': return 'picture';
    case 'table': return 'table';
    case 'crosstab': return 'crosstab';
    case 'chart': return 'barChart';
    case 'sparkline': return 'sparkline';
    case 'gauge': return 'gauge';
    case 'barcode': return 'barcode';
    case 'qrcode': return 'qrcode';
    case 'checkbox': return 'checkbox';
    case 'pagenumber': return 'fieldNumber';
    case 'datetime': return 'calendar';
    case 'line': return 'line';
    case 'shape': return 'border';
    case 'panel': return 'layout';
    case 'subreport': return 'profile';
    default: return 'block';
  }
}

export interface DesignerRibbonOptions {
  onSave?: DesignerSaveHandler;
  enableCharts?: boolean;
  onOpenReportChecker?: () => void;
}

export interface DesignerRibbonInstance {
  readonly element: HTMLDivElement;
  update: (options: DesignerRibbonOptions) => void;
  destroy: () => void;
}

export function createDesignerRibbon(ctx: DesignerContext, initialOptions: DesignerRibbonOptions = {}): DesignerRibbonInstance {
  const disposables = new DisposableStore();
  let options = { ...initialOptions };
  let activeTab: RibbonTab = 'home';
  let drawModeEnabled = false;

  const root = h('div', { className: 'rd-ribbon', attrs: { 'data-testid': 'designer-ribbon' } });
  const tabsBar = h('div', { className: 'rd-ribbon-tabs' });
  const contentBar = h('div', { className: 'rd-ribbon-content', attrs: { 'data-testid': 'designer-ribbon-content' } });
  root.appendChild(tabsBar);
  root.appendChild(contentBar);

  const ribbonGroup = (title: string, ...controls: HTMLElement[]) => h(
    'div',
    { className: 'rd-ribbon-group' },
    h('div', { className: 'rd-ribbon-group-controls' }, ...controls),
    h('span', { className: 'rd-ribbon-divider' }),
    h('div', { className: 'rd-ribbon-group-title', text: title }),
  );

  const ribbonBtn = (
    label: string,
    icon: DesignerIconName,
    onClick: () => void,
    extra: { disabled?: boolean; danger?: boolean; variant?: 'default' | 'primary'; testId?: string; text?: string } = {},
  ) => createButton({
    ariaLabel: label,
    title: label,
    label: extra.text,
    icon,
    disabled: extra.disabled,
    danger: extra.danger,
    variant: extra.variant,
    testId: extra.testId,
    onClick,
  });

  const addComponentType = (type: ComponentType) => {
    const state = ctx.store.getState();
    if (drawModeEnabled) {
      state.beginComponentInsert(type);
      return;
    }
    const page = state.template.pages.find(item => item.id === state.currentPageId);
    if (!page) return;
    const targetBand = page.bands.find(band => band.id === state.selectedBandId)
      ?? page.bands.find(band => band.type === 'data')
      ?? page.bands[0];
    if (!targetBand) return;
    const component: ReportComponent = createDefaultComponent(type, 10, 8);
    state.addComponent(page.id, targetBand.id, component);
    state.selectBand(null);
    state.selectComponents([component.id]);
  };

  const updateCurrentPage = (settings: Partial<Page>) => {
    const state = ctx.store.getState();
    if (!state.currentPageId) return;
    state.setPageSettings(state.currentPageId, settings);
  };

  const render = () => {
    const t = ctx.t;
    const isEn = ctx.getLocale() === 'en-US';
    const lbl = (zh: string, en: string) => (isEn ? en : zh);
    const state = ctx.store.getState();
    if (state.mode === 'preview' && activeTab !== 'preview') {
      activeTab = 'preview';
    } else if (state.mode === 'design' && activeTab === 'preview') {
      activeTab = 'home';
    }

    const page = state.template.pages.find(p => p.id === state.currentPageId) ?? state.template.pages[0];
    const selectedCount = state.selectedComponentIds.length;
    const hasSelection = selectedCount > 0;
    const hasMultiSelection = selectedCount >= 2;
    const hasDistributableSelection = selectedCount >= 3;
    const hasClipboard = state.clipboard.length > 0;
    const fontInfo = state.getSelectedFont();
    const textAlign = state.getSelectedTextAlign();

    const selectedIds = new Set(state.selectedComponentIds);
    const pageComps = page ? page.bands.flatMap(b => b.components.map(c => ({ band: b, comp: c }))) : [];
    const selectedEntries = pageComps.filter(entry => selectedIds.has(entry.comp.id));
    const singleEntry = selectedEntries.length === 1 ? selectedEntries[0] : null;
    const selectedBand: Band | undefined = state.selectedBandId && selectedCount === 0
      ? page?.bands.find(b => b.id === state.selectedBandId)
      : undefined;

    const showTableTools = Boolean(state.selectedTableCell) || singleEntry?.comp.type === 'table';
    const showChartTools = singleEntry?.comp.type === 'chart';
    const showDataBandTools = Boolean(selectedBand && (selectedBand.type === 'data' || selectedBand.type === 'hierarchicalData'));

    // Reset stale contextual tab if object deselected
    if (activeTab === 'tableTools' && !showTableTools) activeTab = 'home';
    if (activeTab === 'chartTools' && !showChartTools) activeTab = 'home';
    if (activeTab === 'dataBandTools' && !showDataBandTools) activeTab = 'home';

    const selectedTexts = selectedEntries
      .map(e => e.comp)
      .filter((c): c is TextComponent => c.type === 'text');

    const isStyleLocked = (path: string) => selectedTexts.some(c => isTextStylePropertyLocked(c, path));
    const fontFamilyDisabled = !fontInfo || isStyleLocked('font.family');
    const fontSizeDisabled = !fontInfo || isStyleLocked('font.size');
    const fontBoldDisabled = !fontInfo || isStyleLocked('font.bold');
    const fontItalicDisabled = !fontInfo || isStyleLocked('font.italic');
    const fontUnderlineDisabled = !fontInfo || isStyleLocked('font.underline');
    const fontStrikeDisabled = !fontInfo || isStyleLocked('font.strikethrough');
    const fontColorDisabled = !fontInfo || isStyleLocked('font.color');
    const bgColorDisabled = (!hasSelection && !state.selectedTableCell) || isStyleLocked('backgroundColor');
    const textAlignDisabled = textAlign === null || isStyleLocked('textAlign');
    const borderDisabled = (!hasSelection && !state.selectedTableCell) || isStyleLocked('border');
    const fontOptions = getReportFontOptions(state.template.fonts, ctx.getLocale());
    const bgColor = state.getSelectedBackgroundColor();
    const checkIssues = checkReportTemplateCached(state.template);

    const hasAllBorders = (() => {
      if (state.selectedTableCell && page) {
        const b = page.bands.find(item => item.id === state.selectedTableCell!.bandId);
        const tbl = b?.components.find(c => c.id === state.selectedTableCell!.tableId && c.type === 'table') as TableComponent | undefined;
        const cell = tbl ? normalizeTable(tbl).rows?.[state.selectedTableCell.startRow]?.cells[state.selectedTableCell.startColumn] : undefined;
        const br = cell?.border ?? tbl?.border;
        return Boolean(br && br.style !== 'none' && br.width > 0 && br.sides.top && br.sides.right && br.sides.bottom && br.sides.left);
      }
      if (selectedEntries.length > 0) {
        const br = (selectedEntries[0].comp as any).border;
        return Boolean(br && br.style !== 'none' && br.width > 0 && br.sides?.top && br.sides?.right && br.sides?.bottom && br.sides?.left);
      }
      return false;
    })();

    const triggerSave = () => {
      void saveTemplate(ctx.store.getState().template, options.onSave, {
        onSuccess: () => {
          ctx.store.getState().markSaved();
          showToast(lbl('报表已保存', 'Report saved'), 'success');
        },
        onError: (err) => {
          showToast(lbl(`保存失败：${String(err)}`, `Save failed: ${String(err)}`), 'error');
        },
      });
    };

    // Tabs
    tabsBar.textContent = '';
    for (const tab of BASE_TAB_KEYS) {
      tabsBar.appendChild(
        h('button', {
          className: activeTab === tab ? 'rd-ribbon-tab rd-ribbon-tab-active' : 'rd-ribbon-tab',
          text: t(TAB_LABEL_KEYS[tab]),
          attrs: { type: 'button', 'data-testid': `ribbon-tab-${tab}` },
          on: {
            click: () => {
              activeTab = tab;
              ctx.store.getState().setMode(tab === 'preview' ? 'preview' : 'design');
              render();
            },
          },
        }),
      );
    }

    // Dynamic Contextual Tabs
    const addContextualTab = (key: ContextualRibbonTab, labelText: string, accentClass: string) => {
      tabsBar.appendChild(
        h('button', {
          className: `rd-ribbon-tab rd-ribbon-tab-contextual ${accentClass}${activeTab === key ? ' rd-ribbon-tab-active' : ''}`,
          text: labelText,
          attrs: { type: 'button', 'data-testid': `ribbon-tab-${key}` },
          on: {
            click: () => {
              activeTab = key;
              if (ctx.store.getState().mode !== 'design') ctx.store.getState().setMode('design');
              render();
            },
          },
        }),
      );
    };
    if (state.mode === 'design') {
      if (showTableTools) addContextualTab('tableTools', lbl('表格工具', 'Table Tools'), 'rd-ribbon-tab-ctx-amber');
      if (showChartTools) addContextualTab('chartTools', lbl('图表工具', 'Chart Tools'), 'rd-ribbon-tab-ctx-purple');
      if (showDataBandTools) addContextualTab('dataBandTools', lbl('数据带工具', 'DataBand Tools'), 'rd-ribbon-tab-ctx-teal');
    }

    // Content
    contentBar.textContent = '';

    // Contextual: Table Tools
    if (activeTab === 'tableTools' && showTableTools) {
      const cellSel = state.selectedTableCell;
      const curRow = cellSel?.startRow ?? 0;
      const curCol = cellSel?.startColumn ?? 0;
      const activeTableRaw = (
        singleEntry?.comp.type === 'table'
          ? singleEntry.comp
          : cellSel && page
            ? page.bands.find(b => b.id === cellSel.bandId)?.components.find(c => c.id === cellSel.tableId && c.type === 'table')
            : undefined
      ) as TableComponent | undefined;
      const normalizedActiveTable = activeTableRaw ? normalizeTable(activeTableRaw) : undefined;
      const rowCount = normalizedActiveTable?.rows?.length ?? 0;
      const colCount = normalizedActiveTable?.rows?.[0]?.cells.length ?? 0;
      const activeCellObj = normalizedActiveTable?.rows?.[curRow]?.cells[curCol];
      const canSplit = Boolean(activeCellObj && ((activeCellObj.rowSpan ?? 1) > 1 || (activeCellObj.colSpan ?? 1) > 1));
      const applyBorderPreset = (preset: 'all' | 'outer' | 'bottom' | 'none') => {
        const stNow = ctx.store.getState();
        if (preset === 'none') {
          stNow.applySelectedTableBorder(
            { style: 'none', width: 0, color: '#333333', sides: { top: false, right: false, bottom: false, left: false } },
            { showBorder: false, clearCellOverrides: true },
          );
        } else if (preset === 'all') {
          stNow.applySelectedTableBorder(
            { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
            { showBorder: true, clearCellOverrides: true },
          );
        } else if (preset === 'bottom') {
          stNow.applySelectedTableBorder(
            { style: 'solid', width: 0.2, color: '#333333', sides: { top: false, right: false, bottom: true, left: false } },
            { showBorder: true, clearCellOverrides: true },
          );
        } else {
          // outer border on table + clear inner overrides
          stNow.applySelectedTableBorder(
            { style: 'solid', width: 0.3, color: '#1e293b', sides: { top: true, right: true, bottom: true, left: true } },
            { showBorder: true, clearCellOverrides: true },
          );
        }
      };

      contentBar.appendChild(
        ribbonGroup(
          lbl('行与列', 'Rows & Columns'),
          ribbonBtn(lbl('上方插行', 'Row Above'), 'plus', () => ctx.store.getState().insertSelectedTableRow(curRow - 1), { text: lbl('+上行', '+Row↑') }),
          ribbonBtn(lbl('下方插行', 'Row Below'), 'plus', () => ctx.store.getState().insertSelectedTableRow(curRow), { text: lbl('+下行', '+Row↓') }),
          ribbonBtn(lbl('左侧插列', 'Col Left'), 'plus', () => ctx.store.getState().insertSelectedTableColumn(curCol - 1), { text: lbl('+左列', '+Col←') }),
          ribbonBtn(lbl('右侧插列', 'Col Right'), 'plus', () => ctx.store.getState().insertSelectedTableColumn(curCol), { text: lbl('+右列', '+Col→') }),
          ribbonBtn(lbl('删除行', 'Delete Row'), 'delete', () => ctx.store.getState().deleteSelectedTableRow(), { danger: true, disabled: rowCount <= 1, text: lbl('删行', 'Del Row') }),
          ribbonBtn(lbl('删除列', 'Delete Col'), 'delete', () => ctx.store.getState().deleteSelectedTableColumn(), { danger: true, disabled: colCount <= 1, text: lbl('删列', 'Del Col') }),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          lbl('合并与分布', 'Merge & Distribute'),
          ribbonBtn(lbl('合并单元格', 'Merge'), 'appstore', () => {
            const sel = ctx.store.getState().selectedTableCell;
            if (sel && (sel.startRow !== sel.endRow || sel.startColumn !== sel.endColumn)) {
              ctx.store.getState().mergeSelectedTableCellRange();
            } else {
              ctx.store.getState().mergeSelectedTableCellRight(curRow, curCol);
            }
          }, { text: lbl('合并', 'Merge') }),
          ribbonBtn(lbl('拆分单元格', 'Split'), 'partition', () => ctx.store.getState().splitSelectedTableCell(curRow, curCol), { disabled: !canSplit, text: lbl('拆分', 'Split') }),
          ribbonBtn(lbl('均分列宽', 'Distribute Cols'), 'colWidth', () => ctx.store.getState().equalizeSelectedTableColumns(), { text: lbl('均分列', 'Eq Cols') }),
          ribbonBtn(lbl('均分行高', 'Distribute Rows'), 'colHeight', () => ctx.store.getState().equalizeSelectedTableRows(), { text: lbl('均分行', 'Eq Rows') }),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          lbl('边框预设', 'Border Presets'),
          ribbonBtn(lbl('全框线', 'All Borders'), 'borderOuter', () => applyBorderPreset('all'), { text: lbl('全框线', 'All') }),
          ribbonBtn(lbl('仅底边', 'Bottom Only'), 'line', () => applyBorderPreset('bottom'), { text: lbl('仅底边', 'Bottom') }),
          ribbonBtn(lbl('无边框', 'No Borders'), 'clear', () => applyBorderPreset('none'), { text: lbl('无边框', 'None') }),
        ),
      );
      if (cellSel) {
        contentBar.appendChild(
          ribbonGroup(
            lbl('范围', 'Scope'),
            ribbonBtn(lbl('编辑整表属性', 'Select Table'), 'table', () => {
              ctx.store.getState().selectTableCell(null);
              ctx.store.getState().selectComponents([cellSel.tableId]);
            }, { variant: 'primary', text: lbl('整表属性', 'Whole Table') }),
          ),
        );
      }
      return;
    }

    // Contextual: Chart Tools
    if (activeTab === 'chartTools' && singleEntry && singleEntry.comp.type === 'chart' && page) {
      const chart = singleEntry.comp as ChartComponent;
      const updateChart = (updates: Partial<ChartComponent>) => {
        ctx.store.getState().updateComponent(page.id, singleEntry.band.id, chart.id, updates);
      };
      const chartTypes: Array<{ type: ChartType; zh: string; en: string }> = [
        { type: 'column', zh: '柱状', en: 'Column' },
        { type: 'bar', zh: '条形', en: 'Bar' },
        { type: 'line', zh: '折线', en: 'Line' },
        { type: 'area', zh: '面积', en: 'Area' },
        { type: 'pie', zh: '饼图', en: 'Pie' },
        { type: 'donut', zh: '环形', en: 'Donut' },
      ];
      contentBar.appendChild(
        ribbonGroup(
          lbl('图表类型', 'Chart Type'),
          ...chartTypes.map(item => ribbonBtn(lbl(item.zh, item.en), 'barChart', () => updateChart({ chartType: item.type }), {
            text: lbl(item.zh, item.en),
            variant: chart.chartType === item.type ? 'primary' : 'default',
          })),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          lbl('显示与主题', 'Display & Theme'),
          ribbonBtn(lbl('切换图例', 'Toggle Legend'), 'listBullet', () => updateChart({
            legend: { position: 'bottom', ...(chart.legend ?? {}), visible: chart.legend?.visible === false },
          }), {
            text: lbl('图例', 'Legend'),
            variant: chart.legend?.visible !== false ? 'primary' : 'default',
          }),
          ribbonBtn(lbl('切换标题', 'Toggle Title'), 'fontSize', () => updateChart({
            title: { text: '图表标题', ...(chart.title ?? {}), visible: chart.title?.visible === false },
          }), {
            text: lbl('标题', 'Title'),
            variant: chart.title?.visible !== false ? 'primary' : 'default',
          }),
          ribbonBtn(lbl('深色配色', 'Dark Theme'), 'palette', () => updateChart({
            theme: { ...(chart.theme ?? {}), baseTheme: chart.theme?.baseTheme === 'dark' ? 'light' : 'dark' },
          }), {
            text: chart.theme?.baseTheme === 'dark' ? lbl('切浅色', 'Light') : lbl('切深色', 'Dark'),
          }),
        ),
      );
      return;
    }

    // Contextual: DataBand Tools
    if (activeTab === 'dataBandTools' && selectedBand && page) {
      const dsId = selectedBand.dataBand?.dataSourceId ?? selectedBand.dataSource;
      const dsOptions = createArrayPathOptions(state.template.dataSources, state.dataSources, dsId ? [dsId] : []);
      contentBar.appendChild(
        ribbonGroup(
          lbl('数据源绑定', 'Data Source'),
          createSelect({
            ariaLabel: t('dataBand.dataSource'),
            value: dsId || undefined,
            allowClear: true,
            placeholder: lbl('选择数据源', 'Select Data Source'),
            style: { width: 160 },
            options: dsOptions,
            onChange: next => {
              ctx.store.getState().updateBand(page.id, selectedBand.id, {
                dataSource: next,
                dataBand: { ...(selectedBand.dataBand ?? {}), dataSourceId: next },
              });
            },
          }),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          lbl('斑马纹配色', 'Zebra Striping'),
          createColorPicker({
            ariaLabel: t('dataBand.oddRowBackgroundColor'),
            title: t('dataBand.oddRowBackgroundColor'),
            value: selectedBand.dataBand?.oddRowBackgroundColor ?? '',
            allowClear: true,
            compactIcon: 'fillColor',
            onChange: color => ctx.store.getState().updateBand(page.id, selectedBand.id, {
              dataBand: { ...(selectedBand.dataBand ?? {}), oddRowBackgroundColor: color || undefined },
            }),
          }),
          createColorPicker({
            ariaLabel: t('dataBand.evenRowBackgroundColor'),
            title: t('dataBand.evenRowBackgroundColor'),
            value: selectedBand.dataBand?.evenRowBackgroundColor ?? '',
            allowClear: true,
            compactIcon: 'fillColor',
            onChange: color => ctx.store.getState().updateBand(page.id, selectedBand.id, {
              dataBand: { ...(selectedBand.dataBand ?? {}), evenRowBackgroundColor: color || undefined },
            }),
          }),
          ribbonBtn(lbl('重置斑马纹', 'Clear Stripes'), 'clear', () => ctx.store.getState().updateBand(page.id, selectedBand.id, {
            dataBand: { ...(selectedBand.dataBand ?? {}), oddRowBackgroundColor: undefined, evenRowBackgroundColor: undefined },
          }), { text: lbl('清除', 'Clear') }),
        ),
      );
      return;
    }

    if (activeTab === 'insert') {
      const insertBandBtn = createButton({
        testId: 'ribbon-insert-band-button',
        ariaLabel: t('ribbon.insertBand'),
        title: t('ribbon.insertBand'),
        style: { minWidth: 52 },
        onClick: (ev) => {
          const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
          const items: ContextMenuEntry[] = SUPPORTED_INSERT_BAND_TYPES.map((type: BandType) => {
            const color = BAND_COLORS[type];
            const glyph = BAND_GLYPH_KEYS[type];
            const itemContent = h(
              'span',
              {
                className: 'rd-band-menu-item',
                attrs: { 'data-band-type': type, 'data-testid': `band-menu-item-${type}` },
              },
              h(
                'span',
                {
                  className: 'rd-band-glyph',
                  attrs: { 'aria-hidden': 'true', 'data-testid': `band-menu-glyph-${type}`, 'data-band-color': color, 'data-band-glyph': glyph },
                  style: { borderColor: color, color },
                },
                h('span', { className: `rd-band-glyph-mark rd-band-glyph-${glyph}` }),
              ),
              h('span', { text: t(BAND_LABEL_KEYS[type]) }),
            );
            return {
              key: type,
              content: itemContent,
              onClick: () => ctx.store.getState().beginBandInsert(type),
              onHover: (anchorRect) => {
                const popover = h(
                  'aside',
                  {
                    className: 'rd-ui-popover rd-band-menu-description',
                    attrs: { 'data-testid': 'band-menu-description' },
                    style: {
                      borderTopColor: color,
                      left: anchorRect.right + 4,
                      top: Math.max(8, Math.min(anchorRect.top, window.innerHeight - 120)),
                    },
                  },
                  h('div', { className: 'rd-band-menu-description-title', text: t(BAND_LABEL_KEYS[type]) }),
                  h('div', { className: 'rd-band-menu-description-text', text: t(BAND_DESCRIPTION_KEYS[type]) }),
                );
                document.body.appendChild(popover);
                return () => popover.remove();
              },
            };
          });
          openFloatingMenu({ x: rect.left, y: rect.bottom + 2, items });
        },
      });
      insertBandBtn.appendChild(createIcon('apartment', 14));
      insertBandBtn.appendChild(createIcon('down', 11));

      contentBar.appendChild(ribbonGroup(t('ribbon.bands'), insertBandBtn));
      contentBar.appendChild(
        ribbonGroup(
          lbl('绘制模式', 'Draw Mode'),
          ribbonBtn(
            lbl('画布框选绘制', 'Drag to Draw on Canvas'),
            'crosshair',
            () => {
              drawModeEnabled = !drawModeEnabled;
              if (!drawModeEnabled) ctx.store.getState().cancelComponentInsert();
              render();
            },
            {
              variant: drawModeEnabled || Boolean(state.pendingComponentType) ? 'primary' : 'default',
              text: lbl('框选绘制', 'Draw'),
              testId: 'ribbon-draw-mode-toggle',
            },
          ),
        ),
      );
      const chartsEnabled = options.enableCharts ?? hasChartRenderer();
      const insertTypes = chartsEnabled
        ? COMPONENT_TYPES
        : COMPONENT_TYPES.filter(item => item.type !== 'chart');
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.components'),
          ...insertTypes.map(item => ribbonBtn(t(item.labelKey), componentIconName(item.type), () => addComponentType(item.type), {
            variant: state.pendingComponentType === item.type ? 'primary' : 'default',
          })),
        ),
      );
      return;
    }

    if (activeTab === 'pageLayout') {
      const setMargins = (margins: Margins) => updateCurrentPage({ margins });
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.pageSetup'),
          ribbonBtn(t('ribbon.pageSettings'), 'setting', () => openPageSetupDialog(ctx)),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.size'),
          ribbonBtn(t('ribbon.a4Portrait'), 'colHeight', () => updateCurrentPage({ width: 210, height: 297, orientation: 'portrait' })),
          ribbonBtn(t('ribbon.a4Landscape'), 'colWidth', () => updateCurrentPage({ width: 297, height: 210, orientation: 'landscape' })),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.margins'),
          ribbonBtn(t('ribbon.normalMargins'), 'borderOuter', () => setMargins({ top: 10, right: 10, bottom: 10, left: 10 })),
          ribbonBtn(t('ribbon.narrowMargins'), 'compress', () => setMargins({ top: 5, right: 5, bottom: 5, left: 5 })),
          ribbonBtn(t('ribbon.wideMargins'), 'appstore', () => setMargins({ top: 20, right: 20, bottom: 20, left: 20 })),
        ),
      );
      return;
    }

    if (activeTab === 'layout') {
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.arrange'),
          ribbonBtn(t('ribbon.bringToFront'), 'arrowUp', () => ctx.store.getState().bringToFront(), { disabled: !hasSelection }),
          ribbonBtn(t('ribbon.sendToBack'), 'arrowDown', () => ctx.store.getState().sendToBack(), { disabled: !hasSelection }),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.align'),
          ribbonBtn(t('ribbon.alignLeft'), 'alignLeft', () => ctx.store.getState().alignComponents('left'), { disabled: !hasMultiSelection }),
          ribbonBtn(t('ribbon.alignCenter'), 'alignCenter', () => ctx.store.getState().alignComponents('center-h'), { disabled: !hasMultiSelection }),
          ribbonBtn(t('ribbon.alignRight'), 'alignRight', () => ctx.store.getState().alignComponents('right'), { disabled: !hasMultiSelection }),
          ribbonBtn(t('ribbon.alignTop'), 'valignTop', () => ctx.store.getState().alignComponents('top'), { disabled: !hasMultiSelection }),
          ribbonBtn(t('ribbon.alignMiddle'), 'valignMiddle', () => ctx.store.getState().alignComponents('center-v'), { disabled: !hasMultiSelection }),
          ribbonBtn(t('ribbon.alignBottom'), 'valignBottom', () => ctx.store.getState().alignComponents('bottom'), { disabled: !hasMultiSelection }),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.distribute'),
          ribbonBtn(t('ribbon.distributeHorizontal'), 'colWidth', () => ctx.store.getState().alignComponents('distribute-h'), { disabled: !hasDistributableSelection }),
          ribbonBtn(t('ribbon.distributeVertical'), 'colHeight', () => ctx.store.getState().alignComponents('distribute-v'), { disabled: !hasDistributableSelection }),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.sizeTools'),
          ribbonBtn(t('ribbon.sameWidth'), 'colWidth', () => ctx.store.getState().sizeComponents('same-width'), { disabled: !hasMultiSelection }),
          ribbonBtn(t('ribbon.sameHeight'), 'colHeight', () => ctx.store.getState().sizeComponents('same-height'), { disabled: !hasMultiSelection }),
          ribbonBtn(t('ribbon.sameSize'), 'compress', () => ctx.store.getState().sizeComponents('same-size'), { disabled: !hasMultiSelection }),
        ),
      );
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.borders'),
          ribbonBtn(t('ribbon.allBorders'), 'borderOuter', () => ctx.store.getState().setBorderAll(!hasAllBorders), {
            disabled: borderDisabled,
            variant: hasAllBorders ? 'primary' : 'default',
          }),
        ),
      );
      return;
    }

    if (activeTab === 'preview') {
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.printPreview'),
          state.mode === 'preview'
            ? ribbonBtn(lbl('返回设计', 'Back to Design'), 'edit', () => ctx.store.getState().setMode('design'), {
                variant: 'primary',
                text: lbl('返回设计 (F5)', 'Back to Design (F5)'),
                testId: 'ribbon-back-to-design',
              })
            : ribbonBtn(t('ribbon.printPreview'), 'printer', () => ctx.store.getState().setMode('preview'), {
                variant: 'primary',
                text: t('ribbon.preview'),
              }),
        ),
      );
      return;
    }

    // Home tab
    contentBar.appendChild(
      ribbonGroup(
        t('ribbon.file'),
        ribbonBtn(t('ribbon.openTemplate'), 'open', () => openTemplate(tpl => ctx.store.getState().loadTemplate(tpl), { hasUnsavedChanges: ctx.store.getState().isDirty, t })),
        ribbonBtn(t('ribbon.saveTemplate'), 'save', triggerSave),
        ribbonBtn(t('common.saveAsJson'), 'download', () => saveTemplateAsJson(ctx.store.getState().template), { testId: 'designer-save-as-json' }),
      ),
    );
    contentBar.appendChild(
      ribbonGroup(
        t('ribbon.history'),
        ribbonBtn(t('shell.undo'), 'undo', () => ctx.store.getState().undo(), { disabled: !state.canUndo() }),
        ribbonBtn(t('shell.redo'), 'redo', () => ctx.store.getState().redo(), { disabled: !state.canRedo() }),
      ),
    );
    contentBar.appendChild(
      ribbonGroup(
        t('ribbon.clipboard'),
        ribbonBtn(t('ribbon.copy'), 'copy', () => ctx.store.getState().copySelected(), { disabled: !hasSelection }),
        ribbonBtn(t('ribbon.cut'), 'cut', () => ctx.store.getState().cutSelected(), { disabled: !hasSelection }),
        ribbonBtn(t('ribbon.paste'), 'paste', () => ctx.store.getState().pasteClipboard(), { disabled: !hasClipboard }),
        ribbonBtn(t('ribbon.duplicate'), 'duplicate', () => ctx.store.getState().duplicateSelected(), { disabled: !hasSelection }),
        ribbonBtn(
          lbl('格式刷', 'Format Painter'),
          'formatPainter',
          () => {
            const stNow = ctx.store.getState();
            if (stNow.formatPainterStyle) stNow.clearFormatPainter();
            else stNow.copyFormatPainter();
          },
          {
            disabled: !hasSelection && !state.selectedTableCell && !state.formatPainterStyle,
            variant: state.formatPainterStyle ? 'primary' : 'default',
            testId: 'ribbon-format-painter',
          },
        ),
        ribbonBtn(t('ribbon.deleteSelected'), 'delete', () => ctx.store.getState().deleteSelected(), { disabled: !hasSelection, danger: true }),
      ),
    );
    contentBar.appendChild(
      ribbonGroup(
        t('ribbon.font'),
        createSelect<string>({
          ariaLabel: t('styleLibrary.fontFamily'),
          value: fontInfo?.family || undefined,
          placeholder: t('styleLibrary.fontFamily'),
          disabled: fontFamilyDisabled,
          style: { width: 128 },
          options: fontOptions.map(opt => ({ value: opt.value, label: opt.label, fontFamily: opt.fontFamily })),
          onChange: family => { if (family) ctx.store.getState().setFontFamily(family); },
        }),
        createSelect<number>({
          ariaLabel: t('ribbon.fontSizeControl'),
          value: fontInfo?.size || 12,
          disabled: fontSizeDisabled,
          searchable: false,
          style: { width: 58 },
          options: [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36].map(size => ({ value: size, label: String(size) })),
          onChange: size => { if (size) ctx.store.getState().setFontSize(size); },
        }),
        createButton({
          ariaLabel: t('ribbon.boldControl'),
          title: t('styleLibrary.bold'),
          icon: 'bold',
          disabled: fontBoldDisabled,
          variant: fontInfo?.bold ? 'primary' : 'default',
          onClick: () => ctx.store.getState().setFontBold(!fontInfo?.bold),
        }),
        createButton({
          ariaLabel: t('styleLibrary.italic'),
          title: t('styleLibrary.italic'),
          icon: 'italic',
          disabled: fontItalicDisabled,
          variant: fontInfo?.italic ? 'primary' : 'default',
          onClick: () => ctx.store.getState().toggleSelectedFontStyle('italic'),
        }),
        createButton({
          ariaLabel: t('styleLibrary.underline'),
          title: t('styleLibrary.underline'),
          icon: 'underline',
          disabled: fontUnderlineDisabled,
          variant: fontInfo?.underline ? 'primary' : 'default',
          onClick: () => ctx.store.getState().toggleSelectedFontStyle('underline'),
        }),
        createButton({
          ariaLabel: t('styleLibrary.strike'),
          title: t('styleLibrary.strike'),
          icon: 'strike',
          disabled: fontStrikeDisabled,
          variant: fontInfo?.strikethrough ? 'primary' : 'default',
          onClick: () => ctx.store.getState().toggleSelectedFontStyle('strikethrough'),
        }),
        createColorPicker({
          ariaLabel: t('styleLibrary.textColor'),
          title: t('styleLibrary.textColor'),
          value: fontInfo?.color ?? '#111827',
          allowClear: false,
          compactIcon: 'textColor',
          disabled: fontColorDisabled,
          onChange: color => { if (color) ctx.store.getState().setFontColor(color); },
        }),
        createColorPicker({
          ariaLabel: t('styleLibrary.background'),
          title: t('styleLibrary.background'),
          value: bgColor ?? '',
          allowClear: true,
          compactIcon: 'fillColor',
          disabled: bgColorDisabled,
          onChange: color => ctx.store.getState().setBackgroundColor(color || undefined),
        }),
        ribbonBtn(t('ribbon.allBorders'), 'borderOuter', () => ctx.store.getState().setBorderAll(!hasAllBorders), {
          disabled: borderDisabled,
          variant: hasAllBorders ? 'primary' : 'default',
        }),
      ),
    );
    contentBar.appendChild(
      ribbonGroup(
        t('ribbon.align'),
        ribbonBtn(`${t('ribbon.text')} ${t('styleLibrary.left')}`, 'alignLeft', () => ctx.store.getState().setTextAlign('left'), {
          disabled: textAlignDisabled,
          variant: textAlign === 'left' ? 'primary' : 'default',
        }),
        ribbonBtn(`${t('ribbon.text')} ${t('styleLibrary.center')}`, 'alignCenter', () => ctx.store.getState().setTextAlign('center'), {
          disabled: textAlignDisabled,
          variant: textAlign === 'center' ? 'primary' : 'default',
        }),
        ribbonBtn(`${t('ribbon.text')} ${t('styleLibrary.right')}`, 'alignRight', () => ctx.store.getState().setTextAlign('right'), {
          disabled: textAlignDisabled,
          variant: textAlign === 'right' ? 'primary' : 'default',
        }),
      ),
    );
    contentBar.appendChild(
      ribbonGroup(
        t('ribbon.styles'),
        createButton({
          label: t('ribbon.styleDesigner'),
          icon: 'appstore',
          onClick: () => ctx.store.getState().openTextStyleLibrary(),
        }),
        createButton({
          ariaLabel: t('ribbon.conditionalFormats'),
          label: t('ribbon.conditionalFormats'),
          icon: 'partition',
          onClick: () => ctx.store.getState().openConditionalFormatLibrary(),
        }),
        createButton({
          ariaLabel: lbl('报表体检', 'Report Checker'),
          title: lbl('报表静态检查（查找表达式、越界、绑定问题）', 'Report Checker'),
          label: checkIssues.length > 0 ? `${lbl('体检', 'Check')} (${checkIssues.length})` : lbl('体检', 'Check'),
          icon: 'checker',
          testId: 'ribbon-report-checker',
          onClick: () => (options.onOpenReportChecker ? options.onOpenReportChecker() : openReportCheckerDialog(ctx)),
        }),
        createButton({
          ariaLabel: lbl('报表向导', 'Report Wizard'),
          title: lbl('根据当前数据源一键生成标准报表', 'One-Click Report Wizard'),
          label: lbl('向导', 'Wizard'),
          icon: 'appstore',
          testId: 'ribbon-report-wizard',
          onClick: () => openReportWizardDialog(ctx),
        }),
      ),
    );
  };

  disposables.add(ctx.store.subscribe(render));
  disposables.add(ctx.onLocaleChange(render));
  disposables.add(onChartRendererChange(render));
  render();

  return {
    element: root,
    update(next) {
      options = { ...options, ...next };
      render();
    },
    destroy() {
      disposables.dispose();
      root.remove();
    },
  };
}
