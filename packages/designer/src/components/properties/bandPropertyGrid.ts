import type { Band, BandPrintOn, DataBandOptions, GroupBandOptions } from '@report-designer/core';
import { isRepeatOnEveryPageBandType } from '@report-designer/core';
import { formatUnitValue, getUnitStep, parseUnitValue } from '../../page-settings';
import type { ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { createArrayPathOptions, getFieldsForPath } from '../../data-source-paths';
import { buildEventEditorDataContext } from '../events/event-editor-utils';
import { openEventEditorDialog } from '../events/eventEditorDialog';
import { openExpressionEditorDialog } from '../expressionEditorDialog';
import { h, type DesignerContext } from '../../ui/dom';
import {
  createButton,
  createCollapse,
  createColorPicker,
  createFormItem,
  createInput,
  createNumberInput,
  createSelect,
  createSwitch,
  type CollapseSection,
} from '../../ui/controls';

export function renderBandPropertyGrid(
  ctx: DesignerContext,
  openKeys: Set<string>,
  expressionExtensions?: ExpressionCatalogExtensions,
): HTMLDivElement {
  const t = ctx.t;
  const st = ctx.store.getState();
  const page = st.template.pages.find(p => p.id === st.currentPageId) ?? st.template.pages[0];
  const band = page?.bands.find(b => b.id === st.selectedBandId);

  if (!band || !page) {
    return h('div', { className: 'rd-ui-empty', text: t('propertyPanel.noObjectSelected') });
  }

  const reportUnit = st.reportUnit;
  const unitStep = getUnitStep(reportUnit);
  const bandMin = formatUnitValue(4, reportUnit);
  const bandMax = formatUnitValue(200, reportUnit);
  const dataSourceId = band.dataBand?.dataSourceId ?? band.dataSource;
  const dataFields = getFieldsForPath(st.template.dataSources, dataSourceId);
  const dataSourceOptions = createArrayPathOptions(st.template.dataSources, st.dataSources, dataSourceId ? [dataSourceId] : []);
  const isDataBand = band.type === 'data' || band.type === 'hierarchicalData';
  const isHierarchical = band.type === 'hierarchicalData';
  const isGroupHeader = band.type === 'groupHeader';
  const supportsPrintOnAllPages = band.type === 'header' || band.type === 'columnHeader' || band.type === 'groupHeader';
  const supportsPrintAtBottom = band.type !== 'pageHeader' && band.type !== 'pageFooter' && band.type !== 'overlay';

  const behavior = {
    enabled: true,
    printOn: 'allPages' as BandPrintOn,
    printIfEmpty: true,
    printOnAllPages: isRepeatOnEveryPageBandType(band.type),
    printAtBottom: band.type === 'pageFooter',
    autoGrow: true,
    autoShrink: false,
    ...band.behavior,
  };

  const updateBand = (updates: Partial<Band>) => {
    ctx.store.getState().updateTemplate(current => ({
      ...current,
      pages: current.pages.map(item => (item.id === page.id
        ? { ...item, bands: item.bands.map(b => (b.id === band.id ? { ...b, ...updates } : b)) }
        : item)),
    }));
  };

  const updateBehavior = (updates: Partial<typeof behavior>) => updateBand({ behavior: { ...behavior, ...updates } });

  const updateDataBand = (updater: (db: DataBandOptions) => DataBandOptions) => {
    updateBand({ dataBand: updater(band.dataBand ?? {}) });
  };

  const updateGroup = (updater: (g: GroupBandOptions) => GroupBandOptions) => {
    updateBand({ group: updater(band.group ?? {}) });
  };

  const expressionField = (label: string, value: string, onConfirm: (next: string) => void) => {
    const group = h('div', { className: 'rd-ui-input-group' });
    group.appendChild(createInput({ ariaLabel: label, value, onChange: onConfirm }));
    group.appendChild(
      createButton({
        ariaLabel: t('bandProperties.openExpressionEditorFor', { field: label }),
        icon: 'edit',
        onClick: () => openExpressionEditorDialog({ ctx, title: label, value, expressionExtensions, onConfirm }),
      }),
    );
    return createFormItem(label, group);
  };

  const sections: CollapseSection[] = [];

  // Basic section
  const basicForm = h('div', { className: 'rd-ui-form' });
  basicForm.appendChild(createFormItem(t('bandProperties.id'), createInput({ ariaLabel: t('bandProperties.id'), value: band.id, disabled: true })));
  basicForm.appendChild(createFormItem(t('bandProperties.name'), createInput({ ariaLabel: t('bandProperties.name'), value: band.name ?? '', onChange: name => updateBand({ name }) })));
  basicForm.appendChild(
    createFormItem(
      t('bandProperties.height'),
      createNumberInput({
        ariaLabel: t('bandProperties.height'),
        value: formatUnitValue(band.height, reportUnit),
        min: bandMin,
        max: bandMax,
        step: unitStep,
        onChange: val => {
          const nextMm = parseUnitValue(val, reportUnit, band.height);
          ctx.store.getState().resizeBand(page.id, band.id, Math.max(4, nextMm), band.height);
        },
      }),
    ),
  );
  sections.push({ key: 'basic', label: t('bandProperties.basic'), content: basicForm });

  // Data band section
  if (isDataBand) {
    const dataForm = h('div', { className: 'rd-ui-form' });
    dataForm.appendChild(
      createFormItem(
        t('dataBand.dataSource'),
        createSelect({
          ariaLabel: t('dataBand.dataSource'),
          value: dataSourceId || undefined,
          allowClear: true,
          options: dataSourceOptions,
          onChange: next => {
            updateBand({ dataSource: next, dataBand: { ...(band.dataBand ?? {}), dataSourceId: next } });
          },
        }),
      ),
    );
    dataForm.appendChild(expressionField(t('bandProperties.filter'), band.dataBand?.filterExpression ?? '', filterExpression => updateDataBand(db => ({ ...db, filterExpression: filterExpression || undefined }))));
    dataForm.appendChild(
      createFormItem(
        t('dataBand.oddRowBackgroundColor'),
        createColorPicker({
          ariaLabel: t('dataBand.oddRowBackgroundColor'),
          value: band.dataBand?.oddRowBackgroundColor ?? '',
          onChange: color => updateDataBand(db => ({ ...db, oddRowBackgroundColor: color || undefined })),
        }),
      ),
    );
    dataForm.appendChild(
      createFormItem(
        t('dataBand.evenRowBackgroundColor'),
        createColorPicker({
          ariaLabel: t('dataBand.evenRowBackgroundColor'),
          value: band.dataBand?.evenRowBackgroundColor ?? '',
          onChange: color => updateDataBand(db => ({ ...db, evenRowBackgroundColor: color || undefined })),
        }),
      ),
    );
    dataForm.appendChild(
      createFormItem(
        t('dataBand.columns.count'),
        createNumberInput({
          ariaLabel: t('dataBand.columns.count'),
          value: band.dataBand?.columns?.count ?? 1,
          min: 1,
          max: 12,
          step: 1,
          onChange: count => updateDataBand(db => ({ ...db, columns: { ...(db.columns ?? { count: 1, gap: 0, direction: 'acrossThenDown' }), count: Math.max(1, Math.round(count ?? 1)) } })),
        }),
      ),
    );
    dataForm.appendChild(
      createFormItem(
        t('dataBand.columns.gap'),
        createNumberInput({
          ariaLabel: t('dataBand.columns.gap'),
          value: formatUnitValue(band.dataBand?.columns?.gap ?? 0, reportUnit),
          min: 0,
          step: unitStep,
          onChange: gap => updateDataBand(db => ({ ...db, columns: { ...(db.columns ?? { count: 1, gap: 0, direction: 'acrossThenDown' }), gap: parseUnitValue(gap, reportUnit, 0) } })),
        }),
      ),
    );
    if (isHierarchical) {
      dataForm.appendChild(
        createFormItem(
          t('dataBand.hierarchy.childrenField'),
          createSelect({
            ariaLabel: t('dataBand.hierarchy.childrenField'),
            value: band.dataBand?.hierarchical?.childrenField || undefined,
            allowClear: true,
            options: dataFields.map(f => ({ value: f.name, label: f.label || f.name })),
            onChange: childrenField => updateDataBand(db => ({ ...db, hierarchical: { ...(db.hierarchical ?? {}), childrenField: childrenField || undefined } })),
          }),
        ),
      );
      dataForm.appendChild(
        createFormItem(
          t('dataBand.hierarchy.indentChars'),
          createNumberInput({
            ariaLabel: t('dataBand.hierarchy.indentChars'),
            value: band.dataBand?.hierarchical?.indentChars ?? 2,
            min: 0,
            max: 16,
            onChange: indentChars => updateDataBand(db => ({ ...db, hierarchical: { ...(db.hierarchical ?? {}), indentChars: indentChars ?? 2 } })),
          }),
        ),
      );
    }
    sections.push({ key: 'data', label: t('bandProperties.data'), content: dataForm });
  }

  // Group header section
  if (isGroupHeader) {
    const groupForm = h('div', { className: 'rd-ui-form' });
    groupForm.appendChild(
      expressionField(
        t('bandProperties.groupExpression'),
        band.group?.conditionExpression ?? band.groupField ?? '',
        conditionExpression => updateGroup(g => ({ ...g, conditionExpression: conditionExpression || undefined })),
      ),
    );
    groupForm.appendChild(
      createFormItem(
        t('bandProperties.groupSort'),
        createSelect<'none' | 'asc' | 'desc'>({
          ariaLabel: t('bandProperties.groupSort'),
          value: band.group?.sortDirection ?? 'none',
          options: [
            { value: 'none', label: t('bandProperties.groupSort.none') },
            { value: 'asc', label: t('bandProperties.groupSort.asc') },
            { value: 'desc', label: t('bandProperties.groupSort.desc') },
          ],
          onChange: sortDirection => { if (sortDirection) updateGroup(g => ({ ...g, sortDirection })); },
        }),
      ),
    );
    sections.push({ key: 'group', label: t('bandProperties.group'), content: groupForm });
  }

  // Behavior section
  const behaviorForm = h('div', { className: 'rd-ui-form' });
  behaviorForm.appendChild(createFormItem(t('bandProperties.enabled'), createSwitch({ ariaLabel: t('bandProperties.enabled'), checked: behavior.enabled !== false, onChange: enabled => updateBehavior({ enabled }) })));
  behaviorForm.appendChild(
    createFormItem(
      t('bandProperties.printOn'),
      createSelect<BandPrintOn>({
        ariaLabel: t('bandProperties.printOn'),
        value: behavior.printOn ?? 'allPages',
        options: [
          { value: 'allPages', label: t('bandProperties.printOn.allPages') },
          { value: 'firstPage', label: t('bandProperties.printOn.firstPage') },
          { value: 'lastPage', label: t('bandProperties.printOn.lastPage') },
          { value: 'exceptFirstPage', label: t('bandProperties.printOn.exceptFirstPage') },
          { value: 'oddPages', label: t('bandProperties.printOn.oddPages') },
          { value: 'evenPages', label: t('bandProperties.printOn.evenPages') },
        ],
        onChange: printOn => { if (printOn) updateBehavior({ printOn }); },
      }),
    ),
  );
  behaviorForm.appendChild(createFormItem(t('bandProperties.printIfEmpty'), createSwitch({ ariaLabel: t('bandProperties.printIfEmpty'), checked: behavior.printIfEmpty !== false, onChange: printIfEmpty => updateBehavior({ printIfEmpty }) })));
  if (supportsPrintOnAllPages) {
    behaviorForm.appendChild(createFormItem(t('bandProperties.printOnAllPages'), createSwitch({ ariaLabel: t('bandProperties.printOnAllPages'), checked: Boolean(behavior.printOnAllPages), onChange: printOnAllPages => updateBehavior({ printOnAllPages }) })));
  }
  if (supportsPrintAtBottom) {
    behaviorForm.appendChild(createFormItem(t('bandProperties.printAtBottom'), createSwitch({ ariaLabel: t('bandProperties.printAtBottom'), checked: Boolean(behavior.printAtBottom), onChange: printAtBottom => updateBehavior({ printAtBottom }) })));
  }
  behaviorForm.appendChild(createFormItem(t('bandProperties.autoGrow'), createSwitch({ ariaLabel: t('bandProperties.autoGrow'), checked: behavior.autoGrow !== false, onChange: autoGrow => updateBehavior({ autoGrow }) })));
  behaviorForm.appendChild(createFormItem(t('bandProperties.autoShrink'), createSwitch({ ariaLabel: t('bandProperties.autoShrink'), checked: Boolean(behavior.autoShrink), onChange: autoShrink => updateBehavior({ autoShrink }) })));
  behaviorForm.appendChild(expressionField(t('bandProperties.visibleExpression'), behavior.visibleExpression ?? '', visibleExpression => updateBehavior({ visibleExpression: visibleExpression || undefined })));
  sections.push({ key: 'behavior', label: t('bandProperties.behavior'), content: behaviorForm });

  // Events section
  const eventsForm = h('div', { className: 'rd-ui-form' });
  eventsForm.appendChild(
    createButton({
      label: t('events.edit'),
      icon: 'edit',
      block: true,
      onClick: () => openEventEditorDialog({
        ctx,
        targetType: 'band',
        events: band.events,
        dataContext: buildEventEditorDataContext(st.template, { targetType: 'band', pageId: page.id, bandId: band.id }),
        onSave: events => ctx.store.getState().replaceBandEvents(page.id, band.id, events as any),
      }),
    }),
  );
  sections.push({ key: 'events', label: t('bandProperties.events'), content: eventsForm });

  const host = h('div', { attrs: { 'data-testid': 'band-property-grid' } });
  host.appendChild(createCollapse(sections, openKeys));
  return host;
}
