import { formatUnitValue, getReportUnitSymbol } from '../../page-settings';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';

export interface DesignerStatusBarInstance {
  readonly element: HTMLDivElement;
  destroy: () => void;
}

export function createDesignerStatusBar(ctx: DesignerContext): DesignerStatusBarInstance {
  const disposables = new DisposableStore();
  const root = h('div', {
    className: 'rd-status-bar',
    attrs: { 'data-testid': 'designer-status-bar' },
  });

  const render = () => {
    const t = ctx.t;
    const state = ctx.store.getState();
    const { template, currentPageId, selectedComponentIds, selectedBandId, reportUnit, zoom } = state;
    const currentPage = template.pages.find(p => p.id === currentPageId) ?? template.pages[0];
    const unitSymbol = getReportUnitSymbol(reportUnit);
    const margins = currentPage?.margins ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const selectedLabel = selectedComponentIds.length > 0
      ? t('status.selection.components', { count: selectedComponentIds.length })
      : selectedBandId
        ? t('status.selection.band')
        : t('status.selection.none');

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
    root.appendChild(h('div', { className: 'rd-status-item', text: `${t('status.grid')} ${formatUnitValue(5, reportUnit)} ${unitSymbol}` }));
    root.appendChild(h('div', { className: 'rd-status-item', text: t('status.snapOn') }));
    root.appendChild(h('div', { className: 'rd-status-item', text: `${Math.round(zoom * 100)}%` }));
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
