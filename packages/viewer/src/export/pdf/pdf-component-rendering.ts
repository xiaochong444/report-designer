import type { RGB } from 'pdf-lib';

export const MM_TO_PT = 72 / 25.4;

type PdfRgbFactory = (red: number, green: number, blue: number) => RGB;

let activeRgbFactory: PdfRgbFactory = (red, green, blue) => ({
  type: 'RGB' as RGB['type'],
  red,
  green,
  blue,
});

export function configurePdfRgbFactory(rgbFactory: PdfRgbFactory): void {
  activeRgbFactory = rgbFactory;
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const match = /^data:([^;,]+);base64,(.*)$/i.exec(dataUrl);
  if (!match) return new Uint8Array();
  const base64 = match[2];
  const binary = typeof globalThis.atob === 'function'
    ? globalThis.atob(base64)
    : bufferFromBase64(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function dataUrlMimeType(dataUrl: string): string | undefined {
  return /^data:([^;,]+);base64,/i.exec(dataUrl)?.[1]?.toLowerCase();
}

export function stripHtmlToPdfText(html: string): string {
  return decodeBasicEntities(
    html
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{2,}/g, '\n')
      .trim(),
  );
}

export function safePdfText(text: string, font?: { encodeText?: (value: string) => unknown }): string {
  if (font?.encodeText) {
    try {
      font.encodeText(text);
      return text;
    } catch {
      return text.replace(/[^\x00-\x7F]/g, '?');
    }
  }
  return text.replace(/[^\x00-\x7F]/g, '?');
}

export function parsePdfColor(color?: string): RGB {
  const trimmed = (color ?? '').trim();
  const shortMatch = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(trimmed);
  if (shortMatch) {
    return activeRgbFactory(
      parseInt(`${shortMatch[1]}${shortMatch[1]}`, 16) / 255,
      parseInt(`${shortMatch[2]}${shortMatch[2]}`, 16) / 255,
      parseInt(`${shortMatch[3]}${shortMatch[3]}`, 16) / 255,
    );
  }
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(trimmed);
  if (!match) return activeRgbFactory(0, 0, 0);
  return activeRgbFactory(
    parseInt(match[1], 16) / 255,
    parseInt(match[2], 16) / 255,
    parseInt(match[3], 16) / 255,
  );
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function bufferFromBase64(base64: string): string {
  const bufferCtor = (globalThis as typeof globalThis & { Buffer?: { from(value: string, encoding: 'base64'): { toString(encoding: 'binary'): string } } }).Buffer;
  return bufferCtor ? bufferCtor.from(base64, 'base64').toString('binary') : '';
}
