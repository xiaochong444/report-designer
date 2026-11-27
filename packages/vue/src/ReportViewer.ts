import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue';
import type { EventLogEntry, RenderReportOptions, ReportTemplate } from '@report-designer/core';
import {
  createViewer,
  type PdfExportOptions,
  type PrintReportOptions,
  type ViewerInstance,
  type ViewerLocale,
} from '@report-designer/viewer';

export const ReportViewer = defineComponent({
  name: 'ReportViewer',
  props: {
    template: {
      type: Object as PropType<ReportTemplate>,
      required: true,
    },
    data: {
      type: null as unknown as PropType<unknown>,
      default: undefined,
    },
    viewerClass: {
      type: String,
      default: undefined,
    },
    subreports: {
      type: Object as PropType<RenderReportOptions['subreports']>,
      default: undefined,
    },
    parameters: {
      type: Object as PropType<Record<string, unknown>>,
      default: undefined,
    },
    expressionVariables: {
      type: Object as PropType<RenderReportOptions['expressionVariables']>,
      default: undefined,
    },
    expressionFunctions: {
      type: Object as PropType<RenderReportOptions['expressionFunctions']>,
      default: undefined,
    },
    printOptions: {
      type: Object as PropType<PrintReportOptions>,
      default: undefined,
    },
    pdfOptions: {
      type: Object as PropType<PdfExportOptions>,
      default: undefined,
    },
    locale: {
      type: String as PropType<ViewerLocale>,
      default: 'en-US',
    },
    zoom: {
      type: Number,
      default: undefined,
    },
    currentPage: {
      type: Number,
      default: undefined,
    },
  },
  emits: {
    'event-log-select': (_entry: EventLogEntry) => true,
    'event-logs-clear': () => true,
    'event-logs-export': (_logs: EventLogEntry[]) => true,
    'parameters-change': (_params: Record<string, unknown>) => true,
    'drill-down': (_payload: { pageId?: string; parameters?: Record<string, unknown> }) => true,
    ready: (_instance: ViewerInstance) => true,
  },
  setup(props, { emit, expose }) {
    const hostRef = ref<HTMLDivElement | null>(null);
    let instance: ViewerInstance | null = null;

    onMounted(() => {
      const container = hostRef.value;
      if (!container) return;

      instance = createViewer(container, {
        template: props.template,
        data: props.data,
        className: props.viewerClass,
        subreports: props.subreports,
        parameters: props.parameters,
        expressionVariables: props.expressionVariables,
        expressionFunctions: props.expressionFunctions,
        printOptions: props.printOptions,
        pdfOptions: props.pdfOptions,
        locale: props.locale,
        zoom: props.zoom,
        currentPage: props.currentPage,
        onEventLogSelect: (entry) => emit('event-log-select', entry),
        onEventLogsClear: () => emit('event-logs-clear'),
        onEventLogsExport: (logs) => emit('event-logs-export', logs),
        onParametersChange: (params) => emit('parameters-change', params),
        onDrillDown: (payload) => emit('drill-down', payload),
      });
      emit('ready', instance);
    });

    watch(
      () => [
        props.template,
        props.data,
        props.viewerClass,
        props.subreports,
        props.parameters,
        props.expressionVariables,
        props.expressionFunctions,
        props.printOptions,
        props.pdfOptions,
        props.locale,
        props.zoom,
        props.currentPage,
      ] as const,
      () => {
        if (!instance) return;
        instance.update({
          template: props.template,
          data: props.data,
          className: props.viewerClass,
          subreports: props.subreports,
          parameters: props.parameters,
          expressionVariables: props.expressionVariables,
          expressionFunctions: props.expressionFunctions,
          printOptions: props.printOptions,
          pdfOptions: props.pdfOptions,
          locale: props.locale,
          zoom: props.zoom,
          currentPage: props.currentPage,
        });
      },
    );

    onBeforeUnmount(() => {
      instance?.destroy();
      instance = null;
    });

    expose({
      getInstance: () => instance,
      setTemplate: (template: ReportTemplate) => instance?.setTemplate(template),
      setData: (data: unknown) => instance?.setData(data),
      setParameters: (params: Record<string, unknown>) => instance?.setParameters(params),
      setPage: (page: number) => instance?.setPage(page),
      setZoom: (zoom: number) => instance?.setZoom(zoom),
      setLocale: (locale: ViewerLocale) => instance?.setLocale(locale),
      getDocument: () => instance?.getDocument() ?? null,
      getState: () => instance?.getState() ?? null,
      print: async () => {
        if (instance) {
          await instance.print();
        }
      },
      exportPDF: async (filename?: string) => instance?.exportPDF(filename),
      exportExcel: (filename?: string) => instance?.exportExcel(filename),
      exportDocx: (filename?: string) => instance?.exportDocx(filename),
      openEventLogs: () => instance?.openEventLogs(),
      closeEventLogs: () => instance?.closeEventLogs(),
    });

    return () =>
      h('div', {
        ref: hostRef,
        'data-report-designer-vue-viewer': '',
        style: { width: '100%', height: '100%', minHeight: 0 },
      });
  },
});

export const Viewer = ReportViewer;
