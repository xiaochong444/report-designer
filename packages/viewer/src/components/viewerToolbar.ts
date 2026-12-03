import type { ViewerMessages } from '../i18n';
import { createViewerIcon, type ViewerIconName } from '../ui/icons';

export type ViewerExportFormat = 'excel' | 'word' | 'html' | 'csv' | 'svg';

export interface ViewerToolbarOptions {
  currentPage: number;
  totalPages: number;
  zoom: number;
  onPageChange: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onFitWidth?: () => void;
  onFitPage?: () => void;
  onPrint: () => void;
  onExportPDF: () => void;
  onExportFormat?: (format: ViewerExportFormat) => void;
  searchOpen?: boolean;
  onToggleSearch?: () => void;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  hasParameters?: boolean;
  parametersOpen?: boolean;
  onToggleParameters?: () => void;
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

const ZOOM_PRESETS = [50, 75, 100, 125, 150, 200];

export function createViewerToolbar(initialOptions: ViewerToolbarOptions): ViewerToolbarInstance {
  let options = { ...initialOptions };
  const doc = document;

  const root = doc.createElement('div');
  root.className = 'rd-viewer-toolbar';

  let closeActivePopover: (() => void) | null = null;

  const openMenu = (
    anchor: HTMLElement,
    items: Array<{ label: string; selected?: boolean; onClick: () => void }>,
    minWidth = 112,
  ) => {
    if (closeActivePopover) {
      const prev = closeActivePopover;
      closeActivePopover = null;
      prev();
      if (anchor.classList.contains('is-open')) return;
    }
    const menu = doc.createElement('div');
    menu.className = 'rd-viewer-select-popover';
    menu.setAttribute('role', 'listbox');
    const themeHost = anchor.closest('[data-theme]') as HTMLElement | null;
    if (themeHost?.dataset.theme) {
      menu.dataset.theme = themeHost.dataset.theme;
    }
    for (const entry of items) {
      const item = doc.createElement('button');
      item.type = 'button';
      item.className = entry.selected ? 'rd-viewer-select-option is-selected' : 'rd-viewer-select-option';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(Boolean(entry.selected)));
      item.textContent = entry.label;
      item.addEventListener('click', () => {
        close();
        entry.onClick();
      });
      menu.appendChild(item);
    }
    doc.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    const width = Math.max(Math.round(rect.width), minWidth);
    menu.style.minWidth = `${width}px`;
    const left = Math.min(Math.max(8, Math.round(rect.left)), Math.max(8, window.innerWidth - width - 8));
    menu.style.left = `${left}px`;
    menu.style.top = `${Math.round(rect.bottom + 4)}px`;
    anchor.classList.add('is-open');
    anchor.setAttribute('aria-expanded', 'true');

    const onOutside = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (target && (menu.contains(target) || anchor.contains(target))) return;
      close();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') close();
    };
    const close = () => {
      doc.removeEventListener('mousedown', onOutside, true);
      doc.removeEventListener('keydown', onKey, true);
      menu.remove();
      anchor.classList.remove('is-open');
      anchor.setAttribute('aria-expanded', 'false');
      if (closeActivePopover === close) closeActivePopover = null;
    };
    doc.addEventListener('mousedown', onOutside, true);
    doc.addEventListener('keydown', onKey, true);
    closeActivePopover = close;
  };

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

  const { btn: sidebarBtn } = makeButton('sidebar', () => options.onToggleSidebar?.());
  const { btn: printBtn } = makeButton('printer', () => options.onPrint());
  const { btn: exportPdfBtn } = makeButton('download', () => options.onExportPDF());

  const exportMoreBtn = doc.createElement('button');
  exportMoreBtn.type = 'button';
  exportMoreBtn.className = 'rd-viewer-select rd-viewer-export-more';
  exportMoreBtn.setAttribute('data-testid', 'viewer-export-more');
  exportMoreBtn.setAttribute('aria-haspopup', 'listbox');
  exportMoreBtn.setAttribute('aria-expanded', 'false');
  const exportMoreLabel = doc.createElement('span');
  const exportMoreArrow = doc.createElement('span');
  exportMoreArrow.className = 'rd-viewer-select-arrow';
  exportMoreArrow.appendChild(createViewerIcon('chevronDown', doc));
  exportMoreBtn.append(exportMoreLabel, exportMoreArrow);
  exportMoreBtn.addEventListener('click', () => {
    const m = options.messages;
    openMenu(exportMoreBtn, [
      { label: m.exportExcel, onClick: () => options.onExportFormat?.('excel') },
      { label: m.exportWord, onClick: () => options.onExportFormat?.('word') },
      { label: m.exportHtml, onClick: () => options.onExportFormat?.('html') },
      { label: m.exportCsv, onClick: () => options.onExportFormat?.('csv') },
      { label: m.exportSvg, onClick: () => options.onExportFormat?.('svg') },
    ], 152);
  });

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
  pageSelectArrow.appendChild(createViewerIcon('chevronDown', doc));
  pageSelectBtn.append(pageSelectText, pageSelectArrow);
  pageSelectWrap.appendChild(pageSelectBtn);
  pageSelectBtn.addEventListener('click', () => {
    const safeTotal = Math.max(1, options.totalPages);
    const items = Array.from({ length: safeTotal }, (_, i) => {
      const pageNum = i + 1;
      return {
        label: `${pageNum} / ${options.totalPages}`,
        selected: pageNum === Math.min(Math.max(1, options.currentPage), safeTotal),
        onClick: () => options.onPageChange(pageNum),
      };
    });
    openMenu(pageSelectBtn, items, 88);
  });

  const { btn: nextPageBtn } = makeButton('right', () => {
    if (options.currentPage < options.totalPages) options.onPageChange(options.currentPage + 1);
  });

  const { btn: zoomOutBtn } = makeButton('zoomOut', () => {
    if (options.zoom > 50) options.onZoomChange(options.zoom - 25);
  });

  const zoomBtn = doc.createElement('button');
  zoomBtn.type = 'button';
  zoomBtn.className = 'rd-viewer-select rd-viewer-zoom-select';
  zoomBtn.setAttribute('data-testid', 'viewer-zoom-select');
  zoomBtn.setAttribute('aria-haspopup', 'listbox');
  zoomBtn.setAttribute('aria-expanded', 'false');
  const zoomLabel = doc.createElement('span');
  zoomLabel.className = 'rd-viewer-zoom-label';
  const zoomArrow = doc.createElement('span');
  zoomArrow.className = 'rd-viewer-select-arrow';
  zoomArrow.appendChild(createViewerIcon('chevronDown', doc));
  zoomBtn.append(zoomLabel, zoomArrow);
  zoomBtn.addEventListener('click', () => {
    const m = options.messages;
    openMenu(zoomBtn, [
      { label: m.fitWidth, onClick: () => options.onFitWidth?.() },
      { label: m.fitPage, onClick: () => options.onFitPage?.() },
      ...ZOOM_PRESETS.map(pct => ({
        label: `${pct}%`,
        selected: Math.round(options.zoom) === pct,
        onClick: () => options.onZoomChange(pct),
      })),
    ], 108);
  });

  const { btn: zoomInBtn } = makeButton('zoomIn', () => {
    if (options.zoom < 300) options.onZoomChange(options.zoom + 25);
  });

  const { btn: searchBtn } = makeButton('search', () => options.onToggleSearch?.());
  const { btn: paramsBtn, labelSpan: paramsLabelSpan } = makeButton('sliders', () => options.onToggleParameters?.(), true);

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

  root.appendChild(makeGroup(sidebarBtn, printBtn, exportPdfBtn, exportMoreBtn));
  root.appendChild(makeDivider());
  root.appendChild(makeGroup(prevPageBtn, pageSelectWrap, nextPageBtn));
  root.appendChild(makeDivider());
  root.appendChild(makeGroup(zoomOutBtn, zoomBtn, zoomInBtn));
  root.appendChild(makeDivider());
  root.appendChild(makeGroup(searchBtn, paramsBtn));
  root.appendChild(spacer);
  root.appendChild(eventLogsBtn);
  root.appendChild(fullscreenBtn);

  const sync = () => {
    const { messages, currentPage, totalPages, zoom, eventLogCount = 0 } = options;

    sidebarBtn.setAttribute('aria-label', messages.sidebarToggle);
    sidebarBtn.title = messages.sidebarToggle;
    sidebarBtn.classList.toggle('is-active', Boolean(options.sidebarOpen));

    printBtn.setAttribute('aria-label', messages.print);
    printBtn.title = messages.print;

    exportPdfBtn.setAttribute('aria-label', messages.exportPdf);
    exportPdfBtn.title = messages.exportPdf;

    exportMoreLabel.textContent = messages.exportMore;
    exportMoreBtn.setAttribute('aria-label', messages.exportMore);
    exportMoreBtn.title = messages.exportMore;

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

    zoomLabel.textContent = `${Math.round(zoom)}%`;

    zoomInBtn.setAttribute('aria-label', messages.zoomIn);
    zoomInBtn.title = messages.zoomIn;
    zoomInBtn.disabled = zoom >= 300;

    searchBtn.setAttribute('aria-label', messages.search);
    searchBtn.title = messages.search;
    searchBtn.classList.toggle('is-active', Boolean(options.searchOpen));

    paramsBtn.setAttribute('aria-label', messages.parameters);
    paramsBtn.title = messages.parameters;
    paramsBtn.classList.toggle('is-active', Boolean(options.parametersOpen));
    if (paramsLabelSpan) paramsLabelSpan.textContent = messages.parameters;
    paramsBtn.style.display = options.hasParameters ? '' : 'none';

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
      closeActivePopover?.();
      root.remove();
    },
  };
}
