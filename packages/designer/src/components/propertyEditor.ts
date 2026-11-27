import { getReportFontOptions, supportsComponentStyle } from '@report-designer/core';
import type { ChartComponent, ReportComponent, TableComponent, TextComponent } from '@report-designer/core';
import { BARCODE_FORMATS, QR_CODE_FORMATS } from '@report-designer/viewer';
import { formatUnitValue, getUnitStep, parseUnitValue } from '../page-settings';
import { normalizeTable } from '../table/table-structure';
import { isTextStylePropertyLocked } from '../text-style-application';
import { createArrayPathOptions } from '../data-source-paths';
import { isComponentNameAvailable, normalizeComponentName } from '../report-structure';
import type { ExpressionCatalogExtensions } from '../expression/expression-catalog';
import { buildEventEditorDataContext } from './events/event-editor-utils';
import { openEventEditorDialog } from './events/eventEditorDialog';
import { openExpressionEditorDialog } from './expressionEditorDialog';
import { createBorderEditor, createPaddingEditor } from './properties/boxStyleEditors';
import { createFontEditor } from './properties/fontEditor';
import { createTextFormatEditor } from './textFormatEditor';
import { buildChartPropertySections } from './chart/chartPropertyPanels';
import { h, type DesignerContext } from '../ui/dom';
import {
  createButton,
  createCollapse,
  createColorPicker,
  createFormItem,
  createInput,
  createNumberInput,
  createSegmented,
  createSelect,
  createSwitch,
  type CollapseSection,
} from '../ui/controls';

const NO_CONDITIONAL_FORMAT = '__none__';

function findComponentInTree(components: ReportComponent[], id: string): ReportComponent | null {
  for (const comp of components) {
    if (comp.id === id) return comp;
    if (comp.type === 'panel' && Array.isArray((comp as any).components)) {
      const found = findComponentInTree((comp as any).components, id);
      if (found) return found;
    }
  }
  return null;
}

export function renderComponentPropertyEditor(
  ctx: DesignerContext,
  openKeys: Set<string>,
  expressionExtensions?: ExpressionCatalogExtensions,
): HTMLDivElement {
  const t = ctx.t;
  const locale = ctx.getLocale();
  const isEn = locale === 'en-US';
  const label = (zh: string, en: string) => (isEn ? en : zh);
  const st = ctx.store.getState();

  if (st.selectedComponentIds.length !== 1) {
    return h('div', {
      className: 'rd-ui-empty',
      text: st.selectedComponentIds.length > 1
        ? t('selection.components', { count: st.selectedComponentIds.length })
        : t('propertyPanel.noObjectSelected'),
    });
  }

  const page = st.template.pages.find(p => p.id === st.currentPageId);
  let component: ReportComponent | null = null;
  let bandId: string | null = null;
  if (page) {
    for (const band of page.bands) {
      const found = findComponentInTree(band.components, st.selectedComponentIds[0]);
      if (found) {
        component = found;
        bandId = band.id;
        break;
      }
    }
  }

  if (!component || !bandId || !page) {
    return h('div', { className: 'rd-ui-empty', text: t('propertyPanel.noObjectSelected') });
  }

  const comp = component;
  const anyComp = comp as any;
  const reportUnit = st.reportUnit;
  const unitStep = getUnitStep(reportUnit);
  const fineUnitStep = getUnitStep(reportUnit, 'fine');
  const reportFontOptions = getReportFontOptions(st.template.fonts, locale);
  const bandDataPaths = page.bands
    .map(b => b.dataBand?.dataSourceId ?? b.dataSource)
    .filter((v): v is string => Boolean(v));
  const dataSourceOptions = createArrayPathOptions(st.template.dataSources, st.dataSources, bandDataPaths);

  const updateField = (field: string, value: any) => {
    ctx.store.getState().updateComponent(page.id, bandId!, comp.id, { [field]: value });
  };

  const updateMany = (updates: Record<string, any>) => {
    ctx.store.getState().updateComponent(page.id, bandId!, comp.id, updates);
  };

  const isLocked = (path: string) => comp.type === 'text' && isTextStylePropertyLocked(comp as TextComponent, path);

  const exprInput = (fieldLabel: string, value: string, onConfirm: (v: string) => void) => {
    const group = h('div', { className: 'rd-ui-input-group' });
    group.appendChild(createInput({ ariaLabel: fieldLabel, value, onChange: onConfirm }));
    group.appendChild(
      createButton({
        ariaLabel: t('bandProperties.openExpressionEditorFor', { field: fieldLabel }),
        icon: 'edit',
        onClick: () => openExpressionEditorDialog({ ctx, title: fieldLabel, value, expressionExtensions, onConfirm }),
      }),
    );
    return createFormItem(fieldLabel, group);
  };

  const sections: CollapseSection[] = [];

  // 1. General & Layout
  const layoutForm = h('div', { className: 'rd-ui-form' });
  let nameError: string | null = null;
  layoutForm.appendChild(
    createFormItem(
      label('名称', 'Name'),
      createInput({
        ariaLabel: label('名称', 'Name'),
        value: comp.name ?? '',
        onChange: raw => {
          const normalized = normalizeComponentName(raw);
          if (!normalized || isComponentNameAvailable(ctx.store.getState().template, normalized, comp.id)) {
            nameError = null;
            updateField('name', normalized || undefined);
          } else {
            nameError = label('组件名称已存在', 'Duplicate component name');
          }
        },
      }),
      { error: nameError },
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      'X',
      createNumberInput({
        ariaLabel: 'X',
        value: formatUnitValue(comp.x, reportUnit),
        step: unitStep,
        onChange: v => updateField('x', parseUnitValue(v, reportUnit, comp.x)),
      }),
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      'Y',
      createNumberInput({
        ariaLabel: 'Y',
        value: formatUnitValue(comp.y, reportUnit),
        step: unitStep,
        onChange: v => updateField('y', parseUnitValue(v, reportUnit, comp.y)),
      }),
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      label('宽度', 'Width'),
      createNumberInput({
        ariaLabel: label('宽度', 'Width'),
        value: formatUnitValue(comp.width, reportUnit),
        min: formatUnitValue(1, reportUnit),
        step: unitStep,
        onChange: v => updateField('width', Math.max(1, parseUnitValue(v, reportUnit, comp.width))),
      }),
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      label('高度', 'Height'),
      createNumberInput({
        ariaLabel: label('高度', 'Height'),
        value: formatUnitValue(comp.height, reportUnit),
        min: formatUnitValue(1, reportUnit),
        step: unitStep,
        onChange: v => updateField('height', Math.max(1, parseUnitValue(v, reportUnit, comp.height))),
      }),
    ),
  );
  sections.push({ key: 'layout', label: label('位置与尺寸', 'Layout'), content: layoutForm });

  // 2. Type-specific properties
  if (comp.type === 'text') {
    const textForm = h('div', { className: 'rd-ui-form' });
    textForm.appendChild(exprInput(label('文本内容', 'Text'), anyComp.text ?? '', v => updateField('text', v)));
    textForm.appendChild(
      createFormItem(
        label('水平对齐', 'Align'),
        createSegmented<'left' | 'center' | 'right'>({
          ariaLabel: label('水平对齐', 'Align'),
          value: anyComp.textAlign ?? 'left',
          disabled: isLocked('textAlign'),
          options: [
            { value: 'left', icon: 'alignLeft', ariaLabel: t('styleLibrary.left') },
            { value: 'center', icon: 'alignCenter', ariaLabel: t('styleLibrary.center') },
            { value: 'right', icon: 'alignRight', ariaLabel: t('styleLibrary.right') },
          ],
          onChange: v => updateField('textAlign', v),
        }),
      ),
    );
    textForm.appendChild(
      createFormItem(
        label('垂直对齐', 'Vertical Align'),
        createSegmented<'top' | 'middle' | 'bottom'>({
          ariaLabel: label('垂直对齐', 'Vertical Align'),
          value: anyComp.verticalAlign ?? 'top',
          disabled: isLocked('verticalAlign'),
          options: [
            { value: 'top', icon: 'valignTop', ariaLabel: t('styleLibrary.verticalTop') },
            { value: 'middle', icon: 'valignMiddle', ariaLabel: t('styleLibrary.verticalMiddle') },
            { value: 'bottom', icon: 'valignBottom', ariaLabel: t('styleLibrary.verticalBottom') },
          ],
          onChange: v => updateField('verticalAlign', v),
        }),
      ),
    );
    textForm.appendChild(
      createFormItem(
        t('styleLibrary.canGrow'),
        createSwitch({ ariaLabel: t('styleLibrary.canGrow'), checked: Boolean(anyComp.canGrow), disabled: isLocked('canGrow'), onChange: v => updateField('canGrow', v) }),
      ),
    );
    textForm.appendChild(
      createFormItem(
        t('styleLibrary.canShrink'),
        createSwitch({ ariaLabel: t('styleLibrary.canShrink'), checked: Boolean(anyComp.canShrink), disabled: isLocked('canShrink'), onChange: v => updateField('canShrink', v) }),
      ),
    );

    // Style & Conditional format
    if (supportsComponentStyle(comp)) {
      const styleRow = h('div', { className: 'rd-ui-input-group' });
      styleRow.appendChild(
        createSelect({
          ariaLabel: label('文本样式', 'Text Style'),
          value: comp.style || undefined,
          allowClear: true,
          placeholder: label('无样式', 'None'),
          options: st.template.styles.map(s => ({ value: s.id, label: s.name })),
          onChange: id => {
            if (id) ctx.store.getState().applySelectedStyle(id);
            else ctx.store.getState().unbindSelectedStyle();
          },
        }),
      );
      if (comp.style) {
        styleRow.appendChild(
          createButton({
            ariaLabel: label('解除样式', 'Unbind Style'),
            title: label('解除样式（允许单独修改字体和边框）', 'Unbind Style'),
            icon: 'disconnect',
            onClick: () => ctx.store.getState().unbindSelectedStyle(),
          }),
        );
      }
      textForm.appendChild(createFormItem(label('文本样式', 'Text Style'), styleRow));
    }

    const cfRow = h('div', { className: 'rd-ui-input-group' });
    cfRow.appendChild(
      createSelect({
        ariaLabel: t('ribbon.conditionalFormats'),
        value: comp.conditionalFormat ?? NO_CONDITIONAL_FORMAT,
        options: [
          { value: NO_CONDITIONAL_FORMAT, label: label('无', 'None') },
          ...st.template.conditionalFormats.map(cf => ({ value: cf.id, label: cf.name })),
        ],
        onChange: val => {
          if (!val || val === NO_CONDITIONAL_FORMAT) updateField('conditionalFormat', undefined);
          else ctx.store.getState().applySelectedConditionalFormat(val);
        },
      }),
    );
    cfRow.appendChild(
      createButton({
        ariaLabel: t('ribbon.conditionalFormats'),
        icon: 'partition',
        onClick: () => ctx.store.getState().openConditionalFormatLibrary(),
      }),
    );
    textForm.appendChild(createFormItem(t('ribbon.conditionalFormats'), cfRow));

    sections.push({ key: 'text', label: label('文本', 'Text'), content: textForm });

    sections.push({
      key: 'font',
      label: label('字体', 'Font'),
      content: createFontEditor({
        value: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000', ...(anyComp.font ?? {}) },
        onChange: nextFont => updateField('font', nextFont),
        reportFontOptions,
        disabled: field => isLocked(`font.${field}`),
        labels: {
          fontFamily: t('styleLibrary.fontFamily'),
          fontSize: t('styleLibrary.fontSize'),
          textColor: t('styleLibrary.textColor'),
          bold: t('styleLibrary.bold'),
          italic: t('styleLibrary.italic'),
          underline: t('styleLibrary.underline'),
          strike: t('styleLibrary.strike'),
        },
      }),
    });

    sections.push({
      key: 'format',
      label: t('styleLibrary.format'),
      content: createTextFormatEditor({
        value: anyComp.format,
        i18n: ctx.getI18n(),
        isFieldDisabled: path => isLocked(path),
        onChange: format => updateField('format', format),
      }),
    });
  } else if (comp.type === 'image') {
    const imgForm = h('div', { className: 'rd-ui-form' });
    imgForm.appendChild(exprInput(label('图片地址', 'Source'), anyComp.src ?? '', src => updateField('src', src)));
    imgForm.appendChild(
      createFormItem(
        label('上传图片', 'Upload'),
        createButton({
          label: label('选择文件', 'Choose File'),
          icon: 'upload',
          onClick: () => {
            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.accept = 'image/*';
            fileInput.addEventListener('change', () => {
              const file = fileInput.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') updateField('src', reader.result);
              };
              reader.readAsDataURL(file);
            });
            fileInput.click();
          },
        }),
      ),
    );
    imgForm.appendChild(
      createFormItem(
        label('填充方式', 'Fit Mode'),
        createSelect({
          ariaLabel: label('填充方式', 'Fit Mode'),
          value: anyComp.fitMode ?? 'contain',
          options: [
            { value: 'contain', label: 'Contain' },
            { value: 'cover', label: 'Cover' },
            { value: 'fill', label: 'Fill' },
            { value: 'none', label: 'None' },
          ],
          onChange: fitMode => { if (fitMode) updateField('fitMode', fitMode); },
        }),
      ),
    );
    sections.push({ key: 'image', label: label('图片', 'Image'), content: imgForm });
  } else if (comp.type === 'barcode' || comp.type === 'qrcode') {
    const codeForm = h('div', { className: 'rd-ui-form' });
    codeForm.appendChild(exprInput(label('编码值', 'Value'), anyComp.value ?? '', value => updateField('value', value)));
    const formats = comp.type === 'barcode' ? BARCODE_FORMATS : QR_CODE_FORMATS;
    codeForm.appendChild(
      createFormItem(
        label('编码格式', 'Format'),
        createSelect({
          ariaLabel: label('编码格式', 'Format'),
          value: anyComp.format ?? formats[0],
          options: formats.map(f => ({ value: f, label: f })),
          onChange: format => { if (format) updateField('format', format); },
        }),
      ),
    );
    codeForm.appendChild(
      createFormItem(
        label('前景色', 'Foreground'),
        createColorPicker({ ariaLabel: label('前景色', 'Foreground'), value: anyComp.foregroundColor ?? '#000000', onChange: foregroundColor => updateField('foregroundColor', foregroundColor) }),
      ),
    );
    if (comp.type === 'barcode') {
      codeForm.appendChild(
        createFormItem(
          label('显示文本', 'Show Text'),
          createSwitch({ ariaLabel: label('显示文本', 'Show Text'), checked: Boolean(anyComp.showText), onChange: showText => updateField('showText', showText) }),
        ),
      );
    }
    sections.push({ key: 'code', label: comp.type === 'barcode' ? label('条形码', 'Barcode') : label('二维码', 'QR Code'), content: codeForm });
  } else if (comp.type === 'checkbox') {
    const cbForm = h('div', { className: 'rd-ui-form' });
    cbForm.appendChild(exprInput(label('标签', 'Label'), anyComp.label ?? '', v => updateField('label', v)));
    cbForm.appendChild(exprInput(label('选中值', 'Checked'), String(anyComp.checked ?? false), v => updateField('checked', v === 'true' ? true : v === 'false' ? false : v)));
    cbForm.appendChild(
      createFormItem(
        label('前景色', 'Foreground'),
        createColorPicker({ ariaLabel: label('前景色', 'Foreground'), value: anyComp.foregroundColor ?? '#333333', onChange: foregroundColor => updateField('foregroundColor', foregroundColor) }),
      ),
    );
    sections.push({ key: 'checkbox', label: label('复选框', 'Checkbox'), content: cbForm });
  } else if (comp.type === 'line') {
    const lineForm = h('div', { className: 'rd-ui-form' });
    lineForm.appendChild(createFormItem(label('线条颜色', 'Line Color'), createColorPicker({ ariaLabel: label('线条颜色', 'Line Color'), value: anyComp.lineColor ?? '#000000', onChange: lineColor => updateField('lineColor', lineColor) })));
    lineForm.appendChild(createFormItem(label('线宽', 'Line Width'), createNumberInput({ ariaLabel: label('线宽', 'Line Width'), value: anyComp.lineWidth ?? 0.2, min: 0.1, max: 10, step: 0.1, onChange: lineWidth => updateField('lineWidth', lineWidth ?? 0.2) })));
    lineForm.appendChild(
      createFormItem(
        label('线型', 'Line Style'),
        createSelect({
          ariaLabel: label('线型', 'Line Style'),
          value: anyComp.lineStyle ?? 'solid',
          options: [
            { value: 'solid', label: t('styleLibrary.borderSolid') },
            { value: 'dashed', label: t('styleLibrary.borderDashed') },
            { value: 'dotted', label: t('styleLibrary.borderDotted') },
          ],
          onChange: lineStyle => { if (lineStyle) updateField('lineStyle', lineStyle); },
        }),
      ),
    );
    sections.push({ key: 'line', label: label('线条', 'Line'), content: lineForm });
  } else if (comp.type === 'shape') {
    const shapeForm = h('div', { className: 'rd-ui-form' });
    shapeForm.appendChild(
      createFormItem(
        label('形状', 'Shape'),
        createSelect({
          ariaLabel: label('形状', 'Shape'),
          value: anyComp.shapeType ?? 'rectangle',
          options: [
            { value: 'rectangle', label: label('矩形', 'Rectangle') },
            { value: 'roundRect', label: label('圆角矩形', 'Rounded Rect') },
            { value: 'ellipse', label: label('椭圆', 'Ellipse') },
            { value: 'triangle', label: label('三角形', 'Triangle') },
          ],
          onChange: shapeType => { if (shapeType) updateField('shapeType', shapeType); },
        }),
      ),
    );
    shapeForm.appendChild(createFormItem(label('填充颜色', 'Fill Color'), createColorPicker({ ariaLabel: label('填充颜色', 'Fill Color'), value: anyComp.fillColor ?? '', onChange: fillColor => updateField('fillColor', fillColor || 'transparent') })));
    shapeForm.appendChild(createFormItem(label('边框颜色', 'Border Color'), createColorPicker({ ariaLabel: label('边框颜色', 'Border Color'), value: anyComp.borderColor ?? '#000000', onChange: borderColor => updateField('borderColor', borderColor) })));
    shapeForm.appendChild(createFormItem(label('边框宽度', 'Border Width'), createNumberInput({ ariaLabel: label('边框宽度', 'Border Width'), value: anyComp.borderWidth ?? 0.2, min: 0, max: 10, step: 0.1, onChange: borderWidth => updateField('borderWidth', borderWidth ?? 0.2) })));
    sections.push({ key: 'shape', label: label('形状', 'Shape'), content: shapeForm });
  } else if (comp.type === 'table') {
    const tbl = normalizeTable(comp as TableComponent);
    const hasTableVisibleBorder = Boolean(
      tbl.border && tbl.border.style !== 'none' && tbl.border.width > 0
      && (tbl.border.sides.top || tbl.border.sides.right || tbl.border.sides.bottom || tbl.border.sides.left),
    );
    const hasAnyCellBorder = (tbl.rows ?? []).some(row => (
      (row.border && row.border.style !== 'none' && row.border.width > 0)
      || row.cells.some(cell => cell.border && cell.border.style !== 'none' && cell.border.width > 0)
    ));
    const tblForm = h('div', { className: 'rd-ui-form' });
    tblForm.appendChild(
      createFormItem(
        label('行数', 'Rows'),
        createNumberInput({
          ariaLabel: label('行数', 'Rows'),
          value: tbl.rows?.length ?? 2,
          min: 1,
          max: 50,
          step: 1,
          onChange: nextRows => {
            if (!nextRows) return;
            ctx.store.getState().updateSelectedTable({ rowCount: Math.max(1, Math.round(nextRows)) });
          },
        }),
      ),
    );
    tblForm.appendChild(
      createFormItem(
        label('列数', 'Columns'),
        createNumberInput({
          ariaLabel: label('列数', 'Columns'),
          value: tbl.rows?.[0]?.cells.length ?? 2,
          min: 1,
          max: 30,
          step: 1,
          onChange: nextCols => {
            if (!nextCols) return;
            ctx.store.getState().updateSelectedTable({ columnCount: Math.max(1, Math.round(nextCols)) });
          },
        }),
      ),
    );
    tblForm.appendChild(
      createFormItem(
        label('显示边框', 'Show Border'),
        createSwitch({
          ariaLabel: label('显示边框', 'Show Border'),
          checked: hasTableVisibleBorder || hasAnyCellBorder,
          onChange: showBorder => {
            const nextBorder = showBorder
              ? {
                  style: (tbl.border?.style && tbl.border.style !== 'none' ? tbl.border.style : 'solid') as 'solid' | 'dashed' | 'dotted' | 'double',
                  width: tbl.border?.width && tbl.border.width > 0 ? tbl.border.width : 0.2,
                  color: tbl.border?.color || '#333333',
                  sides: { top: true, right: true, bottom: true, left: true },
                }
              : {
                  style: 'none' as const,
                  width: 0,
                  color: tbl.border?.color || '#333333',
                  sides: { top: false, right: false, bottom: false, left: false },
                };
            ctx.store.getState().applySelectedTableBorder(nextBorder, { showBorder, clearCellOverrides: true });
          },
        }),
      ),
    );
    tblForm.appendChild(
      createFormItem(
        label('允许分页', 'Can Break'),
        createSwitch({
          ariaLabel: label('允许分页', 'Can Break'),
          checked: tbl.canBreak !== false,
          onChange: canBreak => ctx.store.getState().updateSelectedTable({ canBreak }),
        }),
      ),
    );
    tblForm.appendChild(
      createFormItem(
        t('tableCell.wrap'),
        createSwitch({
          ariaLabel: t('tableCell.wrap'),
          checked: Boolean(tbl.wrap),
          onChange: wrap => ctx.store.getState().updateSelectedTable({ wrap }),
        }),
      ),
    );
    tblForm.appendChild(
      createFormItem(
        label('水平对齐', 'Align'),
        createSegmented<'left' | 'center' | 'right'>({
          ariaLabel: label('水平对齐', 'Align'),
          value: tbl.textAlign ?? 'left',
          options: [
            { value: 'left', icon: 'alignLeft', ariaLabel: t('styleLibrary.left') },
            { value: 'center', icon: 'alignCenter', ariaLabel: t('styleLibrary.center') },
            { value: 'right', icon: 'alignRight', ariaLabel: t('styleLibrary.right') },
          ],
          onChange: textAlign => updateField('textAlign', textAlign),
        }),
      ),
    );
    tblForm.appendChild(
      createFormItem(
        label('垂直对齐', 'Vertical Align'),
        createSegmented<'top' | 'middle' | 'bottom'>({
          ariaLabel: label('垂直对齐', 'Vertical Align'),
          value: tbl.verticalAlign ?? 'middle',
          options: [
            { value: 'top', icon: 'valignTop', ariaLabel: t('styleLibrary.verticalTop') },
            { value: 'middle', icon: 'valignMiddle', ariaLabel: t('styleLibrary.verticalMiddle') },
            { value: 'bottom', icon: 'valignBottom', ariaLabel: t('styleLibrary.verticalBottom') },
          ],
          onChange: verticalAlign => updateField('verticalAlign', verticalAlign),
        }),
      ),
    );
    sections.push({ key: 'table', label: label('表格', 'Table'), content: tblForm });

    sections.push({
      key: 'font',
      label: label('默认字体', 'Default Font'),
      content: createFontEditor({
        value: { family: 'Microsoft YaHei', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#111111', ...(tbl.font ?? {}) },
        onChange: nextFont => updateField('font', nextFont),
        reportFontOptions,
        labels: {
          fontFamily: t('styleLibrary.fontFamily'),
          fontSize: t('styleLibrary.fontSize'),
          textColor: t('styleLibrary.textColor'),
          bold: t('styleLibrary.bold'),
          italic: t('styleLibrary.italic'),
          underline: t('styleLibrary.underline'),
          strike: t('styleLibrary.strike'),
        },
      }),
    });
  } else if (comp.type === 'chart') {
    const chartT = (key: string) => {
      const msgKey = `propertyEditor.${key}` as any;
      const resolved = t(msgKey);
      return resolved === msgKey ? key : resolved;
    };
    sections.push(
      ...buildChartPropertySections({
        chart: comp as ChartComponent,
        dataSourceDefinitions: st.template.dataSources,
        dataSourceOptions,
        reportFontOptions,
        onChange: updateField,
        onChangeMany: updateMany,
        t: chartT,
        i18n: ctx.getI18n(),
      }),
    );
  } else if (comp.type === 'pagenumber' || comp.type === 'datetime') {
    const sysForm = h('div', { className: 'rd-ui-form' });
    sysForm.appendChild(
      createFormItem(
        label('格式', 'Format'),
        createInput({ ariaLabel: label('格式', 'Format'), value: anyComp.format ?? '', onChange: format => updateField('format', format) }),
      ),
    );
    sections.push({ key: 'format', label: label('格式', 'Format'), content: sysForm });
  } else if (comp.type === 'subreport') {
    const subForm = h('div', { className: 'rd-ui-form' });
    subForm.appendChild(
      createFormItem(
        label('子报表模板', 'Template Key'),
        createInput({ ariaLabel: label('子报表模板', 'Template Key'), value: anyComp.templateUrl ?? '', onChange: templateUrl => updateField('templateUrl', templateUrl) }),
      ),
    );
    sections.push({ key: 'subreport', label: label('子报表', 'Subreport'), content: subForm });
  }

  // 3. Appearance (Background, Border, Padding) for box components
  if (comp.type !== 'line' && comp.type !== 'shape') {
    const appearanceForm = h('div', { className: 'rd-ui-form' });
    appearanceForm.appendChild(
      createFormItem(
        t('styleLibrary.background'),
        createColorPicker({
          ariaLabel: t('styleLibrary.background'),
          value: anyComp.backgroundColor ?? '',
          disabled: isLocked('backgroundColor'),
          onChange: color => updateField('backgroundColor', color || undefined),
        }),
      ),
    );
    appearanceForm.appendChild(
      createBorderEditor({
        value: anyComp.border,
        onChange: border => {
          if (comp.type === 'table') {
            ctx.store.getState().applySelectedTableBorder(border, { clearCellOverrides: true });
          } else {
            updateField('border', border);
          }
        },
        disabled: isLocked,
        formatWidth: v => formatUnitValue(v, reportUnit),
        parseWidth: (next, fb) => parseUnitValue(next, reportUnit, fb),
        step: fineUnitStep,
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
    appearanceForm.appendChild(
      createPaddingEditor({
        value: anyComp.padding,
        onChange: padding => updateField('padding', padding),
        disabled: isLocked,
        formatValue: v => formatUnitValue(v, reportUnit),
        parseValue: (next, fb) => parseUnitValue(next, reportUnit, fb),
        step: fineUnitStep,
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
    sections.push({ key: 'appearance', label: label('外观与边框', 'Appearance'), content: appearanceForm });
  }

  // 4. Events
  const eventsForm = h('div', { className: 'rd-ui-form' });
  eventsForm.appendChild(
    createButton({
      label: t('events.edit'),
      icon: 'edit',
      block: true,
      onClick: () => {
        openEventEditorDialog({
          ctx,
          targetType: 'component',
          events: comp.events,
          dataContext: buildEventEditorDataContext(st.template, { targetType: 'component', pageId: page.id, bandId, componentId: comp.id }),
          onSave: events => ctx.store.getState().replaceComponentEvents(page.id, bandId!, comp.id, events as any),
        });
      },
    }),
  );
  sections.push({ key: 'events', label: t('bandProperties.events'), content: eventsForm });

  const host = h('div', { attrs: { 'data-testid': 'component-property-editor' } });
  host.appendChild(createCollapse(sections, openKeys));
  return host;
}
