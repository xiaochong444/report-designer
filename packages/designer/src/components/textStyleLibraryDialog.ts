import { getReportFontOptions, type BorderConfig, type FontConfig, type ReportStyle, type TextFormatConfig } from '@report-designer/core';
import type { DesignerContext } from '../ui/dom';
import { applyStyles, h } from '../ui/dom';
import {
  createButton,
  createColorPicker,
  createFormItem,
  createInput,
  createSegmented,
  createSwitch,
  openConfirmModal,
  openModal,
  type ModalController,
} from '../ui/controls';
import { createFontEditor } from './properties/fontEditor';
import { createBorderEditor, createPaddingEditor, mergeBorderValue, mergePaddingValue } from './properties/boxStyleEditors';
import { createTextFormatEditor } from './textFormatEditor';

const EMPTY_FONT: FontConfig = {
  family: 'Arial',
  size: 10,
  bold: false,
  italic: false,
  underline: false,
  strikethrough: false,
  color: '#000000',
};

const EMPTY_FORMAT: TextFormatConfig = { type: 'none' };

export function openTextStyleLibraryDialog(ctx: DesignerContext, onClose: () => void): ModalController {
  const t = ctx.t;
  let search = '';
  let selectedId: string | undefined = ctx.store.getState().template.styles[0]?.id;

  const container = h('div', {
    style: { display: 'grid', gridTemplateColumns: '240px 380px minmax(200px, 1fr)', gap: 12, height: 540, minHeight: 0 },
  });
  const listCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, borderRight: '1px solid #e5e7eb', paddingRight: 10, minHeight: 0 } });
  const propsCol = h('div', { style: { overflow: 'auto', borderRight: '1px solid #e5e7eb', paddingRight: 10, minHeight: 0 } });
  const previewCol = h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 } });

  const listItemsHost = h('div', { style: { flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 4 } });

  const renderAll = () => {
    const state = ctx.store.getState();
    const styles = state.template.styles;
    const kw = search.trim().toLowerCase();
    const filtered = kw
      ? styles.filter(s => s.name.toLowerCase().includes(kw) || s.id.toLowerCase().includes(kw))
      : styles;

    const selected = filtered.find(s => s.id === selectedId) ?? filtered[0];
    selectedId = selected?.id;

    // Render list
    listItemsHost.textContent = '';
    if (filtered.length === 0) {
      listItemsHost.appendChild(h('div', { className: 'rd-ui-empty', text: t('styleLibrary.noStyles') }));
    } else {
      for (const style of filtered) {
        const usage = state.getTextStyleUsageCount(style.id);
        const isSelected = style.id === selected?.id;
        const row = h(
          'button',
          {
            className: `rd-field-option${isSelected ? ' rd-field-option-active' : ''}`,
            style: { height: 'auto', padding: '6px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
            attrs: { type: 'button' },
            on: {
              click: () => {
                selectedId = style.id;
                renderAll();
              },
            },
          },
          h('span', { text: style.name, style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }),
          h(
            'span',
            { style: { display: 'inline-flex', gap: 4, flex: 'none' } },
            style.isDefault ? h('span', { className: 'rd-ui-tag rd-ui-tag-blue', text: t('common.default') }) : null,
            usage > 0 ? h('span', { className: 'rd-ui-tag', text: String(usage) }) : null,
          ),
        );
        listItemsHost.appendChild(row);
      }
    }

    // Render properties & preview
    propsCol.textContent = '';
    previewCol.textContent = '';
    if (!selected) {
      propsCol.appendChild(h('div', { className: 'rd-ui-empty', text: t('styleLibrary.selectStyle') }));
      return;
    }

    const update = (updates: Partial<ReportStyle>) => {
      ctx.store.getState().updateTextStyle(selected.id, updates);
    };

    const form = h('div', { className: 'rd-ui-form' });
    form.appendChild(
      createFormItem(
        t('styleLibrary.name'),
        createInput({
          ariaLabel: t('styleLibrary.aria.name'),
          value: selected.name,
          onChange: nextName => {
            if (nextName.trim()) {
              ctx.store.getState().renameTextStyle(selected.id, nextName.trim());
            }
          },
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('styleLibrary.background'),
        createColorPicker({
          ariaLabel: t('styleLibrary.aria.background'),
          value: selected.backgroundColor ?? '',
          onChange: color => update({ backgroundColor: color || undefined }),
        }),
      ),
    );
    form.appendChild(
      createFontEditor({
        value: { ...EMPTY_FONT, ...(selected.font ?? {}) },
        onChange: nextFont => update({ font: nextFont }),
        reportFontOptions: getReportFontOptions(state.template.fonts, ctx.getLocale()),
        labels: {
          fontFamily: t('styleLibrary.fontFamily'),
          fontSize: t('styleLibrary.fontSize'),
          textColor: t('styleLibrary.textColor'),
          bold: t('styleLibrary.bold'),
          italic: t('styleLibrary.italic'),
          underline: t('styleLibrary.underline'),
          strike: t('styleLibrary.strike'),
        },
        ariaLabels: {
          fontFamily: t('styleLibrary.aria.fontFamily'),
          fontSize: t('styleLibrary.aria.fontSize'),
          textColor: t('styleLibrary.aria.textColor'),
        },
      }),
    );
    form.appendChild(
      createFormItem(
        t('styleLibrary.align'),
        createSegmented<'left' | 'center' | 'right'>({
          ariaLabel: t('styleLibrary.align'),
          value: selected.textAlign ?? 'left',
          options: [
            { value: 'left', icon: 'alignLeft', ariaLabel: t('styleLibrary.left') },
            { value: 'center', icon: 'alignCenter', ariaLabel: t('styleLibrary.center') },
            { value: 'right', icon: 'alignRight', ariaLabel: t('styleLibrary.right') },
          ],
          onChange: textAlign => update({ textAlign }),
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('styleLibrary.vertical'),
        createSegmented<'top' | 'middle' | 'bottom'>({
          ariaLabel: t('styleLibrary.vertical'),
          value: selected.verticalAlign ?? 'top',
          options: [
            { value: 'top', label: t('styleLibrary.verticalTop') },
            { value: 'middle', label: t('styleLibrary.verticalMiddle') },
            { value: 'bottom', label: t('styleLibrary.verticalBottom') },
          ],
          onChange: verticalAlign => update({ verticalAlign }),
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('styleLibrary.canGrow'),
        createSwitch({
          ariaLabel: t('styleLibrary.canGrow'),
          checked: Boolean(selected.canGrow),
          onChange: canGrow => update({ canGrow }),
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('styleLibrary.canShrink'),
        createSwitch({
          ariaLabel: t('styleLibrary.canShrink'),
          checked: Boolean(selected.canShrink),
          onChange: canShrink => update({ canShrink }),
        }),
      ),
    );

    form.appendChild(h('div', { className: 'rd-ui-divider' }));
    form.appendChild(
      createBorderEditor({
        value: selected.border ? mergeBorderValue(selected.border as BorderConfig) : undefined,
        onChange: (border: BorderConfig | undefined) => update({ border }),
        labels: {
          style: t('styleLibrary.borderStyle'),
          none: t('styleLibrary.borderNone'),
          solid: t('styleLibrary.borderSolid'),
          dashed: t('styleLibrary.borderDashed'),
          dotted: t('styleLibrary.borderDotted'),
          double: t('styleLibrary.borderDouble'),
          width: t('styleLibrary.borderWidth'),
          color: t('styleLibrary.borderColor'),
          sides: t('styleLibrary.applySides'),
          sideLabels: {
            top: t('styleLibrary.sideTop'),
            right: t('styleLibrary.sideRight'),
            bottom: t('styleLibrary.sideBottom'),
            left: t('styleLibrary.sideLeft'),
          },
        },
      }),
    );

    form.appendChild(h('div', { className: 'rd-ui-divider' }));
    form.appendChild(
      createPaddingEditor({
        value: selected.padding ? mergePaddingValue(selected.padding as any) : undefined,
        onChange: padding => update({ padding }),
        labels: {
          title: t('styleLibrary.padding'),
          top: t('styleLibrary.sideTop'),
          right: t('styleLibrary.sideRight'),
          bottom: t('styleLibrary.sideBottom'),
          left: t('styleLibrary.sideLeft'),
          ariaTop: t('styleLibrary.aria.paddingTop'),
          ariaRight: t('styleLibrary.aria.paddingRight'),
          ariaBottom: t('styleLibrary.aria.paddingBottom'),
          ariaLeft: t('styleLibrary.aria.paddingLeft'),
        },
      }),
    );

    form.appendChild(h('div', { className: 'rd-ui-divider' }));
    form.appendChild(
      createTextFormatEditor({
        value: selected.format ?? EMPTY_FORMAT,
        i18n: ctx.getI18n(),
        onChange: format => update({ format }),
      }),
    );

    propsCol.appendChild(form);

    // Preview column
    previewCol.appendChild(h('div', { text: t('styleLibrary.preview'), style: { fontWeight: 600 } }));
    const sampleBox = h('div', {
      text: t('styleLibrary.previewSample'),
      style: {
        minHeight: 80,
        padding: 12,
        borderRadius: 4,
        backgroundColor: selected.backgroundColor ?? '#ffffff',
        border: '1px solid #d1d5db',
        display: 'flex',
        alignItems: selected.verticalAlign === 'middle' ? 'center' : selected.verticalAlign === 'bottom' ? 'flex-end' : 'flex-start',
        justifyContent: selected.textAlign === 'center' ? 'center' : selected.textAlign === 'right' ? 'flex-end' : 'flex-start',
      },
    });
    const font = { ...EMPTY_FONT, ...(selected.font ?? {}) };
    applyStyles(sampleBox, {
      fontFamily: font.family,
      fontSize: `${(font.size ?? 10) * 1.333}px`,
      fontWeight: font.bold ? '700' : '400',
      fontStyle: font.italic ? 'italic' : 'normal',
      color: font.color ?? '#000000',
      textDecoration: [font.underline ? 'underline' : null, font.strikethrough ? 'line-through' : null].filter(Boolean).join(' ') || 'none',
    });
    previewCol.appendChild(sampleBox);

    const actionBar = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } });
    actionBar.appendChild(
      createButton({
        label: t('styleLibrary.setDefault'),
        icon: 'check',
        disabled: Boolean(selected.isDefault),
        onClick: () => ctx.store.getState().setDefaultTextStyle(selected.id),
      }),
    );
    actionBar.appendChild(
      createButton({
        label: t('styleLibrary.applyToSelected'),
        variant: 'primary',
        disabled: state.selectedComponentIds.length === 0,
        onClick: () => ctx.store.getState().applySelectedStyle(selected.id),
      }),
    );
    previewCol.appendChild(actionBar);
  };

  // List toolbar
  const listToolbar = h('div', { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } });
  listToolbar.appendChild(
    createButton({
      label: t('common.new'),
      icon: 'plus',
      onClick: () => {
        selectedId = ctx.store.getState().createTextStyle({ name: t('styleLibrary.newStyleName') });
        renderAll();
      },
    }),
  );
  listToolbar.appendChild(
    createButton({
      label: t('common.duplicate'),
      icon: 'copy',
      onClick: () => {
        if (!selectedId) return;
        const nextId = ctx.store.getState().duplicateTextStyle(selectedId);
        if (nextId) selectedId = nextId;
        renderAll();
      },
    }),
  );
  listToolbar.appendChild(
    createButton({
      label: t('common.delete'),
      icon: 'delete',
      danger: true,
      onClick: () => {
        if (!selectedId) return;
        const targetId = selectedId;
        const usage = ctx.store.getState().getTextStyleUsageCount(targetId);
        openConfirmModal({
          title: t('styleLibrary.deleteTitle'),
          content: usage > 0 ? t('styleLibrary.deleteInUse', { count: usage }) : t('styleLibrary.deleteUnused'),
          okText: t('common.delete'),
          cancelText: t('common.cancel'),
          danger: true,
          onOk: () => {
            ctx.store.getState().deleteTextStyle(targetId);
            selectedId = ctx.store.getState().template.styles[0]?.id;
            renderAll();
          },
        });
      },
    }),
  );

  listCol.appendChild(listToolbar);
  listCol.appendChild(
    createInput({
      ariaLabel: t('styleLibrary.aria.search'),
      placeholder: t('styleLibrary.searchPlaceholder'),
      onInput: val => {
        search = val;
        renderAll();
      },
    }),
  );
  listCol.appendChild(listItemsHost);

  container.appendChild(listCol);
  container.appendChild(propsCol);
  container.appendChild(previewCol);

  const unsubscribe = ctx.store.subscribe(() => renderAll());
  renderAll();

  let modal: ModalController;
  const close = () => {
    unsubscribe();
    modal.close();
    onClose();
  };

  modal = openModal({
    title: t('styleLibrary.title'),
    width: 960,
    body: container,
    footer: [createButton({ label: t('common.done'), variant: 'primary', onClick: close })],
    onClose: close,
  });

  return modal;
}
