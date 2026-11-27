import { checkReportTemplate, type ReportCheckIssue } from '@report-designer/core';
import { h, type DesignerContext } from '../../ui/dom';
import { createButton, openModal } from '../../ui/controls';

export function openReportCheckerDialog(ctx: DesignerContext): void {
  const isEn = ctx.getLocale() === 'en-US';
  const label = (zh: string, en: string) => (isEn ? en : zh);

  const body = h('div', { className: 'rd-checker-body', attrs: { 'data-testid': 'report-checker-dialog' } });

  const renderIssues = () => {
    body.textContent = '';
    const template = ctx.store.getState().template;
    const issues = checkReportTemplate(template);
    const errors = issues.filter(i => i.severity === 'error').length;
    const warnings = issues.filter(i => i.severity === 'warning').length;
    const infos = issues.filter(i => i.severity === 'info').length;

    const summary = h(
      'div',
      { className: 'rd-checker-summary' },
      h('span', { className: 'rd-checker-badge is-error', text: `${label('错误', 'Errors')}: ${errors}` }),
      h('span', { className: 'rd-checker-badge is-warning', text: `${label('警告', 'Warnings')}: ${warnings}` }),
      h('span', { className: 'rd-checker-badge is-info', text: `${label('提示', 'Info')}: ${infos}` }),
      createButton({
        label: label('重新检测', 'Re-check'),
        style: { marginLeft: 'auto' },
        onClick: renderIssues,
      }),
    );
    body.appendChild(summary);

    if (issues.length === 0) {
      body.appendChild(
        h('div', {
          className: 'rd-checker-empty',
          text: label('✓ 未发现任何模板问题，报表结构健康。', '✓ No issues detected. Template looks healthy.'),
        }),
      );
      return;
    }

    const list = h('div', { className: 'rd-checker-list' });
    for (const issue of issues) {
      const row = h(
        'button',
        {
          className: `rd-checker-item is-${issue.severity}`,
          attrs: { type: 'button' },
          on: {
            click: () => {
              navigateToIssue(ctx, issue);
              modal.close();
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
        h('span', { className: 'rd-checker-jump', text: label('定位 →', 'Locate →') }),
      );
      list.appendChild(row);
    }
    body.appendChild(list);
  };

  const modal = openModal({
    title: label('报表体检器 (Report Checker)', 'Report Checker'),
    width: 620,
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

  renderIssues();
}

function navigateToIssue(ctx: DesignerContext, issue: ReportCheckIssue): void {
  const st = ctx.store.getState();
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
