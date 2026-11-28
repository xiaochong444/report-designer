export const BARCODE_FORMATS = ['CODE128', 'EAN13', 'EAN8', 'UPC', 'CODE39', 'ITF14', 'CODE93', 'CODABAR', 'GS1_128', 'DATA_MATRIX', 'PDF417'] as const;
export const QR_CODE_FORMATS = ['QR_CODE'] as const;

export type BarcodeFormat = typeof BARCODE_FORMATS[number];
export type QRCodeFormat = typeof QR_CODE_FORMATS[number];
export type CodeSymbolType = 'barcode' | 'qrcode';

export interface CodeSymbolOptions {
  type: CodeSymbolType;
  value: string;
  format?: string;
  foregroundColor?: string;
  widthMm?: number;
  heightMm?: number;
}

export interface RenderedCodeSymbolSvg {
  ok: boolean;
  svg: string;
  error?: string;
}

export interface CodeSymbolPath {
  d: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface CodeSymbolGeometry {
  viewBox: { minX: number; minY: number; width: number; height: number };
  paths: CodeSymbolPath[];
}

export interface CodeSymbolRenderer {
  readonly name: string;
  renderSvg: (options: CodeSymbolOptions) => RenderedCodeSymbolSvg;
}

export type CodeSymbolRendererListener = (renderer: CodeSymbolRenderer | null) => void;

let activeCodeSymbolRenderer: CodeSymbolRenderer | null = null;
const codeSymbolListeners = new Set<CodeSymbolRendererListener>();

function notifyCodeSymbolListeners(): void {
  for (const listener of Array.from(codeSymbolListeners)) {
    try {
      listener(activeCodeSymbolRenderer);
    } catch {
      // ignore listener errors
    }
  }
}

/**
 * Register a full barcode/QR rendering plugin (e.g. `@report-designer/barcode` powered by `bwip-js`).
 * When unregistered, `@report-designer/viewer` uses a zero-dependency built-in Code 128B & QR vector SVG fallback.
 */
export function registerCodeSymbolRenderer(renderer: CodeSymbolRenderer): () => void {
  const changed = activeCodeSymbolRenderer !== renderer;
  activeCodeSymbolRenderer = renderer;
  if (changed) notifyCodeSymbolListeners();
  return () => unregisterCodeSymbolRenderer(renderer);
}

export function unregisterCodeSymbolRenderer(renderer?: CodeSymbolRenderer): void {
  if (renderer && activeCodeSymbolRenderer !== renderer) return;
  if (activeCodeSymbolRenderer === null) return;
  activeCodeSymbolRenderer = null;
  notifyCodeSymbolListeners();
}

export function getCodeSymbolRenderer(): CodeSymbolRenderer | null {
  return activeCodeSymbolRenderer;
}

export function hasCodeSymbolRenderer(): boolean {
  return activeCodeSymbolRenderer !== null;
}

export function onCodeSymbolRendererChange(listener: CodeSymbolRendererListener): () => void {
  codeSymbolListeners.add(listener);
  return () => {
    codeSymbolListeners.delete(listener);
  };
}

// ISO/IEC 15417 Code 128 bar/space module width patterns (codes 0..106)
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function renderBuiltinCode128Svg(value: string, colorHex: string, widthMm?: number, heightMm?: number): string {
  const codes: number[] = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charCodeAt(i);
    const code = ch >= 32 && ch <= 126 ? ch - 32 : (ch % 95);
    codes.push(code);
    checksum += code * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop pattern

  const quietModules = 10;
  let totalModules = quietModules * 2;
  const segments: number[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] ?? CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i += 1) {
      const w = Number(pattern[i]);
      segments.push(w);
      totalModules += w;
    }
  }

  // Quantize module pixel width cleanly when a target widthMm is provided
  const targetPx = positiveNumber(widthMm) ? Math.max(totalModules, Math.round((widthMm! * 96) / 25.4)) : totalModules * 2;
  const moduleScale = Math.max(1, Math.round((targetPx / totalModules) * 10) / 10);
  const viewW = Math.round(totalModules * moduleScale * 10) / 10;
  const viewH = positiveNumber(heightMm) ? Math.max(24, Math.round((heightMm! * 96) / 25.4)) : 64;
  const padY = 4;
  const barH = Math.max(8, viewH - padY * 2);

  let cursor = quietModules * moduleScale;
  const groupsByWidth = new Map<string, string[]>();
  const y1 = formatPathNumber(padY);
  const y2 = formatPathNumber(padY + barH);
  for (let i = 0; i < segments.length; i += 1) {
    const segW = segments[i] * moduleScale;
    if (i % 2 === 0) {
      const wKey = formatPathNumber(segW);
      const cx = formatPathNumber(cursor + segW / 2);
      const list = groupsByWidth.get(wKey) ?? [];
      list.push(`M${cx} ${y1}L${cx} ${y2}`);
      groupsByWidth.set(wKey, list);
    }
    cursor += segW;
  }

  const strokeColor = `#${colorHex.toLowerCase()}`;
  const pathsSvg = Array.from(groupsByWidth.entries())
    .map(([wKey, cmds]) => `<path stroke="${strokeColor}" stroke-width="${wKey}" d="${cmds.join(' ')}" />`)
    .join('');

  return `<svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 ${viewW} ${viewH}" xmlns="http://www.w3.org/2000/svg"><rect width="${viewW}" height="${viewH}" fill="#FFFFFF" />${pathsSvg}</svg>`;
}

function renderBuiltinQrFallbackSvg(value: string, colorHex: string): string {
  // Deterministic 21x21 Version-1-style vector QR placeholder with real finder & timing geometry.
  // Install `@report-designer/barcode` for full ISO-scannable bwip-js QR / DataMatrix / PDF417 encoding.
  const size = 21;
  const quiet = 2;
  const mod = 4;
  const dim = (size + quiet * 2) * mod;
  const matrix: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const onCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        matrix[r0 + r][c0 + c] = onBorder || onCenter;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  let seed = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    seed ^= value.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const inReserved = (r: number, c: number) =>
    (r < 8 && c < 8)
    || (r < 8 && c >= size - 8)
    || (r >= size - 8 && c < 8)
    || r === 6
    || c === 6;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (inReserved(r, c)) continue;
      seed ^= (r * 31 + c * 17 + 7);
      seed = Math.imul(seed, 16777619);
      matrix[r][c] = ((seed >>> 0) & 1) === 1;
    }
  }

  const paths: string[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!matrix[r][c]) continue;
      const x = (c + quiet) * mod;
      const y = (r + quiet) * mod;
      paths.push(`M${x} ${y}L${x + mod} ${y}L${x + mod} ${y + mod}L${x} ${y + mod}Z`);
    }
  }

  return `<svg width="100%" height="100%" preserveAspectRatio="xMidYMid meet" viewBox="0 0 ${dim} ${dim}" xmlns="http://www.w3.org/2000/svg"><rect width="${dim}" height="${dim}" fill="#FFFFFF" /><path d="${paths.join(' ')}" fill="#${colorHex}" /></svg>`;
}

export function renderCodeSymbolSvg(options: CodeSymbolOptions): RenderedCodeSymbolSvg {
  if (activeCodeSymbolRenderer) {
    return activeCodeSymbolRenderer.renderSvg(options);
  }

  const value = String(options.value ?? '');
  if (!value) {
    return { ok: false, svg: emptyCodeSymbolSvg(options.type), error: 'Code value is empty.' };
  }

  const format = normalizeFormat(options.type, options.format);
  if (!format) {
    return { ok: false, svg: emptyCodeSymbolSvg(options.type), error: 'Unsupported code format.' };
  }

  const colorHex = normalizeHexColor(options.foregroundColor);
  if (options.type === 'qrcode' || format === 'QR_CODE' || format === 'DATA_MATRIX') {
    return { ok: true, svg: renderBuiltinQrFallbackSvg(value, colorHex) };
  }

  return {
    ok: true,
    svg: renderBuiltinCode128Svg(value, colorHex, options.widthMm, options.heightMm),
  };
}

export function parseCodeSymbolGeometry(svg: string): CodeSymbolGeometry | null {
  const viewBoxMatch = /\bviewBox="([^"]+)"/i.exec(svg);
  if (!viewBoxMatch) return null;
  const [minX, minY, width, height] = viewBoxMatch[1].trim().split(/\s+/).map(Number);
  if (![minX, minY, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;

  const paths: CodeSymbolPath[] = [];
  const pathPattern = /<path\b([^>]*)>/gi;
  let pathMatch: RegExpExecArray | null;
  while ((pathMatch = pathPattern.exec(svg)) !== null) {
    const attrs = parseSvgAttributes(pathMatch[1]);
    const d = attrs.d;
    if (!d) continue;
    paths.push({
      d,
      fill: attrs.fill,
      stroke: attrs.stroke,
      strokeWidth: attrs['stroke-width'] ? Number(attrs['stroke-width']) : undefined,
    });
  }

  return { viewBox: { minX, minY, width, height }, paths };
}

export function flipSvgPathY(path: string, viewBoxHeight: number): string {
  const tokens = path.match(/[MLZ]|-?\d+(?:\.\d+)?/gi) ?? [];
  const output: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index].toUpperCase();
    if (token === 'M' || token === 'L') {
      const x = Number(tokens[index + 1]);
      const y = Number(tokens[index + 2]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        output.push(token, formatPathNumber(x), formatPathNumber(viewBoxHeight - y));
        index += 2;
      }
      continue;
    }
    if (token === 'Z') {
      output.push('Z');
    }
  }
  return output.join(' ');
}

function normalizeFormat(type: CodeSymbolType, format?: string): BarcodeFormat | QRCodeFormat | null {
  if (type === 'qrcode') return 'QR_CODE';
  const candidate = (format || 'CODE128') as BarcodeFormat;
  return (BARCODE_FORMATS as readonly string[]).includes(candidate) ? candidate : null;
}

function positiveNumber(value?: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function emptyCodeSymbolSvg(type: CodeSymbolType): string {
  const viewBox = type === 'qrcode' ? '0 0 100 100' : '0 0 200 80';
  return `<svg width="100%" height="100%" preserveAspectRatio="${type === 'qrcode' ? 'xMidYMid meet' : 'none'}" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#FFFFFF" /></svg>`;
}

function normalizeHexColor(value?: string): string {
  const match = /^#?([a-f\d]{6})$/i.exec(value ?? '');
  return match ? match[1].toUpperCase() : '000000';
}

function parseSvgAttributes(value: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([\w:-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(value)) !== null) {
    attrs[match[1]] = match[2];
  }
  return attrs;
}

function formatPathNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/\.?0+$/, '');
}
