import type { RenderComponentBox, RenderCrossTab, RenderDocument, RenderStyle, RenderTable, RenderText } from '@report-designer/core';
import { createZipArchive } from '../zip-writer';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function mmToTwips(mm: number): number {
  return Math.max(1, Math.round(mm * 56.6929));
}

function hexColor(css: string | undefined): string | undefined {
  const raw = (css ?? '').trim();
  if (!raw || raw === 'transparent' || raw === 'none') return undefined;
  const hex = raw.startsWith('#') ? raw.slice(1) : raw;
  if (/^[0-9a-fA-F]{6}$/.test(hex)) return hex.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`.toUpperCase();
  }
  return undefined;
}

function renderRun(text: string, style?: RenderStyle): string {
  const fontName = escapeXml(style?.font?.family || 'Microsoft YaHei');
  const halfPts = Math.max(12, Math.round((style?.font?.size || 10) * 2));
  const color = hexColor(style?.font?.color) ?? '111827';
  const rPr = [
    `<w:rFonts w:ascii="${fontName}" w:eastAsia="${fontName}" w:hAnsi="${fontName}"/>`,
    `<w:sz w:val="${halfPts}"/>`,
    `<w:szCs w:val="${halfPts}"/>`,
    `<w:color w:val="${color}"/>`,
    style?.font?.bold ? '<w:b/>' : '',
    style?.font?.italic ? '<w:i/>' : '',
    style?.font?.underline ? '<w:u w:val="single"/>' : '',
    style?.font?.strikethrough ? '<w:strike/>' : '',
  ].join('');
  return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function renderParagraph(text: string, style?: RenderStyle): string {
  const jc = style?.textAlign === 'center' ? 'center' : style?.textAlign === 'right' ? 'right' : 'left';
  return `<w:p><w:pPr><w:jc w:val="${jc}"/><w:spacing w:before="20" w:after="40"/></w:pPr>${renderRun(text, style)}</w:p>`;
}

function renderTableXml(grid: RenderTable | RenderCrossTab): string {
  const colWidthsMm = grid.type === 'crosstab'
    ? grid.columnWidths
    : grid.columns.map(c => c.width ?? 25);
  const gridCols = colWidthsMm.map(w => `<w:gridCol w:w="${mmToTwips(w)}"/>`).join('');
  const borderColor = hexColor(grid.style?.border?.color) ?? 'CBD5E1';
  const tblBorders = grid.showBorder
    ? `<w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/>
      </w:tblBorders>`
    : '<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>';

  const rowsXml = grid.rows.map(row => {
    const cellsXml = row.map(cell => {
      const span = Math.max(1, cell.colSpan ?? 1);
      const cellWidthMm = colWidthsMm.slice(cell.column, cell.column + span).reduce((s, w) => s + w, 0) || 25;
      const shd = hexColor(cell.style?.backgroundColor);
      const tcPr = [
        `<w:tcW w:w="${mmToTwips(cellWidthMm)}" w:type="dxa"/>`,
        span > 1 ? `<w:gridSpan w:val="${span}"/>` : '',
        shd ? `<w:shd w:val="clear" w:color="auto" w:fill="${shd}"/>` : '',
        '<w:vAlign w:val="center"/>',
      ].join('');
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${renderParagraph(cell.content, cell.style)}</w:tc>`;
    }).join('');
    return `<w:tr>${cellsXml}</w:tr>`;
  }).join('');

  return `<w:tbl><w:tblPr><w:tblW w:w="${mmToTwips(grid.width)}" w:type="dxa"/>${tblBorders}</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml}</w:tbl><w:p/>`;
}

function collectBandTexts(components: RenderComponentBox[]): RenderText[] {
  const out: RenderText[] = [];
  for (const c of components) {
    if (c.type === 'text' && 'content' in c) out.push(c as RenderText);
    else if ((c.type === 'panel' || c.type === 'subreport') && 'children' in c) {
      out.push(...collectBandTexts(c.children));
    }
  }
  return out;
}

export function exportRenderDocumentToDocx(document: RenderDocument): Uint8Array {
  const firstPage = document.pages[0];
  const pageW = mmToTwips(firstPage?.width ?? 210);
  const pageH = mmToTwips(firstPage?.height ?? 297);
  const bodyParts: string[] = [];

  document.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) {
      bodyParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    }
    for (const band of page.items) {
      const grids = band.components.filter(
        (c): c is RenderTable | RenderCrossTab => c.type === 'table' || c.type === 'crosstab',
      );
      for (const grid of grids) {
        bodyParts.push(renderTableXml(grid));
      }

      const texts = collectBandTexts(band.components)
        .filter(t => t.content.trim().length > 0)
        .sort((a, b) => (Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x - b.x));
      if (texts.length === 0) continue;

      const lines: RenderText[][] = [];
      for (const item of texts) {
        const cur = lines[lines.length - 1];
        if (cur && Math.abs(cur[0].y - item.y) <= 2.5) cur.push(item);
        else lines.push([item]);
      }
      for (const line of lines) {
        line.sort((a, b) => a.x - b.x);
        if (line.length === 1) {
          bodyParts.push(renderParagraph(line[0].content, line[0].style));
        } else {
          const runs = line.map((item, idx) => (idx > 0 ? renderRun('   ', item.style) : '') + renderRun(item.content, item.style)).join('');
          bodyParts.push(`<w:p><w:pPr><w:spacing w:before="20" w:after="40"/></w:pPr>${runs}</w:p>`);
        }
      }
    }
  });

  if (bodyParts.length === 0) {
    bodyParts.push('<w:p/>');
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="${pageW}" w:h="${pageH}"/>
      <w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  return createZipArchive([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'word/document.xml', content: documentXml },
  ]);
}
