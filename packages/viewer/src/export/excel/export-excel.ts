import type { BorderConfig, RenderComponentBox, RenderCrossTab, RenderDocument, RenderStyle, RenderTable, RenderText } from '@report-designer/core';
import { createZipArchive } from '../zip-writer';

export interface ExcelExportOptions {
  sheetName?: string;
  /** Freeze top N rows in the exported sheet (optional) */
  freezeRows?: number;
}

type CellNumFmtKind = 'general' | 'int' | 'decimal' | 'currencyCny' | 'currencyUsd' | 'percent';

interface ExcelCellSpec {
  col: number; // 0-based
  value: string;
  isNumber: boolean;
  numericValue?: number;
  styleIndex: number;
  rowSpan?: number;
  colSpan?: number;
}

interface ExcelRowSpec {
  heightPt: number;
  cells: ExcelCellSpec[];
}

interface BorderSideDef {
  style: 'thin' | 'dashed' | 'dotted' | 'double';
  colorArgb: string;
}

interface BorderDef {
  top?: BorderSideDef;
  right?: BorderSideDef;
  bottom?: BorderSideDef;
  left?: BorderSideDef;
}

interface StyleDef {
  fontName: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  colorArgb: string;
  fillArgb?: string;
  alignH: 'left' | 'center' | 'right';
  alignV: 'top' | 'center' | 'bottom';
  border: BorderDef;
  numFmt: CellNumFmtKind;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(col: number): string {
  let n = col + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function toArgb(css: string | undefined, fallback?: string): string | undefined {
  const raw = (css ?? '').trim();
  if (!raw || raw === 'transparent' || raw === 'none') return fallback;
  const hex = raw.startsWith('#') ? raw.slice(1) : raw;
  if (/^[0-9a-fA-F]{6}$/.test(hex)) return `FF${hex.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return `FF${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`.toUpperCase();
  }
  return fallback;
}

function parseExcelNumeric(text: string): { value: number; fmt: CellNumFmtKind } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  // Preserve leading-zero codes / IDs like "00123" as text
  if (/^0\d+$/.test(trimmed)) return null;

  // Percentage: e.g. "85.5%" or "-12%"
  const pctMatch = /^(-?\d+(?:,\d{3})*(?:\.\d+)?)\s*%$/.exec(trimmed);
  if (pctMatch) {
    const num = Number(pctMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num)) return { value: num / 100, fmt: 'percent' };
  }

  // Currency CNY: ¥ or ￥
  const cnyMatch = /^[¥￥]\s*(-?\d+(?:,\d{3})*(?:\.\d+)?)$/.exec(trimmed);
  if (cnyMatch) {
    const num = Number(cnyMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num)) return { value: num, fmt: 'currencyCny' };
  }

  // Currency USD: $
  const usdMatch = /^\$\s*(-?\d+(?:,\d{3})*(?:\.\d+)?)$/.exec(trimmed);
  if (usdMatch) {
    const num = Number(usdMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num)) return { value: num, fmt: 'currencyUsd' };
  }

  // Plain or comma-grouped number
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(trimmed) || /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed.replace(/,/g, ''));
    if (Number.isFinite(num)) {
      const hasDecimals = trimmed.includes('.');
      return { value: num, fmt: hasDecimals ? 'decimal' : trimmed.includes(',') ? 'int' : 'general' };
    }
  }

  return null;
}

function measureExcelCharWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    // Full-width CJK characters take ~2.1 Excel character units
    width += ch.charCodeAt(0) > 255 ? 2.1 : 1.05;
  }
  return width;
}

function mapBorderStyle(style: BorderConfig['style']): 'thin' | 'dashed' | 'dotted' | 'double' {
  if (style === 'dashed' || style === 'dotted' || style === 'double') return style;
  return 'thin';
}

function extractBorderDef(border?: BorderConfig, forceAllBorder = false): BorderDef {
  if (border && border.style !== 'none' && border.width > 0) {
    const sideDef: BorderSideDef = {
      style: mapBorderStyle(border.style),
      colorArgb: toArgb(border.color, 'FFCBD5E1')!,
    };
    return {
      ...(border.sides.top ? { top: sideDef } : {}),
      ...(border.sides.right ? { right: sideDef } : {}),
      ...(border.sides.bottom ? { bottom: sideDef } : {}),
      ...(border.sides.left ? { left: sideDef } : {}),
    };
  }
  if (forceAllBorder) {
    const sideDef: BorderSideDef = { style: 'thin', colorArgb: 'FFCBD5E1' };
    return { top: sideDef, right: sideDef, bottom: sideDef, left: sideDef };
  }
  return {};
}

function styleKey(def: StyleDef): string {
  return JSON.stringify(def);
}

function makeStyleDef(style?: RenderStyle, numFmt: CellNumFmtKind = 'general', forceBorder = false): StyleDef {
  return {
    fontName: style?.font?.family || 'Microsoft YaHei',
    fontSize: style?.font?.size || 10,
    bold: Boolean(style?.font?.bold),
    italic: Boolean(style?.font?.italic),
    underline: Boolean(style?.font?.underline),
    strikethrough: Boolean(style?.font?.strikethrough),
    colorArgb: toArgb(style?.font?.color, 'FF111827')!,
    fillArgb: toArgb(style?.backgroundColor),
    alignH: style?.textAlign ?? 'left',
    alignV: style?.verticalAlign === 'top' ? 'top' : style?.verticalAlign === 'bottom' ? 'bottom' : 'center',
    border: extractBorderDef(style?.border, forceBorder),
    numFmt,
  };
}

function numFmtIdFor(kind: CellNumFmtKind): number {
  switch (kind) {
    case 'int': return 3; // #,##0
    case 'decimal': return 4; // #,##0.00
    case 'percent': return 10; // 0.00%
    case 'currencyCny': return 164; // custom "¥"#,##0.00
    case 'currencyUsd': return 165; // custom "$"#,##0.00
    default: return 0;
  }
}

function flattenTextComponents(components: RenderComponentBox[]): RenderText[] {
  const result: RenderText[] = [];
  for (const comp of components) {
    if (comp.type === 'text' && 'content' in comp) {
      result.push(comp as RenderText);
    } else if ((comp.type === 'panel' || comp.type === 'subreport') && 'children' in comp) {
      result.push(...flattenTextComponents(comp.children));
    }
  }
  return result;
}

export function exportRenderDocumentToExcel(
  document: RenderDocument,
  options: ExcelExportOptions = {},
): Uint8Array {
  const sheetName = (options.sheetName || 'Report').replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Report';
  const styleDefs: StyleDef[] = [makeStyleDef()];
  const styleMap = new Map<string, number>([[styleKey(styleDefs[0]), 0]]);

  const internStyle = (style?: RenderStyle, numFmt: CellNumFmtKind = 'general', forceBorder = false): number => {
    const def = makeStyleDef(style, numFmt, forceBorder);
    const key = styleKey(def);
    const existing = styleMap.get(key);
    if (existing !== undefined) return existing;
    const idx = styleDefs.length;
    styleDefs.push(def);
    styleMap.set(key, idx);
    return idx;
  };

  const rows: ExcelRowSpec[] = [];
  const colWidthChars = new Map<number, number>();
  const registerColWidth = (col: number, chars: number) => {
    colWidthChars.set(col, Math.max(colWidthChars.get(col) ?? 10, Math.min(64, Math.ceil(chars))));
  };

  for (const page of document.pages) {
    for (const band of page.items) {
      const tableOrCrossTabs = band.components.filter(
        (c): c is RenderTable | RenderCrossTab => c.type === 'table' || c.type === 'crosstab',
      );

      if (tableOrCrossTabs.length > 0) {
        for (const grid of tableOrCrossTabs) {
          const colWidthsMm = grid.type === 'crosstab'
            ? grid.columnWidths
            : grid.columns.map(c => c.width ?? 25);
          colWidthsMm.forEach((wMm, idx) => registerColWidth(idx, wMm * 0.48));

          for (const gridRow of grid.rows) {
            const maxH = gridRow.reduce((m, c) => Math.max(m, c.height ?? 7.5), 7.5);
            const rowCells: ExcelCellSpec[] = [];
            for (const cell of gridRow) {
              const parsed = parseExcelNumeric(cell.content);
              rowCells.push({
                col: cell.column,
                value: cell.content,
                isNumber: parsed !== null,
                numericValue: parsed?.value,
                styleIndex: internStyle(cell.style, parsed?.fmt ?? 'general', Boolean(grid.showBorder)),
                rowSpan: cell.rowSpan,
                colSpan: cell.colSpan,
              });
              if ((cell.colSpan ?? 1) <= 1) {
                registerColWidth(cell.column, measureExcelCharWidth(cell.content) + 3);
              }
            }
            rows.push({
              heightPt: Math.max(16, Math.round(maxH * 2.835 * 10) / 10),
              cells: rowCells,
            });
          }
        }
        continue;
      }

      const texts = flattenTextComponents(band.components)
        .filter(t => t.content.trim().length > 0)
        .sort((a, b) => (Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x - b.x));

      if (texts.length === 0) continue;

      const lines: RenderText[][] = [];
      for (const item of texts) {
        const currentLine = lines[lines.length - 1];
        if (currentLine && Math.abs(currentLine[0].y - item.y) <= 2.5) {
          currentLine.push(item);
        } else {
          lines.push([item]);
        }
      }

      for (const line of lines) {
        line.sort((a, b) => a.x - b.x);
        const maxH = line.reduce((m, item) => Math.max(m, item.height), 7);
        const rowCells: ExcelCellSpec[] = line.map((item, idx) => {
          const parsed = parseExcelNumeric(item.content);
          registerColWidth(idx, Math.max(item.width * 0.48, measureExcelCharWidth(item.content) + 3));
          return {
            col: idx,
            value: item.content,
            isNumber: parsed !== null,
            numericValue: parsed?.value,
            styleIndex: internStyle(item.style, parsed?.fmt ?? 'general'),
          };
        });
        rows.push({
          heightPt: Math.max(16, Math.round(maxH * 2.835 * 10) / 10),
          cells: rowCells,
        });
      }
    }
  }

  // Build styles.xml with custom numFmts, fonts, fills, per-side colored borders, and cellXfs
  const fontsXml = styleDefs.map(s => (
    `<font>${s.bold ? '<b/>' : ''}${s.italic ? '<i/>' : ''}${s.underline ? '<u/>' : ''}${s.strikethrough ? '<strike/>' : ''}<sz val="${s.fontSize}"/><color rgb="${s.colorArgb}"/><name val="${escapeXml(s.fontName)}"/></font>`
  )).join('');

  const fillColors: string[] = [];
  const fillColorIndex = new Map<string, number>();
  const styleFillIds = styleDefs.map(s => {
    if (!s.fillArgb) return 0;
    const existing = fillColorIndex.get(s.fillArgb);
    if (existing !== undefined) return existing;
    const idx = fillColors.length + 2;
    fillColors.push(s.fillArgb);
    fillColorIndex.set(s.fillArgb, idx);
    return idx;
  });
  const fillsXml = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    ...fillColors.map(argb => `<fill><patternFill patternType="solid"><fgColor rgb="${argb}"/><bgColor indexed="64"/></patternFill></fill>`),
  ].join('');

  const borderDefs: BorderDef[] = [{}];
  const borderIndexMap = new Map<string, number>([['{}', 0]]);
  const styleBorderIds = styleDefs.map(s => {
    const key = JSON.stringify(s.border);
    const existing = borderIndexMap.get(key);
    if (existing !== undefined) return existing;
    const idx = borderDefs.length;
    borderDefs.push(s.border);
    borderIndexMap.set(key, idx);
    return idx;
  });

  const renderBorderSide = (tag: 'left' | 'right' | 'top' | 'bottom', side?: BorderSideDef) => (
    side ? `<${tag} style="${side.style}"><color rgb="${side.colorArgb}"/></${tag}>` : `<${tag}/>`
  );
  const bordersXml = borderDefs.map(b => (
    `<border>${renderBorderSide('left', b.left)}${renderBorderSide('right', b.right)}${renderBorderSide('top', b.top)}${renderBorderSide('bottom', b.bottom)}<diagonal/></border>`
  )).join('');

  const xfsXml = styleDefs.map((s, idx) => {
    const fmtId = numFmtIdFor(s.numFmt);
    const bId = styleBorderIds[idx];
    const fId = styleFillIds[idx];
    return `<xf numFmtId="${fmtId}" fontId="${idx}" fillId="${fId}" borderId="${bId}" xfId="0" applyNumberFormat="${fmtId > 0 ? 1 : 0}" applyFont="1" applyFill="${fId > 0 ? 1 : 0}" applyBorder="${bId > 0 ? 1 : 0}" applyAlignment="1"><alignment horizontal="${s.alignH}" vertical="${s.alignV}" wrapText="1"/></xf>`;
  }).join('');

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="&quot;¥&quot;#,##0.00"/>
    <numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0.00"/>
  </numFmts>
  <fonts count="${styleDefs.length}">${fontsXml}</fonts>
  <fills count="${fillColors.length + 2}">${fillsXml}</fills>
  <borders count="${borderDefs.length}">${bordersXml}</borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="${styleDefs.length}">${xfsXml}</cellXfs>
</styleSheet>`;

  const maxCol = Math.max(0, ...Array.from(colWidthChars.keys()));
  const colsXml = Array.from({ length: maxCol + 1 }, (_, i) => (
    `<col min="${i + 1}" max="${i + 1}" width="${colWidthChars.get(i) ?? 14}" customWidth="1"/>`
  )).join('');

  const merges: string[] = [];
  const sheetRowsXml = rows.map((row, rowIdx) => {
    const rNum = rowIdx + 1;
    const cellsXml = row.cells.map(cell => {
      const ref = `${colIndexToLetter(cell.col)}${rNum}`;
      const rSpan = Math.max(1, cell.rowSpan ?? 1);
      const cSpan = Math.max(1, cell.colSpan ?? 1);
      if (rSpan > 1 || cSpan > 1) {
        const endRef = `${colIndexToLetter(cell.col + cSpan - 1)}${rNum + rSpan - 1}`;
        merges.push(`<mergeCell ref="${ref}:${endRef}"/>`);
      }
      if (cell.isNumber && cell.numericValue !== undefined) {
        return `<c r="${ref}" s="${cell.styleIndex}" t="n"><v>${cell.numericValue}</v></c>`;
      }
      return `<c r="${ref}" s="${cell.styleIndex}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
    }).join('');
    return `<row r="${rNum}" ht="${row.heightPt}" customHeight="1">${cellsXml}</row>`;
  }).join('');

  const sheetViewsXml = options.freezeRows && options.freezeRows > 0
    ? `<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="${options.freezeRows}" topLeftCell="A${options.freezeRows + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : '';
  const mergeXml = merges.length > 0 ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : '';
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViewsXml}
  <cols>${colsXml}</cols>
  <sheetData>${sheetRowsXml}</sheetData>
  ${mergeXml}
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return createZipArchive([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);
}
