/* @vitest-environment jsdom */
import React from 'react';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { PDFPage } from 'pdf-lib';
import {
  measureTextBox,
  renderReport,
  type Band,
  type RenderBandBox,
  type RenderDocument,
  type RenderText,
  type ReportTemplate,
  type TextComponent,
} from '@report-designer/core';
import { RenderDocumentView } from '../renderers/dom/RenderDocumentView';
import { buildPrintHtml } from '../print/print-frame';
import { exportRenderDocumentToPDF } from '../export/pdf/export-render-document';

const MM_TO_PX = 96 / 25.4;
const MM_TO_PT = 72 / 25.4;
const TITLE = '2026年度全国服装订单汇总统计报表（含各省份分组小计与合计）';
const TITLE_FONT = { family: 'Microsoft YaHei', size: 12, bold: true, italic: false, underline: false, strikethrough: false, color: '#000000' };
const TITLE_PADDING = { top: 1.5, right: 2, bottom: 1.5, left: 2 };

function makeTitleComponent(): TextComponent {
  return {
    id: 'title',
    type: 'text',
    x: 0,
    y: 0,
    width: 170,
    height: 8,
    text: TITLE,
    font: TITLE_FONT,
    textAlign: 'center',
    verticalAlign: 'middle',
    padding: TITLE_PADDING,
    canGrow: true,
    canShrink: true,
  };
}

function makeTemplate(): ReportTemplate {
  const rule = { id: 'rule', type: 'line', x: 0, y: 10, width: 170, height: 0.5, lineWidth: 0.3, lineColor: '#000000', lineStyle: 'solid' } as const;
  const behavior: Band['behavior'] = {
    enabled: true,
    printOn: 'allPages',
    printIfEmpty: true,
    printOnAllPages: false,
    keepTogether: false,
    canBreak: false,
    printAtBottom: false,
    autoGrow: true,
    autoShrink: true,
  };

  return {
    id: 'template',
    name: 'Template',
    version: '2.0',
    dataSources: [],
    styles: [],
    conditionalFormats: [],
    parameters: [],
    pages: [{
      id: 'page-1',
      name: 'Page 1',
      width: 210,
      height: 297,
      margins: { top: 20, right: 20, bottom: 20, left: 20 },
      orientation: 'portrait',
      bands: [{ id: 'title-band', name: '报表标题', type: 'reportTitle', height: 12, behavior, components: [makeTitleComponent(), rule] }],
    }],
  };
}

function makeRenderDocument(): RenderDocument {
  return renderReport(makeTemplate(), {});
}

function titleBox(document: RenderDocument): { band: RenderBandBox; title: RenderText; measured: ReturnType<typeof measureTextBox> } {
  const band = document.pages[0].items[0];
  const title = band?.components.find((component) => component.id === 'title') as RenderText | undefined;
  if (!band || !title) throw new Error('expected a title text component');
  return { band, title, measured: measureTextBox(makeTitleComponent(), TITLE) };
}

function componentStyle(html: string, id: string): string {
  const start = html.indexOf(`data-report-component="${id}"`);
  if (start < 0) throw new Error(`missing component ${id} in print html`);
  const styleStart = html.indexOf('style="', start) + 'style="'.length;
  return html.slice(styleStart, html.indexOf('"', styleStart));
}

function cssMm(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

describe('Phase 49 text auto size rendering', () => {
  it('pins the preview line height to the measured one and keeps the grown title inside its band', () => {
    const document = makeRenderDocument();
    const { band, title, measured } = titleBox(document);

    const { container } = render(<RenderDocumentView document={document} zoom={100} />);
    const titleElement = container.querySelector<HTMLElement>('[data-report-component="title"]');
    const ruleElement = container.querySelector<HTMLElement>('[data-report-component="rule"]');
    const bandElement = container.querySelector<HTMLElement>('[data-testid="render-document-band"]');

    expect(title.style).toMatchObject({ lineHeightMm: measured.lineHeightMm, ascentMm: measured.ascentMm });
    expect(parseFloat(titleElement!.style.lineHeight)).toBeCloseTo(measured.lineHeightMm * MM_TO_PX, 3);
    expect(parseFloat(titleElement!.style.height)).toBeCloseTo(measured.height * MM_TO_PX, 3);
    // 标题增大后，下方分隔线跟着下移，不会被压住
    expect(parseFloat(ruleElement!.style.top)).toBeCloseTo((10 + measured.height - 8) * MM_TO_PX, 3);
    expect(parseFloat(bandElement!.style.height)).toBeCloseTo(band.height * MM_TO_PX, 3);
    expect(band.overflow).toBe(false);
    expect(title.y - band.y + title.height).toBeLessThanOrEqual(band.height + 0.001);
    expect(ruleElement!.style.top).not.toBe(`${10 * MM_TO_PX}px`);
  });

  it('pins the print line height in millimeters', () => {
    const document = makeRenderDocument();
    const { title, measured } = titleBox(document);

    const style = componentStyle(buildPrintHtml(document), 'title');

    expect(style).toContain(`line-height:${cssMm(measured.lineHeightMm)}mm`);
    expect(style).toContain(`height:${title.height}mm`);
    expect(style).toContain('align-items:center');
  });

  it('draws the PDF baseline from the measured line box metrics', async () => {
    const lineHeightMm = 6;
    const ascentMm = 5;
    const document: RenderDocument = {
      pages: [{
        id: 'page-1',
        pageNumber: 1,
        totalPages: 1,
        width: 100,
        height: 80,
        items: [{
          id: 'band-1',
          bandId: 'band-1',
          bandType: 'reportTitle',
          x: 10,
          y: 10,
          width: 80,
          height: 12,
          components: [{
            id: 'title',
            type: 'text',
            x: 10,
            y: 10,
            width: 60,
            height: 12,
            content: 'Centered',
            style: {
              font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
              padding: { top: 1, right: 2, bottom: 1, left: 2 },
              textAlign: 'center',
              verticalAlign: 'middle',
              lineHeightMm,
              ascentMm,
            },
          }],
        }],
      }],
    };
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    try {
      await exportRenderDocumentToPDF(document);

      const call = drawText.mock.calls.find(([value]) => value === 'Centered');
      const boxBottomPt = (80 - 10 - 12) * MM_TO_PT;
      const contentBottom = boxBottomPt + 1 * MM_TO_PT;
      const contentTop = boxBottomPt + 11 * MM_TO_PT;
      const blockHeight = lineHeightMm * MM_TO_PT;
      // verticalAlign: middle → 行盒块在内容区居中，基线在行盒顶部下方 ascent 处
      const expectedBaseline = contentBottom + (contentTop - contentBottom - blockHeight) / 2 + blockHeight - ascentMm * MM_TO_PT;

      expect(call?.[1]?.y).toBeCloseTo(expectedBaseline, 3);
    } finally {
      drawText.mockRestore();
    }
  });

  it('keeps every PDF text line inside the padded content area of the grown box', async () => {
    const document = makeRenderDocument();
    const { title, measured } = titleBox(document);
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');

    try {
      await exportRenderDocumentToPDF(document);

      const lineHeightPt = measured.lineHeightMm * MM_TO_PT;
      const ascentPt = measured.ascentMm * MM_TO_PT;
      const boxBottomPt = (297 - title.y - title.height) * MM_TO_PT;
      const contentBottom = boxBottomPt + TITLE_PADDING.bottom * MM_TO_PT;
      const contentTop = boxBottomPt + title.height * MM_TO_PT - TITLE_PADDING.top * MM_TO_PT;
      const baselines = drawText.mock.calls
        .map(([, options]) => options?.y as number)
        .sort((a, b) => b - a);

      expect(baselines).toHaveLength(measured.lineCount);
      for (let index = 1; index < baselines.length; index += 1) {
        expect(baselines[index - 1] - baselines[index]).toBeCloseTo(lineHeightPt, 3);
      }
      // 首行行盒顶部不越过内容区上沿：verticalAlign middle 下整体上移的老问题
      expect(baselines[0] + ascentPt).toBeLessThanOrEqual(contentTop + 0.01);
      // 末行行盒底部不越过内容区下沿
      expect(baselines[baselines.length - 1] + ascentPt - lineHeightPt).toBeGreaterThanOrEqual(contentBottom - 0.01);
    } finally {
      drawText.mockRestore();
    }
  });
});
