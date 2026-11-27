import { fireEvent, within } from '@testing-library/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReportTemplate } from '@report-designer/core';
import { createDesigner, type DesignerInstance, type DesignerOptions } from '../designer';

function createSampleTemplate(): ReportTemplate {
  return {
    id: 'tpl_pure_js',
    name: 'Pure JS Test Report',
    version: '2.0',
    pages: [
      {
        id: 'page_1',
        name: 'Page1',
        width: 210,
        height: 297,
        margins: { top: 10, right: 10, bottom: 10, left: 10 },
        orientation: 'portrait',
        bands: [
          {
            id: 'band_title',
            name: 'ReportTitleBand1',
            type: 'reportTitle',
            height: 24,
            components: [
              {
                id: 'comp_title',
                name: 'TitleText',
                type: 'text',
                x: 8,
                y: 4,
                width: 80,
                height: 12,
                text: 'Quarterly Summary',
                font: { family: 'Arial', size: 14, bold: true, italic: false, underline: false, strikethrough: false, color: '#111827' },
                textAlign: 'left',
                verticalAlign: 'middle',
                border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
                canGrow: false,
                canShrink: false,
              } as any,
            ],
          },
          {
            id: 'band_data',
            name: 'DataBand1',
            type: 'data',
            height: 20,
            dataSource: 'items',
            dataBand: { dataSourceId: 'items' },
            components: [
              {
                id: 'comp_name',
                name: 'ItemName',
                type: 'text',
                x: 8,
                y: 4,
                width: 60,
                height: 10,
                text: '{name}',
                font: { family: 'Arial', size: 11, bold: false, italic: false, underline: false, strikethrough: false, color: '#111827' },
                textAlign: 'left',
                verticalAlign: 'middle',
                border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
                canGrow: false,
                canShrink: false,
              } as any,
            ],
          },
        ],
      },
    ],
    dataSources: [],
    styles: [],
    conditionalFormats: [],
    parameters: [],
  };
}

describe('Pure JS Designer integration', () => {
  let host: HTMLDivElement | null = null;
  let instance: DesignerInstance | null = null;

  afterEach(() => {
    instance?.destroy();
    instance = null;
    host?.remove();
    host = null;
    document.querySelectorAll('.rd-ui-modal-mask, .rd-ui-menu, .rd-ui-toast-container, .rd-color-popover, .rd-select-popover').forEach(el => el.remove());
  });

  const mount = (options: DesignerOptions = {}) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    instance = createDesigner(host, options);
    return { host, instance, queries: within(host) };
  };

  it('auto-injects designer styles and cleans up DOM on destroy', () => {
    const { host: el, instance: designer } = mount({ template: createSampleTemplate() });

    expect(document.getElementById('rd-designer-styles')).toBeTruthy();
    expect(el.querySelector('[data-testid="designer-shell"]')).toBeTruthy();

    designer.destroy();
    expect(el.querySelector('[data-testid="designer-shell"]')).toBeNull();
  });

  it('infers data sources from runtime data and syncs template changes', () => {
    const onTemplateChange = vi.fn();
    const { instance: designer } = mount({
      template: createSampleTemplate(),
      data: {
        items: [
          { name: 'Widget A', price: 120 },
          { name: 'Widget B', price: 250 },
        ],
      },
      onTemplateChange,
    });

    const loaded = designer.getTemplate();
    expect(loaded.dataSources.some(ds => ds.id === 'root' && (ds.fields ?? []).some(f => f.name === 'items.name'))).toBe(true);
    expect(designer.store.getState().dataSources.items).toHaveLength(2);

    designer.store.getState().selectComponents(['comp_title']);
    designer.store.getState().updateComponent('page_1', 'band_title', 'comp_title', { x: 24 });
    expect(onTemplateChange).toHaveBeenCalled();

    const updatedTitle = designer
      .getTemplate()
      .pages[0].bands[0].components.find(c => c.id === 'comp_title') as any;
    expect(updatedTitle.x).toBe(24);

    designer.undo();
    const undoneTitle = designer
      .getTemplate()
      .pages[0].bands[0].components.find(c => c.id === 'comp_title') as any;
    expect(undoneTitle.x).toBe(8);

    designer.redo();
    const redoneTitle = designer
      .getTemplate()
      .pages[0].bands[0].components.find(c => c.id === 'comp_title') as any;
    expect(redoneTitle.x).toBe(24);
  });

  it('supports runtime locale switching via setLocale and update()', () => {
    const { instance: designer, queries } = mount({ locale: 'zh-CN' });
    expect(queries.getByText('无选择')).toBeTruthy();

    designer.setLocale('en-US');
    expect(queries.getByText('No selection')).toBeTruthy();

    designer.update({ locale: 'zh-CN' });
    expect(queries.getByText('无选择')).toBeTruthy();
  });

  it('invokes custom onSave callback from quick access save button and imperative save()', () => {
    const onSave = vi.fn();
    const { instance: designer, queries } = mount({
      template: createSampleTemplate(),
      locale: 'en-US',
      onSave,
    });

    const saveBtn = queries.getByRole('button', { name: 'Save' });
    fireEvent.click(saveBtn);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].id).toBe('tpl_pure_js');

    designer.save();
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it('adds components from the palette tab and reflects them in the property panel', () => {
    const { instance: designer, queries } = mount({
      template: createSampleTemplate(),
      locale: 'en-US',
    });

    // Switch left panel to Components palette tab
    const paletteTab = queries.getByRole('tab', { name: 'Components' });
    fireEvent.click(paletteTab);

    const textPaletteBtn = queries.getByTestId('palette-item-text');
    fireEvent.click(textPaletteBtn);

    const dataBand = designer.getTemplate().pages[0].bands.find(b => b.id === 'band_data')!;
    expect(dataBand.components.length).toBe(2);
    expect(designer.store.getState().selectedComponentIds).toHaveLength(1);
    expect(queries.getByTestId('component-property-editor')).toBeTruthy();
  });

  it('switches between design and preview mode rendering the pure-JS viewer', () => {
    const { instance: designer, host: el } = mount({
      template: createSampleTemplate(),
      data: {
        items: [{ name: 'Alpha' }, { name: 'Beta' }],
      },
      locale: 'en-US',
    });

    designer.setMode('preview');
    expect(el.textContent).toContain('Quarterly Summary');
    expect(el.textContent).toContain('Alpha');
    expect(el.textContent).toContain('Beta');

    designer.setMode('design');
    expect(el.querySelector('[data-testid="designer-band-band_title"]')).toBeTruthy();
  });

  it('opens the event editor dialog when navigateToEvent is called', () => {
    const { instance: designer } = mount({
      template: createSampleTemplate(),
      locale: 'en-US',
    });

    designer.navigateToEvent({
      ownerType: 'component',
      ownerId: 'comp_title',
      eventName: 'beforePrint',
      line: 1,
      column: 1,
    });

    expect(designer.store.getState().selectedComponentIds).toEqual(['comp_title']);
    expect(document.querySelector('.rd-event-editor')).toBeTruthy();
  });

  it('opens interactive color picker popover and updates component text & background colors', () => {
    const { instance: designer, queries } = mount({
      template: createSampleTemplate(),
      locale: 'zh-CN',
    });

    designer.store.getState().selectComponents(['comp_title']);

    const textColorTrigger = queries.getAllByRole('button', { name: '文本颜色' })[0];
    fireEvent.click(textColorTrigger);

    const popover = document.querySelector('.rd-color-popover');
    expect(popover).toBeTruthy();

    const hexInput = popover!.querySelector('.rd-color-popover-footer input') as HTMLInputElement;
    expect(hexInput).toBeTruthy();
    fireEvent.input(hexInput, { target: { value: '#1677ff' } });
    fireEvent.change(hexInput, { target: { value: '#1677ff' } });

    const updatedTitle = designer.getTemplate().pages[0].bands[0].components.find(c => c.id === 'comp_title') as any;
    expect(updatedTitle.font.color.toLowerCase()).toBe('#1677ff');

    // Open fill color picker and clear back to transparent
    const bgTrigger = queries.getAllByRole('button', { name: '背景色' })[0];
    fireEvent.click(bgTrigger);
    const bgPopover = document.querySelector('.rd-color-popover');
    expect(bgPopover).toBeTruthy();
    const swatch = bgPopover!.querySelector('.rd-color-swatch-cell') as HTMLButtonElement;
    fireEvent.click(swatch);
    const withBg = designer.getTemplate().pages[0].bands[0].components.find(c => c.id === 'comp_title') as any;
    expect(withBg.backgroundColor).toBeTruthy();

    fireEvent.click(queries.getAllByRole('button', { name: '背景色' })[0]);
    const clearBtn = document.querySelector('.rd-color-popover button[aria-label="Clear color"]') as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();
    fireEvent.click(clearBtn);
    const clearedBg = designer.getTemplate().pages[0].bands[0].components.find(c => c.id === 'comp_title') as any;
    expect(clearedBg.backgroundColor).toBeUndefined();
  });

  it('displays localized Chinese font labels in custom dropdown popover and selects fonts cleanly', () => {
    const { instance: designer, queries } = mount({
      template: createSampleTemplate(),
      locale: 'zh-CN',
    });

    designer.store.getState().selectComponents(['comp_title']);
    const fontSelects = queries.getAllByRole('combobox', { name: '字体系列' });
    expect(fontSelects.length).toBeGreaterThan(0);

    fireEvent.click(fontSelects[0]);
    const popover = document.querySelector('.rd-select-popover');
    expect(popover).toBeTruthy();

    const optionTexts = Array.from(popover!.querySelectorAll('.rd-select-option-label')).map(o => o.textContent);
    expect(optionTexts).toContain('微软雅黑');
    expect(optionTexts).toContain('宋体');
    expect(optionTexts).toContain('黑体');
    expect(optionTexts).toContain('思源黑体');

    const searchInput = popover!.querySelector('.rd-select-search-input') as HTMLInputElement;
    expect(searchInput).toBeTruthy();
    fireEvent.input(searchInput, { target: { value: '宋体' } });
    const simSunBtn = popover!.querySelector('.rd-select-option[data-value="SimSun"]') as HTMLButtonElement;
    expect(simSunBtn).toBeTruthy();
    fireEvent.click(simSunBtn);

    const updatedTitle = designer.getTemplate().pages[0].bands[0].components.find(c => c.id === 'comp_title') as any;
    expect(updatedTitle.font.family).toBe('SimSun');
  });

  it('edits table borders cleanly and supports Ribbon formatting on selected table cells', () => {
    const tpl = createSampleTemplate();
    tpl.pages[0].bands[1].components.push({
      id: 'comp_table',
      name: 'Table1',
      type: 'table',
      x: 5,
      y: 2,
      width: 100,
      height: 16,
      rowCount: 2,
      columnCount: 2,
      showBorder: true,
      border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } },
      rows: [
        {
          id: 'r0',
          height: 8,
          cells: [
            { id: 'c00', text: 'A1', border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } } },
            { id: 'c01', text: 'B1', border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } } },
          ],
        },
        {
          id: 'r1',
          height: 8,
          cells: [
            { id: 'c10', text: 'A2', border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } } },
            { id: 'c11', text: 'B2', border: { style: 'solid', width: 0.2, color: '#333333', sides: { top: true, right: true, bottom: true, left: true } } },
          ],
        },
      ],
    } as any);

    const { instance: designer } = mount({ template: tpl, locale: 'zh-CN' });
    const store = designer.store;

    // 1. Toggling table border off clears cell overrides so borders actually disappear
    store.getState().selectComponents(['comp_table']);
    store.getState().setBorderAll(false);
    let table = designer.getTemplate().pages[0].bands[1].components.find(c => c.id === 'comp_table') as any;
    expect(table.showBorder).toBe(false);
    expect(table.border.style).toBe('none');
    expect(table.rows[0].cells[0].border).toBeUndefined();

    // 2. Selecting a cell lets Ribbon font/color/border helpers edit that cell
    store.getState().selectTableCell({ tableId: 'comp_table', bandId: 'band_data', startRow: 1, startColumn: 1, endRow: 1, endColumn: 1 });
    store.getState().setFontFamily('SimSun');
    store.getState().setFontColor('#cf1322');
    store.getState().setBackgroundColor('#fff1f0');
    store.getState().setBorderAll(true);

    table = designer.getTemplate().pages[0].bands[1].components.find(c => c.id === 'comp_table') as any;
    const cell11 = table.rows[1].cells[1];
    expect(cell11.font.family).toBe('SimSun');
    expect(cell11.font.color).toBe('#cf1322');
    expect(cell11.backgroundColor).toBe('#fff1f0');
    expect(cell11.border.style).toBe('solid');
    expect(cell11.border.sides).toEqual({ top: true, right: true, bottom: true, left: true });
  });
});
