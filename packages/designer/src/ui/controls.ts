import { createIcon, type DesignerIconName } from './icons';
import { applyStyles, h, type ChildNodeLike, type StyleMap } from './dom';

export function resolveDesignerTheme(anchor?: HTMLElement | null): string {
  const scoped = anchor?.closest?.('.rd-designer-shell')?.getAttribute('data-theme');
  if (scoped) return scoped;
  if (typeof document !== 'undefined') {
    const shell = document.querySelector<HTMLElement>('.rd-designer-shell[data-theme]');
    if (shell?.dataset.theme) return shell.dataset.theme;
  }
  return 'light';
}

export function syncOpenPortalThemes(theme: string): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll<HTMLElement>(
    '.rd-ui-modal-backdrop, .rd-ui-menu, .rd-ui-popover, .rd-ui-toast-container, .rd-expr-ac-popover',
  ).forEach(el => {
    el.dataset.theme = theme;
  });
}

export interface ButtonOptions {
  label?: string;
  ariaLabel?: string;
  title?: string;
  icon?: DesignerIconName | HTMLElement | SVGElement;
  variant?: 'default' | 'primary' | 'text' | 'link' | 'dashed';
  size?: 'small' | 'middle';
  danger?: boolean;
  circle?: boolean;
  block?: boolean;
  disabled?: boolean;
  testId?: string;
  className?: string;
  style?: StyleMap;
  onClick?: (event: MouseEvent) => void;
  onMouseDown?: (event: MouseEvent) => void;
}

export function createButton(options: ButtonOptions): HTMLButtonElement {
  const classes = ['rd-ui-btn'];
  if (options.variant && options.variant !== 'default') {
    classes.push(`rd-ui-btn-${options.variant}`);
  }
  if (options.size === 'small') classes.push('rd-ui-btn-sm');
  if (options.danger) classes.push('rd-ui-btn-danger');
  if (options.circle) classes.push('rd-ui-btn-circle');
  if (options.block) classes.push('rd-ui-btn-block');
  if (options.className) classes.push(options.className);

  const btnStyle: StyleMap | undefined = options.size === 'small'
    ? { height: 22, padding: '0 6px', fontSize: 11, ...(options.style ?? {}) }
    : options.style;

  const btn = h('button', {
    className: classes.join(' '),
    title: options.title ?? options.ariaLabel,
    style: btnStyle,
    attrs: {
      type: 'button',
      'aria-label': options.ariaLabel,
      'data-testid': options.testId,
      disabled: options.disabled,
    },
    on: {
      ...(options.onClick ? { click: options.onClick as EventListener } : {}),
      ...(options.onMouseDown ? { mousedown: options.onMouseDown as EventListener } : {}),
    },
  });

  if (options.icon) {
    btn.appendChild(typeof options.icon === 'string' ? createIcon(options.icon) : options.icon);
  }
  if (options.label) {
    btn.appendChild(h('span', { text: options.label }));
  }
  return btn;
}

export interface InputOptions {
  value?: string;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  testId?: string;
  style?: StyleMap;
  onInput?: (value: string) => void;
  onChange?: (value: string) => void;
  onBlur?: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
}

export function createInput(options: InputOptions): HTMLInputElement {
  const input = h('input', {
    className: options.className ? `rd-ui-input ${options.className}` : 'rd-ui-input',
    style: options.style,
    attrs: {
      type: 'text',
      placeholder: options.placeholder,
      'aria-label': options.ariaLabel,
      'data-testid': options.testId,
      disabled: options.disabled,
      readonly: options.readOnly,
    },
  });
  input.value = options.value ?? '';
  if (options.onInput) {
    input.addEventListener('input', () => options.onInput!(input.value));
  }
  if (options.onChange) {
    input.addEventListener('change', () => options.onChange!(input.value));
  }
  if (options.onBlur) {
    input.addEventListener('blur', () => options.onBlur!(input.value));
  }
  if (options.onKeyDown) {
    input.addEventListener('keydown', options.onKeyDown);
  }
  return input;
}

export interface TextAreaOptions {
  value?: string;
  rows?: number;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  style?: StyleMap;
  onInput?: (value: string) => void;
  onChange?: (value: string) => void;
}

export function createTextArea(options: TextAreaOptions): HTMLTextAreaElement {
  const textarea = h('textarea', {
    className: options.className ? `rd-ui-textarea ${options.className}` : 'rd-ui-textarea',
    style: options.style,
    attrs: {
      rows: options.rows ?? 4,
      placeholder: options.placeholder,
      'aria-label': options.ariaLabel,
      disabled: options.disabled,
    },
  });
  textarea.value = options.value ?? '';
  if (options.onInput) {
    textarea.addEventListener('input', () => options.onInput!(textarea.value));
  }
  if (options.onChange) {
    textarea.addEventListener('change', () => options.onChange!(textarea.value));
  }
  return textarea;
}

export interface NumberInputOptions {
  value?: number | string | null;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  style?: StyleMap;
  onChange?: (value: number | null) => void;
}

export function createNumberInput(options: NumberInputOptions): HTMLInputElement {
  const input = h('input', {
    className: 'rd-ui-input',
    style: options.style,
    attrs: {
      type: 'number',
      min: options.min,
      max: options.max,
      step: options.step ?? 'any',
      placeholder: options.placeholder,
      'aria-label': options.ariaLabel,
      disabled: options.disabled,
    },
  });
  input.value = options.value === null || options.value === undefined ? '' : String(options.value);
  if (options.onChange) {
    const emit = () => {
      if (input.value.trim() === '') {
        options.onChange!(null);
        return;
      }
      const parsed = Number(input.value);
      if (Number.isFinite(parsed)) {
        options.onChange!(parsed);
      }
    };
    input.addEventListener('change', emit);
    input.addEventListener('input', emit);
    input.addEventListener('keydown', (ev: KeyboardEvent) => {
      if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && (ev.shiftKey || ev.altKey)) {
        ev.preventDefault();
        const current = Number(input.value) || 0;
        const delta = ev.shiftKey ? 10 : 0.1;
        let next = current + (ev.key === 'ArrowUp' ? delta : -delta);
        if (options.min !== undefined) next = Math.max(Number(options.min), next);
        if (options.max !== undefined) next = Math.min(Number(options.max), next);
        input.value = String(Math.round(next * 100) / 100);
        emit();
      }
    });
  }
  return input;
}

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  disabled?: boolean;
  fontFamily?: string;
  description?: string;
}

export interface SelectOptions<T extends string | number = string> {
  value?: T;
  options: Array<SelectOption<T>>;
  placeholder?: string;
  allowClear?: boolean;
  searchable?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  testId?: string;
  style?: StyleMap;
  onChange?: (value: T | undefined) => void;
}

let activeSelectPopoverClose: (() => void) | null = null;

export function createSelect<T extends string | number = string>(options: SelectOptions<T>): HTMLDivElement {
  let currentValue = options.value;
  let closePopover: (() => void) | null = null;

  const wrap = h('div', {
    className: 'rd-ui-select-wrap',
    style: options.style,
  });

  const valueEl = h('span', { className: 'rd-ui-select-value' });
  const arrowEl = h('span', { className: 'rd-ui-select-arrow' }, createIcon('down', 12));

  const clearBtn = h('span', {
    className: 'rd-ui-select-clear',
    title: 'Clear',
    attrs: { role: 'button', 'aria-label': 'Clear', tabindex: '-1' },
    on: {
      mousedown: (ev: Event) => {
        ev.preventDefault();
        ev.stopPropagation();
      },
      click: (ev: Event) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (options.disabled) return;
        closePopover?.();
        currentValue = undefined;
        syncTrigger();
        options.onChange?.(undefined);
      },
    },
  }, createIcon('close', 10));

  const trigger = h('button', {
    className: 'rd-ui-select-trigger',
    attrs: {
      type: 'button',
      role: 'combobox',
      'aria-haspopup': 'listbox',
      'aria-expanded': 'false',
      'aria-label': options.ariaLabel,
      'data-testid': options.testId,
      disabled: options.disabled,
    },
  }, valueEl, clearBtn, arrowEl);

  const findOption = (val: T | undefined) => (
    val === undefined || val === null
      ? undefined
      : options.options.find(item => String(item.value) === String(val))
  );

  const syncTrigger = () => {
    const matched = findOption(currentValue);
    const hasValue = currentValue !== undefined && currentValue !== null && String(currentValue) !== '';
    const displayText = matched?.label ?? (hasValue ? String(currentValue) : (options.placeholder ?? ''));
    valueEl.textContent = displayText || '\u00A0';
    valueEl.classList.toggle('is-placeholder', !hasValue);
    valueEl.style.fontFamily = matched?.fontFamily ?? '';
    trigger.title = displayText;
    trigger.dataset.value = hasValue ? String(currentValue) : '';
    clearBtn.style.display = (options.allowClear && hasValue && !options.disabled) ? '' : 'none';
  };

  syncTrigger();

  const openPopover = () => {
    if (options.disabled) return;
    if (closePopover) {
      closePopover();
      return;
    }
    activeColorPopoverClose?.();
    activeSelectPopoverClose?.();

    const showSearch = options.searchable ?? options.options.length >= 10;
    const popover = h('div', {
      className: 'rd-ui-popover rd-select-popover',
      attrs: { role: 'listbox', 'aria-label': options.ariaLabel ?? 'Options' },
      dataset: { theme: resolveDesignerTheme(trigger) },
    });

    let query = '';
    let activeIndex = -1;
    let visibleItems: Array<SelectOption<T>> = [];

    const listEl = h('div', { className: 'rd-select-list' });
    let searchInput: HTMLInputElement | null = null;

    if (showSearch) {
      searchInput = h('input', {
        className: 'rd-select-search-input',
        attrs: {
          type: 'text',
          placeholder: '搜索...',
          'aria-label': 'Search options',
        },
      });
      const searchBox = h(
        'div',
        { className: 'rd-select-search' },
        createIcon('search', 12),
        searchInput,
      );
      popover.appendChild(searchBox);
      searchInput.addEventListener('input', () => {
        query = searchInput!.value.trim().toLowerCase();
        renderOptions();
      });
    }

    popover.appendChild(listEl);

    const selectOption = (item: SelectOption<T> | undefined) => {
      if (item?.disabled) return;
      currentValue = item?.value;
      syncTrigger();
      close();
      options.onChange?.(currentValue);
    };

    const syncHighlight = () => {
      const nodes = listEl.querySelectorAll<HTMLElement>('.rd-select-option');
      nodes.forEach((node, idx) => {
        node.classList.toggle('is-highlighted', idx === activeIndex);
      });
      const activeNode = nodes[activeIndex];
      if (activeNode && typeof activeNode.scrollIntoView === 'function') {
        activeNode.scrollIntoView({ block: 'nearest' });
      }
    };

    const renderOptions = () => {
      listEl.textContent = '';
      visibleItems = query
        ? options.options.filter(item => (
            item.label.toLowerCase().includes(query)
            || String(item.value).toLowerCase().includes(query)
            || (item.description?.toLowerCase().includes(query) ?? false)
          ))
        : options.options;

      if (visibleItems.length === 0) {
        listEl.appendChild(h('div', { className: 'rd-select-empty', text: '无匹配项' }));
        activeIndex = -1;
        return;
      }

      activeIndex = visibleItems.findIndex(item => currentValue !== undefined && String(item.value) === String(currentValue));

      visibleItems.forEach((item, idx) => {
        const isSelected = currentValue !== undefined && currentValue !== null && String(item.value) === String(currentValue);
        const labelSpan = h('span', {
          className: 'rd-select-option-label',
          text: item.label,
          style: item.fontFamily ? { fontFamily: item.fontFamily } : undefined,
        });
        const textWrap = item.description
          ? h('span', { className: 'rd-select-option-text' }, labelSpan, h('span', { className: 'rd-select-option-desc', text: item.description }))
          : labelSpan;
        const optEl = h('button', {
          className: `rd-select-option${isSelected ? ' is-selected' : ''}${item.disabled ? ' is-disabled' : ''}`,
          attrs: {
            type: 'button',
            role: 'option',
            'aria-selected': String(isSelected),
            disabled: item.disabled,
          },
          dataset: { value: String(item.value) },
          on: {
            mouseenter: () => {
              if (!item.disabled) {
                activeIndex = idx;
                syncHighlight();
              }
            },
            mousedown: (ev: Event) => {
              ev.preventDefault();
            },
            click: () => selectOption(item),
          },
        }, textWrap, isSelected ? h('span', { className: 'rd-select-option-check' }, createIcon('check', 12)) : null);
        listEl.appendChild(optEl);
      });

      syncHighlight();
    };

    renderOptions();
    document.body.appendChild(popover);

    const rect = trigger.getBoundingClientRect();
    const minWidth = Math.max(rect.width, 112);
    popover.style.minWidth = `${Math.round(minWidth)}px`;
    const popWidth = Math.max(popover.offsetWidth || minWidth, minWidth);
    const popHeight = popover.offsetHeight || Math.min(280, visibleItems.length * 28 + (showSearch ? 44 : 12));
    let left = rect.left;
    let top = rect.bottom + 4;
    const spaceBelow = Math.max(100, window.innerHeight - rect.bottom - 12);
    const spaceAbove = Math.max(100, rect.top - 12);
    if (left + popWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - popWidth - 8);
    }
    if (top + popHeight > window.innerHeight - 8 && spaceAbove > spaceBelow) {
      const clampedHeight = Math.min(popHeight, spaceAbove);
      listEl.style.maxHeight = `${Math.max(80, clampedHeight - (showSearch ? 44 : 12))}px`;
      top = Math.max(8, rect.top - clampedHeight - 4);
    } else if (top + popHeight > window.innerHeight - 8) {
      listEl.style.maxHeight = `${Math.max(80, spaceBelow - (showSearch ? 44 : 12))}px`;
    }
    popover.style.left = `${Math.max(8, left)}px`;
    popover.style.top = `${Math.max(8, top)}px`;

    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');

    if (searchInput) {
      searchInput.focus();
    }

    let closed = false;
    const onOutsideDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (target && (popover.contains(target) || wrap.contains(target))) return;
      close();
    };
    const onScroll = (ev: Event) => {
      const target = ev.target as Node | null;
      if (target && popover.contains(target)) return;
      close();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Tab') {
        close();
        return;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        close();
        trigger.focus();
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (visibleItems.length === 0) return;
        let next = activeIndex;
        for (let step = 0; step < visibleItems.length; step += 1) {
          next = (next + 1) % visibleItems.length;
          if (!visibleItems[next].disabled) {
            activeIndex = next;
            syncHighlight();
            break;
          }
        }
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (visibleItems.length === 0) return;
        let next = activeIndex <= 0 ? visibleItems.length : activeIndex;
        for (let step = 0; step < visibleItems.length; step += 1) {
          next = (next - 1 + visibleItems.length) % visibleItems.length;
          if (!visibleItems[next].disabled) {
            activeIndex = next;
            syncHighlight();
            break;
          }
        }
      } else if (ev.key === 'Enter') {
        if (activeIndex >= 0 && activeIndex < visibleItems.length && !visibleItems[activeIndex].disabled) {
          ev.preventDefault();
          selectOption(visibleItems[activeIndex]);
        }
      }
    };

    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('mousedown', onOutsideDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
      popover.remove();
      trigger.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      if (activeSelectPopoverClose === close) activeSelectPopoverClose = null;
      if (closePopover === close) closePopover = null;
    };

    document.addEventListener('mousedown', onOutsideDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);

    closePopover = close;
    activeSelectPopoverClose = close;
  };

  trigger.addEventListener('click', openPopover);
  trigger.addEventListener('keydown', (ev: KeyboardEvent) => {
    if (options.disabled) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === ' ' || ev.key === 'Enter') {
      if (!closePopover) {
        ev.preventDefault();
        openPopover();
      }
    }
  });

  wrap.appendChild(trigger);
  return wrap;
}

export interface SwitchOptions {
  checked: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}

export function createSwitch(options: SwitchOptions): HTMLButtonElement {
  let checked = Boolean(options.checked);
  const btn = h('button', {
    className: 'rd-ui-switch',
    attrs: {
      type: 'button',
      role: 'switch',
      'aria-checked': String(checked),
      'aria-label': options.ariaLabel,
      disabled: options.disabled,
    },
  });
  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    checked = !checked;
    btn.setAttribute('aria-checked', String(checked));
    options.onChange?.(checked);
  });
  return btn;
}

export interface CheckboxOptions {
  checked: boolean;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}

export function createCheckbox(options: CheckboxOptions): HTMLLabelElement {
  const input = h('input', {
    attrs: {
      type: 'checkbox',
      'aria-label': options.ariaLabel ?? options.label,
      disabled: options.disabled,
    },
  });
  input.checked = Boolean(options.checked);
  input.addEventListener('change', () => options.onChange?.(input.checked));
  return h('label', { className: 'rd-ui-checkbox' }, input, options.label ? h('span', { text: options.label }) : null);
}

export interface ColorPickerOptions {
  value?: string;
  placeholderColor?: string;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  showHexInput?: boolean;
  allowClear?: boolean;
  compactIcon?: 'textColor' | 'fillColor';
  onChange?: (hex: string) => void;
}

const THEME_COLOR_ROWS: string[][] = [
  ['#ffffff', '#f3f4f6', '#d1d5db', '#9ca3af', '#6b7280', '#4b5563', '#374151', '#1f2937', '#111827', '#000000'],
  ['#eff6ff', '#dbeafe', '#93c5fd', '#60a5fa', '#3b82f6', '#2563eb', '#1677ff', '#1d4ed8', '#1e40af', '#1e3a8a'],
  ['#f0fdf4', '#dcfce7', '#86efac', '#4ade80', '#22c55e', '#16a34a', '#15803d', '#166534', '#0d9488', '#115e59'],
  ['#fffbeb', '#fef3c7', '#fde68a', '#fcd34d', '#fbbf24', '#f59e0b', '#d97706', '#ea580c', '#c2410c', '#9a3412'],
  ['#fef2f2', '#fee2e2', '#fca5a5', '#f87171', '#ef4444', '#dc2626', '#b91c1c', '#ec4899', '#a855f7', '#7e22ce'],
];

const STANDARD_COLORS: string[] = [
  '#000000', '#333333', '#666666', '#999999', '#d9d9d9',
  '#1677ff', '#52c41a', '#faad14', '#ff4d4f', '#722ed1',
];

let activeColorPopoverClose: (() => void) | null = null;

function isTransparentColorValue(value?: string): boolean {
  const trimmed = (value ?? '').trim().toLowerCase();
  return !trimmed || trimmed === 'transparent' || trimmed === 'none';
}

function normalizeHexColor(value?: string): string {
  const trimmed = value?.trim() ?? '';
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return '#000000';
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHexColor(hex);
  return [
    parseInt(norm.slice(1, 3), 16),
    parseInt(norm.slice(3, 5), 16),
    parseInt(norm.slice(5, 7), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let hDeg = 0;
  if (delta !== 0) {
    if (max === rn) hDeg = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) hDeg = 60 * ((bn - rn) / delta + 2);
    else hDeg = 60 * ((rn - gn) / delta + 4);
  }
  if (hDeg < 0) hDeg += 360;
  const s = max === 0 ? 0 : delta / max;
  return [hDeg, s, max];
}

function hsvToRgb(hDeg: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((hDeg / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hDeg < 60) [r1, g1, b1] = [c, x, 0];
  else if (hDeg < 120) [r1, g1, b1] = [x, c, 0];
  else if (hDeg < 180) [r1, g1, b1] = [0, c, x];
  else if (hDeg < 240) [r1, g1, b1] = [0, x, c];
  else if (hDeg < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

function openColorPickerPopover(options: {
  anchor: HTMLElement;
  initialValue: string;
  allowClear: boolean;
  onSelect: (hex: string) => void;
  onClose?: () => void;
}): () => void {
  activeSelectPopoverClose?.();
  activeColorPopoverClose?.();

  let currentHex = isTransparentColorValue(options.initialValue)
    ? '#1677ff'
    : normalizeHexColor(options.initialValue);
  let [hue, sat, val] = rgbToHsv(...hexToRgb(currentHex));
  let isEmpty = isTransparentColorValue(options.initialValue);

  const popover = h('div', {
    className: 'rd-ui-popover rd-color-popover',
    attrs: { role: 'dialog', 'aria-label': 'Color Picker', 'data-testid': 'rd-color-popover' },
    dataset: { theme: resolveDesignerTheme(options.anchor) },
  });

  // 1. 2D SV Spectrum Pad
  const svPad = h('div', { className: 'rd-color-sv-pad' });
  const svWhite = h('div', { className: 'rd-color-sv-white' });
  const svBlack = h('div', { className: 'rd-color-sv-black' });
  const svCursor = h('div', { className: 'rd-color-sv-cursor' });
  svPad.append(svWhite, svBlack, svCursor);

  // 2. Hue Slider
  const hueBar = h('div', { className: 'rd-color-hue-bar' });
  const hueThumb = h('div', { className: 'rd-color-hue-thumb' });
  hueBar.appendChild(hueThumb);

  // 3. Preview + Hex + Clear row
  const previewSwatch = h('span', { className: 'rd-color-preview-swatch' });
  const hexField = h('input', {
    className: 'rd-ui-input rd-color-popover-hex',
    attrs: { type: 'text', placeholder: '#000000', 'aria-label': 'Hex Color' },
  });

  const syncVisuals = (emitChange: boolean) => {
    const pureHueHex = rgbToHex(...hsvToRgb(hue, 1, 1));
    svPad.style.backgroundColor = pureHueHex;
    svCursor.style.left = `${Math.round(sat * 1000) / 10}%`;
    svCursor.style.top = `${Math.round((1 - val) * 1000) / 10}%`;
    hueThumb.style.left = `${Math.round((hue / 360) * 1000) / 10}%`;

    if (isEmpty) {
      previewSwatch.style.background = '';
      previewSwatch.classList.add('is-empty');
      hexField.value = '';
    } else {
      previewSwatch.classList.remove('is-empty');
      previewSwatch.style.background = currentHex;
      hexField.value = currentHex;
    }

    popover.querySelectorAll<HTMLButtonElement>('.rd-color-swatch-cell').forEach(btn => {
      btn.classList.toggle('is-active', !isEmpty && btn.dataset.color === currentHex);
    });

    if (emitChange) {
      options.onSelect(isEmpty ? '' : currentHex);
    }
  };

  const applyHexFromPalette = (hex: string, closeAfter = true) => {
    if (isTransparentColorValue(hex)) {
      isEmpty = true;
      syncVisuals(true);
    } else {
      isEmpty = false;
      currentHex = normalizeHexColor(hex);
      [hue, sat, val] = rgbToHsv(...hexToRgb(currentHex));
      syncVisuals(true);
    }
    if (closeAfter) {
      close();
    }
  };

  const bindDrag = (el: HTMLElement, onMove: (clientX: number, clientY: number) => void) => {
    el.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      onMove(ev.clientX, ev.clientY);
      const handleMove = (moveEv: MouseEvent) => onMove(moveEv.clientX, moveEv.clientY);
      const handleUp = () => {
        window.removeEventListener('mousemove', handleMove);
        window.removeEventListener('mouseup', handleUp);
        // Commit final picked color once on pointer release to avoid flooding Undo history
        options.onSelect(isEmpty ? '' : currentHex);
      };
      window.addEventListener('mousemove', handleMove);
      window.addEventListener('mouseup', handleUp);
    });
  };

  bindDrag(svPad, (clientX, clientY) => {
    const rect = svPad.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    sat = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    val = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    isEmpty = false;
    currentHex = rgbToHex(...hsvToRgb(hue, sat, val));
    syncVisuals(false);
  });

  bindDrag(hueBar, (clientX) => {
    const rect = hueBar.getBoundingClientRect();
    if (rect.width <= 0) return;
    hue = Math.max(0, Math.min(359.9, ((clientX - rect.left) / rect.width) * 360));
    isEmpty = false;
    currentHex = rgbToHex(...hsvToRgb(hue, sat, val));
    syncVisuals(false);
  });

  hexField.addEventListener('change', () => {
    const raw = hexField.value.trim();
    if (raw === '' && options.allowClear) {
      applyHexFromPalette('', false);
      return;
    }
    const candidate = raw.startsWith('#') ? raw : `#${raw}`;
    if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(candidate)) {
      applyHexFromPalette(candidate, false);
    }
  });
  hexField.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      hexField.dispatchEvent(new Event('change'));
      close();
    }
  });

  // 4. Theme swatches grid
  const themeGrid = h('div', { className: 'rd-color-swatch-grid' });
  for (const row of THEME_COLOR_ROWS) {
    for (const hex of row) {
      themeGrid.appendChild(
        h('button', {
          className: 'rd-color-swatch-cell',
          title: hex,
          style: { backgroundColor: hex },
          attrs: { type: 'button', 'aria-label': hex },
          dataset: { color: hex },
          on: {
            click: () => applyHexFromPalette(hex, true),
          },
        }),
      );
    }
  }

  // 5. Standard colors row
  const stdGrid = h('div', { className: 'rd-color-swatch-grid rd-color-swatch-row' });
  for (const hex of STANDARD_COLORS) {
    stdGrid.appendChild(
      h('button', {
        className: 'rd-color-swatch-cell',
        title: hex,
        style: { backgroundColor: hex },
        attrs: { type: 'button', 'aria-label': hex },
        dataset: { color: hex },
        on: {
          click: () => applyHexFromPalette(hex, true),
        },
      }),
    );
  }

  const controlsRow = h('div', { className: 'rd-color-popover-footer' }, previewSwatch, hexField);
  if (options.allowClear) {
    controlsRow.appendChild(
      createButton({
        label: '无颜色',
        ariaLabel: 'Clear color',
        variant: 'default',
        style: { height: 24, padding: '0 8px', fontSize: 11 },
        onClick: () => applyHexFromPalette('', true),
      }),
    );
  }

  popover.append(svPad, hueBar, themeGrid, h('div', { className: 'rd-color-popover-sep' }), stdGrid, controlsRow);
  document.body.appendChild(popover);

  // Position relative to anchor & clamp inside viewport
  const rect = options.anchor.getBoundingClientRect();
  const popWidth = 236;
  const popHeight = popover.offsetHeight || 310;
  let left = rect.left;
  let top = rect.bottom + 4;
  if (left + popWidth > window.innerWidth - 8) {
    left = Math.max(8, window.innerWidth - popWidth - 8);
  }
  if (top + popHeight > window.innerHeight - 8) {
    top = Math.max(8, rect.top - popHeight - 4);
  }
  popover.style.left = `${Math.max(8, left)}px`;
  popover.style.top = `${Math.max(8, top)}px`;

  syncVisuals(false);

  let closed = false;
  const onOutsideDown = (ev: MouseEvent) => {
    const target = ev.target as Node | null;
    if (target && (popover.contains(target) || options.anchor.contains(target))) return;
    close();
  };
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      close();
    }
  };
  const onScroll = (ev: Event) => {
    const target = ev.target as Node | null;
    if (target && popover.contains(target)) return;
    close();
  };

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('mousedown', onOutsideDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', close);
    popover.remove();
    if (activeColorPopoverClose === close) {
      activeColorPopoverClose = null;
    }
    options.onClose?.();
  };

  document.addEventListener('mousedown', onOutsideDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', close);

  activeColorPopoverClose = close;
  return close;
}

export function createColorPicker(options: ColorPickerOptions): HTMLDivElement {
  const allowClear = options.allowClear !== false;
  let currentValue = options.value ?? '';

  if (options.compactIcon) {
    const wrap = h('div', { className: 'rd-ui-color-ribbon-wrap' });
    const displayColor = !isTransparentColorValue(currentValue)
      ? normalizeHexColor(currentValue)
      : (options.placeholderColor ?? (options.compactIcon === 'textColor' ? '#111827' : 'transparent'));

    const bar = h('span', {
      className: `rd-ui-color-ribbon-bar${isTransparentColorValue(displayColor) ? ' is-empty' : ''}`,
      style: isTransparentColorValue(displayColor) ? {} : { backgroundColor: displayColor },
    });

    const glyph = options.compactIcon === 'textColor'
      ? h('span', { className: 'rd-ui-color-ribbon-letter', text: 'A' })
      : h('span', { className: 'rd-ui-color-ribbon-fill-box' });

    const btn = h(
      'button',
      {
        className: 'rd-ui-btn rd-ui-color-ribbon-btn',
        title: options.title ?? options.ariaLabel,
        attrs: {
          type: 'button',
          'aria-label': options.ariaLabel,
          disabled: options.disabled,
        },
        on: {
          click: () => {
            if (options.disabled) return;
            openColorPickerPopover({
              anchor: btn,
              initialValue: currentValue,
              allowClear,
              onSelect: (hex) => {
                currentValue = hex;
                if (isTransparentColorValue(hex)) {
                  bar.style.backgroundColor = '';
                  bar.classList.add('is-empty');
                } else {
                  bar.classList.remove('is-empty');
                  bar.style.backgroundColor = normalizeHexColor(hex);
                }
                options.onChange?.(hex);
              },
            });
          },
        },
      },
      h('span', { className: 'rd-ui-color-ribbon-icon' }, glyph, bar),
      createIcon('down', 9),
    );
    wrap.appendChild(btn);
    return wrap;
  }

  const wrap = h('div', { className: 'rd-ui-color-wrap' });
  const swatchEl = h('span', { className: 'rd-ui-color-swatch' });

  const trigger = h(
    'button',
    {
      className: 'rd-ui-color-trigger',
      title: options.title ?? options.ariaLabel,
      attrs: {
        type: 'button',
        'aria-label': options.ariaLabel,
        disabled: options.disabled,
      },
    },
    swatchEl,
    createIcon('down', 9),
  );

  const hexInput = options.showHexInput !== false
    ? h('input', {
      className: 'rd-ui-input rd-ui-color-hex',
      attrs: {
        type: 'text',
        placeholder: options.placeholderColor || '透明',
        'aria-label': options.ariaLabel ? `${options.ariaLabel} hex` : undefined,
        disabled: options.disabled,
      },
    })
    : null;

  const clearBtn = allowClear
    ? h('button', {
      className: 'rd-ui-btn rd-ui-btn-text rd-ui-color-clear',
      title: '清除颜色',
      attrs: { type: 'button', 'aria-label': 'Clear color', disabled: options.disabled },
      on: {
        click: () => {
          if (options.disabled) return;
          currentValue = '';
          syncTrigger();
          options.onChange?.('');
        },
      },
    }, createIcon('close', 10))
    : null;

  const syncTrigger = () => {
    const empty = isTransparentColorValue(currentValue);
    if (empty) {
      if (options.placeholderColor && !isTransparentColorValue(options.placeholderColor)) {
        swatchEl.classList.remove('is-empty');
        swatchEl.style.background = normalizeHexColor(options.placeholderColor);
        swatchEl.style.opacity = '0.55';
      } else {
        swatchEl.classList.add('is-empty');
        swatchEl.style.background = '';
        swatchEl.style.opacity = '1';
      }
      if (hexInput) hexInput.value = '';
      if (clearBtn) clearBtn.style.display = 'none';
    } else {
      swatchEl.classList.remove('is-empty');
      swatchEl.style.background = normalizeHexColor(currentValue);
      swatchEl.style.opacity = '1';
      if (hexInput) hexInput.value = currentValue;
      if (clearBtn) clearBtn.style.display = '';
    }
  };

  trigger.addEventListener('click', () => {
    if (options.disabled) return;
    openColorPickerPopover({
      anchor: trigger,
      initialValue: currentValue || options.placeholderColor || '',
      allowClear,
      onSelect: (hex) => {
        currentValue = hex;
        syncTrigger();
        options.onChange?.(hex);
      },
    });
  });

  if (hexInput) {
    hexInput.addEventListener('change', () => {
      const next = hexInput.value.trim();
      if (next === '') {
        currentValue = '';
        syncTrigger();
        options.onChange?.('');
        return;
      }
      const candidate = next.startsWith('#') ? next : `#${next}`;
      if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(candidate)) {
        currentValue = candidate.toLowerCase();
        syncTrigger();
        options.onChange?.(currentValue);
      } else {
        syncTrigger();
      }
    });
  }

  syncTrigger();
  wrap.appendChild(trigger);
  if (hexInput) wrap.appendChild(hexInput);
  if (clearBtn) wrap.appendChild(clearBtn);
  return wrap;
}

export interface SegmentedOption<T extends string = string> {
  value: T;
  label?: string;
  icon?: DesignerIconName;
  ariaLabel?: string;
  title?: string;
}

export function createSegmented<T extends string = string>(options: {
  value?: T;
  options: Array<SegmentedOption<T>>;
  disabled?: boolean;
  ariaLabel?: string;
  onChange?: (value: T) => void;
}): HTMLDivElement {
  const container = h('div', {
    className: 'rd-ui-segmented',
    attrs: { role: 'radiogroup', 'aria-label': options.ariaLabel },
  });
  for (const item of options.options) {
    const active = item.value === options.value;
    const btn = h('button', {
      className: `rd-ui-segmented-item${active ? ' is-active' : ''}`,
      title: item.title ?? item.ariaLabel ?? item.label,
      attrs: {
        type: 'button',
        role: 'radio',
        'aria-checked': String(active),
        'aria-label': item.ariaLabel ?? item.label,
        disabled: options.disabled,
      },
      on: {
        click: () => {
          if (options.disabled) return;
          options.onChange?.(item.value);
        },
      },
    }, item.icon ? createIcon(item.icon, 13) : null, item.label ? h('span', { text: item.label }) : null);
    container.appendChild(btn);
  }
  return container;
}

export function createFormItem(
  label: string,
  control: ChildNodeLike,
  options: { vertical?: boolean; error?: string | null; style?: StyleMap } = {},
): HTMLDivElement {
  return h(
    'div',
    {
      className: options.vertical ? 'rd-ui-form-item-vertical' : 'rd-ui-form-item',
      style: options.style,
    },
    label ? h('label', { className: 'rd-ui-form-label', text: label, title: label }) : h('span'),
    h('div', { className: 'rd-ui-form-control' }, control),
    options.error ? h('div', { className: 'rd-ui-form-error', text: options.error }) : null,
  );
}

export interface CollapseSection {
  key: string;
  label: string;
  content: HTMLElement;
}

export function createCollapse(
  sections: CollapseSection[],
  openKeys: Set<string>,
  onToggle?: (key: string, open: boolean) => void,
): HTMLDivElement {
  const root = h('div', { className: 'rd-ui-collapse' });
  for (const section of sections) {
    const isOpen = openKeys.has(section.key);
    const item = h('div', {
      className: `rd-ui-collapse-item${isOpen ? ' is-open' : ''}`,
      dataset: { collapseKey: section.key },
    });
    const header = h(
      'button',
      {
        className: 'rd-ui-collapse-header',
        attrs: { type: 'button', 'aria-expanded': String(isOpen) },
        on: {
          click: () => {
            const nextOpen = !item.classList.contains('is-open');
            item.classList.toggle('is-open', nextOpen);
            header.setAttribute('aria-expanded', String(nextOpen));
            if (nextOpen) openKeys.add(section.key);
            else openKeys.delete(section.key);
            onToggle?.(section.key, nextOpen);
          },
        },
      },
      h('span', { className: 'rd-ui-collapse-arrow' }, createIcon('right', 11)),
      h('span', { text: section.label }),
    );
    const body = h('div', { className: 'rd-ui-collapse-body' }, section.content);
    item.appendChild(header);
    item.appendChild(body);
    root.appendChild(item);
  }
  return root;
}

export interface TreeNodeData {
  key: string;
  label: string;
  content?: HTMLElement;
  children?: TreeNodeData[];
  selectable?: boolean;
  draggable?: boolean;
  onDragStart?: (event: DragEvent) => void;
  onClick?: (event: MouseEvent) => void;
  onDoubleClick?: (event: MouseEvent) => void;
  onContextMenu?: (event: MouseEvent) => void;
}

export function createTree(options: {
  nodes: TreeNodeData[];
  expandedKeys: Set<string>;
  selectedKeys?: Set<string>;
  className?: string;
  onToggleExpand?: (key: string, expanded: boolean) => void;
  onSelect?: (node: TreeNodeData) => void;
}): HTMLDivElement {
  const root = h('div', {
    className: options.className ? `rd-ui-tree ${options.className}` : 'rd-ui-tree',
    attrs: { role: 'tree' },
  });

  const renderNodes = (nodes: TreeNodeData[], depth: number) => {
    for (const node of nodes) {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const isExpanded = hasChildren && options.expandedKeys.has(node.key);
      const isSelected = Boolean(options.selectedKeys?.has(node.key));

      const row = h('div', {
        className: `rd-ui-tree-row${isSelected ? ' is-selected' : ''}`,
        style: { paddingLeft: depth * 12 + 4 },
        attrs: {
          role: 'treeitem',
          'aria-expanded': hasChildren ? String(isExpanded) : undefined,
          'aria-selected': String(isSelected),
          draggable: node.draggable ? 'true' : undefined,
        },
        dataset: { treeKey: node.key },
      });

      const switcher = h(
        'button',
        {
          className: `rd-ui-tree-switcher${hasChildren ? '' : ' is-leaf'}`,
          attrs: { type: 'button', tabindex: -1, 'aria-label': isExpanded ? 'Collapse' : 'Expand' },
          on: {
            click: (ev) => {
              ev.stopPropagation();
              if (!hasChildren) return;
              const next = !options.expandedKeys.has(node.key);
              if (next) options.expandedKeys.add(node.key);
              else options.expandedKeys.delete(node.key);
              options.onToggleExpand?.(node.key, next);
            },
          },
        },
        createIcon(isExpanded ? 'down' : 'right', 10),
      );

      const contentWrap = h(
        'div',
        { className: 'rd-ui-tree-content' },
        node.content ?? h('span', { text: node.label }),
      );

      row.addEventListener('click', (ev) => {
        node.onClick?.(ev);
        if (node.selectable !== false) {
          options.onSelect?.(node);
        }
      });
      if (node.onDoubleClick) {
        row.addEventListener('dblclick', node.onDoubleClick);
      }
      if (node.onContextMenu) {
        row.addEventListener('contextmenu', node.onContextMenu);
      }
      if (node.onDragStart) {
        row.addEventListener('dragstart', node.onDragStart);
      }

      row.appendChild(switcher);
      row.appendChild(contentWrap);
      root.appendChild(row);

      if (hasChildren && isExpanded) {
        renderNodes(node.children!, depth + 1);
      }
    }
  };

  renderNodes(options.nodes, 0);
  return root;
}

export interface ModalOptions {
  title: string;
  width?: number | string;
  fullscreen?: boolean;
  ariaLabel?: string;
  body: HTMLElement;
  footer?: HTMLElement[];
  headerExtra?: HTMLElement[];
  onClose: () => void;
}

export interface ModalController {
  readonly backdrop: HTMLDivElement;
  readonly dialog: HTMLDivElement;
  readonly bodyHost: HTMLDivElement;
  readonly footerHost: HTMLDivElement;
  setTitle: (title: string) => void;
  setFullscreen: (fullscreen: boolean) => void;
  close: () => void;
}

const activeModalStack: symbol[] = [];

export function openModal(options: ModalOptions): ModalController {
  const backdrop = h('div', {
    className: `rd-ui-modal-backdrop${options.fullscreen ? ' is-fullscreen' : ''}`,
    dataset: { theme: resolveDesignerTheme() },
  });
  const dialog = h('div', {
    className: 'rd-ui-modal',
    style: { width: typeof options.width === 'number' ? `${options.width}px` : options.width ?? '560px' },
    attrs: {
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': options.ariaLabel ?? options.title,
    },
  });

  const titleEl = h('span', { text: options.title });
  const closeBtn = createButton({
    icon: 'close',
    variant: 'text',
    ariaLabel: 'Close',
    onClick: () => options.onClose(),
  });

  const headerActions = h(
    'div',
    { className: 'rd-ui-modal-header-actions' },
    ...(options.headerExtra ?? []),
    closeBtn,
  );
  const header = h('div', { className: 'rd-ui-modal-header' }, titleEl, headerActions);
  const bodyHost = h('div', { className: 'rd-ui-modal-body' }, options.body);
  const footerHost = h('div', { className: 'rd-ui-modal-footer' }, ...(options.footer ?? []));

  dialog.appendChild(header);
  dialog.appendChild(bodyHost);
  if (options.footer && options.footer.length > 0) {
    dialog.appendChild(footerHost);
  }
  backdrop.appendChild(dialog);

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      options.onClose();
    }
  });

  const previousActive = document.activeElement as HTMLElement | null;
  const modalToken = Symbol('rd-modal');
  activeModalStack.push(modalToken);

  const onKeyDown = (event: KeyboardEvent) => {
    if (activeModalStack[activeModalStack.length - 1] !== modalToken) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      options.onClose();
      return;
    }
    if (event.key === 'Tab') {
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(el => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(backdrop);

  const close = () => {
    const idx = activeModalStack.lastIndexOf(modalToken);
    if (idx >= 0) activeModalStack.splice(idx, 1);
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    if (previousActive && previousActive.isConnected && typeof previousActive.focus === 'function') {
      previousActive.focus();
    }
  };

  return {
    backdrop,
    dialog,
    bodyHost,
    footerHost,
    setTitle(nextTitle) {
      titleEl.textContent = nextTitle;
      dialog.setAttribute('aria-label', nextTitle);
    },
    setFullscreen(fs) {
      backdrop.classList.toggle('is-fullscreen', fs);
    },
    close,
  };
}

export function openConfirmModal(options: {
  title?: string;
  content: string;
  okText?: string;
  cancelText?: string;
  danger?: boolean;
  onOk: () => void;
  onCancel?: () => void;
}): ModalController {
  let controller: ModalController;
  const closeAll = () => {
    controller.close();
  };
  const body = h('div', { text: options.content, style: { padding: '6px 0', fontSize: 13 } });
  const cancelBtn = createButton({
    label: options.cancelText ?? 'Cancel',
    onClick: () => {
      closeAll();
      options.onCancel?.();
    },
  });
  const okBtn = createButton({
    label: options.okText ?? 'OK',
    variant: 'primary',
    danger: options.danger,
    onClick: () => {
      closeAll();
      options.onOk();
    },
  });
  controller = openModal({
    title: options.title ?? '',
    width: 400,
    body,
    footer: [cancelBtn, okBtn],
    onClose: () => {
      closeAll();
      options.onCancel?.();
    },
  });
  return controller;
}

export function showToast(message: string, type: 'info' | 'success' | 'error' = 'info', durationMs = 3000): void {
  if (typeof document === 'undefined' || !document.body) return;
  let container = document.getElementById('rd-ui-toast-container');
  if (!container) {
    container = h('div', {
      id: 'rd-ui-toast-container',
      className: 'rd-ui-toast-container',
      dataset: { theme: resolveDesignerTheme() },
    });
    document.body.appendChild(container);
  } else {
    container.dataset.theme = resolveDesignerTheme();
  }
  const toast = h('div', {
    className: `rd-ui-toast rd-ui-toast-${type}`,
    text: message,
    attrs: { role: 'status' },
  });
  container.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
    if (container && container.childElementCount === 0) {
      container.remove();
    }
  }, durationMs);
}

export interface ContextMenuEntry {
  type?: 'item' | 'divider';
  key: string;
  label?: string;
  icon?: DesignerIconName;
  checked?: boolean;
  content?: HTMLElement;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  children?: ContextMenuEntry[];
  onClick?: () => void;
  onHover?: (anchorRect: DOMRect, closeSubmenu: () => void) => (() => void) | void;
}

export interface OpenMenuController {
  close: () => void;
  element: HTMLDivElement;
}

export function openFloatingMenu(options: {
  x: number;
  y: number;
  items: ContextMenuEntry[];
  onClose?: () => void;
  testId?: string;
}): OpenMenuController {
  const openMenus: HTMLDivElement[] = [];
  let activeHoverCleanup: (() => void) | null = null;
  let closed = false;

  const clearHover = () => {
    if (activeHoverCleanup) {
      activeHoverCleanup();
      activeHoverCleanup = null;
    }
  };

  const closeMenusFromDepth = (depth: number) => {
    clearHover();
    while (openMenus.length > depth) {
      openMenus.pop()?.remove();
    }
  };

  const closeAll = () => {
    if (closed) return;
    closed = true;
    closeMenusFromDepth(0);
    document.removeEventListener('mousedown', onOutsidePointerDown, true);
    document.removeEventListener('keydown', onKeyDown);
    options.onClose?.();
  };

  const onOutsidePointerDown = (event: MouseEvent) => {
    const target = event.target as Node | null;
    if (target && openMenus.some(menu => menu.contains(target))) {
      return;
    }
    closeAll();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeAll();
      return;
    }
    const topMenu = openMenus[openMenus.length - 1];
    if (!topMenu) return;
    const buttons = Array.from(topMenu.querySelectorAll<HTMLButtonElement>('.rd-ui-menu-item:not([disabled])'));
    if (buttons.length === 0) return;
    const curIdx = buttons.findIndex(btn => btn === document.activeElement || btn.classList.contains('is-keyboard-focus'));
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      buttons.forEach(b => b.classList.remove('is-keyboard-focus'));
      const nextIdx = event.key === 'ArrowDown'
        ? (curIdx < 0 ? 0 : (curIdx + 1) % buttons.length)
        : (curIdx <= 0 ? buttons.length - 1 : curIdx - 1);
      buttons[nextIdx].classList.add('is-keyboard-focus');
      buttons[nextIdx].focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (curIdx >= 0) {
        event.preventDefault();
        buttons[curIdx].click();
      }
    } else if (event.key === 'ArrowLeft' && openMenus.length > 1) {
      event.preventDefault();
      closeMenusFromDepth(openMenus.length - 1);
    }
  };

  const buildMenuLevel = (items: ContextMenuEntry[], left: number, top: number, depth: number): HTMLDivElement => {
    const menu = h('div', {
      className: depth === 0 ? 'rd-ui-menu' : 'rd-ui-menu rd-ui-submenu',
      attrs: { role: 'menu', 'data-testid': depth === 0 ? options.testId : undefined },
      dataset: { theme: resolveDesignerTheme() },
    });

    for (const entry of items) {
      if (entry.type === 'divider') {
        menu.appendChild(h('div', { className: 'rd-ui-menu-divider', attrs: { role: 'separator' } }));
        continue;
      }

      const hasSubmenu = Boolean(entry.children && entry.children.length > 0);
      const btn = h('button', {
        className: `rd-ui-menu-item${entry.disabled ? ' is-disabled' : ''}${entry.danger ? ' is-danger' : ''}`,
        attrs: {
          type: 'button',
          role: 'menuitem',
          'aria-disabled': entry.disabled ? 'true' : undefined,
          'aria-haspopup': hasSubmenu ? 'menu' : undefined,
          disabled: entry.disabled,
        },
        dataset: { menuKey: entry.key },
      });

      if (entry.content) {
        btn.appendChild(entry.content);
      } else {
        const leftPart = h('span', { className: 'rd-ui-menu-item-main' });
        if (entry.checked) {
          leftPart.appendChild(h('span', { className: 'rd-ui-menu-icon is-checked' }, createIcon('check', 12)));
        } else if (entry.icon) {
          leftPart.appendChild(h('span', { className: 'rd-ui-menu-icon' }, createIcon(entry.icon, 13)));
        }
        leftPart.appendChild(h('span', { text: entry.label ?? '' }));
        btn.appendChild(leftPart);
      }
      if (entry.shortcut) {
        btn.appendChild(h('span', { className: 'rd-ui-menu-shortcut', text: entry.shortcut }));
      } else if (hasSubmenu) {
        btn.appendChild(createIcon('right', 11));
      }

      const openSubmenuAt = () => {
        if (!hasSubmenu || !entry.children) return;
        btn.classList.add('is-open');
        const rect = btn.getBoundingClientRect();
        const preferRight = rect.right + 180 <= window.innerWidth;
        const subX = preferRight ? rect.right - 2 : Math.max(4, rect.left - 172);
        buildMenuLevel(entry.children, subX, rect.top - 4, depth + 1);
      };

      btn.addEventListener('mouseenter', () => {
        closeMenusFromDepth(depth + 1);
        for (const sibling of Array.from(menu.querySelectorAll('.rd-ui-menu-item.is-open'))) {
          sibling.classList.remove('is-open');
        }
        if (entry.disabled) return;
        if (hasSubmenu && entry.children) {
          openSubmenuAt();
        } else if (entry.onHover) {
          const rect = btn.getBoundingClientRect();
          const cleanup = entry.onHover(rect, () => closeMenusFromDepth(depth + 1));
          if (typeof cleanup === 'function') {
            activeHoverCleanup = cleanup;
          }
        }
      });

      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        if (entry.disabled) return;
        if (hasSubmenu && entry.children) {
          closeMenusFromDepth(depth + 1);
          openSubmenuAt();
          return;
        }
        const cb = entry.onClick;
        closeAll();
        cb?.();
      });

      menu.appendChild(btn);
    }

    document.body.appendChild(menu);
    // Keep within viewport
    const rect = menu.getBoundingClientRect();
    const clampedLeft = Math.max(4, Math.min(left, Math.max(4, window.innerWidth - rect.width - 8)));
    const clampedTop = Math.max(4, Math.min(top, Math.max(4, window.innerHeight - rect.height - 8)));
    applyStyles(menu, { left: clampedLeft, top: clampedTop });
    openMenus.push(menu);
    return menu;
  };

  const rootMenu = buildMenuLevel(options.items, options.x, options.y, 0);
  window.setTimeout(() => {
    if (!closed) {
      document.addEventListener('mousedown', onOutsidePointerDown, true);
      document.addEventListener('keydown', onKeyDown);
    }
  }, 0);

  return {
    close: closeAll,
    element: rootMenu,
  };
}
