import type { DataField, DataSource } from '@report-designer/core';
import { expandJsonDataBySources, inferJsonDictionary } from '@report-designer/core';
import type { DesignerContext } from '../../ui/dom';
import { h } from '../../ui/dom';
import { createButton, createTextArea, openModal, type ModalController } from '../../ui/controls';

export function openJsonDataSourceDialog(ctx: DesignerContext, onClose?: () => void): ModalController {
  const t = ctx.t;
  let json = '';
  let modal: ModalController;

  const body = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } });
  const errorHost = h('div');
  const tableHost = h('div');

  const addBtn = createButton({
    label: t('jsonDataSource.addDataSources'),
    variant: 'primary',
    disabled: true,
    onClick: () => {
      if (!parsedValue) return;
      const inferred = inferJsonDictionary(parsedValue);
      const nextSources: DataSource[] = inferred.dataSources.map(source => {
        const fields = source.fields ?? [];
        const mappedFields: DataField[] = fields.map(field => ({
          name: field.name,
          type: field.type === 'null' ? 'string' : field.type,
          label: field.name,
        }));
        return {
          id: source.id,
          name: source.name,
          type: 'json',
          path: source.path,
          fields: mappedFields,
          schema: mappedFields,
        };
      });

      const state = ctx.store.getState();
      state.updateTemplate(template => ({
        ...template,
        dataSources: nextSources,
      }));
      state.setDataSources(expandJsonDataBySources(parsedValue, nextSources));
      modal.close();
      onClose?.();
    },
  });

  const cancelBtn = createButton({
    label: t('common.cancel'),
    onClick: () => {
      modal.close();
      onClose?.();
    },
  });

  let parsedValue: Record<string, unknown> | null = null;

  const updatePreview = () => {
    errorHost.textContent = '';
    tableHost.textContent = '';
    parsedValue = null;

    if (json.trim()) {
      try {
        parsedValue = JSON.parse(json) as Record<string, unknown>;
      } catch {
        errorHost.appendChild(h('div', { className: 'rd-ui-alert rd-ui-alert-error', text: t('jsonDataSource.invalidJson') }));
      }
    }

    const inferred = parsedValue ? inferJsonDictionary(parsedValue) : { dataSources: [] };
    addBtn.disabled = inferred.dataSources.length === 0;

    const table = h('table', { className: 'rd-ui-table' });
    const thead = h(
      'thead',
      null,
      h(
        'tr',
        null,
        h('th', { text: t('jsonDataSource.column.name') }),
        h('th', { text: t('jsonDataSource.column.path') }),
        h('th', { text: t('jsonDataSource.column.fields') }),
      ),
    );
    const tbody = h('tbody');
    for (const source of inferred.dataSources) {
      tbody.appendChild(
        h(
          'tr',
          null,
          h('td', { text: source.id }),
          h('td', { text: source.path === source.id ? t('jsonDataSource.rootArray') : source.path ?? '' }),
          h('td', { text: (source.fields ?? []).map(f => f.name).join(', ') }),
        ),
      );
    }
    table.appendChild(thead);
    table.appendChild(tbody);
    tableHost.appendChild(table);
  };

  const textarea = createTextArea({
    ariaLabel: 'JSON',
    rows: 8,
    placeholder: '{ "employees": [{ "name": "Alice", "salary": 100 }] }',
    onInput: value => {
      json = value;
      updatePreview();
    },
  });

  body.appendChild(textarea);
  body.appendChild(errorHost);
  body.appendChild(tableHost);
  updatePreview();

  modal = openModal({
    title: t('jsonDataSource.title'),
    width: 720,
    body,
    footer: [cancelBtn, addBtn],
    onClose: () => {
      modal.close();
      onClose?.();
    },
  });

  return modal;
}
