import { createDefaultPageBorder, createDefaultPageWatermark, getReportFontOptions } from '@report-designer/core';
import type { Margins, PageBorder, PageOrientation, PageWatermark } from '@report-designer/core';
import {
  detectPaperType,
  formatUnitValue,
  getPaperPresetSize,
  getUnitStep,
  parseUnitValue,
  PAPER_PRESETS,
  type PaperType,
  type ReportUnit,
} from '../../page-settings';
import type { DesignerContext } from '../../ui/dom';
import { h } from '../../ui/dom';
import {
  createButton,
  createCheckbox,
  createColorPicker,
  createFormItem,
  createInput,
  createNumberInput,
  createSegmented,
  createSelect,
  createSwitch,
  openModal,
  type ModalController,
} from '../../ui/controls';
import { createFontEditor } from '../properties/fontEditor';
import { createExpressionFieldControl } from '../expression/expressionFieldControl';

export function openPageSetupDialog(ctx: DesignerContext, onClose?: () => void): ModalController {
  const t = ctx.t;
  const state = ctx.store.getState();
  const page = state.template.pages.find(item => item.id === state.currentPageId) ?? state.template.pages[0];

  let orientation: PageOrientation = page?.orientation ?? 'portrait';
  let width = page?.width ?? 210;
  let height = page?.height ?? 297;
  let pageName = page?.name ?? '';
  let backgroundColor = page?.backgroundColor ?? '#ffffff';
  let watermark: PageWatermark = page?.watermark ? { ...page.watermark } : createDefaultPageWatermark();
  let pageBorder: PageBorder = page?.pageBorder
    ? { ...page.pageBorder, sides: { ...page.pageBorder.sides } }
    : createDefaultPageBorder();
  let margins: Margins = page?.margins ? { ...page.margins } : { top: 20, right: 20, bottom: 20, left: 20 };
  let paperType: PaperType = page ? detectPaperType(page.width, page.height) : 'A4';
  let reportUnit: ReportUnit = state.reportUnit;

  const body = h('div', { style: { maxHeight: 'min(70vh, 660px)', overflowY: 'auto', paddingRight: 4 } });

  const renderForm = () => {
    body.textContent = '';
    const unitStep = getUnitStep(reportUnit);
    const sizeMin = formatUnitValue(20, reportUnit);
    const sizeMax = formatUnitValue(1000, reportUnit);
    const marginMax = formatUnitValue(100, reportUnit);
    const reportFontOptions = getReportFontOptions(ctx.store.getState().template.fonts, ctx.getLocale());

    const form = h('div', { className: 'rd-ui-form' });
    form.appendChild(
      createFormItem(
        t('pageSettings.pageName'),
        createInput({
          ariaLabel: t('pageSettings.pageName'),
          value: pageName,
          onChange: v => { pageName = v; },
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('pageSettings.backgroundColor'),
        createColorPicker({
          ariaLabel: t('pageSettings.backgroundColor'),
          value: backgroundColor,
          onChange: v => { backgroundColor = v; },
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('pageSettings.paperType'),
        createSelect<PaperType>({
          ariaLabel: t('pageSettings.paperType'),
          value: paperType,
          options: [
            ...PAPER_PRESETS.map(item => ({ value: item.value, label: item.label })),
            { value: 'Custom', label: t('pageSettings.custom') },
          ],
          onChange: next => {
            if (!next) return;
            paperType = next;
            if (next !== 'Custom') {
              const size = getPaperPresetSize(next, orientation, width, height);
              width = size.width;
              height = size.height;
            }
            renderForm();
          },
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('pageSettings.reportUnit'),
        createSelect<ReportUnit>({
          ariaLabel: t('pageSettings.reportUnit'),
          value: reportUnit,
          options: [
            { value: 'mm', label: t('pageSettings.millimeter') },
            { value: 'cm', label: t('pageSettings.centimeter') },
          ],
          onChange: next => {
            if (!next) return;
            reportUnit = next;
            renderForm();
          },
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('pageSettings.orientation'),
        createSegmented<PageOrientation>({
          ariaLabel: t('pageSettings.orientation'),
          value: orientation,
          options: [
            { value: 'portrait', label: t('pageSettings.portrait') },
            { value: 'landscape', label: t('pageSettings.landscape') },
          ],
          onChange: next => {
            orientation = next;
            if (paperType !== 'Custom') {
              const nextSize = getPaperPresetSize(paperType, next, width, height);
              width = nextSize.width;
              height = nextSize.height;
            } else {
              const shortSide = Math.min(width, height);
              const longSide = Math.max(width, height);
              width = next === 'portrait' ? shortSide : longSide;
              height = next === 'portrait' ? longSide : shortSide;
            }
            renderForm();
          },
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('pageSettings.width'),
        createNumberInput({
          ariaLabel: t('pageSettings.width'),
          value: formatUnitValue(width, reportUnit),
          min: sizeMin,
          max: sizeMax,
          step: unitStep,
          disabled: paperType !== 'Custom',
          onChange: v => { width = parseUnitValue(v, reportUnit, width); },
        }),
      ),
    );
    form.appendChild(
      createFormItem(
        t('pageSettings.height'),
        createNumberInput({
          ariaLabel: t('pageSettings.height'),
          value: formatUnitValue(height, reportUnit),
          min: sizeMin,
          max: sizeMax,
          step: unitStep,
          disabled: paperType !== 'Custom',
          onChange: v => { height = parseUnitValue(v, reportUnit, height); },
        }),
      ),
    );

    const marginKeys: Array<keyof Margins> = ['top', 'right', 'bottom', 'left'];
    for (const key of marginKeys) {
      const label = t(`pageSettings.${key}` as const);
      form.appendChild(
        createFormItem(
          label,
          createNumberInput({
            ariaLabel: label,
            value: formatUnitValue(margins[key], reportUnit),
            min: 0,
            max: marginMax,
            step: unitStep,
            onChange: v => { margins = { ...margins, [key]: parseUnitValue(v, reportUnit, margins[key]) }; },
          }),
        ),
      );
    }

    // Watermark section
    const wmSection = h('section', { className: 'rd-ui-form', style: { borderTop: '1px solid var(--rd-border, #e5e7eb)', paddingTop: 10, marginTop: 8 } });
    wmSection.appendChild(h('div', { text: t('pageSettings.watermark'), style: { fontWeight: 600, marginBottom: 4 } }));
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkEnabled'),
        createSwitch({
          ariaLabel: t('pageSettings.watermarkEnabled'),
          checked: watermark.enabled,
          onChange: enabled => { watermark = { ...watermark, enabled }; },
        }),
      ),
    );
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkText'),
        createExpressionFieldControl({
          ctx,
          ariaLabel: t('pageSettings.watermarkText'),
          value: watermark.text,
          mode: 'template',
          onChange: text => { watermark = { ...watermark, text }; },
        }),
      ),
    );
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkColor'),
        createColorPicker({
          ariaLabel: t('pageSettings.watermarkColor'),
          value: watermark.color,
          onChange: color => { watermark = { ...watermark, color }; },
        }),
      ),
    );
    wmSection.appendChild(
      createFontEditor({
        value: { family: watermark.fontFamily, size: watermark.fontSize },
        onChange: next => {
          watermark = { ...watermark, fontFamily: next.family || undefined, fontSize: Number(next.size ?? watermark.fontSize) };
        },
        reportFontOptions,
        fields: ['family', 'size'],
        sizeRange: [8, 240],
        labels: {
          fontFamily: t('pageSettings.watermarkFontFamily'),
          fontSize: t('pageSettings.watermarkFontSize'),
          textColor: t('pageSettings.watermarkColor'),
          bold: t('tableCell.bold'),
          italic: t('tableCell.italic'),
          underline: t('tableCell.underline'),
          strike: t('tableCell.strikethrough'),
        },
      }),
    );
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkOpacity'),
        createNumberInput({
          ariaLabel: t('pageSettings.watermarkOpacity'),
          value: watermark.opacity,
          min: 0,
          max: 1,
          step: 0.05,
          onChange: v => { watermark = { ...watermark, opacity: Number(v ?? watermark.opacity) }; },
        }),
      ),
    );
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkAngle'),
        createNumberInput({
          ariaLabel: t('pageSettings.watermarkAngle'),
          value: watermark.angle,
          min: -180,
          max: 180,
          step: 1,
          onChange: v => { watermark = { ...watermark, angle: Number(v ?? watermark.angle) }; },
        }),
      ),
    );
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkHorizontalAlign'),
        createSegmented<PageWatermark['horizontalAlign']>({
          ariaLabel: t('pageSettings.watermarkHorizontalAlign'),
          value: watermark.horizontalAlign,
          options: [
            { value: 'left', icon: 'alignLeft', ariaLabel: t('styleLibrary.left') },
            { value: 'center', icon: 'alignCenter', ariaLabel: t('styleLibrary.center') },
            { value: 'right', icon: 'alignRight', ariaLabel: t('styleLibrary.right') },
          ],
          onChange: horizontalAlign => { watermark = { ...watermark, horizontalAlign }; renderForm(); },
        }),
      ),
    );
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkVerticalAlign'),
        createSegmented<PageWatermark['verticalAlign']>({
          ariaLabel: t('pageSettings.watermarkVerticalAlign'),
          value: watermark.verticalAlign,
          options: [
            { value: 'top', icon: 'valignTop', ariaLabel: t('pageSettings.top') },
            { value: 'middle', icon: 'valignMiddle', ariaLabel: t('styleLibrary.center') },
            { value: 'bottom', icon: 'valignBottom', ariaLabel: t('pageSettings.bottom') },
          ],
          onChange: verticalAlign => { watermark = { ...watermark, verticalAlign }; renderForm(); },
        }),
      ),
    );
    wmSection.appendChild(
      createFormItem(
        t('pageSettings.watermarkShowBehind'),
        createSwitch({
          ariaLabel: t('pageSettings.watermarkShowBehind'),
          checked: watermark.showBehind,
          onChange: showBehind => { watermark = { ...watermark, showBehind }; },
        }),
      ),
    );

    // Page Border section
    const borderSection = h('section', { className: 'rd-ui-form', style: { borderTop: '1px solid #e5e7eb', paddingTop: 10, marginTop: 8 } });
    borderSection.appendChild(h('div', { text: t('pageSettings.appearance'), style: { fontWeight: 600, marginBottom: 4 } }));
    borderSection.appendChild(
      createFormItem(
        t('pageSettings.pageBorder'),
        createSwitch({
          ariaLabel: t('pageSettings.pageBorderEnabled'),
          checked: pageBorder.enabled,
          onChange: enabled => { pageBorder = { ...pageBorder, enabled }; },
        }),
      ),
    );
    borderSection.appendChild(
      createFormItem(
        t('pageSettings.borderStyle'),
        createSelect<PageBorder['style']>({
          ariaLabel: t('pageSettings.borderStyle'),
          value: pageBorder.style,
          options: [
            { value: 'solid', label: t('pageSettings.borderSolid') },
            { value: 'dashed', label: t('pageSettings.borderDashed') },
            { value: 'dotted', label: t('pageSettings.borderDotted') },
            { value: 'double', label: t('pageSettings.borderDouble') },
          ],
          onChange: style => { if (style) pageBorder = { ...pageBorder, style }; },
        }),
      ),
    );
    borderSection.appendChild(
      createFormItem(
        t('pageSettings.borderColor'),
        createColorPicker({
          ariaLabel: t('pageSettings.borderColor'),
          value: pageBorder.color,
          onChange: color => { pageBorder = { ...pageBorder, color }; },
        }),
      ),
    );
    borderSection.appendChild(
      createFormItem(
        t('pageSettings.borderWidth'),
        createNumberInput({
          ariaLabel: t('pageSettings.borderWidth'),
          value: formatUnitValue(pageBorder.width, reportUnit),
          min: 0,
          max: formatUnitValue(10, reportUnit),
          step: unitStep,
          onChange: v => { pageBorder = { ...pageBorder, width: parseUnitValue(v, reportUnit, pageBorder.width) }; },
        }),
      ),
    );
    borderSection.appendChild(
      createFormItem(
        t('pageSettings.borderOffset'),
        createNumberInput({
          ariaLabel: t('pageSettings.borderOffset'),
          value: formatUnitValue(pageBorder.offset ?? 0, reportUnit),
          min: 0,
          max: formatUnitValue(50, reportUnit),
          step: unitStep,
          onChange: v => { pageBorder = { ...pageBorder, offset: parseUnitValue(v, reportUnit, pageBorder.offset ?? 0) }; },
        }),
      ),
    );
    const sideRow = h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } });
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      sideRow.appendChild(
        createCheckbox({
          checked: pageBorder.sides[side],
          label: t(`pageSettings.${side}` as const),
          onChange: checked => {
            pageBorder = { ...pageBorder, sides: { ...pageBorder.sides, [side]: checked } };
          },
        }),
      );
    }
    borderSection.appendChild(createFormItem(t('pageSettings.borderSides'), sideRow));

    body.appendChild(form);
    body.appendChild(wmSection);
    body.appendChild(borderSection);
  };

  renderForm();

  let modal: ModalController;
  const cancelBtn = createButton({
    label: t('common.cancel'),
    onClick: () => {
      modal.close();
      onClose?.();
    },
  });
  const applyBtn = createButton({
    label: t('common.apply'),
    variant: 'primary',
    onClick: () => {
      if (page) {
        const st = ctx.store.getState();
        if (st.reportUnit !== reportUnit) {
          st.setReportUnit(reportUnit);
        }
        st.setPageSettings(page.id, {
          orientation,
          width,
          height,
          name: pageName,
          backgroundColor,
          watermark,
          pageBorder,
          margins,
        });
      }
      modal.close();
      onClose?.();
    },
  });

  modal = openModal({
    title: t('pageSettings.title'),
    width: 560,
    body,
    footer: [cancelBtn, applyBtn],
    onClose: () => {
      modal.close();
      onClose?.();
    },
  });

  return modal;
}
