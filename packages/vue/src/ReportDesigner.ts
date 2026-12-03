import {
  defineComponent,
  getCurrentInstance,
  h,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type PropType,
} from 'vue';
import type { DataFieldDescriptions, RenderReportOptions, ReportTemplate } from '@report-designer/core';
import {
  createDesigner,
  type DesignerEventNavigationTarget,
  type DesignerInstance,
  type DesignerLocale,
  type DesignerSaveHandler,
  type DesignerStore,
  type ExpressionCatalogExtensions,
} from '@report-designer/designer';

export const ReportDesigner = defineComponent({
  name: 'ReportDesigner',
  props: {
    template: {
      type: Object as PropType<ReportTemplate>,
      default: undefined,
    },
    data: {
      type: null as unknown as PropType<unknown>,
      default: undefined,
    },
    dataDescriptions: {
      type: Object as PropType<DataFieldDescriptions>,
      default: undefined,
    },
    subreports: {
      type: Object as PropType<Record<string, ReportTemplate>>,
      default: undefined,
    },
    showClose: {
      type: Boolean,
      default: true,
    },
    enableCharts: {
      type: Boolean as PropType<boolean | undefined>,
      default: undefined,
    },
    locale: {
      type: String as PropType<DesignerLocale>,
      default: 'zh-CN',
    },
    expressionExtensions: {
      type: Object as PropType<ExpressionCatalogExtensions>,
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
    eventNavigationTarget: {
      type: Object as PropType<DesignerEventNavigationTarget>,
      default: undefined,
    },
    designerClass: {
      type: String,
      default: undefined,
    },
    store: {
      type: Object as PropType<DesignerStore>,
      default: undefined,
    },
    saveHandler: {
      type: Function as PropType<DesignerSaveHandler>,
      default: undefined,
    },
  },
  emits: {
    'update:template': (_template: ReportTemplate) => true,
    'template-change': (_template: ReportTemplate) => true,
    save: (_template: ReportTemplate) => true,
    close: () => true,
    ready: (_instance: DesignerInstance) => true,
  },
  setup(props, { emit, expose }) {
    const hostRef = ref<HTMLDivElement | null>(null);
    const vm = getCurrentInstance();
    let instance: DesignerInstance | null = null;

    const resolveSaveHandler = (): DesignerSaveHandler | undefined => {
      const hasSaveListener = Boolean(vm?.vnode.props?.onSave);
      if (!props.saveHandler && !hasSaveListener) {
        return undefined;
      }
      return (template) => {
        if (hasSaveListener) {
          emit('save', template);
        }
        return props.saveHandler?.(template);
      };
    };

    onMounted(() => {
      const container = hostRef.value;
      if (!container) return;

      instance = createDesigner(container, {
        template: props.template,
        data: props.data,
        dataDescriptions: props.dataDescriptions,
        subreports: props.subreports,
        showClose: props.showClose,
        enableCharts: props.enableCharts,
        locale: props.locale,
        expressionExtensions: props.expressionExtensions,
        expressionVariables: props.expressionVariables,
        expressionFunctions: props.expressionFunctions,
        eventNavigationTarget: props.eventNavigationTarget,
        className: props.designerClass,
        store: props.store,
        onTemplateChange: (next) => {
          emit('update:template', next);
          emit('template-change', next);
        },
        onSave: resolveSaveHandler(),
        onClose: () => emit('close'),
      });
      emit('ready', instance);
    });

    watch(
      () => [
        props.template,
        props.data,
        props.dataDescriptions,
        props.subreports,
        props.showClose,
        props.enableCharts,
        props.locale,
        props.expressionExtensions,
        props.expressionVariables,
        props.expressionFunctions,
        props.eventNavigationTarget,
        props.designerClass,
        props.saveHandler,
      ] as const,
      () => {
        if (!instance) return;
        const current = instance.getTemplate();
        instance.update({
          template: props.template === current ? undefined : props.template,
          data: props.data,
          dataDescriptions: props.dataDescriptions,
          subreports: props.subreports,
          showClose: props.showClose,
          enableCharts: props.enableCharts,
          locale: props.locale,
          expressionExtensions: props.expressionExtensions,
          expressionVariables: props.expressionVariables,
          expressionFunctions: props.expressionFunctions,
          eventNavigationTarget: props.eventNavigationTarget,
          className: props.designerClass,
          onSave: resolveSaveHandler(),
        });
      },
    );

    onBeforeUnmount(() => {
      instance?.destroy();
      instance = null;
    });

    expose({
      getInstance: () => instance,
      getStore: () => instance?.store ?? null,
      setTemplate: (template: ReportTemplate) => instance?.setTemplate(template),
      getTemplate: () => instance?.getTemplate() ?? null,
      setData: (data: unknown) => instance?.setData(data),
      setDataDescriptions: (descriptions: DataFieldDescriptions | undefined) => instance?.setDataDescriptions(descriptions),
      setLocale: (locale: DesignerLocale) => instance?.setLocale(locale),
      setMode: (mode: 'design' | 'preview') => instance?.setMode(mode),
      navigateToEvent: (target: DesignerEventNavigationTarget) => instance?.navigateToEvent(target),
      undo: () => instance?.undo(),
      redo: () => instance?.redo(),
      save: () => instance?.save(),
      saveAsJson: () => instance?.saveAsJson(),
      open: () => instance?.open(),
    });

    return () =>
      h('div', {
        ref: hostRef,
        'data-report-designer-vue-designer': '',
        style: { width: '100%', height: '100%', minHeight: 0 },
      });
  },
});

export const Designer = ReportDesigner;
