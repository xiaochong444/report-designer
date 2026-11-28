import type { RenderDocument } from '@report-designer/core';
import { exportRenderDocumentToPDF, type PdfExportOptions } from './pdf/export-render-document';
import { printRenderDocument } from '../print/print-frame';
import { printRenderDocumentWithChromeExtension, type ChromeExtensionPrintOptions } from '../print/chrome-extension-print';
import { exportRenderDocumentToExcel, type ExcelExportOptions } from './excel/export-excel';
import { exportRenderDocumentToDocx } from './word/export-docx';
import {
  exportRenderDocumentToCsv,
  exportRenderDocumentToHtml,
  exportRenderDocumentToHtmlAsync,
  exportRenderDocumentToSvg,
  exportRenderDocumentToSvgAsync,
  triggerFileDownload,
} from './formats/export-formats';

export { exportRenderDocumentToPDF } from './pdf/export-render-document';
export type { PdfExportOptions } from './pdf/export-render-document';
export { buildPrintHtml, printRenderDocument } from '../print/print-frame';
export { buildChromePrintRequest, printRenderDocumentWithChromeExtension, sendChromePrintRequest } from '../print/chrome-extension-print';
export type { ChromeExtensionPrintOptions, ChromePrintBackend, ChromePrintRequest, ChromePrintResponse, ChromePrintTransport } from '../print/chrome-extension-print';

/** Export a RenderDocument report to PDF. Chinese text requires fontBytes or fontBytesByFamily. */
export async function exportToPDF(
  document: RenderDocument,
  options: PdfExportOptions = {},
): Promise<Uint8Array> {
  return exportRenderDocumentToPDF(document, options);
}

export interface PrintReportOptions {
  adapter?: 'browser' | 'chrome-extension';
  chromeExtension?: ChromeExtensionPrintOptions;
}

/** Trigger browser print dialog or send a PDF job to the Chrome print extension bridge */
export async function printReport(document?: RenderDocument, options: PrintReportOptions = {}): Promise<void> {
  if (document) {
    if (options.adapter === 'chrome-extension') {
      await printRenderDocumentWithChromeExtension(document, options.chromeExtension);
      return;
    }
    await printRenderDocument(document);
    return;
  }
  window.print();
}

/** Download PDF file */
export async function downloadPDF(pdfBytes: Uint8Array, filename: string): Promise<void> {
  const arrayBuffer = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(arrayBuffer).set(pdfBytes);
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToExcel(document: RenderDocument, options: ExcelExportOptions = {}): Uint8Array {
  return exportRenderDocumentToExcel(document, options);
}

export function downloadExcel(bytes: Uint8Array, filename = 'report.xlsx'): void {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  triggerFileDownload(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
}

export function exportToDocx(document: RenderDocument): Uint8Array {
  return exportRenderDocumentToDocx(document);
}

export function downloadDocx(bytes: Uint8Array, filename = 'report.docx'): void {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  triggerFileDownload(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), filename);
}

export function exportToHtml(document: RenderDocument): string {
  return exportRenderDocumentToHtml(document);
}

export async function exportToHtmlAsync(document: RenderDocument): Promise<string> {
  return exportRenderDocumentToHtmlAsync(document);
}

export function downloadHtml(html: string, filename = 'report.html'): void {
  triggerFileDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), filename);
}

export function exportToCsv(document: RenderDocument): string {
  return exportRenderDocumentToCsv(document);
}

export function downloadCsv(csv: string, filename = 'report.csv'): void {
  triggerFileDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename);
}

export function exportToSvg(document: RenderDocument, pageIndex = 0): string {
  return exportRenderDocumentToSvg(document, pageIndex);
}

export async function exportToSvgAsync(document: RenderDocument, pageIndex = 0): Promise<string> {
  return exportRenderDocumentToSvgAsync(document, pageIndex);
}

export function downloadSvg(svg: string, filename = 'report.svg'): void {
  triggerFileDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
}
