import React from 'react';
import { Button, Checkbox, ColorPicker, Form, InputNumber, Select, Typography } from 'antd';
import type { BorderConfig, Padding } from '@report-designer/core';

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

export const BorderEditor: React.FC<{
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
}> = ({
  value,
  inherited,
  labels,
  onChange,
  disabled,
  formatWidth = value => value,
  parseWidth = (next, fallback) => Number(next ?? fallback),
  minWidth = 0,
  maxWidth,
  step = 0.1,
}) => {
  const ownBorder = value ? mergeBorderValue(value) : undefined;
  const inheritedBorder = inherited ? mergeBorderValue(inherited) : undefined;
  const seed = ownBorder ?? inheritedBorder ?? {
    ...DEFAULT_BOX_BORDER,
    style: 'solid' as const,
    width: DEFAULT_BORDER_WIDTH,
    color: DEFAULT_BORDER_COLOR,
    sides: { ...FULL_BORDER_SIDES },
  };
  const selectedSides = SIDE_ORDER.filter(side => value?.sides?.[side]);
  const styleLocked = Boolean(disabled?.('border.style'));
  const updateBorder = (updates: Partial<BorderConfig>) => {
    onChange({
      ...seed,
      ...updates,
      sides: { ...seed.sides, ...(updates.sides ?? {}) },
    });
  };
  const selectStyle = (style: BorderConfig['style']) => {
    if (style === 'none') {
      onChange({ ...DEFAULT_BOX_BORDER, style: 'none' });
      return;
    }
    updateBorder({
      style,
      width: seed.width > 0 ? seed.width : DEFAULT_BORDER_WIDTH,
      color: seed.color || DEFAULT_BORDER_COLOR,
      sides: hasAnyBorderSide(seed.sides) ? seed.sides : { ...FULL_BORDER_SIDES },
    });
  };

  return (
    <>
      <Form.Item label={labels.style}>
        <Select
          aria-label={labels.style}
          value={value?.style}
          placeholder={labels.inherit}
          onChange={(style: string) => selectStyle(style as BorderConfig['style'])}
          size="small"
          disabled={styleLocked}
          style={{ width: '100%' }}
          options={[
            { value: 'none', label: labels.none },
            { value: 'solid', label: labels.solid },
            { value: 'dashed', label: labels.dashed },
            { value: 'dotted', label: labels.dotted },
            { value: 'double', label: labels.double },
          ]}
        />
      </Form.Item>
      {(labels.reset ?? labels.inherit) && value ? (
        <div style={{ margin: '-8px 0 8px' }}>
          <Button
            aria-label={labels.reset ?? labels.inherit}
            type="link"
            size="small"
            disabled={styleLocked}
            style={{ padding: 0, height: 'auto', fontSize: 12 }}
            onClick={() => onChange(undefined)}
          >
            {labels.reset ?? labels.inherit}
          </Button>
        </div>
      ) : null}
      <Form.Item label={labels.width}>
        <InputNumber
          aria-label={labels.width}
          value={value?.width == null ? undefined : formatWidth(value.width)}
          placeholder={inheritedBorder ? String(formatWidth(inheritedBorder.width)) : undefined}
          onChange={next => updateBorder({ width: parseWidth(next, seed.width) })}
          size="small"
          disabled={disabled?.('border.width')}
          style={{ width: '100%' }}
          min={minWidth}
          max={maxWidth}
          step={step}
        />
      </Form.Item>
      <Form.Item label={labels.color}>
        <ColorPicker
          aria-label={labels.color}
          size="small"
          value={value?.color}
          onChange={color => updateBorder({ color: color.toHexString() })}
          disabled={disabled?.('border.color')}
        />
      </Form.Item>
      <Form.Item label={labels.sides}>
        <Checkbox.Group
          value={selectedSides}
          onChange={(values) => {
            const selected = new Set(values as string[]);
            updateBorder({
              sides: {
                top: selected.has('top'),
                right: selected.has('right'),
                bottom: selected.has('bottom'),
                left: selected.has('left'),
              },
            });
          }}
        >
          <div
            data-testid="border-editor-sides"
            style={{
              display: 'flex',
              flexWrap: 'nowrap',
              gap: 8,
              alignItems: 'center',
              whiteSpace: 'nowrap',
            }}
          >
            {SIDE_ORDER.map(side => (
              <span key={side} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Checkbox value={side} aria-label={labels.sideAriaLabels?.[side] ?? labels.sideLabels[side]} disabled={disabled?.(`border.sides.${side}`)} />
                <span aria-hidden="true">{labels.sideLabels[side]}</span>
              </span>
            ))}
          </div>
        </Checkbox.Group>
      </Form.Item>
      {labels.sideHint ? (
        <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginBottom: 8 }}>
          {labels.sideHint}
        </Typography.Text>
      ) : null}
      <div style={{ ...borderPreviewStyle(ownBorder ?? inheritedBorder ?? DEFAULT_BOX_BORDER), width: 60, height: 40, margin: '8px auto 0' }} />
    </>
  );
};

export const PaddingEditor: React.FC<{
  value?: Padding;
  labels: PaddingEditorLabels;
  onChange: (value: Padding | undefined) => void;
  disabled?: (path: string) => boolean;
  formatValue?: (value: number) => number | string;
  parseValue?: (value: number | string | null | undefined, fallback: number) => number;
  min?: number | string;
  step?: number | string;
}> = ({
  value,
  labels,
  onChange,
  disabled,
  formatValue = value => value,
  parseValue = (next, fallback) => Number(next ?? fallback),
  min = 0,
  step = 0.1,
}) => {
  const updateField = (field: keyof Padding, next: number | string | null | undefined) => {
    const padding = { ...(value ?? {}) } as Partial<Padding>;
    if (next === null || next === undefined || next === '') {
      delete padding[field];
    } else {
      padding[field] = parseValue(next, value?.[field] ?? 0);
    }

    onChange(Object.keys(padding).length > 0 ? padding as Padding : undefined);
  };

  return (
    <>
      <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>{labels.title}</div>
      <Form.Item label={labels.top}>
        <InputNumber
          aria-label={labels.ariaTop}
          value={value?.top == null ? undefined : formatValue(value.top)}
          onChange={next => updateField('top', next)}
          size="small"
          disabled={disabled?.('padding.top')}
          style={{ width: '100%' }}
          min={min}
          step={step}
        />
      </Form.Item>
      <Form.Item label={labels.right}>
        <InputNumber
          aria-label={labels.ariaRight}
          value={value?.right == null ? undefined : formatValue(value.right)}
          onChange={next => updateField('right', next)}
          size="small"
          disabled={disabled?.('padding.right')}
          style={{ width: '100%' }}
          min={min}
          step={step}
        />
      </Form.Item>
      <Form.Item label={labels.bottom}>
        <InputNumber
          aria-label={labels.ariaBottom}
          value={value?.bottom == null ? undefined : formatValue(value.bottom)}
          onChange={next => updateField('bottom', next)}
          size="small"
          disabled={disabled?.('padding.bottom')}
          style={{ width: '100%' }}
          min={min}
          step={step}
        />
      </Form.Item>
      <Form.Item label={labels.left}>
        <InputNumber
          aria-label={labels.ariaLeft}
          value={value?.left == null ? undefined : formatValue(value.left)}
          onChange={next => updateField('left', next)}
          size="small"
          disabled={disabled?.('padding.left')}
          style={{ width: '100%' }}
          min={min}
          step={step}
        />
      </Form.Item>
    </>
  );
};

function borderPreviewStyle(border: BorderConfig): React.CSSProperties {
  const value = border.style !== 'none' && border.width > 0
    ? `${border.width}mm ${border.style} ${border.color}`
    : '1px solid #eee';
  return {
    borderTop: border.sides.top ? value : '1px solid #eee',
    borderRight: border.sides.right ? value : '1px solid #eee',
    borderBottom: border.sides.bottom ? value : '1px solid #eee',
    borderLeft: border.sides.left ? value : '1px solid #eee',
  };
}
