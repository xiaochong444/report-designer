import type { BorderConfig, Padding } from '@report-designer/core';
import { applyStyles, h } from '../../ui/dom';
import { createButton, createCheckbox, createColorPicker, createFormItem, createNumberInput, createSelect } from '../../ui/controls';

type Side = keyof BorderConfig['sides'];

const SIDE_ORDER: Side[] = ['top', 'right', 'bottom', 'left'];

export interface BoxSideLabels {
  top: string;
  right: string;
  bottom: string;
  left: string;
}

export interface BorderEditorLabels {
  style: string;
  inherit?: string;
  reset?: string;
  none: string;
  solid: string;
  dashed: string;
  dotted: string;
  double: string;
  width: string;
  color: string;
  sides: string;
  sideLabels: BoxSideLabels;
  sideAriaLabels?: BoxSideLabels;
  sideHint?: string;
}

export interface PaddingEditorLabels {
  title: string;
  top: string;
  right: string;
  bottom: string;
  left: string;
  ariaTop: string;
  ariaRight: string;
  ariaBottom: string;
  ariaLeft: string;
}

export const DEFAULT_BOX_BORDER: BorderConfig = {
  style: 'none',
  width: 0,
  color: '#000000',
  sides: { top: false, right: false, bottom: false, left: false },
};

export const DEFAULT_BOX_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 };

const DEFAULT_BORDER_WIDTH = 0.2;
const DEFAULT_BORDER_COLOR = '#000000';
const FULL_BORDER_SIDES: BorderConfig['sides'] = { top: true, right: true, bottom: true, left: true };

export function hasAnyBorderSide(sides?: BorderConfig['sides']): boolean {
  return SIDE_ORDER.some(side => Boolean(sides?.[side]));
}

export function mergeBorderValue(value?: BorderConfig): BorderConfig {
  return {
    ...DEFAULT_BOX_BORDER,
    ...value,
    sides: { ...DEFAULT_BOX_BORDER.sides, ...(value?.sides ?? {}) },
  };
}

export function mergePaddingValue(value?: Padding): Padding {
  return { ...DEFAULT_BOX_PADDING, ...(value ?? {}) };
}

export function createBorderEditor(options: {
  value?: BorderConfig;
  inherited?: BorderConfig;
  labels: BorderEditorLabels;
  onChange: (value: BorderConfig | undefined) => void;
  disabled?: (path: string) => boolean;
  formatWidth?: (value: number) => number | string;
  parseWidth?: (value: number | string | null | undefined, fallback: number) => number;
  minWidth?: number | string;
  maxWidth?: number | string;
  step?: number | string;
}): HTMLDivElement {
  const {
    value,
    inherited,
    labels,
    onChange,
    disabled,
    formatWidth = v => v,
    parseWidth = (next, fallback) => Number(next ?? fallback),
    minWidth = 0,
    maxWidth,
    step = 0.1,
  } = options;

  const ownBorder = value ? mergeBorderValue(value) : undefined;
  const inheritedBorder = inherited ? mergeBorderValue(inherited) : undefined;
  const effectiveBorder = ownBorder ?? inheritedBorder ?? DEFAULT_BOX_BORDER;
  const seed = ownBorder ?? inheritedBorder ?? {
    ...DEFAULT_BOX_BORDER,
    style: 'solid' as const,
    width: DEFAULT_BORDER_WIDTH,
    color: DEFAULT_BORDER_COLOR,
    sides: { ...FULL_BORDER_SIDES },
  };
  const styleLocked = Boolean(disabled?.('border.style'));

  const updateBorder = (updates: Partial<BorderConfig>) => {
    const nextSides = { ...seed.sides, ...(updates.sides ?? {}) };
    const nextStyle = updates.style ?? seed.style;
    const nextWidth = updates.width ?? seed.width;
    const nextColor = updates.color ?? seed.color;
    onChange({
      ...seed,
      ...updates,
      style: nextStyle,
      width: nextWidth,
      color: nextColor || DEFAULT_BORDER_COLOR,
      sides: nextSides,
    });
  };

  const selectStyle = (style: BorderConfig['style']) => {
    if (style === 'none') {
      onChange({ ...DEFAULT_BOX_BORDER, color: seed.color || DEFAULT_BORDER_COLOR, style: 'none' });
      return;
    }
    updateBorder({
      style,
      width: seed.width > 0 ? seed.width : DEFAULT_BORDER_WIDTH,
      color: seed.color || DEFAULT_BORDER_COLOR,
      sides: hasAnyBorderSide(seed.sides) ? seed.sides : { ...FULL_BORDER_SIDES },
    });
  };

  const toggleSide = (side: Side, checked: boolean) => {
    const nextSides = { ...effectiveBorder.sides, [side]: checked };
    if (checked) {
      updateBorder({
        style: seed.style === 'none' ? 'solid' : seed.style,
        width: seed.width > 0 ? seed.width : DEFAULT_BORDER_WIDTH,
        color: seed.color || DEFAULT_BORDER_COLOR,
        sides: nextSides,
      });
    } else if (!hasAnyBorderSide(nextSides)) {
      onChange({
        ...DEFAULT_BOX_BORDER,
        color: seed.color || DEFAULT_BORDER_COLOR,
        style: 'none',
        width: 0,
        sides: nextSides,
      });
    } else {
      updateBorder({ sides: nextSides });
    }
  };

  const root = h('div', { className: 'rd-ui-form' });

  // Quick 1-click presets for common border setups
  const presetRow = h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } });
  presetRow.append(
    createButton({
      label: labels.solid === 'Solid' ? 'All' : '全框',
      disabled: styleLocked,
      style: { height: 22, padding: '0 7px', fontSize: 11 },
      onClick: () => updateBorder({
        style: seed.style === 'none' ? 'solid' : seed.style,
        width: seed.width > 0 ? seed.width : DEFAULT_BORDER_WIDTH,
        color: seed.color || DEFAULT_BORDER_COLOR,
        sides: { top: true, right: true, bottom: true, left: true },
      }),
    }),
    createButton({
      label: labels.solid === 'Solid' ? 'Bottom' : '底边',
      disabled: styleLocked,
      style: { height: 22, padding: '0 7px', fontSize: 11 },
      onClick: () => updateBorder({
        style: seed.style === 'none' ? 'solid' : seed.style,
        width: seed.width > 0 ? seed.width : DEFAULT_BORDER_WIDTH,
        color: seed.color || DEFAULT_BORDER_COLOR,
        sides: { top: false, right: false, bottom: true, left: false },
      }),
    }),
    createButton({
      label: labels.none,
      disabled: styleLocked,
      style: { height: 22, padding: '0 7px', fontSize: 11 },
      onClick: () => selectStyle('none'),
    }),
  );
  root.appendChild(createFormItem(labels.solid === 'Solid' ? 'Preset' : '快速预设', presetRow));

  root.appendChild(
    createFormItem(
      labels.style,
      createSelect({
        ariaLabel: labels.style,
        value: value?.style,
        placeholder: labels.inherit ? `${labels.inherit}${inheritedBorder ? ` (${inheritedBorder.style})` : ''}` : undefined,
        disabled: styleLocked,
        options: [
          { value: 'none', label: labels.none },
          { value: 'solid', label: labels.solid },
          { value: 'dashed', label: labels.dashed },
          { value: 'dotted', label: labels.dotted },
          { value: 'double', label: labels.double },
        ],
        onChange: style => {
          if (style) selectStyle(style as BorderConfig['style']);
        },
      }),
    ),
  );

  if ((labels.reset ?? labels.inherit) && value) {
    root.appendChild(
      h(
        'div',
        { style: { marginTop: -2, marginBottom: 4 } },
        createButton({
          ariaLabel: labels.reset ?? labels.inherit,
          label: labels.reset ?? labels.inherit,
          variant: 'link',
          disabled: styleLocked,
          onClick: () => onChange(undefined),
        }),
      ),
    );
  }

  root.appendChild(
    createFormItem(
      labels.width,
      createNumberInput({
        ariaLabel: labels.width,
        value: value?.width == null ? undefined : formatWidth(value.width),
        placeholder: inheritedBorder ? String(formatWidth(inheritedBorder.width)) : undefined,
        disabled: disabled?.('border.width'),
        min: minWidth,
        max: maxWidth,
        step,
        onChange: next => {
          const parsedWidth = parseWidth(next, seed.width);
          updateBorder({
            width: parsedWidth,
            ...(parsedWidth > 0 && seed.style === 'none'
              ? { style: 'solid', sides: hasAnyBorderSide(seed.sides) ? seed.sides : { ...FULL_BORDER_SIDES } }
              : {}),
          });
        },
      }),
    ),
  );

  root.appendChild(
    createFormItem(
      labels.color,
      createColorPicker({
        ariaLabel: labels.color,
        value: value?.color,
        placeholderColor: inheritedBorder?.color,
        allowClear: false,
        disabled: disabled?.('border.color'),
        onChange: color => {
          if (!color) return;
          updateBorder({
            color,
            ...(seed.style === 'none'
              ? { style: 'solid', width: seed.width > 0 ? seed.width : DEFAULT_BORDER_WIDTH, sides: hasAnyBorderSide(seed.sides) ? seed.sides : { ...FULL_BORDER_SIDES } }
              : {}),
          });
        },
      }),
    ),
  );

  const sidesRow = h('div', {
    attrs: { 'data-testid': 'border-editor-sides' },
    style: { display: 'flex', flexWrap: 'nowrap', gap: 8, alignItems: 'center', whiteSpace: 'nowrap' },
  });
  for (const side of SIDE_ORDER) {
    sidesRow.appendChild(
      createCheckbox({
        checked: Boolean(effectiveBorder.sides?.[side]),
        label: labels.sideLabels[side],
        ariaLabel: labels.sideAriaLabels?.[side] ?? labels.sideLabels[side],
        disabled: disabled?.(`border.sides.${side}`),
        onChange: checked => toggleSide(side, checked),
      }),
    );
  }
  root.appendChild(createFormItem(labels.sides, sidesRow));

  if (labels.sideHint) {
    root.appendChild(h('div', { text: labels.sideHint, style: { color: '#6b7280', fontSize: 11 } }));
  }

  const previewBorder = effectiveBorder;
  const previewValue = previewBorder.style !== 'none' && previewBorder.width > 0
    ? `${previewBorder.width}mm ${previewBorder.style} ${previewBorder.color}`
    : '1px solid #eee';
  const preview = h('div', { style: { width: 60, height: 36, margin: '6px auto 0' } });
  applyStyles(preview, {
    borderTop: previewBorder.sides.top ? previewValue : '1px solid #eee',
    borderRight: previewBorder.sides.right ? previewValue : '1px solid #eee',
    borderBottom: previewBorder.sides.bottom ? previewValue : '1px solid #eee',
    borderLeft: previewBorder.sides.left ? previewValue : '1px solid #eee',
  });
  root.appendChild(preview);

  return root;
}

export function createPaddingEditor(options: {
  value?: Padding;
  labels: PaddingEditorLabels;
  onChange: (value: Padding | undefined) => void;
  disabled?: (path: string) => boolean;
  formatValue?: (value: number) => number | string;
  parseValue?: (value: number | string | null | undefined, fallback: number) => number;
  min?: number | string;
  step?: number | string;
}): HTMLDivElement {
  const {
    value,
    labels,
    onChange,
    disabled,
    formatValue = v => v,
    parseValue = (next, fallback) => Number(next ?? fallback),
    min = 0,
    step = 0.1,
  } = options;

  const updateField = (field: keyof Padding, next: number | null) => {
    const padding = { ...(value ?? {}) } as Partial<Padding>;
    if (next === null || next === undefined) {
      delete padding[field];
    } else {
      padding[field] = parseValue(next, value?.[field] ?? 0);
    }
    onChange(Object.keys(padding).length > 0 ? (padding as Padding) : undefined);
  };

  const root = h('div', { className: 'rd-ui-form' });
  root.appendChild(h('div', { text: labels.title, style: { fontSize: 12, color: '#6b7280', fontWeight: 600 } }));

  const fields: Array<{ key: keyof Padding; label: string; aria: string }> = [
    { key: 'top', label: labels.top, aria: labels.ariaTop },
    { key: 'right', label: labels.right, aria: labels.ariaRight },
    { key: 'bottom', label: labels.bottom, aria: labels.ariaBottom },
    { key: 'left', label: labels.left, aria: labels.ariaLeft },
  ];

  for (const field of fields) {
    root.appendChild(
      createFormItem(
        field.label,
        createNumberInput({
          ariaLabel: field.aria,
          value: value?.[field.key] == null ? undefined : formatValue(value[field.key]),
          disabled: disabled?.(`padding.${field.key}`),
          min,
          step,
          onChange: next => updateField(field.key, next),
        }),
      ),
    );
  }
  return root;
}
