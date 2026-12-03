import type { ConditionRule, ConditionalFormat } from '@report-designer/core';
import type { DesignerContext } from '../ui/dom';
import { h } from '../ui/dom';
import {
  createButton,
  createCheckbox,
  createColorPicker,
  createFormItem,
  createInput,
  createSegmented,
  createSelect,
  openConfirmModal,
  openModal,
  type ModalController,
} from '../ui/controls';
import { createExpressionFieldControl } from './expression/expressionFieldControl';

type ConditionDataType = NonNullable<ConditionRule['dataType']>;
type ConditionOperator = NonNullable<ConditionRule['operator']>;

function parseConditionValue(raw: string, dataType: ConditionDataType): string | number | boolean {
  if (dataType === 'number') {
    const n = Number(raw);
    return raw.trim() === '' || Number.isNaN(n) ? raw : n;
  }
  if (dataType === 'boolean') {
    if (raw.toLowerCase() === 'true') return true;
    if (raw.toLowerCase() === 'false') return false;
  }
  return raw;
}

export function openConditionalFormatManager(ctx: DesignerContext, onClose: () => void): ModalController {
  const t = ctx.t;
  const isEn = ctx.getLocale() === 'en-US';
  const lbl = (zh: string, en: string) => (isEn ? en : zh);
  let searchText = '';
  let selectedId: string | null = ctx.store.getState().template.conditionalFormats[0]?.id ?? null;
  let selectedRuleIndex = 0;

  const container = h('div', { style: { display: 'flex', height: 560, minHeight: 0, gap: 12 } });
  const sidebar = h('aside', {
    style: { width: 248, display: 'flex', minHeight: 0, flexDirection: 'column', gap: 8, borderRight: '1px solid var(--rd-border, #e5e7eb)', paddingRight: 12 },
  });
  const listHost = h('div', { style: { flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 4 } });
  const detailHost = h('div', { style: { flex: 1, minWidth: 0, overflow: 'auto', paddingRight: 4 } });

  const renderAll = (force = false) => {
    const activeEl = document.activeElement as HTMLElement | null;
    if (!force && activeEl && detailHost.contains(activeEl) && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
      return;
    }

    const state = ctx.store.getState();
    const formats = state.template.conditionalFormats;
    const kw = searchText.trim().toLowerCase();
    const filtered = kw ? formats.filter(f => f.name.toLowerCase().includes(kw)) : formats;
    const selected = formats.find(f => f.id === selectedId) ?? filtered[0] ?? null;
    selectedId = selected?.id ?? null;

    listHost.textContent = '';
    if (filtered.length === 0) {
      listHost.appendChild(h('div', { className: 'rd-ui-empty', text: t('conditionalFormat.empty') }));
    } else {
      for (const fmt of filtered) {
        const active = fmt.id === selected?.id;
        listHost.appendChild(
          h(
            'button',
            {
              className: `rd-field-option${active ? ' rd-field-option-active' : ''}`,
              style: { height: 'auto', padding: '6px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
              attrs: { type: 'button' },
              on: {
                click: () => {
                  selectedId = fmt.id;
                  selectedRuleIndex = 0;
                  renderAll(true);
                },
              },
            },
            h('span', { text: fmt.name }),
            h('span', { className: 'rd-ui-tag', text: String(fmt.rules.length) }),
          ),
        );
      }
    }

    detailHost.textContent = '';
    if (!selected) {
      detailHost.appendChild(h('div', { className: 'rd-ui-empty', text: t('conditionalFormat.selectOrCreate') }));
      return;
    }

    const updateSelectedFormat = (updates: Partial<ConditionalFormat>) => {
      ctx.store.getState().updateConditionalFormat(selected.id, updates);
    };

    const updateRule = (ruleId: string, updates: Partial<ConditionRule>) => {
      updateSelectedFormat({
        rules: selected.rules.map(rule => (
          rule.id === ruleId
            ? { ...rule, ...updates, overrides: { ...(rule.overrides ?? {}), ...(updates.overrides ?? {}) } }
            : rule
        )),
      });
    };

    const form = h('div', { className: 'rd-ui-form' });
    const topBar = h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' } },
      h('div', { style: { flex: '1', minWidth: '0' } },
        createFormItem(
          t('conditionalFormat.name'),
          createInput({
            ariaLabel: t('conditionalFormat.name'),
            value: selected.name,
            onChange: name => updateSelectedFormat({ name }),
          }),
        ),
      ),
      createButton({
        label: t('conditionalFormat.applyToSelected'),
        variant: 'primary',
        disabled: state.selectedComponentIds.length === 0,
        onClick: () => ctx.store.getState().applySelectedConditionalFormat(selected.id),
      }),
    );
    form.appendChild(topBar);

    // Multi-rule management bar
    if (selectedRuleIndex >= selected.rules.length) {
      selectedRuleIndex = Math.max(0, selected.rules.length - 1);
    }
    const rulesBar = h('div', { style: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', padding: '6px 0', borderTop: '1px solid var(--rd-border, #e5e7eb)', borderBottom: '1px solid var(--rd-border, #e5e7eb)' } });
    selected.rules.forEach((r, idx) => {
      const isCur = idx === selectedRuleIndex;
      rulesBar.appendChild(createButton({
        label: `${lbl('规则', 'Rule')} ${idx + 1}${r.enabled === false ? (isEn ? ' (off)' : ' (停)') : ''}`,
        size: 'small',
        variant: isCur ? 'primary' : 'default',
        onClick: () => {
          selectedRuleIndex = idx;
          renderAll(true);
        },
      }));
    });
    rulesBar.appendChild(createButton({
      label: lbl('+ 新增规则', '+ Rule'),
      size: 'small',
      onClick: () => {
        const nextRule: ConditionRule = {
          id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          conditionType: 'value',
          expression: '',
          field: '',
          dataType: 'number',
          operator: 'greaterThan',
          value: 0,
          enabled: true,
          overrides: {},
        };
        selectedRuleIndex = selected.rules.length;
        updateSelectedFormat({ rules: [...selected.rules, nextRule] });
        renderAll(true);
      },
    }));
    if (selected.rules.length > 1) {
      rulesBar.appendChild(createButton({
        label: '↑',
        size: 'small',
        disabled: selectedRuleIndex === 0,
        ariaLabel: lbl('上移规则', 'Move Rule Up'),
        onClick: () => {
          const next = [...selected.rules];
          const [moved] = next.splice(selectedRuleIndex, 1);
          selectedRuleIndex -= 1;
          next.splice(selectedRuleIndex, 0, moved);
          updateSelectedFormat({ rules: next });
          renderAll(true);
        },
      }));
      rulesBar.appendChild(createButton({
        label: '↓',
        size: 'small',
        disabled: selectedRuleIndex >= selected.rules.length - 1,
        ariaLabel: lbl('下移规则', 'Move Rule Down'),
        onClick: () => {
          const next = [...selected.rules];
          const [moved] = next.splice(selectedRuleIndex, 1);
          selectedRuleIndex += 1;
          next.splice(selectedRuleIndex, 0, moved);
          updateSelectedFormat({ rules: next });
          renderAll(true);
        },
      }));
      rulesBar.appendChild(createButton({
        icon: 'delete',
        size: 'small',
        danger: true,
        ariaLabel: lbl('删除当前规则', 'Delete Rule'),
        onClick: () => {
          const next = selected.rules.filter((_, i) => i !== selectedRuleIndex);
          selectedRuleIndex = Math.max(0, selectedRuleIndex - 1);
          updateSelectedFormat({ rules: next });
          renderAll(true);
        },
      }));
    }
    form.appendChild(rulesBar);

    const rule = selected.rules[selectedRuleIndex];
    if (!rule) {
      form.appendChild(h('div', { className: 'rd-ui-empty', text: t('conditionalFormat.noRules') }));
    } else {
      const condMode: 'value' | 'expression' = rule.conditionType === 'value' || (!rule.expression && Boolean(rule.field))
        ? 'value'
        : 'expression';

      form.appendChild(
        createFormItem(
          t('conditionalFormat.enabled'),
          createCheckbox({
            checked: rule.enabled !== false,
            label: rule.enabled !== false ? t('conditionalFormat.enabled') : t('conditionalFormat.disabled'),
            onChange: enabled => updateRule(rule.id, { enabled }),
          }),
        ),
      );

      form.appendChild(
        createFormItem(
          lbl('条件模式', 'Condition Mode'),
          createSegmented<'value' | 'expression'>({
            ariaLabel: lbl('条件模式', 'Condition Mode'),
            value: condMode,
            options: [
              { value: 'value', label: lbl('按字段值比较', 'Field Value') },
              { value: 'expression', label: lbl('按表达式判断', 'Expression') },
            ],
            onChange: nextMode => {
              updateRule(rule.id, { conditionType: nextMode });
              renderAll(true);
            },
          }),
        ),
      );

      if (condMode === 'expression') {
        form.appendChild(
          createFormItem(
            t('conditionalFormat.expression'),
            createExpressionFieldControl({
              ctx,
              ariaLabel: t('conditionalFormat.expression'),
              value: rule.expression ?? '',
              mode: 'expression',
              placeholder: '{amount} > 1000',
              onChange: expression => updateRule(rule.id, { conditionType: 'expression', expression }),
            }),
          ),
        );
      } else {
        form.appendChild(
          createFormItem(
            t('conditionalFormat.conditionField'),
            createExpressionFieldControl({
              ctx,
              ariaLabel: t('conditionalFormat.conditionField'),
              value: rule.field ?? '',
              mode: 'expression',
              placeholder: '{amount}',
              onChange: field => updateRule(rule.id, { conditionType: 'value', field }),
            }),
          ),
        );
        form.appendChild(
          createFormItem(
            t('conditionalFormat.dataType'),
            createSelect<ConditionDataType>({
              ariaLabel: t('conditionalFormat.dataType'),
              value: rule.dataType ?? 'string',
              searchable: false,
              options: [
                { value: 'string', label: lbl('文本 (String)', 'String') },
                { value: 'number', label: lbl('数值 (Number)', 'Number') },
                { value: 'date', label: lbl('日期 (Date)', 'Date') },
                { value: 'boolean', label: lbl('布尔 (Boolean)', 'Boolean') },
                { value: 'expression', label: lbl('表达式 (Expression)', 'Expression') },
              ],
              onChange: dataType => {
                if (dataType) {
                  updateRule(rule.id, { conditionType: 'value', dataType });
                  renderAll(true);
                }
              },
            }),
          ),
        );
        const curOp: ConditionOperator = rule.operator ?? 'equalTo';
        form.appendChild(
          createFormItem(
            t('conditionalFormat.operator'),
            createSelect<ConditionOperator>({
              ariaLabel: t('conditionalFormat.operator'),
              value: curOp,
              searchable: false,
              options: [
                { value: 'equalTo', label: lbl('等于 (=)', 'Equal (=)') },
                { value: 'notEqualTo', label: lbl('不等于 (!=)', 'Not Equal (!=)') },
                { value: 'greaterThan', label: lbl('大于 (>)', 'Greater Than (>)') },
                { value: 'greaterThanOrEqualTo', label: lbl('大于等于 (>=)', 'Greater or Equal (>=)') },
                { value: 'lessThan', label: lbl('小于 (<)', 'Less Than (<)') },
                { value: 'lessThanOrEqualTo', label: lbl('小于等于 (<=)', 'Less or Equal (<=)') },
                { value: 'between', label: lbl('介于区间 (Between)', 'Between') },
                { value: 'notBetween', label: lbl('不在区间 (Not Between)', 'Not Between') },
                { value: 'containing', label: lbl('包含 (Contains)', 'Containing') },
                { value: 'notContaining', label: lbl('不包含 (Not Contains)', 'Not Containing') },
                { value: 'beginningWith', label: lbl('开头是 (Starts With)', 'Beginning With') },
                { value: 'endingWith', label: lbl('结尾是 (Ends With)', 'Ending With') },
              ],
              onChange: operator => {
                if (operator) {
                  updateRule(rule.id, { conditionType: 'value', operator });
                  renderAll(true);
                }
              },
            }),
          ),
        );

        const isRangeOp = curOp === 'between' || curOp === 'notBetween';
        form.appendChild(
          createFormItem(
            isRangeOp ? lbl('起始值', 'Value From') : t('conditionalFormat.value'),
            createExpressionFieldControl({
              ctx,
              ariaLabel: t('conditionalFormat.value'),
              value: rule.value == null ? '' : String(rule.value),
              mode: 'auto',
              showInlinePreview: false,
              onChange: val => updateRule(rule.id, { conditionType: 'value', value: parseConditionValue(val, rule.dataType ?? 'string') }),
            }),
          ),
        );
        if (isRangeOp) {
          form.appendChild(
            createFormItem(
              lbl('结束值', 'Value To'),
              createExpressionFieldControl({
                ctx,
                ariaLabel: lbl('结束值', 'Value To'),
                value: rule.valueTo == null ? '' : String(rule.valueTo),
                mode: 'auto',
                showInlinePreview: false,
                onChange: val => updateRule(rule.id, { conditionType: 'value', valueTo: parseConditionValue(val, rule.dataType ?? 'string') }),
              }),
            ),
          );
        }
      }

      form.appendChild(
        createFormItem(
          t('conditionalFormat.breakIfTrue'),
          createCheckbox({
            checked: Boolean(rule.breakIfTrue),
            label: t('conditionalFormat.breakIfTrue'),
            onChange: breakIfTrue => updateRule(rule.id, { breakIfTrue }),
          }),
        ),
      );

      form.appendChild(h('div', { className: 'rd-ui-divider' }));

      const overrides = (rule.overrides ?? {}) as Record<string, any>;
      const setOverride = (key: string, val: unknown) => {
        updateRule(rule.id, { overrides: { ...overrides, [key]: val } });
      };

      // Live style preview swatch
      const previewSwatch = h('div', {
        text: overrides.textExpression || overrides.text || lbl('示例预览文本 AaBb 123.45', 'Sample Preview AaBb 123.45'),
        style: {
          padding: '6px 10px',
          borderRadius: '4px',
          border: '1px solid var(--rd-border, #cbd5e1)',
          fontWeight: overrides.font?.bold ? '700' : '400',
          fontStyle: overrides.font?.italic ? 'italic' : 'normal',
          textDecoration: [overrides.font?.underline ? 'underline' : '', overrides.font?.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
          color: overrides.font?.color || 'var(--rd-text, #111827)',
          background: overrides.backgroundColor || 'var(--rd-surface-alt, #f8fafc)',
          fontSize: '12px',
        },
      });
      form.appendChild(createFormItem(lbl('效果预览', 'Preview'), previewSwatch));

      const styleRow = h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } });
      styleRow.appendChild(
        createButton({
          ariaLabel: t('conditionalFormat.bold'),
          icon: 'bold',
          variant: overrides.font?.bold ? 'primary' : 'default',
          onClick: () => { setOverride('font', { ...(overrides.font ?? {}), bold: !overrides.font?.bold }); renderAll(true); },
        }),
      );
      styleRow.appendChild(
        createButton({
          ariaLabel: t('conditionalFormat.italic'),
          icon: 'italic',
          variant: overrides.font?.italic ? 'primary' : 'default',
          onClick: () => { setOverride('font', { ...(overrides.font ?? {}), italic: !overrides.font?.italic }); renderAll(true); },
        }),
      );
      styleRow.appendChild(
        createButton({
          ariaLabel: t('conditionalFormat.underline'),
          icon: 'underline',
          variant: overrides.font?.underline ? 'primary' : 'default',
          onClick: () => { setOverride('font', { ...(overrides.font ?? {}), underline: !overrides.font?.underline }); renderAll(true); },
        }),
      );
      styleRow.appendChild(
        createButton({
          ariaLabel: lbl('删除线', 'Strikethrough'),
          label: 'S',
          variant: overrides.font?.strikethrough ? 'primary' : 'default',
          onClick: () => { setOverride('font', { ...(overrides.font ?? {}), strikethrough: !overrides.font?.strikethrough }); renderAll(true); },
        }),
      );
      form.appendChild(createFormItem(t('conditionalFormat.formatting'), styleRow));

      form.appendChild(
        createFormItem(
          t('conditionalFormat.textColor'),
          createColorPicker({
            ariaLabel: t('conditionalFormat.textColor'),
            value: overrides.font?.color ?? '',
            onChange: color => setOverride('font', { ...(overrides.font ?? {}), color: color || undefined }),
          }),
        ),
      );
      form.appendChild(
        createFormItem(
          t('conditionalFormat.backgroundColor'),
          createColorPicker({
            ariaLabel: t('conditionalFormat.backgroundColor'),
            value: overrides.backgroundColor ?? '',
            onChange: color => setOverride('backgroundColor', color || undefined),
          }),
        ),
      );
      form.appendChild(
        createFormItem(
          t('conditionalFormat.textReplacement'),
          createExpressionFieldControl({
            ctx,
            ariaLabel: t('conditionalFormat.textReplacement'),
            value: overrides.textExpression ?? overrides.text ?? '',
            mode: 'auto',
            placeholder: t('conditionalFormat.textReplacementPlaceholder'),
            onChange: text => {
              const cleaned = text || undefined;
              updateRule(rule.id, {
                overrides: {
                  ...overrides,
                  textExpression: cleaned,
                  text: undefined,
                },
              });
            },
          }),
        ),
      );
    }

    detailHost.appendChild(form);
  };

  const sidebarToolbar = h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } });
  sidebarToolbar.appendChild(
    createButton({
      label: t('conditionalFormat.new'),
      icon: 'plus',
      onClick: () => {
        selectedId = ctx.store.getState().createConditionalFormat({ name: t('conditionalFormat.newFormatName') });
        selectedRuleIndex = 0;
        renderAll(true);
      },
    }),
  );
  sidebarToolbar.appendChild(
    createButton({
      label: t('conditionalFormat.duplicate'),
      icon: 'copy',
      onClick: () => {
        if (!selectedId) return;
        const nextId = ctx.store.getState().duplicateConditionalFormat(selectedId);
        if (nextId) selectedId = nextId;
        selectedRuleIndex = 0;
        renderAll(true);
      },
    }),
  );
  sidebarToolbar.appendChild(
    createButton({
      label: t('conditionalFormat.delete'),
      icon: 'delete',
      danger: true,
      onClick: () => {
        if (!selectedId) return;
        const deletingId = selectedId;
        openConfirmModal({
          title: t('conditionalFormat.deleteTitle'),
          content: t('conditionalFormat.deleteDescription'),
          okText: t('conditionalFormat.confirm'),
          cancelText: t('conditionalFormat.cancel'),
          danger: true,
          onOk: () => {
            ctx.store.getState().deleteConditionalFormat(deletingId);
            selectedId = ctx.store.getState().template.conditionalFormats[0]?.id ?? null;
            selectedRuleIndex = 0;
            renderAll(true);
          },
        });
      },
    }),
  );

  sidebar.appendChild(sidebarToolbar);
  sidebar.appendChild(
    createInput({
      ariaLabel: t('conditionalFormat.search'),
      placeholder: t('conditionalFormat.search'),
      onInput: val => {
        searchText = val;
        renderAll(true);
      },
    }),
  );
  sidebar.appendChild(listHost);

  container.appendChild(sidebar);
  container.appendChild(detailHost);

  const unsubscribe = ctx.store.subscribe(() => renderAll(false));
  renderAll(true);

  let modal: ModalController;
  const close = () => {
    unsubscribe();
    modal.close();
    onClose();
  };

  modal = openModal({
    title: t('conditionalFormat.title'),
    ariaLabel: t('conditionalFormat.title'),
    width: 960,
    body: container,
    footer: [createButton({ label: t('conditionalFormat.done'), variant: 'primary', onClick: close })],
    onClose: close,
  });

  return modal;
}
