import { forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react';
import { createViewer, type ViewerInstance, type ViewerOptions } from '@report-designer/viewer';

export interface ReportViewerProps extends ViewerOptions {
  style?: CSSProperties;
  onReady?: (instance: ViewerInstance) => void;
}

export type ViewerProps = ReportViewerProps;

export interface ReportViewerRef {
  readonly instance: ViewerInstance | null;
  setTemplate: ViewerInstance['setTemplate'];
  setData: ViewerInstance['setData'];
  setParameters: ViewerInstance['setParameters'];
  setPage: ViewerInstance['setPage'];
  setZoom: ViewerInstance['setZoom'];
  setLocale: ViewerInstance['setLocale'];
  getDocument: () => ReturnType<ViewerInstance['getDocument']> | null;
  getState: () => ReturnType<ViewerInstance['getState']> | null;
  print: () => Promise<void>;
  exportPDF: (filename?: string) => Promise<Uint8Array | undefined>;
  exportExcel: (filename?: string) => Uint8Array | undefined;
  exportDocx: (filename?: string) => Uint8Array | undefined;
  openEventLogs: () => void;
  closeEventLogs: () => void;
}

export type ViewerRef = ReportViewerRef;

export const ReportViewer = forwardRef<ReportViewerRef, ReportViewerProps>(function ReportViewer(props, ref) {
  const {
    template,
    data,
    className,
    style,
    subreports,
    parameters,
    expressionVariables,
    expressionFunctions,
    printOptions,
    pdfOptions,
    onEventLogSelect,
    onEventLogsClear,
    onEventLogsExport,
    onParametersChange,
    onDrillDown,
    locale,
    zoom,
    currentPage,
    onReady,
  } = props;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<ViewerInstance | null>(null);
  const mountedRef = useRef(false);
  const callbacksRef = useRef({
    onEventLogSelect,
    onEventLogsClear,
    onEventLogsExport,
    onParametersChange,
    onDrillDown,
    onReady,
  });

  callbacksRef.current = {
    onEventLogSelect,
    onEventLogsClear,
    onEventLogsExport,
    onParametersChange,
    onDrillDown,
    onReady,
  };

  useImperativeHandle(ref, () => ({
    get instance() {
      return instanceRef.current;
    },
    setTemplate: (next) => instanceRef.current?.setTemplate(next),
    setData: (next) => instanceRef.current?.setData(next),
    setParameters: (next) => instanceRef.current?.setParameters(next),
    setPage: (next) => instanceRef.current?.setPage(next),
    setZoom: (next) => instanceRef.current?.setZoom(next),
    setLocale: (next) => instanceRef.current?.setLocale(next),
    getDocument: () => instanceRef.current?.getDocument() ?? null,
    getState: () => instanceRef.current?.getState() ?? null,
    print: async () => {
      if (instanceRef.current) {
        await instanceRef.current.print();
      }
    },
    exportPDF: async (filename?: string) => instanceRef.current?.exportPDF(filename),
    exportExcel: (filename?: string) => instanceRef.current?.exportExcel(filename),
    exportDocx: (filename?: string) => instanceRef.current?.exportDocx(filename),
    openEventLogs: () => instanceRef.current?.openEventLogs(),
    closeEventLogs: () => instanceRef.current?.closeEventLogs(),
  }), []);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const viewer = createViewer(container, {
      template,
      data,
      className,
      subreports,
      parameters,
      expressionVariables,
      expressionFunctions,
      printOptions,
      pdfOptions,
      locale,
      zoom,
      currentPage,
      onEventLogSelect: (entry) => callbacksRef.current.onEventLogSelect?.(entry),
      onEventLogsClear: () => callbacksRef.current.onEventLogsClear?.(),
      onEventLogsExport: (logs) => callbacksRef.current.onEventLogsExport?.(logs),
      onParametersChange: (nextParams) => callbacksRef.current.onParametersChange?.(nextParams),
      onDrillDown: (payload) => callbacksRef.current.onDrillDown?.(payload),
    });
    instanceRef.current = viewer;
    mountedRef.current = true;
    callbacksRef.current.onReady?.(viewer);

    return () => {
      mountedRef.current = false;
      viewer.destroy();
      instanceRef.current = null;
    };
    // Mount once per host element; prop updates flow through instance.update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mountedRef.current || !instanceRef.current) return;
    instanceRef.current.update({
      template,
      data,
      className,
      subreports,
      parameters,
      expressionVariables,
      expressionFunctions,
      printOptions,
      pdfOptions,
      locale,
      zoom,
      currentPage,
    });
  }, [
    template,
    data,
    className,
    subreports,
    parameters,
    expressionVariables,
    expressionFunctions,
    printOptions,
    pdfOptions,
    locale,
    zoom,
    currentPage,
  ]);

  return (
    <div
      ref={hostRef}
      data-report-designer-react-viewer=""
      style={{ width: '100%', height: '100%', minHeight: 0, ...style }}
    />
  );
});

export const Viewer = ReportViewer;
