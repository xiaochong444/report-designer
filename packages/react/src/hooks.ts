import { useEffect, useRef, useState, type RefObject } from 'react';
import { createViewer, type ViewerInstance, type ViewerOptions } from '@report-designer/viewer';
import { createDesigner, type DesignerInstance, type DesignerOptions } from '@report-designer/designer';

export function useReportViewer(options: ViewerOptions): {
  containerRef: RefObject<HTMLDivElement | null>;
  instance: ViewerInstance | null;
} {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<ViewerInstance | null>(null);
  const [instance, setInstance] = useState<ViewerInstance | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const viewer = createViewer(el, optionsRef.current);
    instanceRef.current = viewer;
    setInstance(viewer);
    return () => {
      viewer.destroy();
      instanceRef.current = null;
      setInstance(null);
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.update(options);
  }, [
    options.template,
    options.data,
    options.className,
    options.subreports,
    options.expressionVariables,
    options.expressionFunctions,
    options.printOptions,
    options.pdfOptions,
    options.locale,
    options.zoom,
    options.currentPage,
  ]);

  return { containerRef, instance };
}

export function useReportDesigner(options: DesignerOptions = {}): {
  containerRef: RefObject<HTMLDivElement | null>;
  instance: DesignerInstance | null;
} {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<DesignerInstance | null>(null);
  const [instance, setInstance] = useState<DesignerInstance | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const designer = createDesigner(el, optionsRef.current);
    instanceRef.current = designer;
    setInstance(designer);
    return () => {
      designer.destroy();
      instanceRef.current = null;
      setInstance(null);
    };
  }, []);

  useEffect(() => {
    const inst = instanceRef.current;
    if (!inst) return;
    const current = inst.getTemplate();
    inst.update({
      ...options,
      template: options.template === current ? undefined : options.template,
    });
  }, [
    options.template,
    options.data,
    options.subreports,
    options.showClose,
    options.locale,
    options.expressionExtensions,
    options.expressionVariables,
    options.expressionFunctions,
    options.eventNavigationTarget,
    options.className,
  ]);

  return { containerRef, instance };
}
