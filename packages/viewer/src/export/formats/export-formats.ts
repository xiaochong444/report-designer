import {
  DEFAULT_REPORT_FONT_FAMILY,
  type RenderChart,
  type RenderComponentBox,
  type RenderCrossTab,
  type RenderDocument,
  type RenderGauge,
  type RenderImage,
  type RenderLine,
  type RenderShape,
  type RenderSparkline,
  type RenderTable,
  type RenderText,
} from '@report-designer/core';
import { buildPrintHtml } from '../../print/print-frame';
import { resolveChartSnapshots } from '../../renderers/chart-registry';
import { buildGaugeSvgMarkup, buildSparklineSvgMarkup } from '../../renderers/visual-widgets';

function escapeCsvCell(value: string): string {
  const s = value.replace(/\r?\n/g, ' ');
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportRenderDocumentToHtml(document: RenderDocument): string {
  return buildPrintHtml(document);
}

/** Async HTML export that resolves live chart snapshots into embedded PNGs before serializing. */
export async function exportRenderDocumentToHtmlAsync(document: RenderDocument): Promise<string> {
  const resolved = await resolveChartSnapshots(document);
  return buildPrintHtml(resolved);
}

export function exportRenderDocumentToCsv(document: RenderDocument): string {
  const lines: string[] = [];

  for (const page of document.pages) {
    for (const band of page.items) {
      const grids = band.components.filter(
        (c): c is RenderTable | RenderCrossTab => c.type === 'table' || c.type === 'crosstab',
      );
      if (grids.length > 0) {
        for (const grid of grids) {
          for (const row of grid.rows) {
            lines.push(row.map(cell => escapeCsvCell(cell.content)).join(','));
          }
        }
        continue;
      }

      const texts = band.components
        .filter((c): c is RenderText => c.type === 'text' && 'content' in c && c.content.trim().length > 0)
        .sort((a, b) => (Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x - b.x));
      if (texts.length === 0) continue;

      const grouped: RenderText[][] = [];
      for (const item of texts) {
        const cur = grouped[grouped.length - 1];
        if (cur && Math.abs(cur[0].y - item.y) <= 2.5) cur.push(item);
        else grouped.push([item]);
      }
      for (const row of grouped) {
        row.sort((a, b) => a.x - b.x);
        lines.push(row.map(cell => escapeCsvCell(cell.content)).join(','));
      }
    }
  }

  // UTF-8 BOM so Excel opens Chinese CSV with zero mojibake
  return `\uFEFF${lines.join('\r\n')}`;
}

export function exportRenderDocumentToSvg(document: RenderDocument, pageIndex = 0): string {
  const page = document.pages[Math.max(0, Math.min(pageIndex, document.pages.length - 1))];
  if (!page) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"></svg>';
  }

  const elements: string[] = [];
  elements.push(`<rect x="0" y="0" width="${page.width}" height="${page.height}" fill="${escapeXml(page.backgroundColor || '#ffffff')}"/>`);

  const drawComp = (comp: RenderComponentBox) => {
    if (comp.type === 'text' && 'content' in comp) {
      const t = comp as RenderText;
      const fontSizeMm = ((t.style?.font?.size ?? 10) * 25.4) / 72;
      const bg = t.style?.backgroundColor;
      if (bg && bg !== 'transparent') {
        elements.push(`<rect x="${t.x}" y="${t.y}" width="${t.width}" height="${t.height}" fill="${escapeXml(bg)}"/>`);
      }
      if (t.style?.border && t.style.border.style !== 'none' && t.style.border.width > 0) {
        elements.push(`<rect x="${t.x}" y="${t.y}" width="${t.width}" height="${t.height}" fill="none" stroke="${escapeXml(t.style.border.color || '#000000')}" stroke-width="${t.style.border.width}"/>`);
      }
      const align = t.style?.textAlign ?? 'left';
      const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
      const tx = align === 'center' ? t.x + t.width / 2 : align === 'right' ? t.x + t.width - 1 : t.x + 1;
      const ty = t.y + t.height / 2 + fontSizeMm * 0.35;
      elements.push(
        `<text x="${tx}" y="${ty}" font-family="${escapeXml(t.style?.font?.family || DEFAULT_REPORT_FONT_FAMILY)}" font-size="${fontSizeMm.toFixed(2)}" font-weight="${t.style?.font?.bold ? '700' : '400'}" fill="${escapeXml(t.style?.font?.color || '#111827')}" text-anchor="${anchor}">${escapeXml(t.content)}</text>`,
      );
      return;
    }

    if (comp.type === 'line') {
      const l = comp as RenderLine;
      elements.push(`<line x1="${l.x}" y1="${l.y + l.height / 2}" x2="${l.x + l.width}" y2="${l.y + l.height / 2}" stroke="${escapeXml(l.lineColor || '#000000')}" stroke-width="${l.lineWidth ?? 0.2}"/>`);
      return;
    }

    if (comp.type === 'shape') {
      const s = comp as RenderShape;
      elements.push(`<rect x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" fill="${escapeXml(s.fillColor || 'none')}" stroke="${escapeXml(s.borderColor || '#000000')}" stroke-width="${s.borderWidth ?? 0.2}"/>`);
      return;
    }

    if (comp.type === 'table' || comp.type === 'crosstab') {
      const grid = comp as RenderTable | RenderCrossTab;
      const colWidths = grid.type === 'crosstab' ? grid.columnWidths : grid.columns.map(c => c.width ?? 20);
      let rowY = grid.y;
      for (const row of grid.rows) {
        const rowH = row.reduce((m, c) => Math.max(m, c.height ?? 7.5), 7.5);
        for (const cell of row) {
          const cx = grid.x + colWidths.slice(0, cell.column).reduce((s, w) => s + w, 0);
          const cw = colWidths.slice(cell.column, cell.column + Math.max(1, cell.colSpan)).reduce((s, w) => s + w, 0);
          const bg = cell.style?.backgroundColor;
          if (bg && bg !== 'transparent') {
            elements.push(`<rect x="${cx}" y="${rowY}" width="${cw}" height="${rowH}" fill="${escapeXml(bg)}"/>`);
          }
          if (grid.showBorder || (cell.style?.border && cell.style.border.style !== 'none')) {
            elements.push(`<rect x="${cx}" y="${rowY}" width="${cw}" height="${rowH}" fill="none" stroke="${escapeXml(cell.style?.border?.color || '#94a3b8')}" stroke-width="${cell.style?.border?.width || 0.2}"/>`);
          }
          const fontSizeMm = ((cell.style?.font?.size ?? 9) * 25.4) / 72;
          const align = cell.style?.textAlign ?? 'left';
          const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
          const tx = align === 'center' ? cx + cw / 2 : align === 'right' ? cx + cw - 1.2 : cx + 1.2;
          elements.push(`<text x="${tx}" y="${rowY + rowH / 2 + fontSizeMm * 0.35}" font-family="${escapeXml(cell.style?.font?.family || DEFAULT_REPORT_FONT_FAMILY)}" font-size="${fontSizeMm.toFixed(2)}" font-weight="${cell.style?.font?.bold ? '700' : '400'}" fill="${escapeXml(cell.style?.font?.color || '#111827')}" text-anchor="${anchor}">${escapeXml(cell.content)}</text>`);
        }
        rowY += rowH;
      }
      return;
    }

    if (comp.type === 'image') {
      const img = comp as RenderImage;
      if (img.src) {
        elements.push(`<image x="${img.x}" y="${img.y}" width="${img.width}" height="${img.height}" href="${escapeXml(img.src)}" preserveAspectRatio="xMidYMid meet"/>`);
      }
      return;
    }

    if (comp.type === 'chart') {
      const ch = comp as RenderChart;
      if (ch.imageDataUrl) {
        elements.push(`<image x="${ch.x}" y="${ch.y}" width="${ch.width}" height="${ch.height}" href="${escapeXml(ch.imageDataUrl)}" preserveAspectRatio="xMidYMid meet"/>`);
      }
      return;
    }

    if (comp.type === 'sparkline') {
      elements.push(`<g transform="translate(${comp.x},${comp.y})">${buildSparklineSvgMarkup(comp as RenderSparkline, comp.width, comp.height)}</g>`);
      return;
    }

    if (comp.type === 'gauge') {
      elements.push(`<g transform="translate(${comp.x},${comp.y})">${buildGaugeSvgMarkup(comp as RenderGauge, comp.width, comp.height)}</g>`);
    }
  };

  for (const band of page.items) {
    for (const comp of band.components) {
      drawComp(comp);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${page.width}mm" height="${page.height}mm" viewBox="0 0 ${page.width} ${page.height}">${elements.join('')}</svg>`;
}

/** Async SVG export that resolves live chart snapshots into embedded `<image>` nodes. */
export async function exportRenderDocumentToSvgAsync(document: RenderDocument, pageIndex = 0): Promise<string> {
  const resolved = await resolveChartSnapshots(document);
  return exportRenderDocumentToSvg(resolved, pageIndex);
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
