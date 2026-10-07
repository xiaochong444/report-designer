// packages/designer/src/components/template-open.ts
import { message, Modal } from 'antd';
import type { ReportTemplate } from '@report-designer/core';
import { validateTemplate } from '@report-designer/core';
import type { DesignerMessageKey } from '../i18n';

export type DesignerTranslate = (key: DesignerMessageKey) => string;

export interface OpenTemplateOptions {
  hasUnsavedChanges?: boolean;
  /** Localizes the built-in prompts; pass the designer's `t` from `useDesignerI18n()`. */
  t?: DesignerTranslate;
  confirmMessage?: string;
  invalidFileMessage?: string;
  parseErrorMessage?: string;
  invalidTemplateMessage?: string;
  fileTooLargeMessage?: string;
}

export interface OpenTemplateMessages {
  confirmMessage: string;
  invalidFileMessage: string;
  parseErrorMessage: string;
  invalidTemplateMessage: string;
  fileTooLargeMessage: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

const PROMPT_KEYS: Record<keyof OpenTemplateMessages, DesignerMessageKey> = {
  confirmMessage: 'template.unsavedConfirm',
  invalidFileMessage: 'template.invalidFile',
  parseErrorMessage: 'template.parseError',
  invalidTemplateMessage: 'template.invalidTemplate',
  fileTooLargeMessage: 'template.fileTooLarge',
};

const PROMPT_DEFAULTS: OpenTemplateMessages = {
  confirmMessage: 'Current template has unsaved changes. Continue?',
  invalidFileMessage: 'Invalid file format. Please select a JSON file.',
  parseErrorMessage: 'Failed to parse JSON file.',
  invalidTemplateMessage: 'Invalid template format.',
  fileTooLargeMessage: 'File is too large (max 10MB).',
};

/** Explicit overrides win, then the localized `t`, then the built-in English text. */
export function resolveOpenTemplateMessages(options: OpenTemplateOptions = {}): OpenTemplateMessages {
  const prompt = (key: keyof OpenTemplateMessages) =>
    options[key] ?? options.t?.(PROMPT_KEYS[key]) ?? PROMPT_DEFAULTS[key];

  return {
    confirmMessage: prompt('confirmMessage'),
    invalidFileMessage: prompt('invalidFileMessage'),
    parseErrorMessage: prompt('parseErrorMessage'),
    invalidTemplateMessage: prompt('invalidTemplateMessage'),
    fileTooLargeMessage: prompt('fileTooLargeMessage'),
  };
}

export function describeValidationFailure(
  baseMessage: string,
  errors: { path: string; message: string }[],
): string {
  const [first] = errors;
  if (!first) return baseMessage;
  const rest = errors.length > 1 ? ` (+${errors.length - 1})` : '';
  return `${baseMessage} ${first.path}: ${first.message}${rest}`;
}

export function openTemplate(
  loadTemplate: (template: ReportTemplate) => void,
  options: OpenTemplateOptions = {},
): void {
  const { hasUnsavedChanges = false } = options;
  const prompts = resolveOpenTemplateMessages(options);

  const doOpen = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';

    input.addEventListener('change', async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;

      if (file.size > MAX_FILE_SIZE) {
        message.error(prompts.fileTooLargeMessage);
        input.remove();
        return;
      }

      try {
        const text = await file.text();

        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          message.error(prompts.parseErrorMessage);
          input.remove();
          return;
        }

        // Validate template structure using core schema validation
        const result = validateTemplate(parsed as ReportTemplate);
        if (!result.valid) {
          message.error(describeValidationFailure(prompts.invalidTemplateMessage, result.errors));
          input.remove();
          return;
        }

        loadTemplate(parsed as ReportTemplate);
      } catch {
        message.error(prompts.invalidFileMessage);
      } finally {
        input.remove();
      }
    });

    document.body.appendChild(input);
    input.click();
  };

  if (hasUnsavedChanges) {
    Modal.confirm({
      content: prompts.confirmMessage,
      okText: options.t ? options.t('common.ok') : 'Yes',
      cancelText: options.t ? options.t('common.cancel') : 'No',
      onOk: doOpen,
    });
  } else {
    doOpen();
  }
}
