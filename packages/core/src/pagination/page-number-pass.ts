import type { RenderComponentBox, RenderDocument, RenderPanel, RenderRichText, RenderTable, RenderText } from '../render-document/types';

function replacePageTokens(input: string, pageNumber: number, totalPages: number): string {
  if (!input.includes('{PageNumber}') && !input.includes('{TotalPages}') && !input.includes('{TotalPageCount}')) {
    return input;
  }
  return input
    .replaceAll('{PageNumber}', String(pageNumber))
    .replaceAll('{TotalPages}', String(totalPages))
    .replaceAll('{TotalPageCount}', String(totalPages));
}

function applyToComponent(component: RenderComponentBox, pageNumber: number, totalPages: number): void {
  if (component.type === 'text' && 'content' in component) {
    const text = component as RenderText;
    text.content = replacePageTokens(text.content, pageNumber, totalPages);
    return;
  }
  if (component.type === 'table' && 'rows' in component) {
    const table = component as RenderTable;
    for (const row of table.rows) {
      for (const cell of row) {
        cell.content = replacePageTokens(cell.content, pageNumber, totalPages);
      }
    }
    return;
  }
  if (component.type === 'richtext' && 'html' in component) {
    const rich = component as RenderRichText;
    rich.html = replacePageTokens(rich.html, pageNumber, totalPages);
    return;
  }
  if (component.type === 'panel' && 'children' in component) {
    const panel = component as RenderPanel;
    for (const child of panel.children) {
      applyToComponent(child, pageNumber, totalPages);
    }
  }
}

export function applyPageNumberPass(document: RenderDocument): RenderDocument {
  const totalPages = document.pages.length;

  document.pages.forEach((page) => {
    page.totalPages = totalPages;
    if (page.watermark?.text) {
      page.watermark.text = replacePageTokens(page.watermark.text, page.pageNumber, totalPages);
    }
    page.items.forEach((item) => {
      item.components.forEach((component) => {
        applyToComponent(component, page.pageNumber, totalPages);
      });
    });
  });

  return document;
}
