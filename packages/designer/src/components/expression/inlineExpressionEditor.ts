import type { DataSource } from '@report-designer/core';
import type { DesignerI18n } from '../../i18n';
import { formatDataFieldExpression, formatDataFieldLabel } from '../../data-source-fields';
import { h } from '../../ui/dom';
import { createButton, createTextArea } from '../../ui/controls';

export interface InlineExpressionEditorOptions {
  value: string;
  dataSources: DataSource[];
  i18n: DesignerI18n;
  onChange: (value: string) => void;
}

function isExpressionValid(value: string): boolean {
  let balance = 0;
  for (const char of value) {
    if (char === '{') balance += 1;
    if (char === '}') balance -= 1;
    if (balance < 0) return false;
  }
  return balance === 0;
}

export function createInlineExpressionEditor(options: InlineExpressionEditorOptions): HTMLDivElement {
  const { dataSources, i18n, onChange } = options;
  const t = i18n.t;
  let currentValue = options.value;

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
    const valid = isExpressionValid(currentValue);
    statusEl.textContent = valid ? t('expressionEditor.inline.valid') : t('expressionEditor.inline.invalid');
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

  const append = (snippet: string) => {
    currentValue = `${currentValue}${snippet}`;
    textarea.value = currentValue;
    updateStatus();
    onChange(currentValue);
  };

  const fieldRow = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } });
  for (const source of dataSources) {
    for (const field of source.schema ?? source.fields ?? []) {
      fieldRow.appendChild(
        createButton({
          label: formatDataFieldLabel(source.id, field.name),
          onClick: () => append(formatDataFieldExpression(source.id, field.name)),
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
          append(`SUM(${formatDataFieldExpression(numericField.source.id, numericField.field.name)})`);
        }
      },
    }),
  );
  helperRow.appendChild(createButton({ label: '{PageNumber}', onClick: () => append('{PageNumber}') }));
  helperRow.appendChild(createButton({ label: '{TotalPages}', onClick: () => append('{TotalPages}') }));

  updateStatus();

  root.appendChild(textarea);
  root.appendChild(fieldRow);
  root.appendChild(helperRow);
  root.appendChild(statusEl);
  root.appendChild(h('span', { className: 'rd-ui-tag rd-ui-tag-blue', text: t('expressionEditor.inline.syntax'), style: { alignSelf: 'flex-start' } }));

  return root;
}
