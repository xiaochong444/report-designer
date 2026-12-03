import { formatValue } from '@report-designer/core';
import type { TextFormatConfig, TextFormatType } from '@report-designer/core';
import type { DesignerI18n, DesignerMessageKey } from '../i18n';
import { h } from '../ui/dom';
import { createInput, createNumberInput, createSelect, createSwitch } from '../ui/controls';

export interface TextFormatEditorOptions {
  value?: TextFormatConfig;
  onChange: (value: TextFormatConfig) => void;
  i18n: DesignerI18n;
  disabled?: boolean;
  isFieldDisabled?: (path: string) => boolean;
  labelWidth?: number;
}

const DATE_FORMAT_OPTIONS = [
  'yyyy-MM-dd',
  'yyyy/MM/dd',
  'MM/dd/yyyy',
  'dd/MM/yyyy',
  'yyyy.MM.dd',
];

const TIME_FORMAT_OPTIONS = [
  'HH:mm',
  'HH:mm:ss',
];

function createDefaultFormat(
  type: TextFormatType = 'none',
  t?: (key: DesignerMessageKey) => string,
): TextFormatConfig {
  switch (type) {
    case 'text':
      return { type, textTransform: 'none', trimText: false };
    case 'number':
      return {
        type,
        decimalDigits: 2,
        decimalSeparator: '.',
        useGroupSeparator: true,
        groupSeparator: ',',
        groupSize: 3,
        useAbbreviation: false,
        positivePattern: 'plain',
        negativePattern: 'minus',
      };
    case 'currency':
      return {
        type,
        decimalDigits: 2,
        decimalSeparator: '.',
        useGroupSeparator: true,
        groupSeparator: ',',
        groupSize: 3,
        useAbbreviation: false,
        positivePattern: 'plain',
        negativePattern: 'minus',
        currencySymbol: '$',
        currencySymbolPosition: 'prefix',
        currencySpace: false,
      };
    case 'percent':
      return {
        type,
        decimalDigits: 2,
        decimalSeparator: '.',
        useGroupSeparator: false,
        groupSeparator: ',',
        groupSize: 3,
        positivePattern: 'plain',
        negativePattern: 'minus',
        percentMultiplier: 100,
        percentSymbol: '%',
        percentSymbolPosition: 'suffix',
        percentSpace: false,
      };
    case 'date':
      return { type, dateFormat: 'yyyy-MM-dd' };
    case 'time':
      return { type, timeFormat: 'HH:mm:ss' };
    case 'dateTime':
      return { type, dateFormat: 'yyyy-MM-dd', timeFormat: 'HH:mm:ss' };
    case 'boolean':
      return {
        type,
        trueText: t?.('formatEditor.booleanTrueDefault') ?? 'True',
        falseText: t?.('formatEditor.booleanFalseDefault') ?? 'False',
        trueValues: ['true', '1'],
        falseValues: ['false', '0'],
      };
    case 'custom':
      return { type, pattern: '' };
    case 'none':
    default:
      return { type: 'none' };
  }
}

function normalizeFormat(format?: TextFormatConfig, t?: (key: DesignerMessageKey) => string): TextFormatConfig {
  return {
    ...createDefaultFormat(format?.type ?? 'none', t),
    ...format,
  };
}

function isNumericFormat(type: TextFormatType): boolean {
  return type === 'number' || type === 'currency' || type === 'percent';
}

function getPreviewValue(type: TextFormatType, textPreview: string): unknown {
  switch (type) {
    case 'text':
      return textPreview;
    case 'date':
    case 'time':
    case 'dateTime':
      return '2026-05-07T09:08:07Z';
    case 'percent':
      return 0.2567;
    case 'boolean':
      return true;
    default:
      return 1234567.89;
  }
}

function splitList(value: string): string[] {
  return value.split(',').map(item => item.trim()).filter(Boolean);
}

function joinList(value: string[] | undefined): string {
  return value?.join(', ') ?? '';
}

export function createTextFormatEditor(options: TextFormatEditorOptions): HTMLDivElement {
  const { i18n, onChange, disabled = false, isFieldDisabled, labelWidth = 88 } = options;
  const t = i18n.t;
  let format = normalizeFormat(options.value, t);
  const fieldDisabled = (path: string) => disabled || (isFieldDisabled?.(path) ?? false);

  const previewValEl = h('span', {
    text: formatValue(getPreviewValue(format.type, t('formatEditor.previewText')), format) || '-',
    style: { color: 'var(--rd-text, #262626)', fontSize: 12, fontWeight: 600, wordBreak: 'break-all' },
  });

  const refreshPreview = () => {
    const nextPreview = formatValue(getPreviewValue(format.type, t('formatEditor.previewText')), format);
    previewValEl.textContent = nextPreview || '-';
  };

  const updateFormat = (updates: Partial<TextFormatConfig>) => {
    format = { ...format, ...updates };
    refreshPreview();
    onChange(format);
  };

  const changeType = (type: TextFormatType) => {
    const defaults = createDefaultFormat(type, t);
    format = {
      ...defaults,
      nullValue: format.nullValue ?? defaults.nullValue,
      trueText: format.trueText ?? defaults.trueText,
      falseText: format.falseText ?? defaults.falseText,
      pattern: type === 'custom' ? format.pattern ?? '' : defaults.pattern,
    };
    refreshPreview();
    onChange(format);
  };

  const fieldRow = (label: string, control: HTMLElement) => h(
    'div',
    { style: { display: 'grid', gridTemplateColumns: `${labelWidth}px minmax(0, 1fr)`, gap: 10, alignItems: 'center' } },
    h('span', { text: label, style: { fontSize: 12, color: 'var(--rd-muted, #595959)' } }),
    control,
  );

  const root = h('div', {
    attrs: { 'data-testid': 'format-editor' },
    style: { display: 'grid', gap: 8, minWidth: 0, width: '100%' },
  });

  root.appendChild(
    h(
      'div',
      {
        attrs: { 'data-testid': 'format-editor-preview' },
        style: {
          border: '1px solid var(--rd-border, #d9d9d9)',
          borderRadius: 4,
          display: 'grid',
          gap: 4,
          padding: '8px 10px',
          background: 'var(--rd-surface-alt, #fafafa)',
        },
      },
      h('span', { text: t('formatEditor.preview'), style: { color: 'var(--rd-muted, #8c8c8c)', fontSize: 12 } }),
      previewValEl,
    ),
  );

  const fieldsHost = h('div', { style: { display: 'grid', gap: 8, minWidth: 0 } });
  fieldsHost.appendChild(
    fieldRow(
      t('formatEditor.type'),
      createSelect<TextFormatType>({
        ariaLabel: t('formatEditor.type'),
        value: format.type,
        disabled: fieldDisabled('format.type'),
        options: [
          { value: 'none', label: t('formatEditor.none') },
          { value: 'text', label: t('formatEditor.text') },
          { value: 'number', label: t('formatEditor.number') },
          { value: 'currency', label: t('formatEditor.currency') },
          { value: 'date', label: t('formatEditor.date') },
          { value: 'time', label: t('formatEditor.time') },
          { value: 'dateTime', label: t('formatEditor.dateTime') },
          { value: 'percent', label: t('formatEditor.percent') },
          { value: 'boolean', label: t('formatEditor.boolean') },
          { value: 'custom', label: t('formatEditor.custom') },
        ],
        onChange: next => {
          if (next) changeType(next);
        },
      }),
    ),
  );

  if (format.type === 'custom') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.pattern'),
        createInput({
          ariaLabel: t('formatEditor.pattern'),
          value: format.pattern ?? '',
          disabled: fieldDisabled('format.pattern'),
          placeholder: '#,##0.00 / yyyy-MM-dd',
          onChange: pattern => updateFormat({ pattern }),
        }),
      ),
    );
  }

  if (format.type === 'text') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.transform'),
        createSelect({
          ariaLabel: t('formatEditor.transform'),
          value: format.textTransform ?? 'none',
          disabled: fieldDisabled('format.textTransform'),
          options: [
            { value: 'none', label: t('formatEditor.transformNone') },
            { value: 'uppercase', label: t('formatEditor.uppercase') },
            { value: 'lowercase', label: t('formatEditor.lowercase') },
            { value: 'capitalize', label: t('formatEditor.capitalize') },
          ],
          onChange: textTransform => updateFormat({ textTransform: (textTransform ?? 'none') as TextFormatConfig['textTransform'] }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.trimText'),
        createSwitch({
          ariaLabel: t('formatEditor.trimText'),
          checked: format.trimText ?? false,
          disabled: fieldDisabled('format.trimText'),
          onChange: trimText => updateFormat({ trimText }),
        }),
      ),
    );
  }

  if (isNumericFormat(format.type)) {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.decimalDigits'),
        createNumberInput({
          ariaLabel: t('formatEditor.decimalDigits'),
          value: format.decimalDigits ?? 2,
          min: 0,
          max: 8,
          disabled: fieldDisabled('format.decimalDigits'),
          onChange: decimalDigits => updateFormat({ decimalDigits: Number(decimalDigits ?? 0) }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.decimalSeparator'),
        createInput({
          ariaLabel: t('formatEditor.decimalSeparator'),
          value: format.decimalSeparator ?? '.',
          disabled: fieldDisabled('format.decimalSeparator'),
          onChange: decimalSeparator => updateFormat({ decimalSeparator }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.useGroupSeparator'),
        createSwitch({
          ariaLabel: t('formatEditor.useGroupSeparator'),
          checked: format.useGroupSeparator ?? format.type !== 'percent',
          disabled: fieldDisabled('format.useGroupSeparator'),
          onChange: useGroupSeparator => updateFormat({ useGroupSeparator }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.groupSeparator'),
        createInput({
          ariaLabel: t('formatEditor.groupSeparator'),
          value: format.groupSeparator ?? ',',
          disabled: fieldDisabled('format.groupSeparator'),
          onChange: groupSeparator => updateFormat({ groupSeparator }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.groupSize'),
        createNumberInput({
          ariaLabel: t('formatEditor.groupSize'),
          value: format.groupSize ?? 3,
          min: 1,
          max: 9,
          disabled: fieldDisabled('format.groupSize'),
          onChange: groupSize => updateFormat({ groupSize: Number(groupSize ?? 3) }),
        }),
      ),
    );
    if (format.type !== 'percent') {
      fieldsHost.appendChild(
        fieldRow(
          t('formatEditor.useAbbreviation'),
          createSwitch({
            ariaLabel: t('formatEditor.useAbbreviation'),
            checked: format.useAbbreviation ?? false,
            disabled: fieldDisabled('format.useAbbreviation'),
            onChange: useAbbreviation => updateFormat({ useAbbreviation }),
          }),
        ),
      );
    }
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.positivePattern'),
        createSelect({
          ariaLabel: t('formatEditor.positivePattern'),
          value: format.positivePattern ?? 'plain',
          disabled: fieldDisabled('format.positivePattern'),
          options: [
            { value: 'plain', label: t('formatEditor.positivePlain') },
            { value: 'plus', label: t('formatEditor.positivePlus') },
          ],
          onChange: positivePattern => updateFormat({ positivePattern: (positivePattern ?? 'plain') as TextFormatConfig['positivePattern'] }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.negativePattern'),
        createSelect({
          ariaLabel: t('formatEditor.negativePattern'),
          value: format.negativePattern ?? 'minus',
          disabled: fieldDisabled('format.negativePattern'),
          options: [
            { value: 'minus', label: t('formatEditor.negativeMinus') },
            { value: 'parentheses', label: t('formatEditor.negativeParentheses') },
          ],
          onChange: negativePattern => updateFormat({ negativePattern: (negativePattern ?? 'minus') as TextFormatConfig['negativePattern'] }),
        }),
      ),
    );
  }

  if (format.type === 'currency') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.currencySymbol'),
        createInput({
          ariaLabel: t('formatEditor.currencySymbol'),
          value: format.currencySymbol ?? '$',
          disabled: fieldDisabled('format.currencySymbol'),
          onChange: currencySymbol => updateFormat({ currencySymbol }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.currencySymbolPosition'),
        createSelect({
          ariaLabel: t('formatEditor.currencySymbolPosition'),
          value: format.currencySymbolPosition ?? 'prefix',
          disabled: fieldDisabled('format.currencySymbolPosition'),
          options: [
            { value: 'prefix', label: t('formatEditor.prefix') },
            { value: 'suffix', label: t('formatEditor.suffix') },
          ],
          onChange: currencySymbolPosition => updateFormat({ currencySymbolPosition: (currencySymbolPosition ?? 'prefix') as TextFormatConfig['currencySymbolPosition'] }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.currencySpace'),
        createSwitch({
          ariaLabel: t('formatEditor.currencySpace'),
          checked: format.currencySpace ?? false,
          disabled: fieldDisabled('format.currencySpace'),
          onChange: currencySpace => updateFormat({ currencySpace }),
        }),
      ),
    );
  }

  if (format.type === 'percent') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.percentMultiplier'),
        createSelect<number>({
          ariaLabel: t('formatEditor.percentMultiplier'),
          value: format.percentMultiplier ?? 100,
          disabled: fieldDisabled('format.percentMultiplier'),
          options: [
            { value: 100, label: t('formatEditor.percentFraction') },
            { value: 1, label: t('formatEditor.percentWhole') },
          ],
          onChange: percentMultiplier => updateFormat({ percentMultiplier: (percentMultiplier ?? 100) as 1 | 100 }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.percentSymbol'),
        createInput({
          ariaLabel: t('formatEditor.percentSymbol'),
          value: format.percentSymbol ?? '%',
          disabled: fieldDisabled('format.percentSymbol'),
          onChange: percentSymbol => updateFormat({ percentSymbol }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.percentSymbolPosition'),
        createSelect({
          ariaLabel: t('formatEditor.percentSymbolPosition'),
          value: format.percentSymbolPosition ?? 'suffix',
          disabled: fieldDisabled('format.percentSymbolPosition'),
          options: [
            { value: 'prefix', label: t('formatEditor.prefix') },
            { value: 'suffix', label: t('formatEditor.suffix') },
          ],
          onChange: percentSymbolPosition => updateFormat({ percentSymbolPosition: (percentSymbolPosition ?? 'suffix') as TextFormatConfig['percentSymbolPosition'] }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.percentSpace'),
        createSwitch({
          ariaLabel: t('formatEditor.percentSpace'),
          checked: format.percentSpace ?? false,
          disabled: fieldDisabled('format.percentSpace'),
          onChange: percentSpace => updateFormat({ percentSpace }),
        }),
      ),
    );
  }

  if (format.type === 'date' || format.type === 'dateTime') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.dateFormat'),
        createSelect({
          ariaLabel: t('formatEditor.dateFormat'),
          value: format.dateFormat ?? 'yyyy-MM-dd',
          disabled: fieldDisabled('format.dateFormat'),
          options: DATE_FORMAT_OPTIONS.map(item => ({ value: item, label: item })),
          onChange: dateFormat => updateFormat({ dateFormat }),
        }),
      ),
    );
  }

  if (format.type === 'time' || format.type === 'dateTime') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.timeFormat'),
        createSelect({
          ariaLabel: t('formatEditor.timeFormat'),
          value: format.timeFormat ?? 'HH:mm:ss',
          disabled: fieldDisabled('format.timeFormat'),
          options: TIME_FORMAT_OPTIONS.map(item => ({ value: item, label: item })),
          onChange: timeFormat => updateFormat({ timeFormat }),
        }),
      ),
    );
  }

  if (format.type === 'boolean') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.trueText'),
        createInput({
          ariaLabel: t('formatEditor.trueText'),
          value: format.trueText ?? 'True',
          disabled: fieldDisabled('format.trueText'),
          onChange: trueText => updateFormat({ trueText }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.falseText'),
        createInput({
          ariaLabel: t('formatEditor.falseText'),
          value: format.falseText ?? 'False',
          disabled: fieldDisabled('format.falseText'),
          onChange: falseText => updateFormat({ falseText }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.trueValues'),
        createInput({
          ariaLabel: t('formatEditor.trueValues'),
          value: joinList(format.trueValues),
          disabled: fieldDisabled('format.trueValues'),
          placeholder: t('formatEditor.booleanValuesPlaceholder'),
          onChange: raw => updateFormat({ trueValues: splitList(raw) }),
        }),
      ),
    );
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.falseValues'),
        createInput({
          ariaLabel: t('formatEditor.falseValues'),
          value: joinList(format.falseValues),
          disabled: fieldDisabled('format.falseValues'),
          placeholder: t('formatEditor.booleanValuesPlaceholder'),
          onChange: raw => updateFormat({ falseValues: splitList(raw) }),
        }),
      ),
    );
  }

  if (format.type !== 'none') {
    fieldsHost.appendChild(
      fieldRow(
        t('formatEditor.nullValue'),
        createInput({
          ariaLabel: t('formatEditor.nullValue'),
          value: format.nullValue ?? '',
          disabled: fieldDisabled('format.nullValue'),
          placeholder: t('formatEditor.noValuePlaceholder'),
          onChange: nullValue => updateFormat({ nullValue }),
        }),
      ),
    );
  }

  root.appendChild(
    h(
      'div',
      {
        attrs: { 'data-testid': 'format-editor-settings' },
        style: { border: '1px solid #d9d9d9', borderRadius: 4, display: 'grid', gap: 8, minWidth: 0, padding: '8px 10px', background: '#ffffff' },
      },
      h('span', { text: t('formatEditor.settings'), style: { color: '#8c8c8c', fontSize: 12 } }),
      fieldsHost,
    ),
  );

  return root;
}
