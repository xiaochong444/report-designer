import type {
  BorderConfig,
  FontConfig,
  Padding,
  TableCell,
  TableComponent,
  TableRow,
  TextComponent,
  TextFormatConfig,
} from '@report-designer/core';
import { band, template } from './common';

/**
 * 取自真实生产模板「项目记录默认模板」与一条真实项目记录。
 * 简介区块按一行高绘制并开启 canGrow，真实简介有 6 行，
 * 于是文本框长高、报表标题带跟着 autoGrow，下方分区整体下移。
 */

const INK = '#111827';

function yahei(size: number, bold = false): FontConfig {
  return { family: 'Microsoft YaHei', size, bold, italic: false, underline: false, strikethrough: false, color: INK };
}

const noBorder: BorderConfig = {
  style: 'none',
  width: 0,
  color: '#d1d5db',
  sides: { top: false, right: false, bottom: false, left: false },
};

const underlineBorder: BorderConfig = {
  style: 'solid',
  width: 0.2,
  color: '#9ca3af',
  sides: { top: false, right: false, bottom: true, left: false },
};

const headerBorder: BorderConfig = {
  style: 'solid',
  width: 0.2,
  color: '#9ca3af',
  sides: { top: true, right: true, bottom: true, left: true },
};

const bodyBorder: BorderConfig = {
  style: 'solid',
  width: 0.2,
  color: '#9ca3af',
  sides: { top: false, right: true, bottom: true, left: true },
};

const cellPadding: Padding = { top: 1, right: 1, bottom: 1, left: 1 };

const percentFormat: TextFormatConfig = {
  type: 'percent',
  decimalDigits: 2,
  percentMultiplier: 100,
  percentSymbol: '%',
  percentSymbolPosition: 'suffix',
};

const scoreExpression = (field: string): string => (
  `IF({${field}} == 5, "非常满意", IF({${field}} == 4, "满意", IF({${field}} == 3, "一般", IF({${field}} == 2, "不满意", IF({${field}} == 1, "非常不满意", "")))))`
);

const dateExpression = (field: string): string => (
  `IF(ISEMPTY({${field}}), "", DATEFORMAT({${field}}, "yyyy-MM-dd"))`
);

export const projectRecordData = {
  Name: '关于会员储值有效性判断解决方案',
  Code: '2026-0046',
  ProjectStatus: '已完成',
  Text1: 'A',
  Remark: '为大力发展公司储值会员过程中发现，终端存在变相利用储值套取消费券的行为，如：活动后 500 元，会员储值 500 赠送 30 优惠券，买单时储值扣减 470、券抵用 30，从而实现折上折无形当中降低公司的销售毛利率。导购推广储值公司薪酬政策上有 2%的提成，如上例该笔为无效储值(1-470/500=6%,低于 20%)，为解决以上管理问题，由于数据量庞大需数智中心协助按 HR 规则自动进行系统',
  Text3: '该项目由数智中心独立开发完成，可节约3人/天*2000=6000',
  Text4: '无',
  Text7: '',
  Score: 4,
  Number2: 6000,
  Number3: 0,
  Number4: 0,
  EstablishDate: '2026-08-20T00:00:00+08:00',
  StartDate: '2026-08-20T00:00:00+08:00',
  RequiredDate: '2026-09-01T00:00:00+08:00',
  ActualDate: '2026-09-01T00:00:00+08:00',
  Department: { Name: '开发部' },
  Manager: { Name: '周龙' },
  Creator: { Name: 'admin' },
  Submitter: { Name: '周龙' },
  Approver: { Name: '张文峰' },
  CreationTime: '2026-09-14T09:37:17.0805863+08:00',
  SubmissionTime: '2026-09-28T12:43:37.9775989+08:00',
  ApprovalTime: '2026-09-28T20:42:32.2744738+08:00',
  Items: [
    {
      Description: '储值表字段新增及程序修改',
      AssigneeNames: '周龙，缪泽润',
      StartDate: '2026-08-20T00:00:00+08:00',
      RequiredDate: '2026-08-24T00:00:00+08:00',
      ActualDate: '2026-09-01T00:00:00+08:00',
      Score: 4,
      Remark: '',
    },
    {
      Description: '各渠道品牌留存比例标准',
      AssigneeNames: '钟雁婷',
      StartDate: '2026-08-20T00:00:00+08:00',
      RequiredDate: '2026-09-01T00:00:00+08:00',
      ActualDate: '2026-09-01T00:00:00+08:00',
      Score: 4,
      Remark: '',
    },
    {
      Description: '优化薪资核算系统',
      AssigneeNames: '蒋华青',
      StartDate: '2026-08-20T00:00:00+08:00',
      RequiredDate: '2026-09-01T00:00:00+08:00',
      ActualDate: '2026-09-01T00:00:00+08:00',
      Score: 4,
      Remark: '',
    },
  ],
  ValueContributions: [
    { Employee: { Name: '周龙' }, Role: '项目经理', Ratio: 0.1, ActualRatio: 0.1, RevenueIncreaseAmount: 0, EfficiencyHours: 0, CostReductionAmount: 600 },
    { Employee: { Name: '周龙' }, Role: '项目成员', Ratio: 0.125, ActualRatio: 0.125, RevenueIncreaseAmount: 0, EfficiencyHours: 0, CostReductionAmount: 750 },
    { Employee: { Name: '缪泽润' }, Role: '项目成员', Ratio: 0.125, ActualRatio: 0.125, RevenueIncreaseAmount: 0, EfficiencyHours: 0, CostReductionAmount: 750 },
    { Employee: { Name: '钟雁婷' }, Role: '项目成员', Ratio: 0.325, ActualRatio: 0.325, RevenueIncreaseAmount: 0, EfficiencyHours: 0, CostReductionAmount: 1950 },
    { Employee: { Name: '蒋华青' }, Role: '项目成员', Ratio: 0.325, ActualRatio: 0.325, RevenueIncreaseAmount: 0, EfficiencyHours: 0, CostReductionAmount: 1950 },
  ],
};

type Box = { x: number; y: number; width: number; height: number };

function fieldText(id: string, content: string, box: Box, options: Partial<TextComponent> = {}): TextComponent {
  return {
    id,
    name: id,
    type: 'text',
    ...box,
    text: content,
    font: yahei(9),
    textAlign: 'left',
    verticalAlign: 'middle',
    border: noBorder,
    canGrow: false,
    canShrink: false,
    ...options,
  };
}

/** 标题带三列表单：左标签右取值，取值统一开 canGrow，长内容会把整行下方顶下去 */
const FORM_COLUMNS = [
  { labelX: 0, valueX: 17, valueWidth: 45 },
  { labelX: 70, valueX: 87, valueWidth: 40 },
  { labelX: 136, valueX: 153, valueWidth: 37 },
];

const FORM_FIRST_ROW_Y = 13.5;
const FORM_ROW_GAP = 10;

function formField(
  id: string,
  row: number,
  column: number,
  label: string,
  value: string,
  options: Partial<TextComponent> = {},
): TextComponent[] {
  const y = FORM_FIRST_ROW_Y + row * FORM_ROW_GAP;
  const { labelX, valueX, valueWidth } = FORM_COLUMNS[column];
  return [
    fieldText(`${id}-label`, label, { x: labelX, y, width: 16, height: 5 }, { font: yahei(9, true) }),
    fieldText(id, value, { x: valueX, y, width: valueWidth, height: 5 }, {
      border: underlineBorder,
      canGrow: true,
      ...options,
    }),
  ];
}

const REMARK_Y = 51;
const REMARK_MODEL_HEIGHT = 8;
const REPORT_TITLE_HEIGHT = REMARK_Y + REMARK_MODEL_HEIGHT;

function tableCell(text: string, width: number, overrides: Partial<TableCell> = {}): TableCell {
  return { text, width, padding: cellPadding, ...overrides };
}

function detailTable(
  id: string,
  y: number,
  cells: TableCell[],
  border: BorderConfig,
  rowOverrides: Partial<TableRow> = {},
): TableComponent {
  const row: TableRow = {
    id: `${id}-row`,
    height: 8,
    role: 'normal',
    verticalAlign: 'middle',
    font: yahei(8),
    ...rowOverrides,
    cells,
  };
  return {
    id,
    name: id,
    type: 'table',
    x: 0,
    y,
    width: 190,
    height: 8,
    rowCount: 1,
    columnCount: cells.length,
    rows: [row],
    border,
    padding: cellPadding,
    showBorder: true,
    canBreak: true,
    wrap: true,
  };
}

const DETAIL_WIDTHS = [10, 40, 28, 21, 20, 20, 19, 32];

const itemHeaderTable = detailTable('prj-item-header-table', 8, [
  tableCell('序号', DETAIL_WIDTHS[0], { textAlign: 'center' }),
  tableCell('分工内容', DETAIL_WIDTHS[1], { textAlign: 'center' }),
  tableCell('负责人', DETAIL_WIDTHS[2], { textAlign: 'center' }),
  tableCell('开始日期', DETAIL_WIDTHS[3], { textAlign: 'center' }),
  tableCell('要求完成日期', DETAIL_WIDTHS[4], { textAlign: 'center' }),
  tableCell('实际完成日期', DETAIL_WIDTHS[5], { textAlign: 'center' }),
  tableCell('评分', DETAIL_WIDTHS[6], { textAlign: 'center' }),
  tableCell('备注', DETAIL_WIDTHS[7], { textAlign: 'center' }),
], headerBorder, { font: yahei(8, true), backgroundColor: '#f3f4f6' });

const itemTable = detailTable('prj-item-table', 0, [
  tableCell('ROWINDEX()', DETAIL_WIDTHS[0], { textAlign: 'center' }),
  tableCell('{Items.Description}', DETAIL_WIDTHS[1], { wrap: true }),
  tableCell('{Items.AssigneeNames}', DETAIL_WIDTHS[2], { wrap: true }),
  tableCell(dateExpression('Items.StartDate'), DETAIL_WIDTHS[3], { textAlign: 'center' }),
  tableCell(dateExpression('Items.RequiredDate'), DETAIL_WIDTHS[4], { textAlign: 'center' }),
  tableCell(dateExpression('Items.ActualDate'), DETAIL_WIDTHS[5], { textAlign: 'center' }),
  tableCell(scoreExpression('Items.Score'), DETAIL_WIDTHS[6], { textAlign: 'center' }),
  tableCell('{Items.Remark}', DETAIL_WIDTHS[7], { wrap: true }),
], bodyBorder);

const contributionHeaderTable = detailTable('prj-contribution-header-table', 8, [
  tableCell('序号', DETAIL_WIDTHS[0], { textAlign: 'center' }),
  tableCell('员工', DETAIL_WIDTHS[1], { textAlign: 'center' }),
  tableCell('角色', DETAIL_WIDTHS[2], { textAlign: 'center' }),
  tableCell('计划比例', DETAIL_WIDTHS[3], { textAlign: 'center' }),
  tableCell('实际比例', DETAIL_WIDTHS[4], { textAlign: 'center' }),
  tableCell('增收金额(元)', DETAIL_WIDTHS[5], { textAlign: 'center' }),
  tableCell('提效工时(h)', DETAIL_WIDTHS[6], { textAlign: 'center' }),
  tableCell('降本金额(元)', DETAIL_WIDTHS[7], { textAlign: 'center' }),
], headerBorder, { font: yahei(8, true), backgroundColor: '#f3f4f6' });

const contributionTable = detailTable('prj-contribution-table', 0, [
  tableCell('ROWINDEX()', DETAIL_WIDTHS[0], { textAlign: 'center' }),
  tableCell('{ValueContributions.Employee.Name}', DETAIL_WIDTHS[1], { wrap: true }),
  tableCell('{ValueContributions.Role}', DETAIL_WIDTHS[2], { wrap: true }),
  tableCell('{ValueContributions.Ratio}', DETAIL_WIDTHS[3], { textAlign: 'right', format: percentFormat }),
  tableCell('{ValueContributions.ActualRatio}', DETAIL_WIDTHS[4], { textAlign: 'right', format: percentFormat }),
  tableCell('{ValueContributions.RevenueIncreaseAmount}', DETAIL_WIDTHS[5], { textAlign: 'right' }),
  tableCell('{ValueContributions.EfficiencyHours}', DETAIL_WIDTHS[6], { textAlign: 'right' }),
  tableCell('{ValueContributions.CostReductionAmount}', DETAIL_WIDTHS[7], { textAlign: 'right' }),
], bodyBorder);

function sectionLabel(id: string, content: string): TextComponent {
  return fieldText(id, content, { x: 0, y: 2, width: 60, height: 6 }, { font: yahei(12, true) });
}

export const projectRecordTemplate = template('project-record', '项目记录单', [
  band('prj-report-title', 'reportTitle', REPORT_TITLE_HEIGHT, [
    fieldText('prj-title', '{Name}', { x: 0, y: 0, width: 190, height: 10 }, {
      font: yahei(17, true),
      textAlign: 'center',
    }),
    ...formField('prj-code', 0, 0, '项目编号', '{Code}'),
    ...formField('prj-dept', 0, 1, '部门', '{Department.Name}'),
    ...formField('prj-status', 0, 2, '项目状态', '{ProjectStatus}'),
    ...formField('prj-level', 1, 0, '项目等级', '{Text1}'),
    ...formField('prj-manager', 1, 1, '项目经理', '{Manager.Name}'),
    ...formField('prj-score', 1, 2, '评分', scoreExpression('Score')),
    ...formField('prj-establish', 2, 0, '立项日期', dateExpression('EstablishDate')),
    ...formField('prj-start', 2, 1, '开始日期', dateExpression('StartDate')),
    ...formField('prj-required', 2, 2, '要求完成', dateExpression('RequiredDate')),
    ...formField('prj-cost', 3, 0, '降本金额', 'CONCAT(FORMAT("N2", {Number2}), " 元")'),
    ...formField('prj-efficiency', 3, 1, '提效工时', 'CONCAT(FORMAT("N2", {Number3}), " H")'),
    ...formField('prj-increase', 3, 2, '增收金额', 'CONCAT(FORMAT("N2", {Number4}), " 元")'),
    fieldText('prj-remark', '项目简介：{Remark}\n降本描述：{Text3}\n提效描述：{Text4}\n增收描述：{Text7}', {
      x: 0,
      y: REMARK_Y,
      width: 190,
      height: REMARK_MODEL_HEIGHT,
    }, { verticalAlign: 'top', canGrow: true }),
  ]),
  band('prj-item-header', 'header', 16, [sectionLabel('prj-item-label', '分工明细：'), itemHeaderTable]),
  band('prj-item-data', 'data', 8, [itemTable], { dataBand: { dataSourceId: 'Items' } }),
  band('prj-contribution-header', 'header', 16, [
    sectionLabel('prj-contribution-label', '价值贡献：'),
    contributionHeaderTable,
  ]),
  band('prj-contribution-data', 'data', 8, [contributionTable], { dataBand: { dataSourceId: 'ValueContributions' } }),
  band('prj-report-summary', 'reportSummary', 29, [
    fieldText('prj-summary-creator', 'CONCAT("创建人：", {Creator.Name})', { x: 0, y: 3, width: 60, height: 5 }),
    fieldText('prj-summary-submitter', 'CONCAT("提交人：", {Submitter.Name})', { x: 65, y: 3, width: 60, height: 5 }),
    fieldText('prj-summary-approver', 'CONCAT("审核人：", {Approver.Name})', { x: 130, y: 3, width: 60, height: 5 }),
    fieldText('prj-summary-creation-time', 'CONCAT("创建时间：", IF(ISEMPTY({CreationTime}), "", DATEFORMAT({CreationTime}, "yyyy-MM-dd HH:mm:ss")))', { x: 0, y: 13, width: 60, height: 5 }),
    fieldText('prj-summary-submission-time', 'CONCAT("提交时间：", IF(ISEMPTY({SubmissionTime}), "", DATEFORMAT({SubmissionTime}, "yyyy-MM-dd HH:mm:ss")))', { x: 65, y: 13, width: 60, height: 5 }),
    fieldText('prj-summary-approval-time', 'CONCAT("审核时间：", IF(ISEMPTY({ApprovalTime}), "", DATEFORMAT({ApprovalTime}, "yyyy-MM-dd HH:mm:ss")))', { x: 130, y: 13, width: 60, height: 5 }),
    fieldText('prj-summary-sign', '项目经理：_________________________', { x: 0, y: 23, width: 92, height: 5 }),
    fieldText('prj-summary-dept-sign', '部门负责人：_________________________', { x: 98, y: 23, width: 92, height: 5 }),
  ]),
  band('prj-page-footer', 'pageFooter', 8, [
    fieldText('prj-footer-left', '项目记录打印', { x: 0, y: 1, width: 50, height: 6 }, { font: yahei(8) }),
    fieldText('prj-page-number', '{PageNumber}/{TotalPages}', { x: 70, y: 1, width: 50, height: 6 }, {
      font: yahei(8),
      textAlign: 'center',
    }),
    fieldText('prj-footer-right', 'CONCAT("打印时间：", DATEFORMAT(NOW(), "yyyy-MM-dd HH:mm"))', { x: 130, y: 1, width: 60, height: 6 }, {
      font: yahei(8),
      textAlign: 'right',
    }),
  ]),
]);
