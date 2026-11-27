import type { FontConfig, ReportFontOption } from '@report-designer/core';
import { h } from '../../ui/dom';
import { createButton, createColorPicker, createFormItem, createNumberInput, createSelect } from '../../ui/controls';

export type FontField = 'family' | 'size' | 'color' | 'bold' | 'italic' | 'underline' | 'strikethrough';

const ALL_FIELDS: FontField[] = ['family', 'size', 'color', 'bold', 'italic', 'underline', 'strikethrough'];

export interface FontEditorLabels {
  fontFamily: string;
  fontSize: string;
  textColor: string;
  bold: string;
  italic: string;
  underline: string;
  strike: string;
}

export interface FontEditorOptions {
  value: FontConfig;
  onChange: (next: FontConfig) => void;
  reportFontOptions: ReportFontOption[];
  fields?: FontField[];
  sizeRange?: [number, number];
  disabled?: boolean | ((field: FontField) => boolean);
  labels: FontEditorLabels;
  ariaLabels?: Partial<FontEditorLabels>;
}

export function createFontEditor(options: FontEditorOptions): HTMLDivElement {
  const {
    value,
    onChange,
    reportFontOptions,
    fields = ALL_FIELDS,
    sizeRange = [6, 72],
    disabled = false,
    labels,
    ariaLabels,
  } = options;
  const active = new Set(fields);
  const isDisabled = (field: FontField) => (typeof disabled === 'function' ? disabled(field) : disabled);
  const update = (field: keyof FontConfig, next: unknown) => onChange({ ...value, [field]: next });

  const form = h('div', { className: 'rd-ui-form' });

  if (active.has('family')) {
    form.appendChild(
      createFormItem(
        labels.fontFamily,
        createSelect({
          ariaLabel: ariaLabels?.fontFamily ?? labels.fontFamily,
          value: value.family || undefined,
          allowClear: true,
          disabled: isDisabled('family'),
          options: reportFontOptions.map(opt => ({ value: opt.value, label: opt.label, fontFamily: opt.fontFamily })),
          onChange: v => update('family', v ?? ''),
        }),
      ),
    );
  }

  if (active.has('size')) {
    form.appendChild(
      createFormItem(
        labels.fontSize,
        createNumberInput({
          ariaLabel: ariaLabels?.fontSize ?? labels.fontSize,
          value: value.size,
          min: sizeRange[0],
          max: sizeRange[1],
          disabled: isDisabled('size'),
          onChange: v => update('size', v ?? sizeRange[0]),
        }),
      ),
    );
  }

  if (active.has('color')) {
    form.appendChild(
      createFormItem(
        labels.textColor,
        createColorPicker({
          ariaLabel: ariaLabels?.textColor ?? labels.textColor,
          value: value.color || '#000000',
          disabled: isDisabled('color'),
          onChange: color => update('color', color),
        }),
      ),
    );
  }

  if (active.has('bold') || active.has('italic') || active.has('underline') || active.has('strikethrough')) {
    const row = h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } });
    if (active.has('bold')) {
      row.appendChild(
        createButton({
          ariaLabel: ariaLabels?.bold ?? labels.bold,
          title: labels.bold,
          icon: 'bold',
          variant: value.bold ? 'primary' : 'default',
          disabled: isDisabled('bold'),
          style: { minWidth: 30 },
          onClick: () => update('bold', !value.bold),
        }),
      );
    }
    if (active.has('italic')) {
      row.appendChild(
        createButton({
          ariaLabel: ariaLabels?.italic ?? labels.italic,
          title: labels.italic,
          icon: 'italic',
          variant: value.italic ? 'primary' : 'default',
          disabled: isDisabled('italic'),
          style: { minWidth: 30 },
          onClick: () => update('italic', !value.italic),
        }),
      );
    }
    if (active.has('underline')) {
      row.appendChild(
        createButton({
          ariaLabel: ariaLabels?.underline ?? labels.underline,
          title: labels.underline,
          icon: 'underline',
          variant: value.underline ? 'primary' : 'default',
          disabled: isDisabled('underline'),
          style: { minWidth: 30 },
          onClick: () => update('underline', !value.underline),
        }),
      );
    }
    if (active.has('strikethrough')) {
      row.appendChild(
        createButton({
          ariaLabel: ariaLabels?.strike ?? labels.strike,
          title: labels.strike,
          icon: 'strike',
          variant: value.strikethrough ? 'primary' : 'default',
          disabled: isDisabled('strikethrough'),
          style: { minWidth: 30 },
          onClick: () => update('strikethrough', !value.strikethrough),
        }),
      );
    }
    form.appendChild(createFormItem(labels.bold === 'Bold' ? 'Style' : '字形', row));
  }

  return form;
}
