import type {
  ChartAggregateMode,
  ChartAxesConfig,
  ChartBinding,
  ChartComponent,
  ChartLabelConfig,
  ChartLegendConfig,
  ChartMeasure,
  ChartPlotOptions,
  ChartThemeConfig,
  ChartTitleConfig,
  DataSource,
  ReportFontOption,
} from '@report-designer/core';
import { getChartCapabilities } from '@report-designer/core';
import { hasChartRenderer } from '@report-designer/viewer';
import type { DesignerI18n } from '../../i18n';
import { getFieldsForPath } from '../../data-source-paths';
import { h } from '../../ui/dom';
import {
  createButton,
  createColorPicker,
  createFormItem,
  createInput,
  createNumberInput,
  createSelect,
  createSwitch,
  type CollapseSection,
} from '../../ui/controls';
import { createFontEditor } from '../properties/fontEditor';
import { createTextFormatEditor } from '../textFormatEditor';
import {
  CHART_PALETTE_PRESETS,
  DEFAULT_PALETTE_COLOR,
  chartAggregateOptions,
  chartTypeOptions,
  chartUiText,
  isBarLike,
  isLineLike,
  isPieLike,
  type ChartPanelT,
} from './chart-options';

export interface BuildChartPropertySectionsArgs {
  chart: ChartComponent;
  dataSourceOptions: Array<{ value: string; label: string }>;
  dataSourceDefinitions: DataSource[];
  reportFontOptions: ReportFontOption[];
  onChange: (field: string, value: any) => void;
  onChangeMany: (updates: Partial<ChartComponent>) => void;
  t: ChartPanelT;
  i18n: DesignerI18n;
}

export function buildChartPropertySections(args: BuildChartPropertySectionsArgs): CollapseSection[] {
  const { chart, dataSourceOptions, dataSourceDefinitions, reportFontOptions, onChange, onChangeMany, t, i18n } = args;
  const ui = chartUiText(t);
  const caps = getChartCapabilities(chart.chartType);

  const fontLabels = {
    fontFamily: ui.familyShort,
    fontSize: ui.sizeShort,
    textColor: ui.colorShort,
    bold: t('bold'),
    italic: t('italic'),
    underline: t('underline'),
    strike: t('strike'),
  };

  // 1. Basic
  const basicForm = h('div', { className: 'rd-ui-form' });
  if (!hasChartRenderer()) {
    const isEn = t('chartType') === 'Chart type';
    basicForm.appendChild(
      h('div', {
        className: 'rd-ui-alert rd-ui-alert-warning',
        attrs: { 'data-testid': 'chart-plugin-missing-notice' },
        text: isEn
          ? 'Chart renderer plugin (@report-designer/chart) is not registered. Import "@report-designer/chart/register" to enable live preview and PDF/print export.'
          : '未注册图表渲染插件（@report-designer/chart），如需实时预览和 PDF/打印导出图表，请安装并引入 @report-designer/chart/register。',
      }),
    );
  }
  basicForm.appendChild(
    createFormItem(
      t('chartType'),
      createSelect({
        ariaLabel: t('chartType'),
        value: chart.chartType,
        options: chartTypeOptions(t),
        onChange: next => { if (next) onChange('chartType', next); },
      }),
    ),
  );
  basicForm.appendChild(
    createFormItem(
      t('chartEmptyMessage'),
      createInput({
        ariaLabel: t('chartEmptyMessage'),
        value: chart.emptyMessage ?? '',
        onChange: v => onChange('emptyMessage', v),
      }),
    ),
  );

  // 2. Data
  const binding: ChartBinding = chart.binding ?? { dataSourceId: '', dimensions: [], measures: [], sort: [] };
  const fields = getFieldsForPath(dataSourceDefinitions, binding.dataSourceId);
  const fieldOptions = fields.map(f => ({ value: f.name, label: f.label || f.name }));
  const numOpts = fields.filter(f => f.type === 'number').map(f => ({ value: f.name, label: f.label || f.name }));
  const valueFieldOptions = numOpts.length ? numOpts : fieldOptions;
  const aggOptions = chartAggregateOptions(t);
  const dimensions = binding.dimensions ?? [];
  const measures = binding.measures ?? [];
  const updateBinding = (patch: Partial<ChartBinding>) => onChange('binding', { ...binding, ...patch });

  const dataForm = h('div', { className: 'rd-ui-form' });
  dataForm.appendChild(
    createFormItem(
      t('chartDataSource'),
      createSelect({
        ariaLabel: t('chartDataSource'),
        value: binding.dataSourceId || undefined,
        allowClear: true,
        placeholder: t('chooseDataSource'),
        options: dataSourceOptions,
        onChange: dsId => {
          const dsFields = getFieldsForPath(dataSourceDefinitions, dsId);
          const firstDim = dsFields.find(f => f.type !== 'number') ?? dsFields[0];
          const firstMeasure = dsFields.find(f => f.type === 'number') ?? dsFields[1] ?? dsFields[0];
          const initMeasures: ChartMeasure[] = firstMeasure ? [{ field: firstMeasure.name, aggregation: 'sum' }] : [];
          if (caps.measures === 'dualAxis' && initMeasures[0]) {
            initMeasures.push({ ...initMeasures[0], axis: 'right' });
          }
          updateBinding({
            dataSourceId: dsId ?? '',
            arrayPath: dsId ?? '',
            dimensions: firstDim ? [{ field: firstDim.name }] : [],
            seriesField: undefined,
            measures: initMeasures,
          });
        },
      }),
    ),
  );

  const dimLabel = caps.dimensions === 'dual' ? (t('chartXField') || 'X') : t('chartCategoryField');
  dataForm.appendChild(
    createFormItem(
      dimLabel,
      createSelect({
        ariaLabel: dimLabel,
        value: dimensions[0]?.field,
        allowClear: true,
        options: fieldOptions,
        onChange: field => {
          const next = [...dimensions];
          if (field) next[0] = { ...next[0], field };
          else next.splice(0, 1);
          updateBinding({ dimensions: next });
        },
      }),
    ),
  );

  if (caps.dimensions === 'dual') {
    const yLabel = t('chartYField') || 'Y';
    dataForm.appendChild(
      createFormItem(
        yLabel,
        createSelect({
          ariaLabel: yLabel,
          value: dimensions[1]?.field,
          allowClear: true,
          options: fieldOptions,
          onChange: field => {
            const next = [...dimensions];
            if (field) next[1] = { ...next[1], field };
            else next.splice(1, 1);
            updateBinding({ dimensions: next });
          },
        }),
      ),
    );
  }

  if (caps.series === 'fieldOrMeasureNames') {
    dataForm.appendChild(
      createFormItem(
        t('chartSeriesField'),
        createSelect({
          ariaLabel: t('chartSeriesField'),
          value: binding.seriesField || undefined,
          allowClear: true,
          options: fieldOptions,
          onChange: seriesField => updateBinding({ seriesField }),
        }),
      ),
    );
  }

  if (caps.measures === 'single') {
    dataForm.appendChild(
      createFormItem(
        t('chartValueField'),
        createSelect({
          ariaLabel: t('chartValueField'),
          value: measures[0]?.field,
          allowClear: true,
          options: valueFieldOptions,
          onChange: field => updateBinding({ measures: field ? [{ field, aggregation: measures[0]?.aggregation ?? 'sum' }] : [] }),
        }),
      ),
    );
    dataForm.appendChild(
      createFormItem(
        t('chartAggregate'),
        createSelect<ChartAggregateMode>({
          ariaLabel: t('chartAggregate'),
          value: measures[0]?.aggregation ?? 'sum',
          options: aggOptions,
          onChange: agg => {
            if (agg) updateBinding({ measures: measures.map((m, idx) => (idx === 0 ? { ...m, aggregation: agg } : m)) });
          },
        }),
      ),
    );
  } else {
    measures.forEach((m, index) => {
      const mRow = h('div', { className: 'rd-ui-input-group' });
      mRow.appendChild(
        createSelect({
          ariaLabel: `${t('chartValueField')} ${index + 1}`,
          value: m.field,
          allowClear: true,
          options: valueFieldOptions,
          onChange: field => updateBinding({ measures: measures.map((it, idx) => (idx === index ? { ...it, field: field ?? '' } : it)) }),
        }),
      );
      if (caps.measures === 'multi') {
        mRow.appendChild(
          createButton({
            ariaLabel: `${t('chartValueField')} ${index + 1} remove`,
            icon: 'minus',
            disabled: measures.length <= 1,
            onClick: () => updateBinding({ measures: measures.filter((_, idx) => idx !== index) }),
          }),
        );
      }
      dataForm.appendChild(createFormItem(`${t('chartValueField')} ${index + 1}`, mRow));
      dataForm.appendChild(
        createFormItem(
          t('chartAggregate'),
          createSelect<ChartAggregateMode>({
            ariaLabel: `${t('chartAggregate')} ${index + 1}`,
            value: m.aggregation ?? 'sum',
            options: aggOptions,
            onChange: agg => {
              if (agg) updateBinding({ measures: measures.map((it, idx) => (idx === index ? { ...it, aggregation: agg } : it)) });
            },
          }),
        ),
      );
    });
    if (caps.measures === 'multi') {
      dataForm.appendChild(
        createButton({
          label: t('chartValueField'),
          icon: 'plus',
          variant: 'dashed',
          block: true,
          onClick: () => updateBinding({ measures: [...measures, { field: '', aggregation: 'sum' }] }),
        }),
      );
    }
    dataForm.appendChild(
      createFormItem(
        i18n.locale === 'en-US' ? 'Filter Expr' : '数据筛选表达式',
        createInput({
          ariaLabel: i18n.locale === 'en-US' ? 'Chart Filter Expression' : '图表筛选表达式',
          value: binding.filterExpression ?? '',
          placeholder: '{amount} > 0',
          onChange: filterExpression => updateBinding({ filterExpression: filterExpression || undefined }),
        }),
      ),
    );
  }

  // 3. Title
  const titleCfg: ChartTitleConfig = chart.title ?? { visible: true, text: '', subtitle: '' };
  const updateTitle = (patch: Partial<ChartTitleConfig>) => onChangeMany({ title: { ...titleCfg, ...patch } });
  const titleForm = h('div', { className: 'rd-ui-form' });
  titleForm.appendChild(
    createFormItem(ui.visible, createSwitch({ ariaLabel: ui.titleVisible, checked: Boolean(titleCfg.visible), onChange: visible => updateTitle({ visible }) })),
  );
  titleForm.appendChild(
    createFormItem(ui.textShort, createInput({ ariaLabel: ui.titleText, value: titleCfg.text ?? '', onChange: text => updateTitle({ text }) })),
  );
  titleForm.appendChild(
    createFontEditor({
      value: { size: 14, color: '#111827', ...(titleCfg.font ?? {}) },
      onChange: font => updateTitle({ font }),
      reportFontOptions,
      labels: fontLabels,
      ariaLabels: { fontSize: ui.titleFontSize, textColor: ui.titleColor },
    }),
  );
  titleForm.appendChild(
    createFormItem(t('chartSubtitle'), createInput({ ariaLabel: t('chartSubtitle'), value: titleCfg.subtitle ?? '', onChange: subtitle => updateTitle({ subtitle }) })),
  );

  // 4. Theme & Palette
  const themeCfg: ChartThemeConfig = chart.theme ?? { baseTheme: 'light' };
  const updateTheme = (patch: Partial<ChartThemeConfig>) => onChange('theme', { ...themeCfg, ...patch });
  const themeForm = h('div', { className: 'rd-ui-form' });
  themeForm.appendChild(
    createFormItem(
      ui.baseTheme,
      createSelect<'light' | 'dark'>({
        ariaLabel: ui.baseTheme,
        value: themeCfg.baseTheme ?? 'light',
        options: [
          { value: 'light', label: t('chartThemeLight') },
          { value: 'dark', label: t('chartThemeDark') },
        ],
        onChange: baseTheme => { if (baseTheme) updateTheme({ baseTheme }); },
      }),
    ),
  );
  const presetColors = CHART_PALETTE_PRESETS.find(p => p.id === themeCfg.palettePresetId)?.colors;
  const palette = themeCfg.customPalette?.length ? themeCfg.customPalette : presetColors ?? [DEFAULT_PALETTE_COLOR];
  const paletteEditor = h('div', { attrs: { 'data-testid': 'chart-palette-editor' }, style: { display: 'flex', flexDirection: 'column', gap: 6 } });
  paletteEditor.appendChild(
    createSelect({
      ariaLabel: ui.palettePreset,
      value: themeCfg.palettePresetId,
      allowClear: true,
      options: CHART_PALETTE_PRESETS.map(p => ({ value: p.id, label: p.label })),
      onChange: palettePresetId => updateTheme({ palettePresetId, customPalette: undefined }),
    }),
  );
  const swatchRow = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 4 } });
  palette.forEach((color, idx) => {
    const sw = h(
      'div',
      { attrs: { 'data-testid': `chart-palette-swatch-${idx}` }, style: { display: 'inline-flex', alignItems: 'center', gap: 2 } },
      createColorPicker({
        ariaLabel: ui.swatch(idx + 1),
        value: color,
        showHexInput: false,
        onChange: nextColor => updateTheme({ customPalette: palette.map((c, i) => (i === idx ? nextColor : c)) }),
      }),
      createButton({
        ariaLabel: ui.deleteColor(idx + 1),
        icon: 'delete',
        disabled: palette.length <= 1,
        onClick: () => updateTheme({ customPalette: palette.filter((_, i) => i !== idx) }),
      }),
    );
    swatchRow.appendChild(sw);
  });
  swatchRow.appendChild(
    createButton({
      ariaLabel: ui.addColor,
      icon: 'plus',
      onClick: () => updateTheme({ customPalette: [...palette, DEFAULT_PALETTE_COLOR] }),
    }),
  );
  paletteEditor.appendChild(swatchRow);
  themeForm.appendChild(createFormItem(ui.customPalette, paletteEditor));

  const sections: CollapseSection[] = [
    { key: 'chartBasic', label: ui.basic, content: basicForm },
    { key: 'chartData', label: ui.data, content: dataForm },
    { key: 'chartTitle', label: ui.title, content: titleForm },
    { key: 'chartTheme', label: ui.theme, content: themeForm },
  ];

  // 5. Axes
  if (caps.axes !== false) {
    const axesCfg: ChartAxesConfig = chart.axes ?? {};
    const axesForm = h('div', { className: 'rd-ui-form' });
    const addAxisGroup = (axisKey: 'x' | 'y' | 'rightY', groupTitle: string, labelPrefix: string) => {
      const axis = axesCfg[axisKey] ?? { visible: true, gridVisible: true };
      const updateAxis = (patch: Partial<NonNullable<ChartAxesConfig['x']>>) => {
        onChange('axes', {
          ...axesCfg,
          [axisKey]: {
            ...axis,
            ...patch,
            visible: patch.visible ?? axis.visible ?? true,
            gridVisible: patch.gridVisible ?? axis.gridVisible ?? true,
          },
        });
      };
      axesForm.appendChild(h('div', { text: groupTitle, style: { fontWeight: 600, color: '#4b5563', borderTop: '1px solid #f0f0f0', paddingTop: 6 } }));
      axesForm.appendChild(createFormItem(ui.visibleShort, createSwitch({ ariaLabel: `${labelPrefix} visible`, checked: axis.visible !== false, onChange: visible => updateAxis({ visible }) })));
      axesForm.appendChild(createFormItem(ui.textShort, createInput({ ariaLabel: axisKey === 'x' ? ui.xAxisTitle : ui.yAxisTitle, value: axis.title ?? '', onChange: title => updateAxis({ title }) })));
      axesForm.appendChild(createFormItem(ui.rotateShort, createNumberInput({ ariaLabel: t('chartAxisLabelRotation'), value: axis.labelRotate ?? 0, min: -90, max: 90, onChange: labelRotate => updateAxis({ labelRotate: labelRotate ?? 0 }) })));
      axesForm.appendChild(createFormItem(ui.axisGridGroup, createSwitch({ ariaLabel: axisKey === 'x' ? ui.xGridVisible : ui.yGridVisible, checked: axis.gridVisible ?? true, onChange: gridVisible => updateAxis({ gridVisible }) })));
      axesForm.appendChild(createFormItem(ui.minShort, createNumberInput({ ariaLabel: `${labelPrefix} min`, value: axis.min ?? undefined, onChange: min => updateAxis({ min: min ?? undefined }) })));
      axesForm.appendChild(createFormItem(ui.maxShort, createNumberInput({ ariaLabel: `${labelPrefix} max`, value: axis.max ?? undefined, onChange: max => updateAxis({ max: max ?? undefined }) })));
      axesForm.appendChild(createTextFormatEditor({ value: axis.format, i18n, labelWidth: 72, onChange: format => updateAxis({ format }) }));
    };

    if (caps.axes === 'radial') {
      const axis = axesCfg.x ?? { visible: true, gridVisible: true };
      const updateAxis = (patch: Partial<NonNullable<ChartAxesConfig['x']>>) => onChange('axes', { ...axesCfg, x: { ...axis, ...patch } });
      axesForm.appendChild(createFormItem(ui.radarVisible, createSwitch({ ariaLabel: 'radar visible', checked: axis.visible !== false, onChange: visible => updateAxis({ visible }) })));
      axesForm.appendChild(createFormItem(ui.radarAxisCount, createNumberInput({ ariaLabel: 'radar axis count', value: axis.axisCount ?? 5, min: 3, max: 12, onChange: axisCount => updateAxis({ axisCount: axisCount ?? 5 }) })));
    } else {
      addAxisGroup('x', ui.xAxisGroup, 'X');
      addAxisGroup('y', ui.yAxisGroup, 'Y');
      if (caps.axes === 'rightY') addAxisGroup('rightY', ui.rightYAxisGroup, 'Right Y');
    }
    sections.push({ key: 'chartAxes', label: ui.axes, content: axesForm });
  }

  // 6. Legend
  if (caps.legend !== false) {
    const leg: ChartLegendConfig = chart.legend ?? { visible: true, position: 'bottom' };
    const updateLeg = (patch: Partial<ChartLegendConfig>) => onChange('legend', { ...leg, ...patch });
    const legForm = h('div', { className: 'rd-ui-form' });
    legForm.appendChild(createFormItem(ui.visible, createSwitch({ ariaLabel: ui.legendVisible, checked: Boolean(leg.visible), onChange: visible => updateLeg({ visible }) })));
    legForm.appendChild(
      createFormItem(
        ui.legendPositionShort,
        createSelect({
          ariaLabel: ui.legendPositionShort,
          value: leg.position,
          options: ['top', 'right', 'bottom', 'left'].map(p => ({ value: p, label: t(p) })),
          onChange: position => { if (position) updateLeg({ position: position as ChartLegendConfig['position'] }); },
        }),
      ),
    );
    legForm.appendChild(
      createFontEditor({
        value: { size: 12, ...(leg.font ?? {}), color: leg.color ?? leg.font?.color ?? '#374151' },
        onChange: next => updateLeg({ font: next, color: next.color }),
        reportFontOptions,
        fields: ['size', 'color'],
        labels: fontLabels,
      }),
    );
    sections.push({ key: 'chartLegend', label: ui.legend, content: legForm });
  }

  // 7. Labels
  if (caps.labelContent.length > 0) {
    const lbl: ChartLabelConfig = chart.labels ?? { visible: false, content: 'name', position: 'auto' };
    const updateLbl = (patch: Partial<ChartLabelConfig>) => onChange('labels', { ...lbl, ...patch });
    const lblForm = h('div', { className: 'rd-ui-form' });
    lblForm.appendChild(createFormItem(ui.visible, createSwitch({ ariaLabel: ui.labelsVisible, checked: Boolean(lbl.visible), onChange: visible => updateLbl({ visible }) })));
    lblForm.appendChild(
      createFormItem(
        ui.labelContent,
        createSelect({
          ariaLabel: ui.labelContent,
          value: lbl.content,
          options: caps.labelContent.map(v => ({ value: v, label: v })),
          onChange: content => { if (content) updateLbl({ content: content as ChartLabelConfig['content'] }); },
        }),
      ),
    );
    if (lbl.content === 'custom') {
      lblForm.appendChild(
        createFormItem(
          i18n.locale === 'en-US' ? 'Custom Template' : '自定义模板',
          createInput({
            ariaLabel: i18n.locale === 'en-US' ? 'Custom Label Template' : '自定义标签模板',
            value: lbl.customTemplate ?? '',
            placeholder: '{name}: {value}',
            onChange: customTemplate => updateLbl({ customTemplate: customTemplate || undefined }),
          }),
        ),
      );
    }
    lblForm.appendChild(
      createFormItem(
        t('chartLabelType'),
        createSelect({
          ariaLabel: 'label position',
          value: lbl.position ?? 'auto',
          options: ['auto', 'inside', 'outside', 'top', 'bottom', 'left', 'right', 'spider'].map(p => ({ value: p, label: p })),
          onChange: position => { if (position) updateLbl({ position: position as ChartLabelConfig['position'] }); },
        }),
      ),
    );
    sections.push({ key: 'chartLabels', label: ui.labels, content: lblForm });
  }

  // 8. Plot Style
  if (caps.styleOptions.length > 0) {
    const plot: ChartPlotOptions = chart.plotOptions ?? {};
    const updatePlot = (patch: Partial<ChartPlotOptions>) => onChange('plotOptions', { ...plot, ...patch });
    const styleForm = h('div', { className: 'rd-ui-form' });
    if (isBarLike(chart.chartType)) {
      styleForm.appendChild(createFormItem(t('chartCornerRadius'), createNumberInput({ ariaLabel: t('chartCornerRadius'), value: plot.bar?.cornerRadius ?? 0, min: 0, max: 50, onChange: cornerRadius => updatePlot({ bar: { ...(plot.bar ?? {}), cornerRadius: cornerRadius ?? 0 } }) })));
      styleForm.appendChild(createFormItem(t('chartFillOpacity'), createNumberInput({ ariaLabel: t('chartFillOpacity'), value: plot.bar?.fillOpacity ?? 1, min: 0, max: 1, step: 0.05, onChange: fillOpacity => updatePlot({ bar: { ...(plot.bar ?? {}), fillOpacity: fillOpacity ?? 1 } }) })));
    }
    if (isLineLike(chart.chartType)) {
      styleForm.appendChild(createFormItem(ui.lineWidth, createNumberInput({ ariaLabel: ui.lineWidth, value: plot.line?.lineWidth ?? 2, min: 0, max: 20, onChange: lineWidth => updatePlot({ line: { ...(plot.line ?? {}), lineWidth: lineWidth ?? 2 } }) })));
      styleForm.appendChild(createFormItem(t('chartShowPoint'), createSwitch({ ariaLabel: t('chartShowPoint'), checked: plot.line?.showPoint ?? true, onChange: showPoint => updatePlot({ line: { ...(plot.line ?? {}), showPoint } }) })));
    }
    if (isPieLike(chart.chartType)) {
      styleForm.appendChild(createFormItem(t('chartInnerRadius'), createNumberInput({ ariaLabel: t('chartInnerRadius'), value: plot.pie?.innerRadius ?? (chart.chartType === 'donut' ? 0.55 : 0), min: 0, max: 1, step: 0.05, onChange: innerRadius => updatePlot({ pie: { ...(plot.pie ?? {}), innerRadius: innerRadius ?? 0 } }) })));
    }
    if (chart.chartType === 'scatter') {
      styleForm.appendChild(createFormItem(t('chartPointSize'), createNumberInput({ ariaLabel: t('chartPointSize'), value: plot.scatter?.pointSize ?? 4, min: 0, max: 30, onChange: pointSize => updatePlot({ scatter: { ...(plot.scatter ?? {}), pointSize: pointSize ?? 4 } }) })));
    }
    sections.push({ key: 'chartStyle', label: ui.typeStyle, content: styleForm });
  }

  return sections;
}
