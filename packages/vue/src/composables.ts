import { onBeforeUnmount, onMounted, shallowRef, watch, type MaybeRefOrGetter, type Ref, type ShallowRef, toValue } from 'vue';
import { createViewer, type ViewerInstance, type ViewerOptions } from '@report-designer/viewer';
import { createDesigner, type DesignerInstance, type DesignerOptions } from '@report-designer/designer';

export function useReportViewer(
  containerRef: Ref<HTMLElement | null>,
  options: MaybeRefOrGetter<ViewerOptions>,
): { instance: ShallowRef<ViewerInstance | null> } {
  const instance = shallowRef<ViewerInstance | null>(null);

  onMounted(() => {
    const el = containerRef.value;
    if (!el) return;
    instance.value = createViewer(el, toValue(options));
  });

  watch(
    () => toValue(options),
    (next) => {
      instance.value?.update(next);
    },
    { deep: false },
  );

  onBeforeUnmount(() => {
    instance.value?.destroy();
    instance.value = null;
  });

  return { instance };
}

export function useReportDesigner(
  containerRef: Ref<HTMLElement | null>,
  options: MaybeRefOrGetter<DesignerOptions> = {},
): { instance: ShallowRef<DesignerInstance | null> } {
  const instance = shallowRef<DesignerInstance | null>(null);

  onMounted(() => {
    const el = containerRef.value;
    if (!el) return;
    instance.value = createDesigner(el, toValue(options));
  });

  watch(
    () => toValue(options),
    (next) => {
      if (!instance.value) return;
      const current = instance.value.getTemplate();
      instance.value.update({
        ...next,
        template: next.template === current ? undefined : next.template,
      });
    },
    { deep: false },
  );

  onBeforeUnmount(() => {
    instance.value?.destroy();
    instance.value = null;
  });

  return { instance };
}
