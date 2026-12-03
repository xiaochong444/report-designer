import { createDefaultPageBorder, createDefaultPageWatermark, getReportFontOptions } from '@report-designer/core';
import type { Margins, PageBorder, PageOrientation, PageWatermark, TableCell, TableComponent } from '@report-designer/core';
import {
  detectPaperType,
  formatUnitValue,
  getPaperPresetSize,
  getUnitStep,
  parseUnitValue,
  PAPER_PRESETS,
  type PaperType,
  type ReportUnit,
} from '../../page-settings';
import type { ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { getBandDisplayName, getComponentNamePrefix } from '../../report-structure';
import { normalizeTable, resolveInheritedBorder, resolveTableCellStyle } from '../../table/table-structure';
import type { PropertyGridLevel, PropertyGridMode } from '../../store/designer-store';
import { buildEventEditorDataContext } from '../events/event-editor-utils';
import { openEventEditorDialog } from '../events/eventEditorDialog';
import { createExpressionFieldControl } from '../expression/expressionFieldControl';
import { createBorderEditor, createPaddingEditor } from '../properties/boxStyleEditors';
import { createFontEditor } from '../properties/fontEditor';
import { renderBandPropertyGrid } from '../properties/bandPropertyGrid';
import { renderComponentPropertyEditor } from '../propertyEditor';
import { createTextFormatEditor } from '../textFormatEditor';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';
import {
  createButton,
  createCheckbox,
  createCollapse,
  createColorPicker,
  createFormItem,
  createInput,
  createNumberInput,
  createSegmented,
  createSelect,
  createSwitch,
  type CollapseSection,
} from '../../ui/controls';

export interface DesignerPropertyPanelOptions {
  expressionExtensions?: ExpressionCatalogExtensions;
}

export interface DesignerPropertyPanelInstance {
  readonly element: HTMLElement;
  update: (options: DesignerPropertyPanelOptions) => void;
  destroy: () => void;
}

const BASIC_ONLY_HIDDEN_SECTIONS = new Set([
  'events', 'interaction', 'watermark', 'pageBorder', 'format', 'behavior', 'chartTitle', 'chartTheme',
]);

const STANDARD_HIDDEN_SECTIONS = new Set<string>([]);

const COMPONENT_TYPE_LABELS: Record<string, [string, string]> = {
  text: ['文本框', 'Text'],
  richtext: ['富文本', 'RichText'],
  image: ['图片', 'Image'],
  table: ['表格', 'Table'],
  crosstab: ['交叉表', 'CrossTab'],
  chart: ['图表', 'Chart'],
  sparkline: ['迷你图', 'Sparkline'],
  gauge: ['仪表盘', 'Gauge'],
  barcode: ['条形码', 'Barcode'],
  qrcode: ['二维码', 'QRCode'],
  checkbox: ['复选框', 'CheckBox'],
  pagenumber: ['页码', 'PageNumber'],
  datetime: ['日期时间', 'DateTime'],
  line: ['线条', 'Line'],
  shape: ['形状', 'Shape'],
  panel: ['面板', 'Panel'],
  subreport: ['子报表', 'Subreport'],
};

const PROPERTY_HELP_ZH: Record<string, string> = {
  '名称': '组件或带区的唯一标识名称，可在脚本事件与表达式中引用。',
  '坐标': '组件相对于所属带区左上角的 X / Y 定位坐标。',
  '尺寸': '组件的宽度与高度，按当前报表单位（mm / cm）计量。',
  '变换': '设置组件的旋转角度（°）以及视觉不透明度（0 ~ 1）。',
  '层级与锁定': '调整叠加前后顺序（Z-Order），锁定后可防止画布误拖拽或缩放。',
  '可见条件': '填写布尔表达式（如 {status} == "已审核"），为 false 时自动隐藏。',
  '文本内容': '支持静态文字、字段 {field} 及内置函数，点击右侧按钮可打开表达式编辑器。',
  '自动增高': '开启后文本内容超出高度时自动向下撑高组件与所在带区。',
  '自动收缩': '开启后当内容较短时自动收紧多余空白高度。',
  '自动缩小适应': '文本超出固定宽度或高度时自动按比例缩小字号，避免被截断。',
  '重复值处理': '相邻数据行文本完全相同时，可选择「合并重复项」纵向合并或「隐藏重复项」。',
  '行高倍数': '控制多行文本的行距倍数，默认 1.2。',
  '字间距': '调整字符之间的额外间距（px）。',
  '文本样式': '绑定全局样式库中的复用样式，修改样式可批量同步全报表。',
  '条件格式': '根据运行时数据条件动态变更字体颜色、加粗或背景高亮。',
  '绑定模式': '「固定表格」按静态结构输出；「明细数据绑定」可按数据源自动循环扩展行。',
  '数据源': '绑定 JSON 数组数据源路径，驱动数据带或交叉表/迷你图循环渲染。',
  '主数据带': '指定上级主数据带，实现主从嵌套明细（Master-Detail）输出。',
  '主从关系': '关联字典中定义的主外键关系，自动按主行过滤对应明细子行。',
  '排序规则': '配置多级排序字段及升序/降序，决定数据行渲染顺序。',
  '无限长页': '开启后页面高度随内容自动延展且不强制分页，适合热敏小票或连续表单。',
  '双遍渲染': '第一遍预计算总页数与汇总值，第二遍回填 {TotalPages}/{TotalPageCount}。',
  '快速预设': '一键切换常用边框组合（全框 / 底边 / 无边框），下方可细调各边与线宽。',
  '应用边': '分别控制上、右、下、左四条边的显示与隐藏。',
  '内边距': '控制内容区域与组件边框之间的上/右/下/左留白距离。',
  '页边距': '控制打印纸张四边不可打印留白距离，影响内容区可用宽度。',
  '打印条件表达式': '控制组件仅在满足条件时打印输出，支持访问当前行字段与参数。',
  '目录书签表达式': '生成预览器左侧「书签目录」导航节点，点击可直接跳转到对应页。',
  '下钻目标页 ID': '配置交互点击时跳转或触发下钻回调的目标页面标识。',
};

function resolvePropertyHelp(labelText: string, isEn: boolean): { title: string; desc: string } {
  const clean = labelText.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (!isEn) {
    if (PROPERTY_HELP_ZH[clean]) return { title: clean, desc: PROPERTY_HELP_ZH[clean] };
    for (const [k, v] of Object.entries(PROPERTY_HELP_ZH)) {
      if (clean.includes(k) || k.includes(clean)) return { title: clean, desc: v };
    }
    return { title: clean || '属性说明', desc: '调整当前选中对象的配置项；修改自动进入撤销栈，支持 Ctrl+Z 撤销。' };
  }
  return { title: clean || 'Property Info', desc: 'Configure the selected object property. All changes support Undo/Redo (Ctrl+Z).' };
}

export function createDesignerPropertyPanel(
  ctx: DesignerContext,
  initialOptions: DesignerPropertyPanelOptions = {},
): DesignerPropertyPanelInstance {
  const disposables = new DisposableStore();
  let options = { ...initialOptions };

  const openKeys = new Set<string>([
    'layout', 'text', 'font', 'appearance', 'format', 'image', 'code', 'checkbox', 'table', 'crosstab', 'sparkline', 'gauge', 'line', 'shape',
    'chartBasic', 'chartData', 'chartTitle', 'chartTheme', 'interaction',
    'bulkLayout', 'bulkFont', 'bulkAppearance',
    'basic', 'data', 'group', 'behavior', 'events',
    'cell', 'row', 'page', 'margins', 'watermark', 'pageBorder',
  ]);

  const root = h('aside', { className: 'rd-property-grid', attrs: { 'data-testid': 'designer-property-grid' } });
  const titleEl = h('div', { className: 'rd-panel-title' });
  const inspectorBar = h('div', { className: 'rd-property-inspector-bar', attrs: { 'data-testid': 'property-inspector-bar' } });
  const objectSelectorHost = h('div', { className: 'rd-property-object-selector-host' });
  const toolbarRow = h('div', { className: 'rd-property-toolbar', attrs: { 'data-testid': 'property-grid-toolbar' } });
  const searchHost = h('div', { style: { flex: '1', minWidth: 0 } });
  const controlsHost = h('div', { className: 'rd-property-toolbar-controls' });
  toolbarRow.append(searchHost, controlsHost);
  inspectorBar.append(objectSelectorHost, toolbarRow);

  const bodyEl = h('div', { className: 'rd-property-grid-body' });
  const helpTitleEl = h('div', { className: 'rd-property-help-title', text: '属性说明' });
  const helpDescEl = h('div', { className: 'rd-property-help-desc', text: '悬停或聚焦任意属性项可查看说明；所有修改均支持 Ctrl+Z 撤销。' });
  const helpBar = h('div', { className: 'rd-property-help-bar', attrs: { 'data-testid': 'property-help-bar' } }, helpTitleEl, helpDescEl);

  root.appendChild(titleEl);
  root.appendChild(inspectorBar);
  root.appendChild(bodyEl);
  root.appendChild(helpBar);

  const updateHelpFromTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return;
    const item = target.closest('.rd-ui-form-item') as HTMLElement | null;
    if (!item) return;
    const lblText = item.querySelector('.rd-ui-form-label')?.textContent?.trim() ?? '';
    if (!lblText) return;
    const info = resolvePropertyHelp(lblText, ctx.getLocale() === 'en-US');
    helpTitleEl.textContent = info.title;
    helpDescEl.textContent = info.desc;
  };
  disposables.on(bodyEl, 'mouseover', ev => updateHelpFromTarget(ev.target));
  disposables.on(bodyEl, 'focusin', ev => updateHelpFromTarget(ev.target));

  // Persistent search input so typing never loses focus
  const searchInput = createInput({
    ariaLabel: '搜索属性',
    placeholder: '搜索属性...',
    value: ctx.store.getState().propertyGridSearch ?? '',
    onInput: val => {
      ctx.store.getState().setPropertyGridSearch?.(val);
    },
  });
  searchInput.dataset.testid = 'property-search-input';
  searchHost.appendChild(searchInput);

  const azHomeMap = new WeakMap<HTMLElement, { parent: Node; nextSibling: Node | null }>();

  const restoreAzNodes = () => {
    const prevAz = bodyEl.querySelector('.rd-property-az-list');
    if (!prevAz) return;
    Array.from(prevAz.querySelectorAll<HTMLElement>('.rd-ui-form-item, .rd-ui-form-item-vertical')).forEach(node => {
      const home = azHomeMap.get(node);
      if (home && home.parent.isConnected) {
        if (home.nextSibling && home.nextSibling.parentNode === home.parent) {
          home.parent.insertBefore(node, home.nextSibling);
        } else {
          home.parent.appendChild(node);
        }
      }
      azHomeMap.delete(node);
    });
    prevAz.remove();
  };

  const applyPropertyGridFilterAndMode = () => {
    const st = ctx.store.getState();
    const query = (st.propertyGridSearch ?? '').trim().toLowerCase();
    const level = st.propertyGridLevel ?? 'standard';
    const mode = st.propertyGridMode ?? 'categorized';

    // Always restore moved nodes back to their collapse sections before rebuilding A-Z view
    restoreAzNodes();
    const collapseList = bodyEl.querySelectorAll<HTMLElement>('.rd-ui-collapse');
    const rowSelector = '.rd-ui-form-item, .rd-ui-form-item-vertical';

    if (mode === 'alphabetical') {
      const items: Array<{ label: string; node: HTMLElement }> = [];
      collapseList.forEach(collapse => {
        collapse.style.display = 'none';
        collapse.querySelectorAll<HTMLElement>(rowSelector).forEach(item => {
          const labelText = (item.querySelector('.rd-ui-form-label')?.textContent ?? '').trim();
          if (query && !labelText.toLowerCase().includes(query)) return;
          items.push({ label: labelText, node: item });
        });
      });
      items.sort((a, b) => a.label.localeCompare(b.label, ctx.getLocale()));
      const azBox = h('div', { className: 'rd-property-az-list rd-ui-form', attrs: { 'data-testid': 'property-az-list' } });
      for (const entry of items) {
        if (entry.node.parentNode) {
          azHomeMap.set(entry.node, { parent: entry.node.parentNode, nextSibling: entry.node.nextSibling });
        }
        entry.node.style.display = '';
        azBox.appendChild(entry.node);
      }
      if (items.length === 0) {
        azBox.appendChild(h('div', { className: 'rd-ui-empty', text: ctx.getLocale() === 'en-US' ? 'No matching properties' : '无匹配属性' }));
      }
      bodyEl.appendChild(azBox);
      return;
    }

    collapseList.forEach(collapse => {
      collapse.style.display = '';
      collapse.querySelectorAll<HTMLElement>('.rd-ui-collapse-item').forEach(section => {
        const key = section.dataset.collapseKey ?? '';
        // When searching, search across all levels
        const hiddenByLevel = !query && (
          (level === 'basic' && BASIC_ONLY_HIDDEN_SECTIONS.has(key))
          || (level === 'standard' && STANDARD_HIDDEN_SECTIONS.has(key))
        );
        if (hiddenByLevel) {
          section.style.display = 'none';
          return;
        }
        if (!query) {
          section.style.display = '';
          section.querySelectorAll<HTMLElement>(rowSelector).forEach(row => { row.style.display = ''; });
          return;
        }
        const headerText = (section.querySelector('.rd-ui-collapse-header')?.textContent ?? '').toLowerCase();
        const rows = Array.from(section.querySelectorAll<HTMLElement>(rowSelector));
        let anyVisible = headerText.includes(query);
        if (rows.length > 0) {
          for (const row of rows) {
            const text = (row.querySelector('.rd-ui-form-label')?.textContent ?? row.textContent ?? '').toLowerCase();
            const match = headerText.includes(query) || text.includes(query);
            row.style.display = match ? '' : 'none';
            if (match) anyVisible = true;
          }
        }
        section.style.display = anyVisible ? '' : 'none';
        if (anyVisible) {
          const body = section.querySelector<HTMLElement>('.rd-ui-collapse-body');
          if (body && body.style.display === 'none') {
            section.querySelector<HTMLButtonElement>('.rd-ui-collapse-header')?.click();
          }
        }
      });
    });
  };

  const renderInspectorBar = () => {
    const isEn = ctx.getLocale() === 'en-US';
    const st = ctx.store.getState();
    const page = st.template.pages.find(p => p.id === st.currentPageId) ?? st.template.pages[0];

    searchInput.placeholder = isEn ? 'Search properties...' : '搜索属性...';
    const currentSearch = st.propertyGridSearch ?? '';
    if (searchInput.value !== currentSearch) {
      searchInput.value = currentSearch;
    }

    // Object selector options with clean localized type names
    const objOptions: Array<{ value: string; label: string }> = [];
    if (page) {
      objOptions.push({ value: `page:${page.id}`, label: `${isEn ? 'Page' : '页面'} · ${page.name || (isEn ? 'Page 1' : '页面 1')}` });
      page.bands.forEach((band, idx) => {
        const bLabel = getBandDisplayName(band, idx + 1);
        objOptions.push({ value: `band:${band.id}`, label: `${isEn ? 'Band' : '带区'} · ${bLabel}` });
        for (const comp of band.components) {
          const cName = comp.name || `${getComponentNamePrefix(comp.type)}${comp.id.slice(0, 4)}`;
          const typePair = COMPONENT_TYPE_LABELS[comp.type];
          const typeLabel = typePair ? (isEn ? typePair[1] : typePair[0]) : comp.type;
          objOptions.push({ value: `comp:${comp.id}`, label: `  ${typeLabel} · ${cName}` });
        }
      });
    }

    const isMulti = st.selectedComponentIds.length > 1;
    if (isMulti) {
      objOptions.unshift({
        value: 'multi',
        label: isEn
          ? `Multiple · ${st.selectedComponentIds.length} components`
          : `多选 · 已选中 ${st.selectedComponentIds.length} 个组件`,
      });
    }

    const currentObjValue = isMulti
      ? 'multi'
      : st.selectedComponentIds.length === 1
        ? `comp:${st.selectedComponentIds[0]}`
        : st.selectedBandId
          ? `band:${st.selectedBandId}`
          : page
            ? `page:${page.id}`
            : undefined;

    objectSelectorHost.textContent = '';
    const selector = createSelect<string>({
      ariaLabel: isEn ? 'Selected Object' : '对象选择器',
      value: currentObjValue,
      options: objOptions,
      onChange: val => {
        if (!val) return;
        const store = ctx.store.getState();
        if (val.startsWith('page:')) {
          store.selectTableCell(null);
          store.selectComponents([]);
          store.selectBand(null);
        } else if (val.startsWith('band:')) {
          store.selectTableCell(null);
          store.selectComponents([]);
          store.selectBand(val.slice(5));
        } else if (val.startsWith('comp:')) {
          store.selectTableCell(null);
          store.selectBand(null);
          store.selectComponents([val.slice(5)]);
        }
      },
    });
    selector.dataset.testid = 'property-object-selector';
    objectSelectorHost.appendChild(selector);

    controlsHost.textContent = '';
    const modeSeg = createSegmented<PropertyGridMode>({
      ariaLabel: isEn ? 'Property Order' : '属性排序方式',
      value: st.propertyGridMode ?? 'categorized',
      options: [
        { value: 'categorized', label: isEn ? 'Cat' : '分类' },
        { value: 'alphabetical', label: 'A-Z' },
      ],
      onChange: m => ctx.store.getState().setPropertyGridMode?.(m),
    });
    modeSeg.dataset.testid = 'property-mode-toggle';

    const levelSel = createSelect<PropertyGridLevel>({
      ariaLabel: isEn ? 'Property Level' : '属性级别',
      value: st.propertyGridLevel ?? 'standard',
      searchable: false,
      style: { width: 64 },
      options: [
        { value: 'basic', label: isEn ? 'Basic' : '基础' },
        { value: 'standard', label: isEn ? 'Std' : '标准' },
        { value: 'professional', label: isEn ? 'Pro' : '专业' },
      ],
      onChange: lvl => { if (lvl) ctx.store.getState().setPropertyGridLevel?.(lvl); },
    });
    levelSel.dataset.testid = 'property-level-toggle';

    controlsHost.append(modeSeg, levelSel);
  };

  const renderTableCellProps = (): HTMLDivElement => {
    const t = ctx.t;
    const st = ctx.store.getState();
    const sel = st.selectedTableCell;
    const page = st.template.pages.find(p => p.id === st.currentPageId);
    const table = page?.bands.find(b => b.id === sel?.bandId)?.components.find(c => c.id === sel?.tableId && c.type === 'table') as TableComponent | undefined;
    if (!sel || !table) return h('div');

    const normalized = normalizeTable(table);
    const row = normalized.rows?.[sel.startRow];
    const cell = row?.cells[sel.startColumn];
    const resolvedCellStyle = row && cell ? resolveTableCellStyle(table, row, cell) : undefined;
    const cellWrap = Boolean(resolvedCellStyle?.wrap);
    const inheritedBorder = row ? resolveInheritedBorder(table, row) : undefined;
    const selectionText = `${sel.startRow + 1}:${sel.startColumn + 1} - ${sel.endRow + 1}:${sel.endColumn + 1}`;
    const updateCell = (updates: Partial<TableCell>) => ctx.store.getState().updateSelectedTableCell(updates);

    const cellForm = h('div', { className: 'rd-ui-form' });
    const scopeSwitchRow = h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 } });
    scopeSwitchRow.append(
      h('span', { className: 'rd-ui-tag rd-ui-tag-blue', text: selectionText }),
      createButton({
        label: ctx.getLocale() === 'en-US' ? 'Table Properties' : '编辑整表属性',
        icon: 'table',
        style: { height: 22, padding: '0 8px', fontSize: 11 },
        onClick: () => {
          const storeState = ctx.store.getState();
          storeState.selectComponents([table.id]);
        },
      }),
    );
    cellForm.appendChild(scopeSwitchRow);
    cellForm.appendChild(createFormItem(t('tableCell.range'), createInput({ ariaLabel: t('tableCell.range'), value: selectionText, disabled: true })));

    const ownerBand = page?.bands.find(b => b.id === sel.bandId);
    const ownerDsId = ownerBand?.dataBand?.dataSourceId ?? ownerBand?.dataSource;
    cellForm.appendChild(
      createFormItem(
        t('tableCell.text'),
        createExpressionFieldControl({
          ctx,
          ariaLabel: t('tableCell.text'),
          title: t('tableCell.text'),
          value: cell?.text ?? '',
          mode: 'template',
          preferredDataSourceId: ownerDsId,
          expressionExtensions: options.expressionExtensions,
          onChange: text => updateCell({ text }),
        }),
      ),
    );

    cellForm.appendChild(
      createFormItem(
        t('tableCell.columnWidth'),
        createNumberInput({
          ariaLabel: t('tableCell.columnWidth'),
          value: cell?.width,
          min: 0.1,
          step: 0.5,
          onChange: w => ctx.store.getState().setSelectedTableCellWidth(sel.startRow, sel.startColumn, w == null ? undefined : Number(w)),
        }),
      ),
    );
    cellForm.appendChild(createFormItem(t('tableCell.wrap'), createSwitch({ ariaLabel: t('tableCell.wrap'), checked: cellWrap, onChange: wrap => updateCell({ wrap }) })));
    cellForm.appendChild(
      createFormItem(
        t('tableCell.textAlign'),
        createSegmented<'left' | 'center' | 'right'>({
          ariaLabel: t('tableCell.textAlign'),
          value: cell?.textAlign ?? resolvedCellStyle?.textAlign ?? 'left',
          options: [
            { value: 'left', icon: 'alignLeft', ariaLabel: t('styleLibrary.left') },
            { value: 'center', icon: 'alignCenter', ariaLabel: t('styleLibrary.center') },
            { value: 'right', icon: 'alignRight', ariaLabel: t('styleLibrary.right') },
          ],
          onChange: textAlign => updateCell({ textAlign }),
        }),
      ),
    );
    cellForm.appendChild(
      createFormItem(
        t('tableCell.verticalAlign'),
        createSegmented<'top' | 'middle' | 'bottom'>({
          ariaLabel: t('tableCell.verticalAlign'),
          value: cell?.verticalAlign ?? resolvedCellStyle?.verticalAlign ?? 'middle',
          options: [
            { value: 'top', icon: 'valignTop', ariaLabel: t('styleLibrary.verticalTop') },
            { value: 'middle', icon: 'valignMiddle', ariaLabel: t('styleLibrary.verticalMiddle') },
            { value: 'bottom', icon: 'valignBottom', ariaLabel: t('styleLibrary.verticalBottom') },
          ],
          onChange: verticalAlign => updateCell({ verticalAlign }),
        }),
      ),
    );

    const appearanceForm = h('div', { className: 'rd-ui-form' });
    appearanceForm.appendChild(
      createFormItem(
        t('tableCell.backgroundColor'),
        createColorPicker({ ariaLabel: t('tableCell.backgroundColor'), value: cell?.backgroundColor ?? '', onChange: bg => updateCell({ backgroundColor: bg || undefined }) }),
      ),
    );
    appearanceForm.appendChild(
      createBorderEditor({
        value: cell?.border,
        inherited: inheritedBorder,
        onChange: border => updateCell({ border }),
        labels: {
          style: t('tableCell.borderStyle'),
          inherit: t('tableCell.borderInherited'),
          none: t('styleLibrary.borderNone'),
          solid: t('pageSettings.borderSolid'),
          dashed: t('pageSettings.borderDashed'),
          dotted: t('pageSettings.borderDotted'),
          double: t('pageSettings.borderDouble'),
          width: t('tableCell.borderWidth'),
          color: t('tableCell.borderColor'),
          sides: t('styleLibrary.applySides'),
          sideHint: sel.startRow > 0 || sel.startColumn > 0 ? t('tableCell.borderSideHint') : undefined,
          sideLabels: {
            top: t('pageSettings.top'),
            right: t('pageSettings.right'),
            bottom: t('pageSettings.bottom'),
            left: t('pageSettings.left'),
          },
          sideAriaLabels: {
            top: t('tableCell.borderSideTop'),
            right: t('tableCell.borderSideRight'),
            bottom: t('tableCell.borderSideBottom'),
            left: t('tableCell.borderSideLeft'),
          },
        },
      }),
    );
    appearanceForm.appendChild(
      createPaddingEditor({
        value: cell?.padding,
        onChange: padding => updateCell({ padding }),
        labels: {
          title: t('tableCell.padding'),
          top: t('pageSettings.top'),
          right: t('pageSettings.right'),
          bottom: t('pageSettings.bottom'),
          left: t('pageSettings.left'),
          ariaTop: t('tableCell.paddingTop'),
          ariaRight: t('tableCell.paddingRight'),
          ariaBottom: t('tableCell.paddingBottom'),
          ariaLeft: t('tableCell.paddingLeft'),
        },
      }),
    );

    const rowForm = h('div', { className: 'rd-ui-form' });
    rowForm.appendChild(
      createFormItem(
        ctx.getLocale() === 'en-US' ? 'Row Height' : '行高 (mm)',
        createNumberInput({
          ariaLabel: ctx.getLocale() === 'en-US' ? 'Row Height' : '行高',
          value: row?.height ?? 8,
          min: 1,
          step: 0.5,
          onChange: nextH => {
            if (nextH == null) return;
            const stNow = ctx.store.getState();
            stNow.selectTableRow({ tableId: table.id, bandId: sel.bandId, row: sel.startRow });
            stNow.updateSelectedTableRow({ height: Math.max(1, nextH) });
            stNow.selectTableCell(sel);
          },
        }),
      ),
    );
    rowForm.appendChild(
      createFormItem(
        ctx.getLocale() === 'en-US' ? 'Row Background' : '行背景色',
        createColorPicker({
          ariaLabel: ctx.getLocale() === 'en-US' ? 'Row Background' : '行背景色',
          value: row?.backgroundColor ?? '',
          onChange: bg => {
            const stNow = ctx.store.getState();
            stNow.selectTableRow({ tableId: table.id, bandId: sel.bandId, row: sel.startRow });
            stNow.updateSelectedTableRow({ backgroundColor: bg || undefined });
            stNow.selectTableCell(sel);
          },
        }),
      ),
    );
    rowForm.appendChild(
      createBorderEditor({
        value: row?.border,
        inherited: table.border,
        onChange: border => {
          const stNow = ctx.store.getState();
          stNow.selectTableRow({ tableId: table.id, bandId: sel.bandId, row: sel.startRow });
          stNow.updateSelectedTableRow({ border });
          stNow.selectTableCell(sel);
        },
        labels: {
          style: t('tableCell.borderStyle'),
          inherit: t('tableCell.borderInherited'),
          none: t('styleLibrary.borderNone'),
          solid: t('pageSettings.borderSolid'),
          dashed: t('pageSettings.borderDashed'),
          dotted: t('pageSettings.borderDotted'),
          double: t('pageSettings.borderDouble'),
          width: t('tableCell.borderWidth'),
          color: t('tableCell.borderColor'),
          sides: t('styleLibrary.applySides'),
          sideLabels: {
            top: t('pageSettings.top'),
            right: t('pageSettings.right'),
            bottom: t('pageSettings.bottom'),
            left: t('pageSettings.left'),
          },
        },
      }),
    );

    const sections: CollapseSection[] = [
      { key: 'cell', label: t('tableCell.properties'), content: cellForm },
      {
        key: 'font',
        label: t('tableCell.font'),
        content: createFontEditor({
          value: {
            family: 'Microsoft YaHei',
            size: 10,
            bold: false,
            italic: false,
            underline: false,
            strikethrough: false,
            color: '#000000',
            ...(resolvedCellStyle?.font ?? {}),
            ...(cell?.font ?? {}),
          },
          onChange: font => updateCell({ font }),
          reportFontOptions: getReportFontOptions(st.template.fonts, ctx.getLocale()),
          labels: {
            fontFamily: t('tableCell.fontFamily'),
            fontSize: t('tableCell.fontSize'),
            textColor: t('tableCell.textColor'),
            bold: t('tableCell.bold'),
            italic: t('tableCell.italic'),
            underline: t('tableCell.underline'),
            strike: t('tableCell.strikethrough'),
          },
        }),
      },
      { key: 'appearance', label: t('tableCell.appearance'), content: appearanceForm },
      { key: 'row', label: ctx.getLocale() === 'en-US' ? 'Row Properties' : '当前行属性', content: rowForm },
      {
        key: 'format',
        label: t('tableCell.format'),
        content: createTextFormatEditor({
          value: cell?.format ?? { type: 'none' },
          i18n: ctx.getI18n(),
          onChange: format => updateCell({ format }),
        }),
      },
    ];

    const wrap = h('div', { className: 'rd-property-grid-band', attrs: { 'data-testid': 'designer-table-cell-properties' } });
    wrap.appendChild(createCollapse(sections, openKeys));
    return wrap;
  };

  const renderPageProps = (): HTMLDivElement => {
    const t = ctx.t;
    const isEn = ctx.getLocale() === 'en-US';
    const st = ctx.store.getState();
    const page = st.template.pages.find(p => p.id === st.currentPageId) ?? st.template.pages[0];
    if (!page) return h('div', { className: 'rd-ui-empty', text: t('pageSettings.noPage') });

    const unit = st.reportUnit;
    const step = getUnitStep(unit);
    const paperType = detectPaperType(page.width, page.height);
    const watermark: PageWatermark = page.watermark ?? createDefaultPageWatermark();
    const pageBorder: PageBorder = page.pageBorder ?? createDefaultPageBorder();

    const updatePage = (updates: Partial<typeof page>) => ctx.store.getState().setPageSettings(page.id, updates);

    const pageForm = h('div', { className: 'rd-ui-form' });
    pageForm.appendChild(createFormItem(t('pageSettings.pageName'), createInput({ ariaLabel: t('pageSettings.pageName'), value: page.name ?? '', onChange: name => updatePage({ name }) })));
    pageForm.appendChild(createFormItem(t('pageSettings.backgroundColor'), createColorPicker({ ariaLabel: t('pageSettings.backgroundColor'), value: page.backgroundColor ?? '#ffffff', onChange: backgroundColor => updatePage({ backgroundColor }) })));
    pageForm.appendChild(
      createFormItem(
        t('pageSettings.paperType'),
        createSelect<PaperType>({
          ariaLabel: t('pageSettings.paperType'),
          value: paperType,
          options: [...PAPER_PRESETS.map(p => ({ value: p.value, label: p.label })), { value: 'Custom', label: t('pageSettings.custom') }],
          onChange: next => {
            if (!next || next === 'Custom') return;
            const size = getPaperPresetSize(next, page.orientation, page.width, page.height);
            updatePage({ width: size.width, height: size.height });
          },
        }),
      ),
    );
    pageForm.appendChild(
      createFormItem(
        t('pageSettings.reportUnit'),
        createSelect<ReportUnit>({
          ariaLabel: t('pageSettings.reportUnit'),
          value: unit,
          options: [
            { value: 'mm', label: t('pageSettings.millimeter') },
            { value: 'cm', label: t('pageSettings.centimeter') },
          ],
          onChange: next => { if (next) ctx.store.getState().setReportUnit(next); },
        }),
      ),
    );
    pageForm.appendChild(
      createFormItem(
        t('pageSettings.orientation'),
        createSegmented<PageOrientation>({
          ariaLabel: t('pageSettings.orientation'),
          value: page.orientation,
          options: [
            { value: 'portrait', label: t('pageSettings.portrait') },
            { value: 'landscape', label: t('pageSettings.landscape') },
          ],
          onChange: orientation => {
            const shortSide = Math.min(page.width, page.height);
            const longSide = Math.max(page.width, page.height);
            updatePage({ orientation, width: orientation === 'portrait' ? shortSide : longSide, height: orientation === 'portrait' ? longSide : shortSide });
          },
        }),
      ),
    );
    pageForm.appendChild(
      createFormItem(
        isEn ? `Size (${unit})` : `纸张尺寸 (${unit})`,
        h(
          'div',
          { className: 'rd-prop-pair-grid' },
          h(
            'div',
            { className: 'rd-prop-compact-cell' },
            h('span', { className: 'rd-prop-compact-tag', text: isEn ? 'W' : '宽' }),
            createNumberInput({ ariaLabel: t('pageSettings.width'), value: formatUnitValue(page.width, unit), step, onChange: v => updatePage({ width: parseUnitValue(v, unit, page.width) }) }),
          ),
          h(
            'div',
            { className: 'rd-prop-compact-cell' },
            h('span', { className: 'rd-prop-compact-tag', text: isEn ? 'H' : '高' }),
            createNumberInput({ ariaLabel: t('pageSettings.height'), value: formatUnitValue(page.height, unit), step, onChange: v => updatePage({ height: parseUnitValue(v, unit, page.height) }) }),
          ),
        ),
      ),
    );
    pageForm.appendChild(
      createFormItem(
        isEn ? 'Unlimited Height' : '无限长页 (小票模式)',
        createSwitch({
          ariaLabel: isEn ? 'Unlimited Height' : '无限长页',
          checked: Boolean(page.unlimitedHeight),
          onChange: unlimitedHeight => updatePage({ unlimitedHeight }),
        }),
      ),
    );
    pageForm.appendChild(
      createFormItem(
        isEn ? 'Two-Pass Render' : '双遍渲染 (Two-Pass)',
        createSwitch({
          ariaLabel: isEn ? 'Two-Pass Render' : '双遍渲染',
          checked: Boolean(st.template.twoPass),
          onChange: twoPass => ctx.store.getState().updateTemplate(tpl => ({ ...tpl, twoPass })),
        }),
      ),
    );

    const marginsForm = h('div', { className: 'rd-ui-form' });
    const marginsGrid = h('div', { className: 'rd-prop-quad-grid' });
    for (const side of ['top', 'right', 'bottom', 'left'] as Array<keyof Margins>) {
      const lbl = t(`pageSettings.${side}` as const);
      marginsGrid.appendChild(
        h(
          'div',
          { className: 'rd-prop-compact-cell' },
          h('span', { className: 'rd-prop-compact-tag', text: lbl }),
          createNumberInput({
            ariaLabel: lbl,
            value: formatUnitValue(page.margins[side], unit),
            min: 0,
            step,
            onChange: v => updatePage({ margins: { ...page.margins, [side]: parseUnitValue(v, unit, page.margins[side]) } }),
          }),
        ),
      );
    }
    marginsForm.appendChild(createFormItem(isEn ? `Margins (${unit})` : `页边距 (${unit})`, marginsGrid, { vertical: true }));

    const wmForm = h('div', { className: 'rd-ui-form' });
    wmForm.appendChild(createFormItem(t('pageSettings.watermarkEnabled'), createSwitch({ ariaLabel: t('pageSettings.watermarkEnabled'), checked: watermark.enabled, onChange: enabled => updatePage({ watermark: { ...watermark, enabled } }) })));
    wmForm.appendChild(createFormItem(
      t('pageSettings.watermarkText'),
      createExpressionFieldControl({
        ctx,
        ariaLabel: t('pageSettings.watermarkText'),
        title: t('pageSettings.watermarkText'),
        value: watermark.text,
        mode: 'template',
        expressionExtensions: options.expressionExtensions,
        onChange: text => updatePage({ watermark: { ...watermark, text } }),
      }),
    ));
    wmForm.appendChild(
      createFormItem(
        t('styleLibrary.fontFamily'),
        createSelect({
          ariaLabel: t('styleLibrary.fontFamily'),
          value: watermark.fontFamily || undefined,
          allowClear: true,
          options: getReportFontOptions(st.template.fonts, ctx.getLocale()).map(opt => ({ value: opt.value, label: opt.label, fontFamily: opt.fontFamily })),
          onChange: fontFamily => updatePage({ watermark: { ...watermark, fontFamily: fontFamily || undefined } }),
        }),
      ),
    );
    wmForm.appendChild(createFormItem(t('pageSettings.watermarkColor'), createColorPicker({ ariaLabel: t('pageSettings.watermarkColor'), value: watermark.color, onChange: color => updatePage({ watermark: { ...watermark, color } }) })));
    wmForm.appendChild(createFormItem(t('pageSettings.watermarkOpacity'), createNumberInput({ ariaLabel: t('pageSettings.watermarkOpacity'), value: watermark.opacity, min: 0, max: 1, step: 0.05, onChange: v => updatePage({ watermark: { ...watermark, opacity: v ?? watermark.opacity } }) })));
    wmForm.appendChild(createFormItem(t('pageSettings.watermarkAngle'), createNumberInput({ ariaLabel: t('pageSettings.watermarkAngle'), value: watermark.angle, min: -180, max: 180, step: 1, onChange: v => updatePage({ watermark: { ...watermark, angle: v ?? watermark.angle } }) })));
    wmForm.appendChild(createFormItem(t('pageSettings.watermarkShowBehind'), createSwitch({ ariaLabel: t('pageSettings.watermarkShowBehind'), checked: watermark.showBehind, onChange: showBehind => updatePage({ watermark: { ...watermark, showBehind } }) })));

    const borderForm = h('div', { className: 'rd-ui-form' });
    borderForm.appendChild(createFormItem(t('pageSettings.pageBorder'), createSwitch({ ariaLabel: t('pageSettings.pageBorderEnabled'), checked: pageBorder.enabled, onChange: enabled => updatePage({ pageBorder: { ...pageBorder, enabled } }) })));
    borderForm.appendChild(
      createFormItem(
        t('pageSettings.borderStyle'),
        createSelect<PageBorder['style']>({
          ariaLabel: t('pageSettings.borderStyle'),
          value: pageBorder.style,
          options: [
            { value: 'solid', label: t('pageSettings.borderSolid') },
            { value: 'dashed', label: t('pageSettings.borderDashed') },
            { value: 'dotted', label: t('pageSettings.borderDotted') },
            { value: 'double', label: t('pageSettings.borderDouble') },
          ],
          onChange: style => { if (style) updatePage({ pageBorder: { ...pageBorder, style } }); },
        }),
      ),
    );
    borderForm.appendChild(createFormItem(t('pageSettings.borderColor'), createColorPicker({ ariaLabel: t('pageSettings.borderColor'), value: pageBorder.color, onChange: color => updatePage({ pageBorder: { ...pageBorder, color } }) })));
    borderForm.appendChild(createFormItem(t('pageSettings.borderWidth'), createNumberInput({ ariaLabel: t('pageSettings.borderWidth'), value: formatUnitValue(pageBorder.width, unit), min: 0, step, onChange: v => updatePage({ pageBorder: { ...pageBorder, width: parseUnitValue(v, unit, pageBorder.width) } }) })));
    borderForm.appendChild(createFormItem(t('pageSettings.borderOffset'), createNumberInput({ ariaLabel: t('pageSettings.borderOffset'), value: formatUnitValue(pageBorder.offset ?? 0, unit), min: 0, step, onChange: v => updatePage({ pageBorder: { ...pageBorder, offset: parseUnitValue(v, unit, pageBorder.offset ?? 0) } }) })));
    const sidesRow = h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } });
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      sidesRow.appendChild(
        createCheckbox({
          checked: pageBorder.sides[side],
          label: t(`pageSettings.${side}` as const),
          onChange: checked => updatePage({ pageBorder: { ...pageBorder, sides: { ...pageBorder.sides, [side]: checked } } }),
        }),
      );
    }
    borderForm.appendChild(createFormItem(t('pageSettings.borderSides'), sidesRow));

    const eventsForm = h('div', { className: 'rd-ui-form' });
    eventsForm.appendChild(
      createButton({
        label: t('events.editPage'),
        icon: 'edit',
        block: true,
        onClick: () => openEventEditorDialog({
          ctx,
          targetType: 'page',
          events: page.events,
          dataContext: buildEventEditorDataContext(st.template, { targetType: 'page', pageId: page.id }),
          onSave: events => ctx.store.getState().replacePageEvents(page.id, events as any),
        }),
      }),
    );
    eventsForm.appendChild(
      createButton({
        label: t('events.editReport'),
        icon: 'edit',
        block: true,
        onClick: () => openEventEditorDialog({
          ctx,
          targetType: 'report',
          events: st.template.events,
          dataContext: buildEventEditorDataContext(st.template, { targetType: 'report' }),
          onSave: events => ctx.store.getState().replaceReportEvents(events as any),
        }),
      }),
    );

    const sections: CollapseSection[] = [
      { key: 'page', label: t('pageSettings.page'), content: pageForm },
      { key: 'margins', label: t('pageSettings.margins'), content: marginsForm },
      { key: 'watermark', label: t('pageSettings.watermark'), content: wmForm },
      { key: 'pageBorder', label: t('pageSettings.appearance'), content: borderForm },
      { key: 'events', label: t('bandProperties.events'), content: eventsForm },
    ];

    const wrap = h('div', { className: 'rd-property-grid-band', attrs: { 'data-testid': 'designer-page-properties' } });
    wrap.appendChild(createCollapse(sections, openKeys));
    return wrap;
  };

  let lastBodyRenderKey = '';

  const render = () => {
    const t = ctx.t;
    const st = ctx.store.getState();

    // Check pending event navigation target
    if (st.pendingEventEditorTarget) {
      const target = st.pendingEventEditorTarget;
      st.consumeEventEditorTarget(target.requestId);
      const page = st.template.pages.find(p => p.id === st.currentPageId) ?? st.template.pages[0];
      if (target.ownerType === 'report') {
        openEventEditorDialog({
          ctx,
          targetType: 'report',
          events: st.template.events,
          initialEventName: target.eventName,
          initialCursor: { line: target.line, column: target.column },
          dataContext: buildEventEditorDataContext(st.template, { targetType: 'report' }),
          onSave: events => ctx.store.getState().replaceReportEvents(events as any),
        });
      } else if (target.ownerType === 'page' && page) {
        openEventEditorDialog({
          ctx,
          targetType: 'page',
          events: page.events,
          initialEventName: target.eventName,
          initialCursor: { line: target.line, column: target.column },
          dataContext: buildEventEditorDataContext(st.template, { targetType: 'page', pageId: page.id }),
          onSave: events => ctx.store.getState().replacePageEvents(page.id, events as any),
        });
      } else if (target.ownerType === 'band' && page) {
        const band = page.bands.find(b => b.id === target.ownerId);
        if (band) {
          openEventEditorDialog({
            ctx,
            targetType: 'band',
            events: band.events,
            initialEventName: target.eventName,
            initialCursor: { line: target.line, column: target.column },
            dataContext: buildEventEditorDataContext(st.template, { targetType: 'band', pageId: page.id, bandId: band.id }),
            onSave: events => ctx.store.getState().replaceBandEvents(page.id, band.id, events as any),
          });
        }
      } else if (target.ownerType === 'component' && page) {
        for (const band of page.bands) {
          const comp = band.components.find(c => c.id === target.ownerId);
          if (comp) {
            openEventEditorDialog({
              ctx,
              targetType: 'component',
              events: comp.events,
              initialEventName: target.eventName,
              initialCursor: { line: target.line, column: target.column },
              dataContext: buildEventEditorDataContext(st.template, { targetType: 'component', pageId: page.id, bandId: band.id, componentId: comp.id }),
              onSave: events => ctx.store.getState().replaceComponentEvents(page.id, band.id, comp.id, events as any),
            });
            break;
          }
        }
      }
    }

    const showTableCell = Boolean(st.selectedTableCell);
    const showBand = Boolean(st.selectedBandId) && st.selectedComponentIds.length === 0 && !showTableCell;
    const showPage = st.selectedComponentIds.length === 0 && !st.selectedBandId && !showTableCell;

    titleEl.textContent = showTableCell
      ? t('selection.tableCell')
      : st.selectedComponentIds.length === 1
        ? t('selection.component')
        : st.selectedComponentIds.length > 1
          ? t('selection.components', { count: st.selectedComponentIds.length })
          : showBand
            ? t('selection.band')
            : t('pageSettings.title');

    renderInspectorBar();

    // If only search/level/mode changed and we already rendered body, just re-apply view!
    const structuralKey = `${st.currentPageId}|${st.selectedBandId ?? ''}|${st.selectedComponentIds.join(',')}|${JSON.stringify(st.selectedTableCell)}|${st.reportUnit}|${ctx.getLocale()}|${st.propertyGridMode}`;
    const isSearchOnly = document.activeElement === searchInput && structuralKey === lastBodyRenderKey;
    if (isSearchOnly) {
      applyPropertyGridFilterAndMode();
      return;
    }

    // Avoid nuking DOM while actively typing inside a text/number input in this panel
    if (bodyEl.contains(document.activeElement)) {
      const activeEl = document.activeElement as HTMLElement | null;
      const activeTag = activeEl?.tagName;
      if (activeTag === 'TEXTAREA') {
        return;
      }
      if (activeTag === 'INPUT') {
        const inputType = (activeEl as HTMLInputElement).type;
        if (inputType !== 'checkbox' && inputType !== 'radio' && inputType !== 'button' && inputType !== 'color') {
          return;
        }
      }
    }

    lastBodyRenderKey = structuralKey;
    const previousScrollTop = bodyEl.scrollTop;
    bodyEl.textContent = '';
    if (showTableCell) {
      bodyEl.appendChild(renderTableCellProps());
    } else if (showBand) {
      const wrap = h('div', { className: 'rd-property-grid-band' });
      wrap.appendChild(renderBandPropertyGrid(ctx, openKeys, options.expressionExtensions));
      bodyEl.appendChild(wrap);
    } else if (showPage) {
      bodyEl.appendChild(renderPageProps());
    } else {
      const wrap = h('div', { className: 'rd-property-grid-band' });
      wrap.appendChild(renderComponentPropertyEditor(ctx, openKeys, options.expressionExtensions));
      bodyEl.appendChild(wrap);
    }
    applyPropertyGridFilterAndMode();
    bodyEl.scrollTop = previousScrollTop;
  };

  disposables.add(ctx.store.subscribe(render));
  disposables.add(ctx.onLocaleChange(render));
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
