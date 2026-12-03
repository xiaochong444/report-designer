import type { ReportTemplate } from '@report-designer/core';
import type { DesignerContext } from '../../ui/dom';
import { h } from '../../ui/dom';
import { createInput, resolveDesignerTheme } from '../../ui/controls';
import {
  resolveExpressionCatalog,
  type ExpressionCatalogExtensions,
} from '../../expression/expression-catalog';
import { expandExpressionSnippet } from '../../expression/function-catalog';
import { previewReportExpression } from '../../expression/expression-preview';
import { validateReportExpression } from '../../expression/expression-validation';
import {
  formatDataFieldDisplayName,
  formatDataFieldExpression,
  formatDataFieldLabel,
} from '../../data-source-fields';
import { openExpressionEditorDialog } from '../expressionEditorDialog';

export interface ExpressionSuggestionItem {
  id: string;
  kind: 'field' | 'calc' | 'param' | 'var' | 'sys' | 'fn';
  label: string;
  insertText: string;
  detail?: string;
  sample?: string;
  searchText: string;
  priority?: number;
}

function formatSamplePreview(val: unknown): string | undefined {
  if (val === undefined || val === null) return undefined;
  if (typeof val === 'object') return undefined;
  const s = String(val).trim();
  if (!s) return undefined;
  return s.length > 22 ? `${s.slice(0, 21)}…` : s;
}

function readSampleValue(
  dataSources: Record<string, Record<string, unknown>[]>,
  sourceId: string,
  fieldPath: string,
): unknown {
  const direct = dataSources[sourceId]?.[0];
  if (direct) {
    if (fieldPath in direct) return direct[fieldPath];
    const nested = fieldPath.split('.').reduce<unknown>((acc, seg) => (
      acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[seg] : undefined
    ), direct);
    if (nested !== undefined) return nested;
  }
  const dotIdx = fieldPath.indexOf('.');
  if (dotIdx > 0) {
    const prefix = fieldPath.slice(0, dotIdx);
    const rest = fieldPath.slice(dotIdx + 1);
    const arrRow = dataSources[prefix]?.[0];
    if (arrRow) {
      if (rest in arrRow) return arrRow[rest];
      const nested = rest.split('.').reduce<unknown>((acc, seg) => (
        acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[seg] : undefined
      ), arrRow);
      if (nested !== undefined) return nested;
    }
  }
  return undefined;
}

export function collectExpressionSuggestions(
  template: ReportTemplate,
  dataSources: Record<string, Record<string, unknown>[]>,
  locale: 'zh-CN' | 'en-US',
  extensions?: ExpressionCatalogExtensions,
  preferredDataSourceId?: string,
): ExpressionSuggestionItem[] {
  const catalog = resolveExpressionCatalog(extensions);
  const items: ExpressionSuggestionItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: ExpressionSuggestionItem) => {
    const key = `${item.kind}:${item.insertText.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // 1. Data fields (prioritize fields matching preferredDataSourceId)
  for (const ds of template.dataSources ?? []) {
    for (const field of ds.schema ?? ds.fields ?? []) {
      const expr = formatDataFieldExpression(ds.id, field.name);
      const displayLabel = formatDataFieldLabel(ds.id, field.name);
      const isPreferred = Boolean(
        preferredDataSourceId
        && (ds.id === preferredDataSourceId || field.name.startsWith(`${preferredDataSourceId}.`)),
      );
      const sample = formatSamplePreview(readSampleValue(dataSources, ds.id, field.name));
      const segments = field.name.split('.').filter(Boolean);
      const groupLabels: string[] = [];
      for (let i = 1; i < segments.length; i += 1) {
        const prefix = segments.slice(0, i).join('.');
        const gLabel = ds.groupDescriptions?.[prefix]?.label;
        if (gLabel) groupLabels.push(gLabel);
      }
      const detailParts = [
        ...(field.description ? [field.description] : []),
        `${displayLabel} (${field.type})`,
        ...(sample ? [`${locale === 'en-US' ? 'Sample' : '示例'}: ${sample}`] : []),
      ];
      pushUnique({
        id: `field:${ds.id}:${field.name}`,
        kind: 'field',
        label: formatDataFieldDisplayName(field, displayLabel),
        insertText: expr,
        detail: detailParts.join(' · '),
        sample,
        priority: isPreferred ? 0 : 1,
        searchText: `${displayLabel} ${field.label ?? ''} ${field.description ?? ''} ${groupLabels.join(' ')} ${ds.label ?? ''} ${expr} ${field.type ?? ''}`.toLowerCase(),
      });
    }

    // 2. Calculated columns
    for (const calc of ds.calculatedColumns ?? []) {
      const targetPrefix = calc.dataSourceId && !calc.name.startsWith(`${calc.dataSourceId}.`)
        ? `${calc.dataSourceId}.${calc.name}`
        : calc.name;
      const expr = formatDataFieldExpression(ds.id, targetPrefix);
      pushUnique({
        id: `calc:${calc.id}`,
        kind: 'calc',
        label: calc.label && calc.label !== calc.name ? `${calc.label} (${targetPrefix})` : targetPrefix,
        insertText: expr,
        detail: calc.expression,
        sample: calc.expression.slice(0, 18),
        priority: 1,
        searchText: `${calc.name} ${calc.label ?? ''} ${expr} ${calc.expression}`.toLowerCase(),
      });
    }
  }

  // 3. Report Parameters
  for (const param of template.parameters ?? []) {
    const expr = `{Parameters.${param.name}}`;
    pushUnique({
      id: `param:${param.id}`,
      kind: 'param',
      label: param.label ? `${param.label} (${param.name})` : param.name,
      insertText: expr,
      detail: param.type,
      sample: formatSamplePreview(param.defaultValue),
      priority: 2,
      searchText: `parameter params ${param.name} ${param.label ?? ''} ${expr}`.toLowerCase(),
    });
  }

  // 4. Report Variables
  for (const v of template.variables ?? []) {
    const expr = `{${v.name}}`;
    pushUnique({
      id: `var:${v.id}`,
      kind: 'var',
      label: v.name,
      insertText: expr,
      detail: v.description || v.expression,
      sample: formatSamplePreview(v.value ?? v.expression),
      priority: 2,
      searchText: `variable ${v.name} ${v.description ?? ''} ${expr}`.toLowerCase(),
    });
  }

  // 5. System Variables
  for (const sys of catalog.variables) {
    const expr = sys.insertText ?? sys.name;
    pushUnique({
      id: `sys:${sys.name}`,
      kind: 'sys',
      label: sys.name,
      insertText: expr,
      detail: sys.description[locale],
      priority: 3,
      searchText: `${sys.name} ${sys.description[locale]}`.toLowerCase(),
    });
  }

  // 6. Functions
  for (const fn of catalog.functions) {
    pushUnique({
      id: `fn:${fn.name}`,
      kind: 'fn',
      label: fn.signature,
      insertText: fn.insertText,
      detail: fn.description[locale],
      priority: 4,
      searchText: `${fn.name} ${fn.signature} ${fn.description[locale]}`.toLowerCase(),
    });
  }

  items.sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5));
  return items;
}

const KIND_BADGES: Record<ExpressionSuggestionItem['kind'], string> = {
  field: 'FLD',
  calc: 'CLC',
  param: 'PRM',
  var: 'VAR',
  sys: 'SYS',
  fn: 'fx',
};

function positionFloatingPopup(popup: HTMLElement, anchorRect: DOMRect, width = 310, maxHeight = 290): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = anchorRect.left;
  if (left + width > vw - 8) left = Math.max(8, vw - width - 8);
  let top = anchorRect.bottom + 4;
  if (top + maxHeight > vh - 8 && anchorRect.top - maxHeight - 4 >= 8) {
    top = anchorRect.top - maxHeight - 4;
  } else if (top + maxHeight > vh - 8) {
    top = Math.max(8, vh - maxHeight - 8);
  }
  popup.style.left = `${Math.round(left)}px`;
  popup.style.top = `${Math.round(top)}px`;
  popup.style.width = `${width}px`;
}

export interface AutocompleteAttachOptions {
  getTemplate: () => ReportTemplate;
  getDataSources: () => Record<string, Record<string, unknown>[]>;
  getLocale: () => 'zh-CN' | 'en-US';
  expressionExtensions?: ExpressionCatalogExtensions;
  preferredDataSourceId?: string;
  onValueUpdated?: (value: string) => void;
}

/**
 * Attaches a zero-dependency lightweight autocomplete popup triggered by `{`, `/`, or `Ctrl+Space`
 * to any `<input>` or `<textarea>`.
 */
export function attachExpressionAutocomplete(
  inputEl: HTMLInputElement | HTMLTextAreaElement,
  options: AutocompleteAttachOptions,
): () => void {
  let popup: HTMLDivElement | null = null;
  let activeItems: ExpressionSuggestionItem[] = [];
  let activeIndex = 0;
  let triggerRange: { start: number; end: number } | null = null;

  const close = () => {
    if (popup) {
      popup.remove();
      popup = null;
    }
    activeItems = [];
    activeIndex = 0;
    triggerRange = null;
  };

  const applyItem = (item: ExpressionSuggestionItem) => {
    const val = inputEl.value;
    const range = triggerRange ?? {
      start: inputEl.selectionStart ?? val.length,
      end: inputEl.selectionEnd ?? val.length,
    };
    const expanded = expandExpressionSnippet(item.insertText);
    // Avoid duplicating a trailing '}' if auto-closed right after cursor
    let endIdx = range.end;
    if (expanded.text.endsWith('}') && val[endIdx] === '}') {
      endIdx += 1;
    }
    const nextVal = `${val.slice(0, range.start)}${expanded.text}${val.slice(endIdx)}`;
    inputEl.value = nextVal;
    const selStart = expanded.selectionStart !== undefined ? range.start + expanded.selectionStart : range.start + expanded.text.length;
    const selEnd = expanded.selectionEnd !== undefined ? range.start + expanded.selectionEnd : selStart;
    inputEl.focus();
    try {
      inputEl.setSelectionRange(selStart, selEnd);
    } catch {
      // Some input types don't support setSelectionRange
    }
    close();
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    options.onValueUpdated?.(nextVal);
  };

  const renderPopup = (query: string) => {
    const locale = options.getLocale();
    const isEn = locale === 'en-US';
    const all = collectExpressionSuggestions(
      options.getTemplate(),
      options.getDataSources(),
      locale,
      options.expressionExtensions,
      options.preferredDataSourceId,
    );
    const q = query.trim().toLowerCase();
    activeItems = q ? all.filter(it => it.searchText.includes(q)).slice(0, 40) : all.slice(0, 40);
    if (activeIndex >= activeItems.length) activeIndex = 0;

    if (!popup) {
      popup = h('div', {
        className: 'rd-expr-ac-popover',
        attrs: { role: 'listbox', 'data-testid': 'expression-autocomplete-popover' },
        dataset: { theme: resolveDesignerTheme() },
      });
      document.body.appendChild(popup);
    }
    popup.dataset.theme = resolveDesignerTheme();
    popup.textContent = '';

    const list = h('div', { className: 'rd-expr-ac-list' });
    if (activeItems.length === 0) {
      list.appendChild(h('div', { className: 'rd-expr-ac-empty', text: isEn ? 'No matching fields or functions' : '无匹配字段或函数' }));
    } else {
      activeItems.forEach((item, idx) => {
        const row = h('button', {
          className: `rd-expr-ac-item${idx === activeIndex ? ' is-active' : ''}`,
          attrs: { type: 'button', role: 'option', title: item.detail ?? item.label },
          on: {
            mousedown: (ev) => {
              ev.preventDefault();
              applyItem(item);
            },
            mouseenter: () => {
              activeIndex = idx;
              list.querySelectorAll('.rd-expr-ac-item').forEach((el, i) => el.classList.toggle('is-active', i === idx));
            },
          },
        },
          h('span', { className: `rd-expr-ac-kind is-${item.kind}`, text: KIND_BADGES[item.kind] }),
          h('span', { className: 'rd-expr-ac-label', text: item.label }),
          ...(item.sample ? [h('span', { className: 'rd-expr-ac-sample', text: item.sample })] : []),
        );
        list.appendChild(row);
      });
    }

    popup.appendChild(list);
    popup.appendChild(h('div', { className: 'rd-expr-ac-footer' },
      h('span', { text: isEn ? '↑↓ Navigate · Enter/Tab Insert' : '↑↓ 选择 · Enter/Tab 插入' }),
      h('span', { text: 'Esc' }),
    ));

    positionFloatingPopup(popup, inputEl.getBoundingClientRect());
    const activeEl = list.querySelector<HTMLElement>('.rd-expr-ac-item.is-active');
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  };

  const detectTrigger = (forceOpen = false) => {
    const val = inputEl.value;
    const caret = inputEl.selectionStart ?? val.length;
    const before = val.slice(0, caret);

    // Match unclosed `{...` right before caret
    const braceMatch = before.match(/\{([^{}\s]*)$/);
    if (braceMatch) {
      triggerRange = { start: caret - braceMatch[0].length, end: caret };
      renderPopup(braceMatch[1]);
      return;
    }

    // Match `/query` slash trigger (either at start or after whitespace)
    const slashMatch = before.match(/(?:^|\s)\/([A-Za-z0-9_.\u4e00-\u9fff]*)$/);
    if (slashMatch) {
      const tokenLen = slashMatch[1].length + 1; // include '/'
      triggerRange = { start: caret - tokenLen, end: caret };
      renderPopup(slashMatch[1]);
      return;
    }

    if (forceOpen) {
      const wordMatch = before.match(/([A-Za-z_][A-Za-z0-9_.]*)$/);
      triggerRange = wordMatch
        ? { start: caret - wordMatch[1].length, end: caret }
        : { start: caret, end: caret };
      renderPopup(wordMatch?.[1] ?? '');
      return;
    }

    close();
  };

  const onInput = () => detectTrigger(false);
  const onKeyDown = (ev: KeyboardEvent) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.code === 'Space') {
      ev.preventDefault();
      ev.stopPropagation();
      detectTrigger(true);
      return;
    }
    if (!popup) return;
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      ev.stopPropagation();
      if (activeItems.length > 0) {
        activeIndex = (activeIndex + 1) % activeItems.length;
        const rows = popup.querySelectorAll<HTMLElement>('.rd-expr-ac-item');
        rows.forEach((el, i) => el.classList.toggle('is-active', i === activeIndex));
        rows[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
      }
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      ev.stopPropagation();
      if (activeItems.length > 0) {
        activeIndex = (activeIndex - 1 + activeItems.length) % activeItems.length;
        const rows = popup.querySelectorAll<HTMLElement>('.rd-expr-ac-item');
        rows.forEach((el, i) => el.classList.toggle('is-active', i === activeIndex));
        rows[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
      }
    } else if (ev.key === 'Enter' || ev.key === 'Tab') {
      if (activeItems[activeIndex]) {
        ev.preventDefault();
        ev.stopPropagation();
        applyItem(activeItems[activeIndex]);
      }
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  };
  const onBlur = () => {
    window.setTimeout(close, 120);
  };
  const onOutsideClick = (ev: MouseEvent) => {
    if (!popup) return;
    const target = ev.target as Node | null;
    if (target && (popup.contains(target) || target === inputEl)) return;
    close();
  };

  inputEl.addEventListener('input', onInput);
  inputEl.addEventListener('keydown', onKeyDown as EventListener, true);
  inputEl.addEventListener('blur', onBlur);
  document.addEventListener('mousedown', onOutsideClick, true);

  return () => {
    close();
    inputEl.removeEventListener('input', onInput);
    inputEl.removeEventListener('keydown', onKeyDown as EventListener, true);
    inputEl.removeEventListener('blur', onBlur);
    document.removeEventListener('mousedown', onOutsideClick, true);
  };
}

export function openExpressionFieldPicker(
  anchor: HTMLElement,
  options: {
    ctx: DesignerContext;
    expressionExtensions?: ExpressionCatalogExtensions;
    preferredDataSourceId?: string;
    onPick: (insertText: string) => void;
  },
): () => void {
  const { ctx, expressionExtensions, preferredDataSourceId, onPick } = options;
  const locale = ctx.getLocale();
  const isEn = locale === 'en-US';
  const st = ctx.store.getState();

  let closed = false;
  let query = '';
  const popup = h('div', {
    className: 'rd-expr-ac-popover',
    attrs: { role: 'dialog', 'aria-label': isEn ? 'Pick field or expression' : '快速插入字段或表达式', 'data-testid': 'expression-field-picker' },
    dataset: { theme: resolveDesignerTheme() },
  });

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('mousedown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    popup.remove();
  };
  const onOutside = (ev: MouseEvent) => {
    const target = ev.target as Node | null;
    if (target && (popup.contains(target) || anchor.contains(target))) return;
    close();
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      close();
    }
  };

  const searchInput = createInput({
    placeholder: isEn ? 'Search fields, params, variables, functions...' : '搜索字段、参数、变量、函数...',
    ariaLabel: isEn ? 'Search field picker' : '搜索字段',
    onInput: (val) => {
      query = val;
      renderList();
    },
  });
  const searchWrap = h('div', { className: 'rd-expr-ac-search' }, searchInput);
  const listEl = h('div', { className: 'rd-expr-ac-list' });

  const allItems = collectExpressionSuggestions(
    st.template,
    st.dataSources,
    locale,
    expressionExtensions,
    preferredDataSourceId,
  );

  const groupOrder: Array<{ kind: ExpressionSuggestionItem['kind']; titleZh: string; titleEn: string }> = [
    { kind: 'field', titleZh: '数据字段', titleEn: 'Data Fields' },
    { kind: 'calc', titleZh: '计算列', titleEn: 'Calculated Columns' },
    { kind: 'param', titleZh: '报表参数', titleEn: 'Parameters' },
    { kind: 'var', titleZh: '自定义变量', titleEn: 'Variables' },
    { kind: 'sys', titleZh: '系统变量', titleEn: 'System Variables' },
    { kind: 'fn', titleZh: '常用函数', titleEn: 'Functions' },
  ];

  const renderList = () => {
    listEl.textContent = '';
    const q = query.trim().toLowerCase();
    const filtered = q ? allItems.filter(it => it.searchText.includes(q)) : allItems;
    let totalRendered = 0;

    for (const group of groupOrder) {
      const groupItems = filtered.filter(it => it.kind === group.kind).slice(0, q ? 20 : 12);
      if (groupItems.length === 0) continue;
      listEl.appendChild(h('div', { className: 'rd-expr-ac-group', text: isEn ? group.titleEn : group.titleZh }));
      for (const item of groupItems) {
        totalRendered += 1;
        listEl.appendChild(h('button', {
          className: 'rd-expr-ac-item',
          attrs: { type: 'button', title: item.detail ?? item.label },
          on: {
            click: () => {
              const expanded = expandExpressionSnippet(item.insertText);
              onPick(expanded.text);
              close();
            },
          },
        },
          h('span', { className: `rd-expr-ac-kind is-${item.kind}`, text: KIND_BADGES[item.kind] }),
          h('span', { className: 'rd-expr-ac-label', text: item.label }),
          ...(item.sample ? [h('span', { className: 'rd-expr-ac-sample', text: item.sample })] : []),
        ));
      }
    }

    if (totalRendered === 0) {
      listEl.appendChild(h('div', { className: 'rd-expr-ac-empty', text: isEn ? 'No matching items' : '无匹配项' }));
    }
  };

  popup.appendChild(searchWrap);
  popup.appendChild(listEl);
  renderList();
  document.body.appendChild(popup);
  positionFloatingPopup(popup, anchor.getBoundingClientRect(), 320, 320);

  document.addEventListener('mousedown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
  window.setTimeout(() => searchInput.focus(), 0);
  return close;
}

export interface ExpressionFieldControlOptions {
  ctx: DesignerContext;
  ariaLabel: string;
  value: string;
  placeholder?: string;
  title?: string;
  mode?: 'auto' | 'expression' | 'template';
  preferredDataSourceId?: string;
  expressionExtensions?: ExpressionCatalogExtensions;
  showInlinePreview?: boolean;
  onChange: (value: string) => void;
}

/**
 * Unified 3-in-1 Expression Field Control:
 * `[ input with { / autocomplete ] [ {x} One-Click Field Picker ] [ fx Full Expression Editor ]`
 * plus compact inline validation/live-preview status.
 */
export function createExpressionFieldControl(options: ExpressionFieldControlOptions): HTMLDivElement {
  const { ctx, ariaLabel, placeholder, expressionExtensions, preferredDataSourceId, onChange } = options;
  const isEn = ctx.getLocale() === 'en-US';
  const mode = options.mode ?? 'auto';
  const showInlinePreview = options.showInlinePreview !== false;

  const wrap = h('div', { className: 'rd-expr-field-wrap' });
  const row = h('div', { className: 'rd-expr-field-row' });
  const metaRow = h('div', { className: 'rd-expr-field-meta' });

  const initialValue = options.value == null ? '' : String(options.value);

  const input = createInput({
    ariaLabel,
    value: initialValue,
    placeholder: placeholder ?? (isEn ? 'Type text or { to pick field...' : '输入文本或键入 { 自动补全字段...'),
    onChange: (nextVal) => {
      syncVisualState(nextVal);
      onChange(nextVal);
    },
    onInput: (nextVal) => {
      syncVisualState(nextVal);
    },
  });

  const syncVisualState = (rawVal: unknown) => {
    const val = rawVal == null ? '' : String(rawVal);
    const trimmed = val.trim();
    const isBound = trimmed.includes('{') || /^[A-Z_][A-Z0-9_]*\s*\(/i.test(trimmed);
    row.classList.toggle('is-bound', isBound);

    metaRow.textContent = '';
    if (!isBound) {
      row.classList.remove('is-invalid');
      metaRow.style.display = 'none';
      return;
    }

    const st = ctx.store.getState();
    const diagnostics = validateReportExpression(val, st.template, expressionExtensions, { mode });
    const firstErr = diagnostics.find(d => d.severity === 'error');
    row.classList.toggle('is-invalid', Boolean(firstErr));

    if (firstErr) {
      metaRow.style.display = 'flex';
      metaRow.appendChild(h('span', { className: 'rd-expr-field-error', text: firstErr.message, attrs: { title: firstErr.message } }));
      return;
    }

    if (showInlinePreview) {
      const preview = previewReportExpression(val, st.template, expressionExtensions, {
        dataSources: st.dataSources,
        dataSourceId: preferredDataSourceId,
      });
      if (preview.ok && preview.value !== undefined && String(preview.value) !== val) {
        const display = String(preview.value);
        metaRow.style.display = 'flex';
        metaRow.appendChild(h('span', {
          className: 'rd-expr-field-preview',
          text: `= ${display.length > 36 ? `${display.slice(0, 35)}…` : display}`,
          attrs: { title: display },
        }));
        return;
      }
    }
    metaRow.style.display = 'none';
  };

  attachExpressionAutocomplete(input, {
    getTemplate: () => ctx.store.getState().template,
    getDataSources: () => ctx.store.getState().dataSources,
    getLocale: () => ctx.getLocale(),
    expressionExtensions,
    preferredDataSourceId,
    onValueUpdated: (nextVal) => {
      syncVisualState(nextVal);
      onChange(nextVal);
    },
  });

  const pickBtn = h('button', {
    className: 'rd-expr-field-btn',
    text: '{x}',
    attrs: {
      type: 'button',
      title: isEn ? 'Quick pick field / variable / function' : '一键插入字段 / 参数 / 变量 / 函数',
      'aria-label': isEn ? `Pick field for ${ariaLabel}` : `快速选字段：${ariaLabel}`,
      'data-testid': 'expr-quick-picker-btn',
    },
    on: {
      click: (ev) => {
        ev.stopPropagation();
        openExpressionFieldPicker(pickBtn, {
          ctx,
          expressionExtensions,
          preferredDataSourceId,
          onPick: (snippet) => {
            const cur = input.value;
            const start = input.selectionStart ?? cur.length;
            const end = input.selectionEnd ?? cur.length;
            const nextVal = (!cur.trim() || (start === 0 && end === cur.length))
              ? snippet
              : `${cur.slice(0, start)}${snippet}${cur.slice(end)}`;
            input.value = nextVal;
            syncVisualState(nextVal);
            onChange(nextVal);
          },
        });
      },
    },
  });

  const fxBtn = h('button', {
    className: 'rd-expr-field-btn rd-expr-field-btn-fx',
    text: 'fx',
    attrs: {
      type: 'button',
      title: isEn ? 'Open Expression Editor' : '打开高级表达式编辑器',
      'aria-label': `${ctx.t('expressionEditor.title')}: ${ariaLabel}`,
      'data-testid': 'expr-dialog-btn',
    },
    on: {
      click: (ev) => {
        ev.stopPropagation();
        openExpressionEditorDialog({
          ctx,
          title: options.title ?? `${ctx.t('expressionEditor.title')} - ${ariaLabel}`,
          value: input.value,
          mode,
          preferredDataSourceId,
          expressionExtensions,
          onConfirm: (nextVal) => {
            input.value = nextVal;
            syncVisualState(nextVal);
            onChange(nextVal);
          },
        });
      },
    },
  });

  row.appendChild(input);
  row.appendChild(pickBtn);
  row.appendChild(fxBtn);
  wrap.appendChild(row);
  wrap.appendChild(metaRow);
  syncVisualState(options.value);

  return wrap;
}
