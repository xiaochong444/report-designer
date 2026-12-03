import { forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react';
import {
  createDesigner,
  type DesignerInstance,
  type DesignerOptions,
  type DesignerStore,
} from '@report-designer/designer';

export interface ReportDesignerProps extends DesignerOptions {
  style?: CSSProperties;
  onReady?: (instance: DesignerInstance) => void;
}

export type DesignerProps = ReportDesignerProps;

export interface ReportDesignerRef {
  readonly instance: DesignerInstance | null;
  readonly store: DesignerStore | null;
  setTemplate: DesignerInstance['setTemplate'];
  getTemplate: () => ReturnType<DesignerInstance['getTemplate']> | null;
  setData: DesignerInstance['setData'];
  setDataDescriptions: DesignerInstance['setDataDescriptions'];
  setLocale: DesignerInstance['setLocale'];
  setMode: DesignerInstance['setMode'];
  navigateToEvent: DesignerInstance['navigateToEvent'];
  undo: () => void;
  redo: () => void;
  save: () => void;
  saveAsJson: () => void;
  open: () => void;
}

export type DesignerRef = ReportDesignerRef;

export const ReportDesigner = forwardRef<ReportDesignerRef, ReportDesignerProps>(function ReportDesigner(props, ref) {
  const {
    template,
    data,
    dataDescriptions,
    subreports,
    onTemplateChange,
    onSave,
    showClose,
    onClose,
    enableCharts,
    locale,
    expressionExtensions,
    expressionVariables,
    expressionFunctions,
    eventNavigationTarget,
    className,
    store,
    style,
    onReady,
  } = props;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<DesignerInstance | null>(null);
  const mountedRef = useRef(false);
  const callbacksRef = useRef({
    onTemplateChange,
    onSave,
    onClose,
    onReady,
  });

  callbacksRef.current = {
    onTemplateChange,
    onSave,
    onClose,
    onReady,
  };

  useImperativeHandle(ref, () => ({
    get instance() {
      return instanceRef.current;
    },
    get store() {
      return instanceRef.current?.store ?? null;
    },
    setTemplate: (next) => instanceRef.current?.setTemplate(next),
    getTemplate: () => instanceRef.current?.getTemplate() ?? null,
    setData: (next) => instanceRef.current?.setData(next),
    setDataDescriptions: (next) => instanceRef.current?.setDataDescriptions(next),
    setLocale: (next) => instanceRef.current?.setLocale(next),
    setMode: (next) => instanceRef.current?.setMode(next),
    navigateToEvent: (target) => instanceRef.current?.navigateToEvent(target),
    undo: () => instanceRef.current?.undo(),
    redo: () => instanceRef.current?.redo(),
    save: () => instanceRef.current?.save(),
    saveAsJson: () => instanceRef.current?.saveAsJson(),
    open: () => instanceRef.current?.open(),
  }), []);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const designer = createDesigner(container, {
      template,
      data,
      dataDescriptions,
      subreports,
      showClose,
      enableCharts,
      locale,
      expressionExtensions,
      expressionVariables,
      expressionFunctions,
      eventNavigationTarget,
      className,
      store,
      onTemplateChange: (next) => callbacksRef.current.onTemplateChange?.(next),
      onSave: onSave ? (tpl) => callbacksRef.current.onSave?.(tpl) : undefined,
      onClose: () => callbacksRef.current.onClose?.(),
    });
    instanceRef.current = designer;
    mountedRef.current = true;
    callbacksRef.current.onReady?.(designer);

    return () => {
      mountedRef.current = false;
      designer.destroy();
      instanceRef.current = null;
    };
    // Mount once per host element; prop updates flow through instance.update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mountedRef.current || !instanceRef.current) return;
    const current = instanceRef.current.getTemplate();
    instanceRef.current.update({
      template: template === current ? undefined : template,
      data,
      dataDescriptions,
      subreports,
      showClose,
      enableCharts,
      locale,
      expressionExtensions,
      expressionVariables,
      expressionFunctions,
      eventNavigationTarget,
      className,
      onSave: onSave ? (tpl) => callbacksRef.current.onSave?.(tpl) : undefined,
    });
  }, [
    template,
    data,
    dataDescriptions,
    subreports,
    showClose,
    enableCharts,
    locale,
    expressionExtensions,
    expressionVariables,
    expressionFunctions,
    eventNavigationTarget,
    className,
    onSave,
  ]);

  return (
    <div
      ref={hostRef}
      data-report-designer-react-designer=""
      style={{ width: '100%', height: '100%', minHeight: 0, ...style }}
    />
  );
});

export const Designer = ReportDesigner;
