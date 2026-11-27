import type { ViewerMessages } from '../i18n';
import { createViewerIcon, type ViewerIconName } from '../ui/icons';

export interface ViewerToolbarOptions {
  currentPage: number;
  totalPages: number;
  zoom: number;
  onPageChange: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onPrint: () => void;
  onExportPDF: () => void;
  eventLogCount?: number;
  onShowEventLogs?: () => void;
  fullscreenTarget?: HTMLElement | null;
  messages: ViewerMessages;
}

export interface ViewerToolbarInstance {
  readonly element: HTMLDivElement;
  update: (options: ViewerToolbarOptions) => void;
  destroy: () => void;
}

export function createViewerToolbar(initialOptions: ViewerToolbarOptions): ViewerToolbarInstance {
  let options = { ...initialOptions };
  const doc = document;

  const root = doc.createElement('div');
  root.className = 'rd-viewer-toolbar';

  const makeButton = (
    icon: ViewerIconName,
    onClick: () => void,
    withText = false,
  ): { btn: HTMLButtonElement; labelSpan?: HTMLSpanElement } => {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'rd-viewer-btn';
    btn.appendChild(createViewerIcon(icon, doc));
    let labelSpan: HTMLSpanElement | undefined;
    if (withText) {
      labelSpan = doc.createElement('span');
      btn.appendChild(labelSpan);
    }
    btn.addEventListener('click', onClick);
    return { btn, labelSpan };
  };

  const makeGroup = (...children: HTMLElement[]): HTMLDivElement => {
    const group = doc.createElement('div');
    group.className = 'rd-viewer-toolbar-group';
    for (const child of children) group.appendChild(child);
    return group;
  };

  const makeDivider = (): HTMLDivElement => {
    const div = doc.createElement('div');
    div.className = 'rd-viewer-toolbar-divider';
    return div;
  };

  const { btn: printBtn } = makeButton('printer', () => options.onPrint());
  const { btn: exportPdfBtn } = makeButton('download', () => options.onExportPDF());

  const { btn: prevPageBtn } = makeButton('left', () => {
    if (options.currentPage > 1) options.onPageChange(options.currentPage - 1);
  });

  const pageSelectWrap = doc.createElement('div');
  pageSelectWrap.className = 'rd-viewer-select-wrap';

  const pageSelectBtn = doc.createElement('button');
  pageSelectBtn.type = 'button';
  pageSelectBtn.className = 'rd-viewer-select';
  pageSelectBtn.setAttribute('role', 'combobox');
  pageSelectBtn.setAttribute('aria-haspopup', 'listbox');
  pageSelectBtn.setAttribute('aria-expanded', 'false');

  const pageSelectText = doc.createElement('span');
  pageSelectText.className = 'rd-viewer-select-value';

  const pageSelectArrow = doc.createElement('span');
  pageSelectArrow.className = 'rd-viewer-select-arrow';
  pageSelectArrow.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';

  pageSelectBtn.appendChild(pageSelectText);
  pageSelectBtn.appendChild(pageSelectArrow);
  pageSelectWrap.appendChild(pageSelectBtn);

  let closePageMenu: (() => void) | null = null;
  const openPageMenu = () => {
    if (closePageMenu) {
      closePageMenu();
      return;
    }
    const menu = doc.createElement('div');
    menu.className = 'rd-viewer-select-popover';
    menu.setAttribute('role', 'listbox');
    const safeTotal = Math.max(1, options.totalPages);
    for (let i = 1; i <= safeTotal; i += 1) {
      const isSelected = i === Math.min(Math.max(1, options.currentPage), safeTotal);
      const item = doc.createElement('button');
      item.type = 'button';
      item.className = isSelected ? 'rd-viewer-select-option is-selected' : 'rd-viewer-select-option';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(isSelected));
      item.textContent = `${i} / ${options.totalPages}`;
      item.addEventListener('click', () => {
        close();
        options.onPageChange(i);
      });
      menu.appendChild(item);
    }
    doc.body.appendChild(menu);
    const rect = pageSelectBtn.getBoundingClientRect();
    menu.style.minWidth = `${Math.max(Math.round(rect.width), 88)}px`;
    menu.style.left = `${Math.max(8, Math.round(rect.left))}px`;
    menu.style.top = `${Math.round(rect.bottom + 4)}px`;
    pageSelectBtn.classList.add('is-open');
    pageSelectBtn.setAttribute('aria-expanded', 'true');

    const onOutside = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (target && (menu.contains(target) || pageSelectWrap.contains(target))) return;
      close();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') close();
    };
    const close = () => {
      doc.removeEventListener('mousedown', onOutside, true);
      doc.removeEventListener('keydown', onKey, true);
      menu.remove();
      pageSelectBtn.classList.remove('is-open');
      pageSelectBtn.setAttribute('aria-expanded', 'false');
      if (closePageMenu === close) closePageMenu = null;
    };
    doc.addEventListener('mousedown', onOutside, true);
    doc.addEventListener('keydown', onKey, true);
    closePageMenu = close;
  };
  pageSelectBtn.addEventListener('click', openPageMenu);

  const { btn: nextPageBtn } = makeButton('right', () => {
    if (options.currentPage < options.totalPages) options.onPageChange(options.currentPage + 1);
  });

  const { btn: zoomOutBtn } = makeButton('zoomOut', () => {
    if (options.zoom > 50) options.onZoomChange(options.zoom - 25);
  });

  const zoomLabel = doc.createElement('span');
  zoomLabel.className = 'rd-viewer-zoom-label';

  const { btn: zoomInBtn } = makeButton('zoomIn', () => {
    if (options.zoom < 300) options.onZoomChange(options.zoom + 25);
  });

  const spacer = doc.createElement('div');
  spacer.className = 'rd-viewer-toolbar-spacer';

  const { btn: eventLogsBtn, labelSpan: eventLogsCountSpan } = makeButton('bug', () => {
    options.onShowEventLogs?.();
  }, true);

  const { btn: fullscreenBtn } = makeButton('fullscreen', () => {
    const element = options.fullscreenTarget ?? doc.documentElement;
    if (doc.fullscreenElement) {
      void doc.exitFullscreen?.();
      return;
    }
    void element.requestFullscreen?.();
  });

  root.appendChild(makeGroup(printBtn, exportPdfBtn));
  root.appendChild(makeDivider());
  root.appendChild(makeGroup(prevPageBtn, pageSelectWrap, nextPageBtn));
  root.appendChild(makeDivider());
  root.appendChild(makeGroup(zoomOutBtn, zoomLabel, zoomInBtn));
  root.appendChild(spacer);
  root.appendChild(eventLogsBtn);
  root.appendChild(fullscreenBtn);

  const sync = () => {
    const { messages, currentPage, totalPages, zoom, eventLogCount = 0 } = options;

    printBtn.setAttribute('aria-label', messages.print);
    printBtn.title = messages.print;

    exportPdfBtn.setAttribute('aria-label', messages.exportPdf);
    exportPdfBtn.title = messages.exportPdf;

    prevPageBtn.setAttribute('aria-label', messages.previousPage);
    prevPageBtn.title = messages.previousPage;
    prevPageBtn.disabled = currentPage <= 1;

    const safeTotal = Math.max(1, totalPages);
    const clampedPage = Math.min(Math.max(1, currentPage), safeTotal);
    pageSelectBtn.setAttribute('aria-label', messages.currentPage);
    pageSelectText.textContent = `${clampedPage} / ${totalPages}`;

    nextPageBtn.setAttribute('aria-label', messages.nextPage);
    nextPageBtn.title = messages.nextPage;
    nextPageBtn.disabled = currentPage >= totalPages;

    zoomOutBtn.setAttribute('aria-label', messages.zoomOut);
    zoomOutBtn.title = messages.zoomOut;
    zoomOutBtn.disabled = zoom <= 50;

    zoomLabel.textContent = `${zoom}%`;

    zoomInBtn.setAttribute('aria-label', messages.zoomIn);
    zoomInBtn.title = messages.zoomIn;
    zoomInBtn.disabled = zoom >= 300;

    eventLogsBtn.setAttribute('aria-label', messages.eventLogs);
    eventLogsBtn.title = messages.eventLogs;
    if (eventLogsCountSpan) {
      eventLogsCountSpan.textContent = String(eventLogCount);
    }
    if (eventLogCount > 0) {
      if (!eventLogsBtn.parentNode) {
        root.insertBefore(eventLogsBtn, fullscreenBtn);
      }
    } else if (eventLogsBtn.parentNode) {
      eventLogsBtn.remove();
    }

    fullscreenBtn.setAttribute('aria-label', messages.fullscreen);
    fullscreenBtn.title = messages.fullscreen;
  };

  sync();

  return {
    element: root,
    update(nextOptions) {
      options = { ...nextOptions };
      sync();
    },
    destroy() {
      closePageMenu?.();
      root.remove();
    },
  };
}
