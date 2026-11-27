import { afterEach } from 'vitest';
import { createViewer, type ViewerInstance, type ViewerOptions } from '../components/viewer';
import { createRenderDocumentView, type RenderDocumentViewInstance, type RenderDocumentViewOptions } from '../renderers/dom/renderDocumentView';
import { createEventLogPanel, type EventLogPanelInstance, type EventLogPanelOptions } from '../components/eventLogPanel';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
  document.body.innerHTML = '';
});

export function mountViewerForTest(options: ViewerOptions): { container: HTMLDivElement; instance: ViewerInstance } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const instance = createViewer(container, options);
  cleanups.push(() => {
    instance.destroy();
    container.remove();
  });
  return { container, instance };
}

export function mountDocumentViewForTest(
  options: RenderDocumentViewOptions,
): { container: HTMLDivElement; instance: RenderDocumentViewInstance } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const instance = createRenderDocumentView(container, options);
  cleanups.push(() => {
    instance.destroy();
    container.remove();
  });
  return { container, instance };
}

export function mountEventLogPanelForTest(
  options: EventLogPanelOptions,
): { container: HTMLDivElement; instance: EventLogPanelInstance } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const instance = createEventLogPanel(options);
  container.appendChild(instance.element);
  cleanups.push(() => {
    instance.destroy();
    container.remove();
  });
  return { container, instance };
}
