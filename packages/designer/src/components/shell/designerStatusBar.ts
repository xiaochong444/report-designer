import { checkReportTemplateCached } from '../../report-checker-cache';
import { formatUnitValue, getReportUnitSymbol } from '../../page-settings';
import { openReportCheckerDialog } from '../dialogs/reportCheckerDialog';
import { openFloatingMenu } from '../../ui/controls';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';

export interface DesignerStatusBarOptions {
  onOpenReportChecker?: () => void;
}

export interface DesignerStatusBarInstance {
  readonly element: HTMLDivElement;
  destroy: () => void;
}

export function createDesignerStatusBar(
  ctx: DesignerContext,
  options: DesignerStatusBarOptions = {},
): DesignerStatusBarInstance {
  const disposables = new DisposableStore();
  const root = h('div', {
    className: 'rd-status-bar',
    attrs: { 'data-testid': 'designer-status-bar' },
  });

  const statusBtn = (
    text: string,
    title: string,
    testId: string,
    onClick: (ev: MouseEvent) => void,
    extraClass = '',
  ) => h('button', {
    className: `rd-status-item rd-status-btn${extraClass ? ` ${extraClass}` : ''}`,
    text,
    title,
    attrs: { type: 'button', 'data-testid': testId },
    on: { click: ev => onClick(ev as MouseEvent) },
  });

  const render = () => {
    const t = ctx.t;
    const isEn = ctx.getLocale() === 'en-US';
    const state = ctx.store.getState();
    const { template, currentPageId, selectedComponentIds, selectedBandId, reportUnit, zoom } = state;
    const gridVisible = state.gridVisible ?? true;
    const gridSizeMm = state.gridSizeMm ?? 5;
    const snapToGrid = state.snapToGrid ?? true;
    const currentPage = template.pages.find(p => p.id === currentPageId) ?? template.pages[0];
    const unitSymbol = getReportUnitSymbol(reportUnit);
    const margins = currentPage?.margins ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const selectedLabel = selectedComponentIds.length > 0
      ? t('status.selection.components', { count: selectedComponentIds.length })
      : selectedBandId
        ? t('status.selection.band')
        : t('status.selection.none');

    const issues = checkReportTemplateCached(template);
    const errorCount = issues.filter(i => i.severity === 'error').length;
    const warnCount = issues.filter(i => i.severity === 'warning').length;

    root.textContent = '';
    root.appendChild(h('div', { className: 'rd-status-item', text: selectedLabel }));

    if (currentPage) {
      const pageIdx = template.pages.findIndex(p => p.id === currentPage.id) + 1;
      root.appendChild(h('div', { className: 'rd-status-item', text: t('status.pageOf', { current: pageIdx, total: template.pages.length }) }));
      root.appendChild(
        h('div', {
          className: 'rd-status-item',
          text: `${formatUnitValue(currentPage.width, reportUnit)} x ${formatUnitValue(currentPage.height, reportUnit)} ${unitSymbol}`,
        }),
      );
      root.appendChild(
        h('div', {
          className: 'rd-status-item',
          text: `${t('status.margins')} ${formatUnitValue(margins.top, reportUnit)}/${formatUnitValue(margins.right, reportUnit)}/${formatUnitValue(margins.bottom, reportUnit)}/${formatUnitValue(margins.left, reportUnit)} ${unitSymbol}`,
        }),
      );
    }

    root.appendChild(h('div', { className: 'rd-status-spacer' }));

    // Interactive Report Checker badge
    const checkerText = errorCount > 0
      ? (isEn ? `✕ ${errorCount} err` : `✕ ${errorCount} 错误`)
      : warnCount > 0
        ? (isEn ? `⚠ ${warnCount} warn` : `⚠ ${warnCount} 警告`)
        : (isEn ? '✓ Checked' : '✓ 体检正常');
    const checkerClass = errorCount > 0 ? 'is-error' : warnCount > 0 ? 'is-warn' : 'is-ok';
    root.appendChild(
      statusBtn(
        checkerText,
        isEn ? 'Open Report Checker' : '点击打开报表体检',
        'status-checker-btn',
        () => (options.onOpenReportChecker ? options.onOpenReportChecker() : openReportCheckerDialog(ctx)),
        checkerClass,
      ),
    );

    // Live data preview toggle
    root.appendChild(
      statusBtn(
        state.liveDataPreview ? (isEn ? 'Data: Live' : '实时数据: 开') : (isEn ? 'Data: Field' : '实时数据: 关'),
        isEn ? 'Toggle Live JSON Data on Design Canvas' : '切换画布实时数据预览',
        'status-live-data-toggle',
        () => ctx.store.getState().setLiveDataPreview(!state.liveDataPreview),
        state.liveDataPreview ? 'is-ok' : '',
      ),
    );

    if ((state.userGuides?.length ?? 0) > 0) {
      root.appendChild(
        statusBtn(
          isEn ? `Guides: ${state.userGuides.length} (Clear)` : `参考线: ${state.userGuides.length} (清除)`,
          isEn ? 'Clear all ruler guide lines' : '点击清除全部自定义参考线',
          'status-clear-guides',
          () => ctx.store.getState().clearUserGuides(),
        ),
      );
    }

    // Interactive Unit switcher
    root.appendChild(
      statusBtn(
        `${isEn ? 'Unit' : '单位'}: ${unitSymbol}`,
        isEn ? 'Switch Report Unit (mm / cm)' : '点击切换报表单位 (mm / cm)',
        'status-unit-toggle',
        () => ctx.store.getState().setReportUnit(reportUnit === 'mm' ? 'cm' : 'mm'),
      ),
    );

    // Interactive Grid visibility & step menu
    root.appendChild(
      statusBtn(
        gridVisible ? `${t('status.grid')} ${formatUnitValue(gridSizeMm, reportUnit)} ${unitSymbol}` : (isEn ? 'Grid: Off' : '网格: 关'),
        isEn ? 'Configure Grid Visibility & Spacing' : '点击设置网格显示与步长',
        'status-grid-toggle',
        (ev) => {
          const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
          openFloatingMenu({
            x: Math.max(8, rect.left),
            y: Math.max(8, rect.top - 160),
            items: [
              {
                key: 'toggle',
                label: gridVisible ? (isEn ? 'Hide Grid' : '隐藏网格') : (isEn ? 'Show Grid' : '显示网格'),
                onClick: () => ctx.store.getState().setGridVisible(!gridVisible),
              },
              { type: 'divider', key: 'd1' },
              ...[1, 2, 5, 10].map(step => ({
                key: `step-${step}`,
                label: `${gridSizeMm === step ? '✓ ' : ''}${step} mm`,
                onClick: () => {
                  ctx.store.getState().setGridVisible(true);
                  ctx.store.getState().setGridSizeMm(step);
                },
              })),
            ],
          });
        },
      ),
    );

    // Interactive Snap toggle
    root.appendChild(
      statusBtn(
        snapToGrid ? t('status.snapOn') : (isEn ? 'Snap: Off' : '吸附: 关'),
        isEn ? 'Toggle Snap to Grid' : '点击切换网格吸附',
        'status-snap-toggle',
        () => ctx.store.getState().setSnapToGrid(!snapToGrid),
      ),
    );

    // Interactive Zoom menu
    root.appendChild(
      statusBtn(
        `${Math.round(zoom * 100)}%`,
        isEn ? 'Select Canvas Zoom' : '点击选择画布缩放比例',
        'status-zoom-btn',
        (ev) => {
          const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
          openFloatingMenu({
            x: Math.max(8, rect.right - 96),
            y: Math.max(8, rect.top - 190),
            items: [0.5, 0.75, 1, 1.25, 1.5, 2].map(z => ({
              key: `z-${z}`,
              label: `${Math.round(zoom * 100) === Math.round(z * 100) ? '✓ ' : ''}${Math.round(z * 100)}%`,
              onClick: () => ctx.store.getState().setZoom(z),
            })),
          });
        },
      ),
    );
  };

  disposables.add(ctx.store.subscribe(render));
  disposables.add(ctx.onLocaleChange(render));
  render();

  return {
    element: root,
    destroy() {
      disposables.dispose();
      root.remove();
    },
  };
}
