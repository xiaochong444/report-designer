import type { DataSource } from '@report-designer/core';
import { createDefaultTemplate } from '@report-designer/core';
import type { DesignerI18n } from '../../i18n';
import { formatDataFieldExpression, formatDataFieldLabel } from '../../data-source-fields';
import { validateReportExpression } from '../../expression/expression-validation';
import { attachExpressionAutocomplete } from './expressionFieldControl';
import { h } from '../../ui/dom';
import { createButton, createTextArea } from '../../ui/controls';

export interface InlineExpressionEditorOptions {
  value: string;
  dataSources: DataSource[];
  i18n: DesignerI18n;
  onChange: (value: string) => void;
}

export function createInlineExpressionEditor(options: InlineExpressionEditorOptions): HTMLDivElement {
  const { dataSources, i18n, onChange } = options;
  const t = i18n.t;
  let currentValue = options.value;

  const syntheticTemplate = {
    ...createDefaultTemplate('Inline'),
    dataSources,
  };

  const findNumericField = () => {
    for (const source of dataSources) {
      const sourceFields = source.schema ?? source.fields ?? [];
      const field = sourceFields.find(item => item.type === 'number') ?? sourceFields[0];
      if (field) return { source, field };
    }
    return null;
  };
  const numericField = findNumericField();

  const root = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10, width: '100%' } });
  const statusEl = h('div', { style: { fontSize: 12 } });

  const updateStatus = () => {
    const errors = validateReportExpression(currentValue, syntheticTemplate).filter(d => d.severity === 'error');
    const valid = errors.length === 0;
    statusEl.textContent = valid ? t('expressionEditor.inline.valid') : `${t('expressionEditor.inline.invalid')}: ${errors[0].message}`;
    statusEl.style.color = valid ? '#16a34a' : '#dc2626';
  };

  const textarea = createTextArea({
    ariaLabel: t('expressionEditor.inline.expression'),
    value: currentValue,
    rows: 4,
    onInput: next => {
      currentValue = next;
      updateStatus();
      onChange(next);
    },
  });

  attachExpressionAutocomplete(textarea, {
    getTemplate: () => syntheticTemplate,
    getDataSources: () => ({}),
    getLocale: () => i18n.locale,
    onValueUpdated: next => {
      currentValue = next;
      updateStatus();
      onChange(next);
    },
  });

  const insertAtCursor = (snippet: string) => {
    const start = textarea.selectionStart ?? currentValue.length;
    const end = textarea.selectionEnd ?? currentValue.length;
    currentValue = `${currentValue.slice(0, start)}${snippet}${currentValue.slice(end)}`;
    textarea.value = currentValue;
    const nextPos = start + snippet.length;
    textarea.focus();
    textarea.setSelectionRange?.(nextPos, nextPos);
    updateStatus();
    onChange(currentValue);
  };

  const fieldRow = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } });
  for (const source of dataSources) {
    for (const field of source.schema ?? source.fields ?? []) {
      fieldRow.appendChild(
        createButton({
          label: formatDataFieldLabel(source.id, field.name),
          onClick: () => insertAtCursor(formatDataFieldExpression(source.id, field.name)),
        }),
      );
    }
  }

  const helperRow = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } });
  helperRow.appendChild(
    createButton({
      label: 'SUM',
      onClick: () => {
        if (numericField) {
          insertAtCursor(`SUM(${formatDataFieldExpression(numericField.source.id, numericField.field.name)})`);
        } else {
          insertAtCursor('SUM()');
        }
      },
    }),
  );
  helperRow.appendChild(createButton({ label: '{PageNumber}', onClick: () => insertAtCursor('{PageNumber}') }));
  helperRow.appendChild(createButton({ label: '{TotalPages}', onClick: () => insertAtCursor('{TotalPages}') }));

  updateStatus();

  root.appendChild(textarea);
  root.appendChild(fieldRow);
  root.appendChild(helperRow);
  root.appendChild(statusEl);
  root.appendChild(h('span', { className: 'rd-ui-tag rd-ui-tag-blue', text: t('expressionEditor.inline.syntax'), style: { alignSelf: 'flex-start' } }));

  return root;
}
