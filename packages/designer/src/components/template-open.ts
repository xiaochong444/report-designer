// packages/designer/src/components/template-open.ts
import { message, Modal } from 'antd';
import type { ReportTemplate } from '@report-designer/core';
import { validateTemplate } from '@report-designer/core';

export interface OpenTemplateOptions {
  hasUnsavedChanges?: boolean;
  confirmMessage?: string;
  invalidFileMessage?: string;
  parseErrorMessage?: string;
  invalidTemplateMessage?: string;
  fileTooLargeMessage?: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export function openTemplate(
  loadTemplate: (template: ReportTemplate) => void,
  options: OpenTemplateOptions = {},
): void {
  const {
    hasUnsavedChanges = false,
    confirmMessage = 'Current template has unsaved changes. Continue?',
    invalidFileMessage = 'Invalid file format. Please select a JSON file.',
    parseErrorMessage = 'Failed to parse JSON file.',
    invalidTemplateMessage = 'Invalid template format.',
    fileTooLargeMessage = 'File is too large (max 10MB).',
  } = options;

  const doOpen = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';

    input.addEventListener('change', async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;

      if (file.size > MAX_FILE_SIZE) {
        message.error(fileTooLargeMessage);
        input.remove();
        return;
      }

      try {
        const text = await file.text();

        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          message.error(parseErrorMessage);
          input.remove();
          return;
        }

        // Validate template structure using core schema validation
        const result = validateTemplate(parsed as ReportTemplate);
        if (!result.valid) {
          message.error(invalidTemplateMessage);
          input.remove();
          return;
        }

        loadTemplate(parsed as ReportTemplate);
      } catch {
        message.error(invalidFileMessage);
      } finally {
        input.remove();
      }
    });

    document.body.appendChild(input);
    input.click();
  };

  if (hasUnsavedChanges) {
    Modal.confirm({
      content: confirmMessage,
      okText: 'Yes',
      cancelText: 'No',
      onOk: doOpen,
    });
  } else {
    doOpen();
  }
}
