/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { DEFAULT_REPORT_FONT_FAMILY, type RenderDocument } from '@report-designer/core';
import { renderDocumentToDom } from '../renderers/dom/renderDocumentView';
import { buildPrintHtml } from '../print/print-frame';
import { exportToPDF } from '../export';

function createParityDoc(): RenderDocument {
  return {
    pages: [
      {
        pageNumber: 1,
        width: 210,
        height: 297,
        items: [
          {
            bandId: 'b1',
            bandType: 'data',
            x: 10,
            y: 10,
            width: 190,
            height: 60,
            components: [
              {
                id: 'line1',
                type: 'line',
                x: 10,
                y: 15,
                width: 80,
                height: 2,
                lineColor: '#111111',
                lineWidth: 0.3,
                lineStyle: 'solid',
              },
              {
                id: 'shape1',
                type: 'shape',
                x: 10,
                y: 22,
                width: 40,
                height: 15,
                shapeType: 'rectangle',
                fillColor: '#f0f5ff',
                borderColor: '#1677ff',
                borderWidth: 0.4,
              },
              {
                id: 'text1',
                type: 'text',
                x: 60,
                y: 22,
                width: 60,
                height: 12,
                content: 'Underline Strike',
                style: {
                  font: {
                    family: 'Arial',
                    size: 10,
                    bold: false,
                    italic: false,
                    underline: true,
                    strikethrough: true,
                    color: '#222222',
                  },
                  border: {
                    style: 'double',
                    width: 0.4,
                    color: '#333333',
                    sides: { top: true, right: true, bottom: true, left: true },
                  },
                },
              },
            ],
          },
        ],
      },
    ],
  };
}

describe('Preview, Print, and PDF parity', () => {
  it('uses millimeter stroke-width for SVG line and shape in DOM preview and sets unified page font & overflow', () => {
    const doc = createParityDoc();
    const rendered = renderDocumentToDom(doc, { zoom: 100 });
    const pageEl = rendered.element.querySelector('[data-testid="render-document-page"]') as HTMLElement;
    expect(pageEl).toBeTruthy();
    expect(pageEl.style.overflow).toBe('hidden');
    expect(pageEl.style.fontFamily).toContain('Microsoft YaHei');

    const lineSvg = rendered.element.querySelector('[data-report-component="line1"] line');
    expect(lineSvg?.getAttribute('stroke-width')).toBe('0.3');

    const shapeRect = rendered.element.querySelector('[data-report-component="shape1"] rect');
    expect(shapeRect?.getAttribute('stroke-width')).toBe('0.4');

    rendered.destroy();
  });

  it('builds print HTML with unified Chinese font stack, box-sizing, and no trailing blank page break', () => {
    const html = buildPrintHtml(createParityDoc());
    expect(html).toContain(DEFAULT_REPORT_FONT_FAMILY);
    expect(html).toContain('box-sizing: border-box');
    expect(html).toContain('.rd-print-page:last-child { page-break-after: auto; break-after: auto; }');
  });

  it('exports double borders and ASCII underline/strikethrough to PDF without error', async () => {
    const bytes = await exportToPDF(createParityDoc());
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBeGreaterThan(500);
  });
});
