import type { ReportTemplate } from '@report-designer/core';

export type DesignerSaveHandler = (template: ReportTemplate) => void | Promise<void>;

export interface SaveTemplateOptions {
  onSuccess?: () => void;
  onError?: (error: unknown) => void;
}

function downloadAsJson(template: ReportTemplate): void {
  const json = JSON.stringify(template, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${template.name || 'report'}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export function saveTemplate(
  template: ReportTemplate,
  onSave?: DesignerSaveHandler,
  options?: SaveTemplateOptions,
): Promise<boolean> {
  if (onSave) {
    try {
      const result = onSave(template);
      return Promise.resolve(result)
        .then(() => {
          options?.onSuccess?.();
          return true;
        })
        .catch((error) => {
          options?.onError?.(error);
          return false;
        });
    } catch (error) {
      options?.onError?.(error);
      return Promise.resolve(false);
    }
  }

  try {
    downloadAsJson(template);
    options?.onSuccess?.();
    return Promise.resolve(true);
  } catch (error) {
    options?.onError?.(error);
    return Promise.resolve(false);
  }
}

/** Always writes the template out as a local JSON file, ignoring the host save handler. */
export function saveTemplateAsJson(template: ReportTemplate) {
  downloadAsJson(template);
}
