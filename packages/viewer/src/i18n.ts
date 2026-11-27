export type ViewerLocale = 'zh-CN' | 'en-US';

export interface ViewerMessages {
  print: string;
  exportPdf: string;
  previousPage: string;
  nextPage: string;
  currentPage: string;
  zoomOut: string;
  zoomIn: string;
  fullscreen: string;
  eventLogs: string;
  eventLogsEmpty: string;
  eventLogsExport: string;
  eventLogsClear: string;
  eventLogsOpen: string;
  eventLogsAll: string;
  eventLogsInfo: string;
  eventLogsWarning: string;
  eventLogsError: string;
  ownerReport: string;
  ownerPage: string;
  ownerBand: string;
  ownerComponent: string;
  line: string;
  exportMore: string;
  exportExcel: string;
  exportWord: string;
  exportHtml: string;
  exportCsv: string;
  exportSvg: string;
  search: string;
  searchPlaceholder: string;
  searchPrev: string;
  searchNext: string;
  searchNoMatch: string;
  sidebarToggle: string;
  thumbnails: string;
  bookmarks: string;
  bookmarksEmpty: string;
  parameters: string;
  applyParameters: string;
  resetParameters: string;
  fitWidth: string;
  fitPage: string;
}

export const viewerMessages: Record<ViewerLocale, ViewerMessages> = {
  'en-US': {
    print: 'Print',
    exportPdf: 'Export PDF',
    previousPage: 'Previous Page',
    nextPage: 'Next Page',
    currentPage: 'Current Page',
    zoomOut: 'Zoom Out',
    zoomIn: 'Zoom In',
    fullscreen: 'Fullscreen',
    eventLogs: 'Event Logs',
    eventLogsEmpty: 'No event logs',
    eventLogsExport: 'Export Event Logs',
    eventLogsClear: 'Clear Event Logs',
    eventLogsOpen: 'Open Event',
    eventLogsAll: 'All',
    eventLogsInfo: 'Info',
    eventLogsWarning: 'Warning',
    eventLogsError: 'Error',
    ownerReport: 'Report',
    ownerPage: 'Page',
    ownerBand: 'Band',
    ownerComponent: 'Component',
    line: 'Line',
    exportMore: 'Export As',
    exportExcel: 'Export Excel (.xlsx)',
    exportWord: 'Export Word (.docx)',
    exportHtml: 'Export HTML',
    exportCsv: 'Export CSV',
    exportSvg: 'Export SVG',
    search: 'Find in Report',
    searchPlaceholder: 'Search text...',
    searchPrev: 'Previous match',
    searchNext: 'Next match',
    searchNoMatch: '0 / 0',
    sidebarToggle: 'Pages & Bookmarks',
    thumbnails: 'Pages',
    bookmarks: 'Bookmarks',
    bookmarksEmpty: 'No bookmarks',
    parameters: 'Parameters',
    applyParameters: 'Apply',
    resetParameters: 'Reset',
    fitWidth: 'Fit Width',
    fitPage: 'Fit Page',
  },
  'zh-CN': {
    print: '打印',
    exportPdf: '导出 PDF',
    previousPage: '上一页',
    nextPage: '下一页',
    currentPage: '当前页',
    zoomOut: '缩小',
    zoomIn: '放大',
    fullscreen: '全屏',
    eventLogs: '事件日志',
    eventLogsEmpty: '暂无事件日志',
    eventLogsExport: '导出事件日志',
    eventLogsClear: '清空事件日志',
    eventLogsOpen: '打开事件',
    eventLogsAll: '全部',
    eventLogsInfo: '信息',
    eventLogsWarning: '警告',
    eventLogsError: '错误',
    ownerReport: '报表',
    ownerPage: '页面',
    ownerBand: '带区',
    ownerComponent: '组件',
    line: '行',
    exportMore: '更多导出',
    exportExcel: '导出 Excel (.xlsx)',
    exportWord: '导出 Word (.docx)',
    exportHtml: '导出 HTML',
    exportCsv: '导出 CSV',
    exportSvg: '导出 SVG',
    search: '查找文本',
    searchPlaceholder: '搜索报表内容...',
    searchPrev: '上一个',
    searchNext: '下一个',
    searchNoMatch: '0 / 0',
    sidebarToggle: '页面与书签',
    thumbnails: '页面缩略图',
    bookmarks: '书签目录',
    bookmarksEmpty: '暂无书签',
    parameters: '报表参数',
    applyParameters: '查询',
    resetParameters: '重置',
    fitWidth: '适应页宽',
    fitPage: '适应整页',
  },
};

export function getViewerMessages(locale: ViewerLocale = 'en-US'): ViewerMessages {
  return viewerMessages[locale] ?? viewerMessages['en-US'];
}
