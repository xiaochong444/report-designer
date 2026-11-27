import type { ConditionRule, ConditionalFormat } from '@report-designer/core';
import type { DesignerContext } from '../ui/dom';
import { h } from '../ui/dom';
import {
  createButton,
  createCheckbox,
  createColorPicker,
  createFormItem,
  createInput,
  createSelect,
  openConfirmModal,
  openModal,
  type ModalController,
} from '../ui/controls';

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
  let searchText = '';
  let selectedId: string | null = ctx.store.getState().template.conditionalFormats[0]?.id ?? null;

  const container = h('div', { style: { display: 'flex', height: 540, minHeight: 0, gap: 12 } });
  const sidebar = h('aside', {
    style: { width: 248, display: 'flex', minHeight: 0, flexDirection: 'column', gap: 8, borderRight: '1px solid #e5e7eb', paddingRight: 12 },
  });
  const listHost = h('div', { style: { flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 4 } });
  const detailHost = h('div', { style: { flex: 1, minWidth: 0, overflow: 'auto' } });

  const renderAll = () => {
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
                  renderAll();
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
    form.appendChild(
      createFormItem(
        t('conditionalFormat.name'),
        createInput({
          ariaLabel: t('conditionalFormat.name'),
          value: selected.name,
          onChange: name => updateSelectedFormat({ name }),
        }),
      ),
    );
    form.appendChild(
      createButton({
        label: t('conditionalFormat.applyToSelected'),
        variant: 'primary',
        disabled: state.selectedComponentIds.length === 0,
        style: { alignSelf: 'flex-start' },
        onClick: () => ctx.store.getState().applySelectedConditionalFormat(selected.id),
      }),
    );

    const rule = selected.rules[0];
    if (!rule) {
      form.appendChild(h('div', { className: 'rd-ui-empty', text: t('conditionalFormat.noRules') }));
    } else {
      form.appendChild(h('div', { className: 'rd-ui-divider' }));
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
          t('conditionalFormat.expression'),
          createInput({
            ariaLabel: t('conditionalFormat.expression'),
            value: rule.expression ?? '',
            onChange: expression => updateRule(rule.id, { conditionType: 'expression', expression }),
          }),
        ),
      );
      form.appendChild(
        createFormItem(
          t('conditionalFormat.conditionField'),
          createInput({
            ariaLabel: t('conditionalFormat.conditionField'),
            value: rule.field ?? '',
            onChange: field => updateRule(rule.id, { conditionType: field ? 'value' : 'expression', field }),
          }),
        ),
      );
      form.appendChild(
        createFormItem(
          t('conditionalFormat.dataType'),
          createSelect<ConditionDataType>({
            ariaLabel: t('conditionalFormat.dataType'),
            value: rule.dataType ?? 'string',
            options: [
              { value: 'string', label: 'string' },
              { value: 'number', label: 'number' },
              { value: 'date', label: 'date' },
              { value: 'boolean', label: 'boolean' },
            ],
            onChange: dataType => { if (dataType) updateRule(rule.id, { dataType }); },
          }),
        ),
      );
      form.appendChild(
        createFormItem(
          t('conditionalFormat.operator'),
          createSelect<ConditionOperator>({
            ariaLabel: t('conditionalFormat.operator'),
            value: rule.operator ?? 'equalTo',
            options: [
              { value: 'equalTo', label: '=' },
              { value: 'notEqualTo', label: '!=' },
              { value: 'greaterThan', label: '>' },
              { value: 'greaterThanOrEqualTo', label: '>=' },
              { value: 'lessThan', label: '<' },
              { value: 'lessThanOrEqualTo', label: '<=' },
              { value: 'containing', label: 'containing' },
              { value: 'notContaining', label: 'notContaining' },
              { value: 'beginningWith', label: 'beginningWith' },
              { value: 'endingWith', label: 'endingWith' },
              { value: 'between', label: 'between' },
              { value: 'notBetween', label: 'notBetween' },
            ],
            onChange: operator => { if (operator) updateRule(rule.id, { conditionType: 'value', operator }); },
          }),
        ),
      );
      form.appendChild(
        createFormItem(
          t('conditionalFormat.value'),
          createInput({
            ariaLabel: t('conditionalFormat.value'),
            value: rule.value == null ? '' : String(rule.value),
            onChange: val => updateRule(rule.id, { conditionType: 'value', value: parseConditionValue(val, rule.dataType ?? 'string') }),
          }),
        ),
      );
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
      form.appendChild(h('div', { text: t('conditionalFormat.formatting'), style: { fontWeight: 600 } }));

      const overrides = (rule.overrides ?? {}) as Record<string, any>;
      const setOverride = (key: string, val: unknown) => {
        updateRule(rule.id, { overrides: { ...overrides, [key]: val } });
      };

      const styleRow = h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } });
      styleRow.appendChild(
        createButton({
          ariaLabel: t('conditionalFormat.bold'),
          icon: 'bold',
          variant: overrides.font?.bold ? 'primary' : 'default',
          onClick: () => setOverride('font', { ...(overrides.font ?? {}), bold: !overrides.font?.bold }),
        }),
      );
      styleRow.appendChild(
        createButton({
          ariaLabel: t('conditionalFormat.italic'),
          icon: 'italic',
          variant: overrides.font?.italic ? 'primary' : 'default',
          onClick: () => setOverride('font', { ...(overrides.font ?? {}), italic: !overrides.font?.italic }),
        }),
      );
      styleRow.appendChild(
        createButton({
          ariaLabel: t('conditionalFormat.underline'),
          icon: 'underline',
          variant: overrides.font?.underline ? 'primary' : 'default',
          onClick: () => setOverride('font', { ...(overrides.font ?? {}), underline: !overrides.font?.underline }),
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
          createInput({
            ariaLabel: t('conditionalFormat.textReplacement'),
            value: overrides.text ?? '',
            placeholder: t('conditionalFormat.textReplacementPlaceholder'),
            onChange: text => setOverride('text', text || undefined),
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
        renderAll();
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
        renderAll();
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
            renderAll();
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
        renderAll();
      },
    }),
  );
  sidebar.appendChild(listHost);

  container.appendChild(sidebar);
  container.appendChild(detailHost);

  const unsubscribe = ctx.store.subscribe(() => renderAll());
  renderAll();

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
