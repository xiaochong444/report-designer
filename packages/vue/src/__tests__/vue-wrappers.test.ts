import { defineComponent, h, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReportTemplate } from '@report-designer/core';
import {
  Designer,
  ReportDesigner,
  ReportDesignerPlugin,
  ReportViewer,
  Viewer,
  useReportDesigner,
  useReportViewer,
} from '../index';

function createSampleTemplate(title = 'Vue Wrapper Report'): ReportTemplate {
  return {
    id: 'tpl_vue_test',
    name: title,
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
                text: title,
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
            height: 18,
            dataSource: 'items',
            dataBand: { dataSourceId: 'items' },
            components: [
              {
                id: 'comp_item',
                name: 'ItemText',
                type: 'text',
                x: 8,
                y: 3,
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

describe('@report-designer/vue', () => {
  afterEach(() => {
    document.querySelectorAll('.rd-ui-modal-mask, .rd-ui-menu, .rd-ui-toast-container').forEach(el => el.remove());
  });

  it('mounts ReportViewer (and Viewer alias), reacts to prop changes, exposes imperative API, and destroys cleanly', async () => {
    expect(Viewer).toBe(ReportViewer);
    const wrapper = mount(ReportViewer, {
      attachTo: document.body,
      props: {
        template: createSampleTemplate('Vue Initial Title'),
        data: { items: [{ name: 'Cherry' }] },
        locale: 'en-US',
      },
    });

    expect(wrapper.emitted('ready')).toHaveLength(1);
    expect(wrapper.text()).toContain('Vue Initial Title');
    expect(wrapper.text()).toContain('Cherry');

    await wrapper.setProps({
      template: createSampleTemplate('Vue Updated Title'),
      data: { items: [{ name: 'Mango' }] },
      locale: 'zh-CN',
      zoom: 120,
    });
    await nextTick();

    expect(wrapper.text()).toContain('Vue Updated Title');
    expect(wrapper.text()).toContain('Mango');
    expect((wrapper.vm as any).getState().zoom).toBe(120);
    expect((wrapper.vm as any).getState().locale).toBe('zh-CN');

    (wrapper.vm as any).setZoom(140);
    expect((wrapper.vm as any).getState().zoom).toBe(140);

    wrapper.unmount();
    expect(document.querySelector('[data-testid="viewer-root"]')).toBeNull();
  });

  it('mounts ReportDesigner (and Designer alias), supports v-model:template, emits save & close, and exposes methods', async () => {
    expect(Designer).toBe(ReportDesigner);
    const onSave = vi.fn();
    const wrapper = mount(ReportDesigner, {
      attachTo: document.body,
      props: {
        template: createSampleTemplate('Vue Editable Report'),
        data: { items: [{ name: 'Row A' }] },
        locale: 'zh-CN',
        onSave,
      },
    });

    expect(wrapper.find('[data-testid="designer-shell"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('无选择');

    await wrapper.find('[data-testid="designer-close-button"]').trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);

    (wrapper.vm as any).save();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].name).toBe('Vue Editable Report');

    const store = (wrapper.vm as any).getStore();
    store.getState().selectComponents(['comp_title']);
    store.getState().updateComponent('page_1', 'band_title', 'comp_title', { x: 30 });
    await nextTick();

    expect(wrapper.emitted('update:template')?.length).toBeGreaterThan(0);
    expect(wrapper.emitted('template-change')?.length).toBeGreaterThan(0);

    await wrapper.setProps({ locale: 'en-US', showClose: false });
    await nextTick();
    expect(wrapper.find('[data-testid="designer-close-button"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Component');

    wrapper.unmount();
    expect(document.querySelector('[data-testid="designer-shell"]')).toBeNull();
  });

  it('supports composables and global Vue plugin registration', () => {
    const ComposableHost = defineComponent({
      setup() {
        const viewerEl = ref<HTMLElement | null>(null);
        const designerEl = ref<HTMLElement | null>(null);
        useReportViewer(viewerEl, () => ({
          template: createSampleTemplate('Composable Viewer'),
          data: { items: [{ name: 'Peach' }] },
        }));
        useReportDesigner(designerEl, () => ({
          template: createSampleTemplate('Composable Designer'),
          locale: 'en-US',
        }));
        return () => h('div', [
          h('div', { ref: viewerEl, 'data-testid': 'vue-composable-viewer' }),
          h('div', { ref: designerEl, 'data-testid': 'vue-composable-designer' }),
        ]);
      },
    });

    const wrapper = mount(ComposableHost, {
      attachTo: document.body,
      global: {
        plugins: [[ReportDesignerPlugin, { prefix: 'Rd' }]],
      },
    });

    expect(wrapper.text()).toContain('Composable Viewer');
    expect(wrapper.text()).toContain('Peach');
    expect(wrapper.find('[data-testid="designer-shell"]').exists()).toBe(true);
    wrapper.unmount();
  });
});
