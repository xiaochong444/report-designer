import { getReportFontOptions, type BandType, type ComponentType, type Margins, type Page, type ReportComponent, type TextComponent } from '@report-designer/core';
import type { DesignerMessageKey } from '../../i18n';
import { isTextStylePropertyLocked } from '../../text-style-application';
import { BAND_COLORS, BAND_DESCRIPTION_KEYS, BAND_GLYPH_KEYS, BAND_LABEL_KEYS, SUPPORTED_INSERT_BAND_TYPES } from '../../band-metadata';
import { createDefaultComponent } from '../../component-factory';
import { COMPONENT_TYPES } from '../../component-palette-model';
import { saveTemplate, saveTemplateAsJson, type DesignerSaveHandler } from '../template-save';
import { openTemplate } from '../template-open';
import { openPageSetupDialog } from '../dialogs/pageSetupDialog';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';
import { createButton, createColorPicker, createSelect, openFloatingMenu, type ContextMenuEntry } from '../../ui/controls';
import { createIcon, type DesignerIconName } from '../../ui/icons';

const TAB_KEYS = ['home', 'insert', 'pageLayout', 'layout', 'preview'] as const;
type RibbonTab = typeof TAB_KEYS[number];

const TAB_LABEL_KEYS: Record<RibbonTab, DesignerMessageKey> = {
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
    case 'chart': return 'barChart';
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
    const state = ctx.store.getState();
    if (state.mode === 'preview' && activeTab !== 'preview') {
      activeTab = 'preview';
    } else if (state.mode === 'design' && activeTab === 'preview') {
      activeTab = 'home';
    }

    const selectedCount = state.selectedComponentIds.length;
    const hasSelection = selectedCount > 0;
    const hasMultiSelection = selectedCount >= 2;
    const hasDistributableSelection = selectedCount >= 3;
    const hasClipboard = state.clipboard.length > 0;
    const fontInfo = state.getSelectedFont();
    const textAlign = state.getSelectedTextAlign();

    const selectedIds = new Set(state.selectedComponentIds);
    const selectedTexts = selectedCount === 0
      ? []
      : state.template.pages
          .flatMap(p => p.bands)
          .flatMap(b => b.components)
          .filter((c): c is TextComponent => selectedIds.has(c.id) && c.type === 'text');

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

    // Tabs
    tabsBar.textContent = '';
    for (const tab of TAB_KEYS) {
      tabsBar.appendChild(
        h('button', {
          className: activeTab === tab ? 'rd-ribbon-tab rd-ribbon-tab-active' : 'rd-ribbon-tab',
          text: t(TAB_LABEL_KEYS[tab]),
          attrs: { type: 'button' },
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

    // Content
    contentBar.textContent = '';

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
          t('ribbon.components'),
          ...COMPONENT_TYPES.map(item => ribbonBtn(t(item.labelKey), componentIconName(item.type), () => addComponentType(item.type))),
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
          ribbonBtn(t('ribbon.allBorders'), 'borderOuter', () => ctx.store.getState().setBorderAll(true), { disabled: borderDisabled }),
        ),
      );
      return;
    }

    if (activeTab === 'preview') {
      contentBar.appendChild(
        ribbonGroup(
          t('ribbon.printPreview'),
          ribbonBtn(t('ribbon.printPreview'), 'printer', () => ctx.store.getState().setMode('preview'), {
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
        ribbonBtn(t('ribbon.openTemplate'), 'open', () => openTemplate(tpl => ctx.store.getState().loadTemplate(tpl), { hasUnsavedChanges: false, t })),
        ribbonBtn(t('ribbon.saveTemplate'), 'save', () => saveTemplate(ctx.store.getState().template, options.onSave)),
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
        ribbonBtn(t('ribbon.allBorders'), 'borderOuter', () => ctx.store.getState().setBorderAll(true), {
          disabled: borderDisabled,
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
      ),
    );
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
