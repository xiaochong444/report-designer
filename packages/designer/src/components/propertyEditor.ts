import { getReportFontOptions, supportsComponentStyle } from '@report-designer/core';
import type {
  ChartComponent,
  CrossTabComponent,
  GaugeComponent,
  ReportComponent,
  SparklineComponent,
  TableComponent,
  TextComponent,
} from '@report-designer/core';
import { BARCODE_FORMATS, QR_CODE_FORMATS } from '@report-designer/viewer';
import { formatUnitValue, getUnitStep, parseUnitValue } from '../page-settings';
import { normalizeTable } from '../table/table-structure';
import { isTextStylePropertyLocked } from '../text-style-application';
import { createArrayPathOptions, getFieldsForPath } from '../data-source-paths';
import { isComponentNameAvailable, normalizeComponentName } from '../report-structure';
import type { ExpressionCatalogExtensions } from '../expression/expression-catalog';
import { buildEventEditorDataContext } from './events/event-editor-utils';
import { openEventEditorDialog } from './events/eventEditorDialog';
import { createExpressionFieldControl } from './expression/expressionFieldControl';
import { createBorderEditor, createPaddingEditor } from './properties/boxStyleEditors';
import { createFontEditor } from './properties/fontEditor';
import { createTextFormatEditor } from './textFormatEditor';
import { buildChartPropertySections } from './chart/chartPropertyPanels';
import { resolveChartPanelMessage } from './chart/chart-options';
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

function renderMultiSelectPropertyEditor(
  ctx: DesignerContext,
  openKeys: Set<string>,
  selectedComps: ReportComponent[],
): HTMLDivElement {
  const t = ctx.t;
  const locale = ctx.getLocale();
  const isEn = locale === 'en-US';
  const label = (zh: string, en: string) => (isEn ? en : zh);
  const st = ctx.store.getState();
  const reportUnit = st.reportUnit;
  const unitStep = getUnitStep(reportUnit);
  const reportFontOptions = getReportFontOptions(st.template.fonts, locale);

  const first = selectedComps[0] as any;
  const sameVal = <T>(getter: (c: any) => T): T | undefined => {
    const base = getter(first);
    return selectedComps.every(c => getter(c) === base) ? base : undefined;
  };

  const batchUpdate = (updates: Record<string, any>) => {
    ctx.store.getState().updateSelectedComponentsBatch(updates);
  };

  const summaryBanner = h(
    'div',
    { className: 'rd-prop-banner rd-prop-banner-info' },
    h('span', { text: label(`已多选 ${selectedComps.length} 个组件（修改将批量应用并支持一步撤销）`, `${selectedComps.length} components selected (batch edit)`) }),
  );

  const compactCell = (tagText: string, control: HTMLElement) => h(
    'div',
    { className: 'rd-prop-compact-cell' },
    h('span', { className: 'rd-prop-compact-tag', text: tagText }),
    control,
  );

  const layoutForm = h('div', { className: 'rd-ui-form' });
  const posPair = h(
    'div',
    { className: 'rd-prop-pair-grid' },
    compactCell('X', createNumberInput({
      ariaLabel: 'X',
      value: sameVal(c => c.x) !== undefined ? formatUnitValue(sameVal(c => c.x)!, reportUnit) : undefined,
      step: unitStep,
      onChange: v => { if (v != null) batchUpdate({ x: parseUnitValue(v, reportUnit, 0) }); },
    })),
    compactCell('Y', createNumberInput({
      ariaLabel: 'Y',
      value: sameVal(c => c.y) !== undefined ? formatUnitValue(sameVal(c => c.y)!, reportUnit) : undefined,
      step: unitStep,
      onChange: v => { if (v != null) batchUpdate({ y: parseUnitValue(v, reportUnit, 0) }); },
    })),
  );
  layoutForm.appendChild(createFormItem(label(`坐标 (${reportUnit})`, `Position (${reportUnit})`), posPair));

  const sizePair = h(
    'div',
    { className: 'rd-prop-pair-grid' },
    compactCell(label('宽', 'W'), createNumberInput({
      ariaLabel: label('宽度', 'Width'),
      value: sameVal(c => c.width) !== undefined ? formatUnitValue(sameVal(c => c.width)!, reportUnit) : undefined,
      min: formatUnitValue(1, reportUnit),
      step: unitStep,
      onChange: v => { if (v != null) batchUpdate({ width: Math.max(1, parseUnitValue(v, reportUnit, 10)) }); },
    })),
    compactCell(label('高', 'H'), createNumberInput({
      ariaLabel: label('高度', 'Height'),
      value: sameVal(c => c.height) !== undefined ? formatUnitValue(sameVal(c => c.height)!, reportUnit) : undefined,
      min: formatUnitValue(1, reportUnit),
      step: unitStep,
      onChange: v => { if (v != null) batchUpdate({ height: Math.max(1, parseUnitValue(v, reportUnit, 8)) }); },
    })),
  );
  layoutForm.appendChild(createFormItem(label(`尺寸 (${reportUnit})`, `Size (${reportUnit})`), sizePair));
  layoutForm.appendChild(
    createFormItem(
      label('锁定', 'Locked'),
      createSwitch({
        ariaLabel: label('锁定', 'Locked'),
        checked: Boolean(sameVal(c => Boolean(c.locked))),
        onChange: locked => batchUpdate({ locked }),
      }),
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      label('可见', 'Visible'),
      createSwitch({
        ariaLabel: label('可见', 'Visible'),
        checked: sameVal(c => c.visible !== 'false' && (c.visible as unknown) !== false) !== false,
        onChange: visible => batchUpdate({ visible: visible ? undefined : 'false' }),
      }),
    ),
  );

  const initialFont = {
    family: sameVal(c => c.font?.family) ?? 'Microsoft YaHei',
    size: sameVal(c => c.font?.size) ?? 10,
    bold: Boolean(sameVal(c => c.font?.bold)),
    italic: Boolean(sameVal(c => c.font?.italic)),
    underline: Boolean(sameVal(c => c.font?.underline)),
    strikethrough: Boolean(sameVal(c => c.font?.strikethrough)),
    color: sameVal(c => c.font?.color) ?? '#111827',
  };
  const fontForm = createFontEditor({
    value: { ...initialFont },
    onChange: nextFont => {
      const diff: Record<string, unknown> = {};
      for (const k of ['family', 'size', 'bold', 'italic', 'underline', 'strikethrough', 'color'] as const) {
        if (nextFont[k] !== initialFont[k]) {
          diff[k] = nextFont[k];
        }
      }
      if (Object.keys(diff).length === 0) return;
      const st = ctx.store.getState();
      const page = st.template.pages.find(p => p.id === st.currentPageId);
      if (!page) return;
      const selSet = new Set(st.selectedComponentIds);
      const nextTemplate = {
        ...st.template,
        pages: st.template.pages.map(p => (
          p.id !== st.currentPageId
            ? p
            : {
                ...p,
                bands: p.bands.map(b => ({
                  ...b,
                  components: b.components.map(c => {
                    if (!selSet.has(c.id)) return c;
                    return { ...c, font: { ...((c as any).font ?? {}), ...diff } } as ReportComponent;
                  }),
                })),
              }
        )),
      };
      st.updateTemplate(() => nextTemplate);
    },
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
  });

  const appearanceForm = h('div', { className: 'rd-ui-form' });
  appearanceForm.appendChild(
    createFormItem(
      label('水平对齐', 'Align'),
      createSegmented<'left' | 'center' | 'right'>({
        ariaLabel: label('水平对齐', 'Align'),
        value: (sameVal(c => c.textAlign) as any) ?? 'left',
        options: [
          { value: 'left', icon: 'alignLeft', ariaLabel: t('styleLibrary.left') },
          { value: 'center', icon: 'alignCenter', ariaLabel: t('styleLibrary.center') },
          { value: 'right', icon: 'alignRight', ariaLabel: t('styleLibrary.right') },
        ],
        onChange: textAlign => batchUpdate({ textAlign }),
      }),
    ),
  );
  appearanceForm.appendChild(
    createFormItem(
      t('styleLibrary.background'),
      createColorPicker({
        ariaLabel: t('styleLibrary.background'),
        value: sameVal(c => c.backgroundColor) ?? '',
        onChange: backgroundColor => batchUpdate({ backgroundColor: backgroundColor || undefined }),
      }),
    ),
  );
  appearanceForm.appendChild(
    createFormItem(
      label('不透明度', 'Opacity'),
      createNumberInput({
        ariaLabel: label('不透明度', 'Opacity'),
        value: sameVal(c => c.opacity) ?? 1,
        min: 0,
        max: 1,
        step: 0.1,
        onChange: opacity => { if (opacity != null) batchUpdate({ opacity: Math.max(0, Math.min(1, opacity)) }); },
      }),
    ),
  );

  const sections: CollapseSection[] = [
    { key: 'bulkLayout', label: label('批量位置与状态', 'Batch Layout & State'), content: layoutForm },
    { key: 'bulkFont', label: label('批量字体', 'Batch Font'), content: fontForm },
    { key: 'bulkAppearance', label: label('批量外观', 'Batch Appearance'), content: appearanceForm },
  ];

  const host = h('div', { attrs: { 'data-testid': 'multi-select-property-editor' } });
  host.appendChild(summaryBanner);
  host.appendChild(createCollapse(sections, openKeys));
  return host;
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

  const page = st.template.pages.find(p => p.id === st.currentPageId);

  if (st.selectedComponentIds.length > 1 && page) {
    const selectedComps: ReportComponent[] = [];
    for (const id of st.selectedComponentIds) {
      for (const band of page.bands) {
        const found = findComponentInTree(band.components, id);
        if (found) {
          selectedComps.push(found);
          break;
        }
      }
    }
    if (selectedComps.length > 1) {
      return renderMultiSelectPropertyEditor(ctx, openKeys, selectedComps);
    }
  }

  if (st.selectedComponentIds.length !== 1) {
    return h('div', {
      className: 'rd-ui-empty',
      text: st.selectedComponentIds.length > 1
        ? t('selection.components', { count: st.selectedComponentIds.length })
        : t('propertyPanel.noObjectSelected'),
    });
  }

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

  const ownerBand = page.bands.find(b => b.id === bandId);
  const ownerBandDataSourceId = ownerBand?.dataBand?.dataSourceId ?? ownerBand?.dataSource;
  const ownerFields = getFieldsForPath(st.template.dataSources, ownerBandDataSourceId);

  const exprInput = (
    fieldLabel: string,
    value: string,
    onConfirm: (v: string) => void,
    mode: 'auto' | 'expression' | 'template' = 'auto',
  ) => createFormItem(
    fieldLabel,
    createExpressionFieldControl({
      ctx,
      ariaLabel: fieldLabel,
      title: `${t('expressionEditor.title')} - ${fieldLabel}`,
      value,
      mode,
      preferredDataSourceId: ownerBandDataSourceId,
      expressionExtensions,
      onChange: onConfirm,
    }),
  );

  const sections: CollapseSection[] = [];

  // 1. General & Layout
  const layoutForm = h('div', { className: 'rd-ui-form' });
  const nameErrorEl = h('div', { className: 'rd-ui-form-error', style: { display: 'none', fontSize: '11px', color: '#dc2626', marginTop: '2px' } });
  const nameFieldWrap = h('div', { style: { display: 'flex', flexDirection: 'column', width: '100%' } },
    createInput({
      ariaLabel: label('名称', 'Name'),
      value: comp.name ?? '',
      onChange: raw => {
        const normalized = normalizeComponentName(raw);
        if (!normalized || isComponentNameAvailable(ctx.store.getState().template, normalized, comp.id)) {
          nameErrorEl.textContent = '';
          nameErrorEl.style.display = 'none';
          updateField('name', normalized || undefined);
        } else {
          nameErrorEl.textContent = label('组件名称已存在', 'Duplicate component name');
          nameErrorEl.style.display = 'block';
        }
      },
    }),
    nameErrorEl,
  );
  layoutForm.appendChild(createFormItem(label('名称', 'Name'), nameFieldWrap));
  const compactPairCell = (tagText: string, control: HTMLElement) => h(
    'div',
    { className: 'rd-prop-compact-cell' },
    h('span', { className: 'rd-prop-compact-tag', text: tagText }),
    control,
  );
  layoutForm.appendChild(
    createFormItem(
      label(`坐标 (${reportUnit})`, `Pos (${reportUnit})`),
      h(
        'div',
        { className: 'rd-prop-pair-grid' },
        compactPairCell('X', createNumberInput({
          ariaLabel: 'X',
          value: formatUnitValue(comp.x, reportUnit),
          step: unitStep,
          onChange: v => updateField('x', parseUnitValue(v, reportUnit, comp.x)),
        })),
        compactPairCell('Y', createNumberInput({
          ariaLabel: 'Y',
          value: formatUnitValue(comp.y, reportUnit),
          step: unitStep,
          onChange: v => updateField('y', parseUnitValue(v, reportUnit, comp.y)),
        })),
      ),
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      label(`尺寸 (${reportUnit})`, `Size (${reportUnit})`),
      h(
        'div',
        { className: 'rd-prop-pair-grid' },
        compactPairCell(label('宽', 'W'), createNumberInput({
          ariaLabel: label('宽度', 'Width'),
          value: formatUnitValue(comp.width, reportUnit),
          min: formatUnitValue(1, reportUnit),
          step: unitStep,
          onChange: v => updateField('width', Math.max(1, parseUnitValue(v, reportUnit, comp.width))),
        })),
        compactPairCell(label('高', 'H'), createNumberInput({
          ariaLabel: label('高度', 'Height'),
          value: formatUnitValue(comp.height, reportUnit),
          min: formatUnitValue(1, reportUnit),
          step: unitStep,
          onChange: v => updateField('height', Math.max(1, parseUnitValue(v, reportUnit, comp.height))),
        })),
      ),
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      label('变换', 'Transform'),
      h(
        'div',
        { className: 'rd-prop-pair-grid' },
        compactPairCell(label('旋转', 'Rot'), createNumberInput({
          ariaLabel: label('旋转角度', 'Rotation'),
          value: comp.rotation ?? 0,
          min: -360,
          max: 360,
          step: 15,
          onChange: v => updateField('rotation', v ?? 0),
        })),
        compactPairCell(label('透明', 'Opa'), createNumberInput({
          ariaLabel: label('不透明度', 'Opacity'),
          value: comp.opacity ?? 1,
          min: 0,
          max: 1,
          step: 0.05,
          onChange: v => updateField('opacity', v == null ? 1 : Math.max(0, Math.min(1, v))),
        })),
      ),
    ),
  );
  layoutForm.appendChild(
    createFormItem(
      label('层级与锁定', 'Z & Lock'),
      h(
        'div',
        { className: 'rd-prop-pair-grid', style: { alignItems: 'center' } },
        compactPairCell('Z', createNumberInput({
          ariaLabel: label('层级', 'Z-Order'),
          value: comp.zOrder ?? 0,
          step: 1,
          onChange: v => updateField('zOrder', Math.round(v ?? 0)),
        })),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingLeft: 4 } },
          h('span', { text: label('锁定', 'Lock'), style: { fontSize: 11, color: 'var(--rd-muted)' } }),
          createSwitch({
            ariaLabel: label('锁定组件', 'Locked'),
            checked: Boolean(comp.locked),
            onChange: locked => updateField('locked', locked),
          }),
        ),
      ),
    ),
  );
  layoutForm.appendChild(
    exprInput(
      label('可见条件', 'Visible Expr'),
      typeof comp.visible === 'boolean' ? (comp.visible ? '' : 'false') : (comp.visible ?? ''),
      v => updateField('visible', v || undefined),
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
    textForm.appendChild(
      createFormItem(
        label('自动缩小适应', 'Shrink Font to Fit'),
        createSwitch({
          ariaLabel: label('自动缩小适应', 'Shrink Font to Fit'),
          checked: Boolean(anyComp.shrinkFontToFit),
          onChange: shrinkFontToFit => updateField('shrinkFontToFit', shrinkFontToFit),
        }),
      ),
    );
    textForm.appendChild(
      createFormItem(
        label('重复值处理', 'Processing Duplicates'),
        createSelect<'none' | 'merge' | 'hide'>({
          ariaLabel: label('重复值处理', 'Processing Duplicates'),
          value: anyComp.processingDuplicates ?? 'none',
          searchable: false,
          options: [
            { value: 'none', label: label('不处理', 'None') },
            { value: 'merge', label: label('合并重复项', 'Merge') },
            { value: 'hide', label: label('隐藏重复项', 'Hide') },
          ],
          onChange: v => updateField('processingDuplicates', v ?? 'none'),
        }),
      ),
    );
    textForm.appendChild(
      createFormItem(
        label('行高倍数', 'Line Height'),
        createNumberInput({
          ariaLabel: label('行高倍数', 'Line Height'),
          value: anyComp.lineHeight ?? 1.2,
          min: 0.8,
          max: 4,
          step: 0.1,
          onChange: v => updateField('lineHeight', v ?? 1.2),
        }),
      ),
    );
    textForm.appendChild(
      createFormItem(
        label('字间距 (px)', 'Letter Spacing'),
        createNumberInput({
          ariaLabel: label('字间距', 'Letter Spacing'),
          value: anyComp.letterSpacing ?? 0,
          min: -2,
          max: 20,
          step: 0.5,
          onChange: v => updateField('letterSpacing', v ?? 0),
        }),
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
        value: { family: 'Microsoft YaHei', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000', ...(anyComp.font ?? {}) },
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
        label('数据行循环', 'Row Repeat'),
        h('div', {
          style: { fontSize: '11px', color: 'var(--rd-muted)', lineHeight: '1.4' },
          text: label('表格放入数据带（DataBand）后将自动按数据行循环展开', 'Place table inside a DataBand to repeat rows automatically'),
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
  } else if (comp.type === 'crosstab') {
    const ct = comp as CrossTabComponent;
    const ctFields = getFieldsForPath(st.template.dataSources, ct.dataSourceId || undefined);
    const ctFieldOpts = ctFields.map(f => ({ value: f.name, label: f.label ? `${f.label} (${f.name})` : f.name }));
    const rowField = ct.rowFields?.[0] ?? { field: 'category', label: '分类' };
    const colField = ct.columnFields?.[0] ?? { field: 'period', label: '周期' };
    const summary = ct.summaries?.[0] ?? { field: 'amount', label: '金额', aggregation: 'sum' as const };
    const makeFieldPicker = (aria: string, val: string, onPick: (field: string) => void) => (
      ctFieldOpts.length > 0
        ? createSelect({
            ariaLabel: aria,
            value: val || undefined,
            allowClear: true,
            options: ctFieldOpts.some(o => o.value === val) || !val ? ctFieldOpts : [{ value: val, label: val }, ...ctFieldOpts],
            onChange: next => onPick(next ?? ''),
          })
        : createInput({ ariaLabel: aria, value: val, onChange: onPick })
    );
    const ctForm = h('div', { className: 'rd-ui-form' });
    ctForm.appendChild(
      createFormItem(
        label('数据源', 'Data Source'),
        createSelect({
          ariaLabel: label('数据源', 'Data Source'),
          value: ct.dataSourceId || undefined,
          allowClear: true,
          options: dataSourceOptions,
          onChange: dataSourceId => updateField('dataSourceId', dataSourceId || ''),
        }),
      ),
    );
    ctForm.appendChild(createFormItem(label('左上角标题', 'Corner Text'), createInput({ ariaLabel: label('左上角标题', 'Corner Text'), value: ct.cornerText ?? '', onChange: cornerText => updateField('cornerText', cornerText || undefined) })));
    ctForm.appendChild(createFormItem(label('行维度字段', 'Row Field'), makeFieldPicker(label('行维度字段', 'Row Field'), rowField.field, field => updateField('rowFields', [{ ...rowField, field }]))));
    ctForm.appendChild(createFormItem(label('列维度字段', 'Column Field'), makeFieldPicker(label('列维度字段', 'Column Field'), colField.field, field => updateField('columnFields', [{ ...colField, field }]))));
    ctForm.appendChild(createFormItem(label('汇总字段', 'Summary Field'), makeFieldPicker(label('汇总字段', 'Summary Field'), summary.field, field => updateField('summaries', [{ ...summary, field }]))));
    ctForm.appendChild(
      createFormItem(
        label('汇总方式', 'Aggregation'),
        createSelect<'sum' | 'avg' | 'count' | 'min' | 'max'>({
          ariaLabel: label('汇总方式', 'Aggregation'),
          value: summary.aggregation ?? 'sum',
          searchable: false,
          options: [
            { value: 'sum', label: 'SUM (求和)' },
            { value: 'avg', label: 'AVG (平均)' },
            { value: 'count', label: 'COUNT (计数)' },
            { value: 'min', label: 'MIN (最小)' },
            { value: 'max', label: 'MAX (最大)' },
          ],
          onChange: aggregation => { if (aggregation) updateField('summaries', [{ ...summary, aggregation }]); },
        }),
      ),
    );
    ctForm.appendChild(createFormItem(label('显示行合计', 'Row Totals'), createSwitch({ ariaLabel: label('显示行合计', 'Row Totals'), checked: ct.showRowTotals !== false, onChange: showRowTotals => updateField('showRowTotals', showRowTotals) })));
    ctForm.appendChild(createFormItem(label('显示列合计', 'Col Totals'), createSwitch({ ariaLabel: label('显示列合计', 'Col Totals'), checked: ct.showColumnTotals !== false, onChange: showColumnTotals => updateField('showColumnTotals', showColumnTotals) })));
    ctForm.appendChild(createFormItem(label('显示总计', 'Grand Total'), createSwitch({ ariaLabel: label('显示总计', 'Grand Total'), checked: ct.showGrandTotal !== false, onChange: showGrandTotal => updateField('showGrandTotal', showGrandTotal) })));
    ctForm.appendChild(createFormItem(label('表头背景', 'Header Bg'), createColorPicker({ ariaLabel: label('表头背景', 'Header Bg'), value: ct.headerBackgroundColor ?? '#eff6ff', onChange: headerBackgroundColor => updateField('headerBackgroundColor', headerBackgroundColor || undefined) })));
    ctForm.appendChild(createFormItem(label('合计背景', 'Total Bg'), createColorPicker({ ariaLabel: label('合计背景', 'Total Bg'), value: ct.totalBackgroundColor ?? '#f8fafc', onChange: totalBackgroundColor => updateField('totalBackgroundColor', totalBackgroundColor || undefined) })));
    ctForm.appendChild(createFormItem(label(`行高 (${reportUnit})`, `Row Height (${reportUnit})`), createNumberInput({ ariaLabel: label('行高', 'Row Height'), value: formatUnitValue(ct.rowHeight ?? 7.5, reportUnit), min: formatUnitValue(4, reportUnit), max: formatUnitValue(30, reportUnit), step: unitStep, onChange: rowHeight => updateField('rowHeight', parseUnitValue(rowHeight, reportUnit, ct.rowHeight ?? 7.5)) })));
    sections.push({ key: 'crosstab', label: label('交叉表配置', 'Cross-Tab'), content: ctForm });
  } else if (comp.type === 'sparkline') {
    const sp = comp as SparklineComponent;
    const spFields = getFieldsForPath(st.template.dataSources, sp.dataSourceId || undefined);
    const spFieldOpts = spFields.map(f => ({ value: f.name, label: f.label ? `${f.label} (${f.name})` : f.name }));
    const spForm = h('div', { className: 'rd-ui-form' });
    spForm.appendChild(
      createFormItem(
        label('图表形态', 'Type'),
        createSelect<'line' | 'area' | 'bar' | 'winLoss'>({
          ariaLabel: label('图表形态', 'Type'),
          value: sp.sparklineType ?? 'line',
          searchable: false,
          options: [
            { value: 'line', label: label('折线', 'Line') },
            { value: 'area', label: label('面积', 'Area') },
            { value: 'bar', label: label('柱状', 'Bar') },
            { value: 'winLoss', label: label('盈亏', 'Win/Loss') },
          ],
          onChange: sparklineType => { if (sparklineType) updateField('sparklineType', sparklineType); },
        }),
      ),
    );
    spForm.appendChild(
      exprInput(
        label('数据序列/表达式', 'Values / Expr'),
        Array.isArray(sp.values) ? sp.values.join(', ') : (typeof sp.values === 'string' ? sp.values : ''),
        raw => {
          const trimmed = raw.trim();
          if (!trimmed) {
            updateField('values', []);
          } else if (trimmed.includes('{') || /^[A-Z_][A-Z0-9_]*\s*\(/i.test(trimmed)) {
            updateField('values', trimmed);
          } else {
            const parsed = trimmed.split(/[,，\s]+/).map(Number).filter(Number.isFinite);
            updateField('values', parsed);
          }
        },
      ),
    );
    spForm.appendChild(
      createFormItem(
        label('绑定数据源', 'Data Source'),
        createSelect({
          ariaLabel: label('绑定数据源', 'Data Source'),
          value: sp.dataSourceId || undefined,
          allowClear: true,
          options: dataSourceOptions,
          onChange: dataSourceId => updateField('dataSourceId', dataSourceId || undefined),
        }),
      ),
    );
    spForm.appendChild(createFormItem(
      label('数值字段', 'Value Field'),
      spFieldOpts.length > 0
        ? createSelect({
            ariaLabel: label('数值字段', 'Value Field'),
            value: sp.valueField || undefined,
            allowClear: true,
            options: spFieldOpts.some(o => o.value === sp.valueField) || !sp.valueField ? spFieldOpts : [{ value: sp.valueField, label: sp.valueField }, ...spFieldOpts],
            onChange: valueField => updateField('valueField', valueField || undefined),
          })
        : createInput({ ariaLabel: label('数值字段', 'Value Field'), value: sp.valueField ?? '', onChange: valueField => updateField('valueField', valueField || undefined) }),
    ));
    spForm.appendChild(createFormItem(label('线条颜色', 'Line Color'), createColorPicker({ ariaLabel: label('线条颜色', 'Line Color'), value: sp.lineColor ?? '#1677ff', onChange: lineColor => updateField('lineColor', lineColor || '#1677ff') })));
    spForm.appendChild(createFormItem(label('填充颜色', 'Fill Color'), createColorPicker({ ariaLabel: label('填充颜色', 'Fill Color'), value: sp.fillColor ?? '', onChange: fillColor => updateField('fillColor', fillColor || undefined) })));
    spForm.appendChild(createFormItem(label('显示数据点', 'Show Points'), createSwitch({ ariaLabel: label('显示数据点', 'Show Points'), checked: Boolean(sp.showPoints), onChange: showPoints => updateField('showPoints', showPoints) })));
    sections.push({ key: 'sparkline', label: label('迷你图配置', 'Sparkline'), content: spForm });
  } else if (comp.type === 'gauge') {
    const g = comp as GaugeComponent;
    const gForm = h('div', { className: 'rd-ui-form' });
    gForm.appendChild(
      createFormItem(
        label('仪表形态', 'Gauge Type'),
        createSelect<'semicircle' | 'radial' | 'linear'>({
          ariaLabel: label('仪表形态', 'Gauge Type'),
          value: g.gaugeType ?? 'semicircle',
          searchable: false,
          options: [
            { value: 'semicircle', label: label('半圆仪表盘', 'Semicircle') },
            { value: 'radial', label: label('环形仪表盘', 'Radial') },
            { value: 'linear', label: label('线性进度条', 'Linear') },
          ],
          onChange: gaugeType => { if (gaugeType) updateField('gaugeType', gaugeType); },
        }),
      ),
    );
    gForm.appendChild(exprInput(label('当前值', 'Value'), String(g.value ?? 76), v => {
      const n = Number(v);
      updateField('value', v.trim() !== '' && Number.isFinite(n) ? n : v);
    }));
    gForm.appendChild(createFormItem(label('最小值', 'Min'), createNumberInput({ ariaLabel: label('最小值', 'Min'), value: g.min ?? 0, onChange: min => updateField('min', min ?? 0) })));
    gForm.appendChild(createFormItem(label('最大值', 'Max'), createNumberInput({ ariaLabel: label('最大值', 'Max'), value: g.max ?? 100, onChange: max => updateField('max', max ?? 100) })));
    gForm.appendChild(exprInput(label('目标值', 'Target'), g.target == null ? '' : String(g.target), v => {
      if (!v.trim()) { updateField('target', undefined); return; }
      const n = Number(v);
      updateField('target', Number.isFinite(n) ? n : v);
    }));
    gForm.appendChild(exprInput(label('标题', 'Label'), g.label ?? '', val => updateField('label', val || undefined), 'template'));
    gForm.appendChild(createFormItem(label('单位', 'Unit'), createInput({ ariaLabel: label('单位', 'Unit'), value: g.unit ?? '', onChange: unit => updateField('unit', unit || undefined) })));
    gForm.appendChild(createFormItem(label('主色', 'Accent Color'), createColorPicker({ ariaLabel: label('主色', 'Accent Color'), value: g.accentColor ?? '#1677ff', onChange: accentColor => updateField('accentColor', accentColor || '#1677ff') })));
    gForm.appendChild(createFormItem(label('轨道色', 'Track Color'), createColorPicker({ ariaLabel: label('轨道色', 'Track Color'), value: g.trackColor ?? '#e2e8f0', onChange: trackColor => updateField('trackColor', trackColor || '#e2e8f0') })));
    sections.push({ key: 'gauge', label: label('仪表盘配置', 'Gauge'), content: gForm });
  } else if (comp.type === 'richtext') {
    const rtForm = h('div', { className: 'rd-ui-form' });
    rtForm.appendChild(exprInput(label('HTML 模板', 'HTML Template'), anyComp.html ?? '', html => updateField('html', html), 'template'));
    rtForm.appendChild(createFormItem(
      label('提示', 'Tip'),
      h('div', { style: { fontSize: '11px', color: 'var(--rd-muted)', lineHeight: '1.4' }, text: label('在画布双击富文本组件可使用可视化编辑器并插入动态字段。', 'Double-click on canvas to open visual rich-text editor with field picker.') }),
    ));
    sections.push({ key: 'richtext', label: label('富文本内容', 'Rich Text'), content: rtForm });
  } else if (comp.type === 'panel') {
    const panelChildren: ReportComponent[] = Array.isArray(anyComp.components) ? anyComp.components : [];
    const panelForm = h('div', { className: 'rd-ui-form' });
    panelForm.appendChild(createFormItem(
      label('内部组件数', 'Child Count'),
      h('div', { style: { fontSize: '12px', color: 'var(--rd-text)' }, text: `${panelChildren.length}` }),
    ));
    sections.push({ key: 'panel', label: label('容器面板', 'Panel'), content: panelForm });
  } else if (comp.type === 'chart') {
    const locale = ctx.getLocale();
    const chartT = (key: string) => {
      const resolved = resolveChartPanelMessage(key, locale);
      if (resolved !== key) return resolved;
      const msgKey = `propertyEditor.${key}` as any;
      const fallback = t(msgKey);
      return fallback === msgKey ? key : fallback;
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
    const subParams: Record<string, string> = { ...(anyComp.parameters ?? {}) };
    const subParamsList = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } });
    for (const [pKey, pExpr] of Object.entries(subParams)) {
      const row = h('div', { style: { display: 'flex', gap: '4px', alignItems: 'flex-start' } },
        createInput({
          ariaLabel: label('参数名', 'Param Key'),
          value: pKey,
          style: { width: '78px', flex: 'none' },
          onChange: nextKey => {
            const trimmed = nextKey.trim();
            if (!trimmed || trimmed === pKey) return;
            const next = { ...subParams };
            delete next[pKey];
            next[trimmed] = pExpr;
            updateField('parameters', next);
          },
        }),
        h('div', { style: { flex: '1', minWidth: '0' } },
          createExpressionFieldControl({
            ctx,
            ariaLabel: pKey,
            value: String(pExpr ?? ''),
            preferredDataSourceId: ownerBandDataSourceId,
            expressionExtensions,
            showInlinePreview: false,
            onChange: nextExpr => updateField('parameters', { ...subParams, [pKey]: nextExpr }),
          }),
        ),
        createButton({
          icon: 'close',
          size: 'small',
          ariaLabel: label('删除参数', 'Remove Param'),
          onClick: () => {
            const next = { ...subParams };
            delete next[pKey];
            updateField('parameters', Object.keys(next).length > 0 ? next : undefined);
          },
        }),
      );
      subParamsList.appendChild(row);
    }
    subParamsList.appendChild(createButton({
      label: label('+ 添加传递参数', '+ Add Parameter'),
      size: 'small',
      block: true,
      onClick: () => {
        const nextKey = `param${Object.keys(subParams).length + 1}`;
        updateField('parameters', { ...subParams, [nextKey]: '' });
      },
    }));
    subForm.appendChild(createFormItem(label('传递参数', 'Parameters'), subParamsList, { vertical: true }));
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

  // 4. Interaction & Advanced (Enabled, Printable, Bookmark, Hyperlink, Sort, Drill-Down)
  const interactionForm = h('div', { className: 'rd-ui-form' });
  interactionForm.appendChild(exprInput(label('启用条件表达式', 'Enabled Expr'), comp.enabledExpression ?? '', v => updateField('enabledExpression', v || undefined), 'expression'));
  interactionForm.appendChild(exprInput(label('打印条件表达式', 'Printable Expr'), comp.printableExpression ?? '', v => updateField('printableExpression', v || undefined), 'expression'));
  interactionForm.appendChild(exprInput(label('目录书签表达式', 'Bookmark Expr'), comp.interaction?.bookmarkExpression ?? '', v => updateField('interaction', { ...(comp.interaction ?? {}), bookmarkExpression: v || undefined }), 'template'));
  interactionForm.appendChild(exprInput(label('超链接表达式', 'Hyperlink Expr'), comp.interaction?.hyperlinkExpression ?? '', v => updateField('interaction', { ...(comp.interaction ?? {}), hyperlinkExpression: v || undefined }), 'template'));
  interactionForm.appendChild(createFormItem(
    label('点击排序字段', 'Interactive Sort Field'),
    ownerFields.length > 0
      ? createSelect({
          ariaLabel: label('点击排序字段', 'Interactive Sort Field'),
          value: comp.interaction?.sortField || undefined,
          allowClear: true,
          options: ownerFields.map(f => ({ value: f.name, label: f.label ? `${f.label} (${f.name})` : f.name })),
          onChange: v => updateField('interaction', { ...(comp.interaction ?? {}), sortField: v || undefined }),
        })
      : createInput({ ariaLabel: label('点击排序字段', 'Interactive Sort Field'), value: comp.interaction?.sortField ?? '', onChange: v => updateField('interaction', { ...(comp.interaction ?? {}), sortField: v || undefined }) }),
  ));
  const pageOptions = st.template.pages.map((p, idx) => ({
    value: p.id,
    label: p.name || `${label('页面', 'Page')} ${idx + 1}`,
  }));
  interactionForm.appendChild(createFormItem(
    label('下钻目标页', 'Drill-Down Page'),
    createSelect({
      ariaLabel: label('下钻目标页', 'Drill-Down Page'),
      value: comp.interaction?.drillDownPageId || undefined,
      allowClear: true,
      options: pageOptions,
      onChange: v => updateField('interaction', { ...(comp.interaction ?? {}), drillDownPageId: v || undefined }),
    }),
  ));
  if (comp.interaction?.drillDownPageId) {
    const ddParams: Record<string, string> = { ...(comp.interaction.drillDownParameters ?? {}) };
    const ddWrap = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } });
    for (const [k, expr] of Object.entries(ddParams)) {
      ddWrap.appendChild(h('div', { style: { display: 'flex', gap: '4px', alignItems: 'flex-start' } },
        createInput({
          ariaLabel: label('下钻参数名', 'Drill Param'),
          value: k,
          style: { width: '74px', flex: 'none' },
          onChange: nextK => {
            const trimmed = nextK.trim();
            if (!trimmed || trimmed === k) return;
            const next = { ...ddParams };
            delete next[k];
            next[trimmed] = expr;
            updateField('interaction', { ...(comp.interaction ?? {}), drillDownParameters: next });
          },
        }),
        h('div', { style: { flex: '1', minWidth: '0' } },
          createExpressionFieldControl({
            ctx,
            ariaLabel: k,
            value: String(expr ?? ''),
            preferredDataSourceId: ownerBandDataSourceId,
            expressionExtensions,
            showInlinePreview: false,
            onChange: nextExpr => updateField('interaction', { ...(comp.interaction ?? {}), drillDownParameters: { ...ddParams, [k]: nextExpr } }),
          }),
        ),
        createButton({
          icon: 'close',
          size: 'small',
          ariaLabel: label('删除下钻参数', 'Remove Drill Param'),
          onClick: () => {
            const next = { ...ddParams };
            delete next[k];
            updateField('interaction', { ...(comp.interaction ?? {}), drillDownParameters: Object.keys(next).length > 0 ? next : undefined });
          },
        }),
      ));
    }
    ddWrap.appendChild(createButton({
      label: label('+ 添加下钻参数', '+ Add Drill Param'),
      size: 'small',
      block: true,
      onClick: () => {
        const nextK = `p${Object.keys(ddParams).length + 1}`;
        updateField('interaction', { ...(comp.interaction ?? {}), drillDownParameters: { ...ddParams, [nextK]: '' } });
      },
    }));
    interactionForm.appendChild(createFormItem(label('下钻参数映射', 'Drill Parameters'), ddWrap, { vertical: true }));
  }
  sections.push({ key: 'interaction', label: label('交互与条件', 'Interaction & Conditions'), content: interactionForm });

  // 5. Events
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

  // Style Lock Banner
  if (comp.style) {
    const styleName = st.template.styles.find(s => s.id === comp.style)?.name ?? comp.style;
    const banner = h(
      'div',
      { className: 'rd-prop-banner rd-prop-banner-warn', attrs: { 'data-testid': 'style-lock-banner' } },
      h('span', { text: label(`受样式「${styleName}」控制`, `Style locked: ${styleName}`) }),
      createButton({
        label: label('解除样式', 'Unbind'),
        icon: 'disconnect',
        style: { height: 20, padding: '0 6px', fontSize: 11 },
        onClick: () => ctx.store.getState().unbindSelectedStyle(),
      }),
    );
    host.appendChild(banner);
  }

  host.appendChild(createCollapse(sections, openKeys));
  return host;
}
