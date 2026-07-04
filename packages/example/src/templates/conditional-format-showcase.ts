import type { ConditionalFormat, ReportStyle } from '@report-designer/core';
import { band, commonTextStyleIds, moneyExpression, template, text } from './common';

const showcaseStyles: ReportStyle[] = [
  {
    id: 'showcase-title',
    name: 'Showcase Title',
    category: 'text',
    font: { size: 16, bold: true, color: '#111827' },
    backgroundColor: 'transparent',
    textAlign: 'center',
    verticalAlign: 'middle',
  },
  {
    id: 'showcase-header',
    name: 'Showcase Header',
    category: 'text',
    font: { size: 9, bold: true, color: '#ffffff' },
    backgroundColor: '#3b82f6',
    textAlign: 'center',
    verticalAlign: 'middle',
  },
];

const statusConditionalFormat: ConditionalFormat = {
  id: 'cf-status',
  name: '状态文本替换',
  rules: [
    {
      id: 'rule-approved',
      expression: '{items.status} = "approved"',
      conditionType: 'expression',
      enabled: true,
      overrides: { textExpression: '"已审批"', fontColor: '#16a34a' },
    },
    {
      id: 'rule-pending',
      expression: '{items.status} = "pending"',
      conditionType: 'expression',
      enabled: true,
      overrides: { textExpression: '"待审批"', fontColor: '#ca8a04' },
    },
    {
      id: 'rule-rejected',
      expression: '{items.status} = "rejected"',
      conditionType: 'expression',
      enabled: true,
      overrides: { textExpression: '"已拒绝"', fontColor: '#dc2626' },
    },
  ],
  applyTo: ['status-text'],
};

export const conditionalFormatShowcaseData = {
  items: [
    { name: '云服务器 ECS', amount: 2400, status: 'approved' },
    { name: '对象存储 OSS', amount: 560, status: 'pending' },
    { name: '云数据库 RDS', amount: 1800, status: 'approved' },
    { name: 'CDN 加速', amount: 320, status: 'rejected' },
    { name: '负载均衡 SLB', amount: 890, status: 'pending' },
  ],
};

const colX = { index: 0, name: 14, amount: 74, running: 114, status: 150 };
const colW = { index: 14, name: 60, amount: 40, running: 36, status: 40 };
const rowH = 8;

export const conditionalFormatShowcaseTemplate = template(
  'conditional-format-showcase',
  '订单明细（条件格式演示）',
  [
    band('cf-header', 'reportTitle', 20, [
      text('cf-title', '订单明细', 0, 2, 190, 10, { style: 'showcase-title', textAlign: 'center' }),
      text('cf-subtitle', '条件格式演示：文本替换 / 累计求和 / 条件样式', 0, 13, 190, 6, {
        style: commonTextStyleIds.footerCenter,
        font: { size: 8, color: '#6b7280' },
      }),
    ]),

    band('cf-column-header', 'header', rowH, [
      text('col-index', '序号', colX.index, 0, colW.index, rowH, { style: 'showcase-header' }),
      text('col-name', '产品名称', colX.name, 0, colW.name, rowH, { style: 'showcase-header' }),
      text('col-amount', '金额', colX.amount, 0, colW.amount, rowH, { style: 'showcase-header' }),
      text('col-running', '累计金额', colX.running, 0, colW.running, rowH, { style: 'showcase-header' }),
      text('col-status', '审批状态', colX.status, 0, colW.status, rowH, { style: 'showcase-header' }),
    ]),

    band('cf-data', 'data', rowH, [
      text('row-index', '{RowNumber}', colX.index, 0, colW.index, rowH, {
        style: commonTextStyleIds.data,
        textAlign: 'center',
      }),
      text('row-name', '{items.name}', colX.name, 0, colW.name, rowH, {
        style: commonTextStyleIds.data,
      }),
      text('row-amount', moneyExpression('items', 'amount'), colX.amount, 0, colW.amount, rowH, {
        style: commonTextStyleIds.dataRight,
      }),
      text('row-running', `FORMAT("N2", RUNNINGSUM({items.amount}))`, colX.running, 0, colW.running, rowH, {
        style: commonTextStyleIds.dataRight,
      }),
      text('status-text', '{items.status}', colX.status, 0, colW.status, rowH, {
        style: commonTextStyleIds.data,
        textAlign: 'center',
        conditionalFormat: 'cf-status',
      }),
    ], {
      dataBand: { dataSourceId: 'items' },
    }),

    band('cf-footer', 'footer', rowH + 4, [
      text('footer-label', '合计金额', colX.name, 1, colW.name, rowH, {
        style: commonTextStyleIds.footerRight,
        font: { bold: true },
      }),
      text('footer-total', `FORMAT("N2", SUM({items.amount}))`, colX.amount, 1, colW.amount, rowH, {
        style: commonTextStyleIds.footerRight,
        font: { bold: true },
      }),
      text('footer-count', `共 COUNT({items.name}) 条记录`, colX.status, 1, colW.status + 10, rowH, {
        style: commonTextStyleIds.footer,
      }),
    ]),

    band('cf-page-footer', 'pageFooter', 8, [
      text('page-number', '{PageNumber}/{TotalPages}', 70, 1, 50, 6, {
        style: commonTextStyleIds.footerCenter,
      }),
    ]),
  ],
  297,
  showcaseStyles,
);

conditionalFormatShowcaseTemplate.conditionalFormats = [statusConditionalFormat];
