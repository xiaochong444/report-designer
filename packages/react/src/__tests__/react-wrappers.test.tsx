import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReportTemplate } from '@report-designer/core';
import {
  Designer,
  ReportDesigner,
  ReportViewer,
  Viewer,
  useReportDesigner,
  useReportViewer,
  type ReportDesignerRef,
  type ReportViewerRef,
} from '../index';

function createSampleTemplate(title = 'React Wrapper Report'): ReportTemplate {
  return {
    id: 'tpl_react_test',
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

describe('@report-designer/react', () => {
  afterEach(() => {
    document.querySelectorAll('.rd-ui-modal-mask, .rd-ui-menu, .rd-ui-toast-container').forEach(el => el.remove());
  });

  it('mounts ReportViewer (and Viewer alias), updates props reactively, exposes ref methods, and destroys cleanly', () => {
    expect(Viewer).toBe(ReportViewer);
    const ref = createRef<ReportViewerRef>();
    const onReady = vi.fn();

    const { rerender, unmount } = render(
      <ReportViewer
        ref={ref}
        template={createSampleTemplate('Initial Title')}
        data={{ items: [{ name: 'Apple' }] }}
        locale="en-US"
        onReady={onReady}
      />,
    );

    expect(onReady).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Initial Title')).toBeTruthy();
    expect(screen.getByText('Apple')).toBeTruthy();
    expect(ref.current?.getState()?.totalPages).toBe(1);

    rerender(
      <ReportViewer
        ref={ref}
        template={createSampleTemplate('Updated Title')}
        data={{ items: [{ name: 'Banana' }] }}
        locale="zh-CN"
        zoom={125}
      />,
    );

    expect(screen.getByText('Updated Title')).toBeTruthy();
    expect(screen.getByText('Banana')).toBeTruthy();
    expect(ref.current?.getState()?.zoom).toBe(125);
    expect(ref.current?.getState()?.locale).toBe('zh-CN');

    act(() => {
      ref.current?.setZoom(150);
    });
    expect(ref.current?.getState()?.zoom).toBe(150);

    unmount();
    expect(document.querySelector('[data-testid="viewer-root"]')).toBeNull();
  });

  it('mounts ReportDesigner (and Designer alias), syncs locale/callbacks/template changes, and exposes ref methods', () => {
    expect(Designer).toBe(ReportDesigner);
    const ref = createRef<ReportDesignerRef>();
    const onTemplateChange = vi.fn();
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { rerender, unmount } = render(
      <ReportDesigner
        ref={ref}
        template={createSampleTemplate('Editable Report')}
        data={{ items: [{ name: 'Row 1' }] }}
        locale="zh-CN"
        onTemplateChange={onTemplateChange}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    expect(screen.getByTestId('designer-shell')).toBeTruthy();
    expect(screen.getByText('无选择')).toBeTruthy();

    fireEvent.click(screen.getByTestId('designer-close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => {
      ref.current?.save();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].name).toBe('Editable Report');

    act(() => {
      ref.current?.store?.getState().selectComponents(['comp_title']);
      ref.current?.store?.getState().updateComponent('page_1', 'band_title', 'comp_title', { x: 25 });
    });
    expect(onTemplateChange).toHaveBeenCalled();

    rerender(
      <ReportDesigner
        ref={ref}
        template={ref.current?.getTemplate() ?? createSampleTemplate()}
        data={{ items: [{ name: 'Row 1' }] }}
        locale="en-US"
        showClose={false}
        onTemplateChange={onTemplateChange}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    expect(screen.queryByTestId('designer-close-button')).toBeNull();
    expect(screen.getByText('Component')).toBeTruthy();

    unmount();
    expect(document.querySelector('[data-testid="designer-shell"]')).toBeNull();
  });

  it('supports useReportViewer and useReportDesigner hooks', () => {
    function HookDemo() {
      const viewer = useReportViewer({
        template: createSampleTemplate('Hook Viewer'),
        data: { items: [{ name: 'Hook Row' }] },
      });
      const designer = useReportDesigner({
        template: createSampleTemplate('Hook Designer'),
        locale: 'en-US',
      });
      return (
        <div>
          <div ref={viewer.containerRef} data-testid="hook-viewer-host" />
          <div ref={designer.containerRef} data-testid="hook-designer-host" />
        </div>
      );
    }

    render(<HookDemo />);
    expect(screen.getByText('Hook Viewer')).toBeTruthy();
    expect(screen.getByText('Hook Row')).toBeTruthy();
    expect(screen.getByTestId('designer-shell')).toBeTruthy();
  });
});
