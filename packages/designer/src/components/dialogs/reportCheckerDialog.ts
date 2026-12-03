import { checkReportTemplate, type ReportCheckIssue } from '@report-designer/core';
import { collectComponentNames, getNextComponentName } from '../../report-structure';
import { checkReportTemplateCached } from '../../report-checker-cache';
import { h, type DesignerContext } from '../../ui/dom';
import { createButton, openModal, showToast } from '../../ui/controls';

export interface ReportCheckerDialogOptions {
  onLocate?: (issue: ReportCheckIssue) => void;
}

const AUTO_FIXABLE_CODES = new Set([
  'COMPONENT_OUT_OF_WIDTH',
  'COMPONENT_OUT_OF_BAND',
  'DUPLICATE_COMPONENT_NAME',
]);

export function openReportCheckerDialog(
  ctx: DesignerContext,
  options: ReportCheckerDialogOptions = {},
): void {
  const isEn = ctx.getLocale() === 'en-US';
  const label = (zh: string, en: string) => (isEn ? en : zh);

  let activeFilter: 'all' | 'error' | 'warning' | 'info' = 'all';
  const body = h('div', { className: 'rd-checker-body', attrs: { 'data-testid': 'report-checker-dialog' } });

  const tryAutoFix = (issue: ReportCheckIssue): boolean => {
    const st = ctx.store.getState();
    const page = st.template.pages.find(p => p.id === issue.pageId);
    const band = page?.bands.find(b => b.id === issue.bandId);
    const comp = band?.components.find(c => c.id === issue.componentId);
    if (!page || !band || !comp) return false;

    if (issue.code === 'COMPONENT_OUT_OF_WIDTH') {
      const margins = page.margins ?? { top: 0, right: 0, bottom: 0, left: 0 };
      const printableW = Math.max(10, page.width - margins.left - margins.right);
      const nextW = Math.min(comp.width, printableW);
      const nextX = Math.max(0, Math.min(comp.x, Math.round((printableW - nextW) * 10) / 10));
      st.updateComponent(page.id, band.id, comp.id, { x: nextX, width: nextW });
      return true;
    }

    if (issue.code === 'COMPONENT_OUT_OF_BAND') {
      const requiredH = Math.max(band.height, Math.ceil((comp.y + comp.height + 1) * 10) / 10);
      st.resizeBand(page.id, band.id, requiredH, band.height);
      return true;
    }

    if (issue.code === 'DUPLICATE_COMPONENT_NAME') {
      const taken = collectComponentNames(st.template);
      const nextName = getNextComponentName(comp.type, taken);
      st.updateComponent(page.id, band.id, comp.id, { name: nextName });
      return true;
    }

    return false;
  };

  const renderIssues = (forceFresh = false) => {
    body.textContent = '';
    const template = ctx.store.getState().template;
    const allIssues = forceFresh ? checkReportTemplate(template) : checkReportTemplateCached(template);
    const errors = allIssues.filter(i => i.severity === 'error').length;
    const warnings = allIssues.filter(i => i.severity === 'warning').length;
    const infos = allIssues.filter(i => i.severity === 'info').length;
    const filtered = activeFilter === 'all'
      ? allIssues
      : allIssues.filter(i => i.severity === activeFilter);

    const filterBtn = (
      key: 'all' | 'error' | 'warning' | 'info',
      text: string,
      extraCls: string,
    ) => h('button', {
      className: `rd-checker-badge ${extraCls}${activeFilter === key ? ' is-active' : ''}`,
      text,
      attrs: { type: 'button', 'aria-pressed': String(activeFilter === key) },
      style: {
        cursor: 'pointer',
        border: activeFilter === key ? '1px solid currentColor' : '1px solid transparent',
        outline: 'none',
      },
      on: {
        click: () => {
          activeFilter = key;
          renderIssues(false);
        },
      },
    });

    const summary = h(
      'div',
      { className: 'rd-checker-summary' },
      filterBtn('all', `${label('全部', 'All')}: ${allIssues.length}`, ''),
      filterBtn('error', `${label('错误', 'Errors')}: ${errors}`, 'is-error'),
      filterBtn('warning', `${label('警告', 'Warnings')}: ${warnings}`, 'is-warning'),
      filterBtn('info', `${label('提示', 'Info')}: ${infos}`, 'is-info'),
      createButton({
        label: label('重新检测', 'Re-check'),
        style: { marginLeft: 'auto' },
        onClick: () => renderIssues(true),
      }),
    );
    body.appendChild(summary);

    if (allIssues.length === 0) {
      body.appendChild(
        h('div', {
          className: 'rd-checker-empty',
          text: label('✓ 未发现任何模板问题，报表结构健康。', '✓ No issues detected. Template looks healthy.'),
        }),
      );
      return;
    }

    if (filtered.length === 0) {
      body.appendChild(
        h('div', {
          className: 'rd-checker-empty',
          text: label('当前筛选分类下无问题。', 'No issues in this severity category.'),
        }),
      );
      return;
    }

    const list = h('div', { className: 'rd-checker-list' });
    for (const issue of filtered) {
      const canAutoFix = AUTO_FIXABLE_CODES.has(issue.code) && Boolean(issue.pageId && issue.bandId && issue.componentId);
      const actionsWrap = h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: '0' } });

      if (canAutoFix) {
        actionsWrap.appendChild(
          createButton({
            label: label('一键修复', 'Auto Fix'),
            size: 'small',
            onClick: (ev) => {
              ev.stopPropagation();
              if (tryAutoFix(issue)) {
                showToast(label('已自动修复该项问题', 'Issue fixed automatically'), 'success');
                renderIssues(true);
              }
            },
          }),
        );
      }

      actionsWrap.appendChild(h('span', { className: 'rd-checker-jump', text: label('定位 →', 'Locate →') }));

      const row = h(
        'div',
        {
          className: `rd-checker-item is-${issue.severity}`,
          attrs: { role: 'button', tabindex: '0' },
          on: {
            click: () => {
              navigateToIssue(ctx, issue);
              options.onLocate?.(issue);
            },
            keydown: (ev: Event) => {
              const kev = ev as KeyboardEvent;
              if (kev.key === 'Enter' || kev.key === ' ') {
                kev.preventDefault();
                navigateToIssue(ctx, issue);
                options.onLocate?.(issue);
              }
            },
          },
        },
        h('span', {
          className: `rd-checker-pill is-${issue.severity}`,
          text: issue.severity === 'error' ? label('错误', 'ERR') : issue.severity === 'warning' ? label('警告', 'WARN') : label('提示', 'INFO'),
        }),
        h(
          'div',
          { className: 'rd-checker-item-main' },
          h('div', { className: 'rd-checker-item-msg', text: isEn ? issue.messageEn : issue.message }),
          h('div', { className: 'rd-checker-item-meta', text: `${issue.code}${issue.ownerName ? ` · ${issue.ownerName}` : ''}` }),
        ),
        actionsWrap,
      );
      list.appendChild(row);
    }
    body.appendChild(list);
  };

  const modal = openModal({
    title: label('报表体检器 (Report Checker)', 'Report Checker'),
    width: 660,
    body,
    onClose: () => modal.close(),
    footer: [
      createButton({
        label: label('关闭', 'Close'),
        variant: 'primary',
        onClick: () => modal.close(),
      }),
    ],
  });

  renderIssues(false);
}

function navigateToIssue(ctx: DesignerContext, issue: ReportCheckIssue): void {
  const st = ctx.store.getState();
  st.selectTableCell(null);
  if (issue.pageId) {
    st.setCurrentPage(issue.pageId);
  }
  if (issue.componentId) {
    st.selectBand(null);
    st.selectComponents([issue.componentId]);
  } else if (issue.bandId) {
    st.selectComponents([]);
    st.selectBand(issue.bandId);
  } else {
    st.selectComponents([]);
    st.selectBand(null);
  }
}
