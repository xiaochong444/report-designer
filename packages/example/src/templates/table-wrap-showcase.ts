import type { BorderConfig, Padding, TableCell, TableComponent, TableRow } from '@report-designer/core';
import { band, commonTextStyleIds, moneyExpression, template, text } from './common';

export const tableWrapShowcaseData = {
  orderNo: 'TW-202606-0142',
  items: [
    {
      styleNo: 'KZ-86101',
      productName: '婴幼儿A类纯棉纱布分腿睡袋',
      spec: '双层加厚防泼水面料，侧边隐形拉链，可拆卸加长袖套，适合春秋季通勤与户外露营使用',
      qty: 12,
      amount: 1188,
      note: '客户要求分三个尺码段分别装箱并贴红色警示标签，仓库出货前需二次复核吊牌与洗标',
    },
    {
      styleNo: 'KZ-86102',
      productName: '女士高腰阔腿牛仔裤',
      spec: '弹力水洗牛仔，后腰松紧调节，裤长可改短，常规尺码',
      qty: 26,
      amount: 2574,
      note: '混码装箱',
    },
    {
      styleNo: 'KZ-86103',
      productName: '儿童抓绒卫衣',
      spec: '摇粒绒内里保暖',
      qty: 40,
      amount: 2360,
      note: '首单试销，按色卡对号入箱',
    },
    {
      styleNo: 'KZ-86104',
      productName: '男士轻薄羽绒马甲',
      spec: '90%白鸭绒填充，可收纳进随附收纳袋，适合秋冬内搭外层叠穿',
      qty: 18,
      amount: 3366,
      note: '出口订单需附带英文成分吊牌与洗涤说明，装箱前逐件扫描条码核对',
    },
    { styleNo: 'KZ-86105', productName: '女士羊毛混纺大衣', spec: '双面呢工艺，落肩廓形，含腰带', qty: 8, amount: 4792, note: '挂装出货，须套防尘袋后入纸箱' },
    { styleNo: 'KZ-86106', productName: '男士商务免烫衬衫', spec: '长袖修身，易打理', qty: 36, amount: 3222, note: '按色系分层装箱' },
    { styleNo: 'KZ-86107', productName: '儿童加绒运动长裤', spec: '弹力针织面料，膝部加固耐磨，松紧腰头可调节，适合校园日常穿着', qty: 50, amount: 2950, note: '混码混色，随箱附赠标签' },
    { styleNo: 'KZ-86108', productName: '女士针织半身裙', spec: '包臀修身，后开叉', qty: 22, amount: 1738, note: '轻折装箱' },
    { styleNo: 'KZ-86109', productName: '男士休闲直筒长裤', spec: '斜纹棉质，多口袋设计', qty: 28, amount: 2492, note: '常规装箱' },
    { styleNo: 'KZ-86110', productName: '婴幼儿纯棉连体哈衣', spec: 'A类婴幼儿标准，斜襟按扣，手脚包边柔软不勒，四季可穿', qty: 60, amount: 3540, note: '客户要求单独装透明袋并贴尺码贴纸，出货前逐件检查按扣牢固度' },
    { styleNo: 'KZ-86111', productName: '女士真丝方巾', spec: '桑蚕丝印花，90×90cm', qty: 15, amount: 1785, note: '礼盒装' },
    { styleNo: 'KZ-86112', productName: '男士针织开衫', spec: '羊毛混纺，纽扣门襟', qty: 20, amount: 2580, note: '常规装箱' },
    { styleNo: 'KZ-86113', productName: '儿童防水冲锋衣', spec: '三层压胶面料，可拆卸帽檐，袖口魔术贴调节，防水指数5000mm，适合雨天徒步与露营', qty: 24, amount: 5592, note: '随箱附赠收纳袋，外箱标注防水朝上' },
    { styleNo: 'KZ-86114', productName: '女士高弹瑜伽裤', spec: '裸感面料，高腰收腹', qty: 45, amount: 2205, note: '混码装箱' },
    { styleNo: 'KZ-86115', productName: '男士运动短裤', spec: '速干轻薄', qty: 52, amount: 2288, note: '常规装箱' },
    { styleNo: 'KZ-86116', productName: '女士风衣外套', spec: '中长款系带，防风防泼水，内里可拆卸，春秋通勤百搭', qty: 16, amount: 4304, note: '挂装出货' },
    { styleNo: 'KZ-86117', productName: '儿童棉质睡袋', spec: '分腿设计，可拆袖', qty: 30, amount: 2970, note: '常规装箱' },
    { styleNo: 'KZ-86118', productName: '男士商务皮鞋', spec: '头层牛皮，防滑大底，内里透气，久站不累脚，适合正式场合与长时间通勤', qty: 12, amount: 4776, note: '鞋盒独立包装，外箱不得重压，装箱后需拍照留档' },
    { styleNo: 'KZ-86119', productName: '女士针织开衫', spec: '短款落肩', qty: 26, amount: 2054, note: '常规装箱' },
    { styleNo: 'KZ-86120', productName: '儿童牛仔背带裤', spec: '弹力牛仔，可调节背带', qty: 18, amount: 1602, note: '常规装箱' },
    { styleNo: 'KZ-86121', productName: '女士羊绒围巾', spec: '纯羊绒，双面同色，柔软亲肤，冬季保暖必备，附赠品牌礼盒与保养说明卡', qty: 14, amount: 3906, note: '礼盒装，须轻拿轻放避免压折' },
    { styleNo: 'KZ-86122', productName: '男士加厚卫裤', spec: '抓绒内里', qty: 40, amount: 2760, note: '常规装箱' },
    { styleNo: 'KZ-86123', productName: '女士西装外套', spec: '双排扣，收腰版型', qty: 15, amount: 3285, note: '挂装出货' },
    { styleNo: 'KZ-86124', productName: '儿童毛线帽围巾套装', spec: '针织柔软，不扎皮肤', qty: 55, amount: 1925, note: '混色装箱' },
    { styleNo: 'KZ-86125', productName: '男士冲锋裤', spec: '防水透气，膝部立体剪裁，侧边拉链口袋，可拆卸内胆，适合高海拔徒步与滑雪', qty: 10, amount: 4290, note: '随箱附赠修补贴与尺码说明，外箱标注防潮' },
    { styleNo: 'KZ-86126', productName: '女士雪纺衬衫', spec: '垂坠感好', qty: 34, amount: 2686, note: '常规装箱' },
    { styleNo: 'KZ-86127', productName: '男士商务西裤', spec: '羊毛混纺，免烫垂顺', qty: 24, amount: 3576, note: '挂装出货' },
    { styleNo: 'KZ-86128', productName: '儿童抓绒外套', spec: '双面摇粒绒，立领保暖，袖口收紧防风，轻便易收纳，适合秋冬季日常与户外活动', qty: 42, amount: 3780, note: '混色混码，装箱前核对吊牌条码' },
    { styleNo: 'KZ-86129', productName: '女士针织连衣裙', spec: '中长款修身', qty: 20, amount: 3580, note: '常规装箱' },
    { styleNo: 'KZ-86130', productName: '男士休闲夹克', spec: '立领拉链，防泼水面料', qty: 18, amount: 3222, note: '常规装箱' },
    { styleNo: 'KZ-86131', productName: '婴幼儿纱布浴巾', spec: 'A类六层纱布，吸水透气，越洗越软，可用于洗澡包裹与外出盖毯，尺寸105×105cm', qty: 66, amount: 2178, note: '独立袋装并附洗涤说明，出货前抽检缝边与线头' },
    { styleNo: 'KZ-86132', productName: '女士防晒外套', spec: '轻薄透气', qty: 48, amount: 3120, note: '常规装箱' },
    { styleNo: 'KZ-86133', productName: '男士针织背心', spec: 'V领羊毛混纺', qty: 22, amount: 1958, note: '常规装箱' },
    { styleNo: 'KZ-86134', productName: '儿童运动套装', spec: '上衣加长裤两件套，速干面料，膝部加固，适合校园与周末运动穿着', qty: 38, amount: 4180, note: '套装需整体装箱，不得拆分' },
    { styleNo: 'KZ-86135', productName: '女士真丝睡袍', spec: '桑蚕丝，系带', qty: 12, amount: 2856, note: '礼盒装' },
    { styleNo: 'KZ-86136', productName: '男士工装裤', spec: '耐磨斜纹，多口袋', qty: 30, amount: 2970, note: '常规装箱' },
    { styleNo: 'KZ-86137', productName: '女士羊毛打底衫', spec: '高领修身，羊毛混纺亲肤不扎，秋冬内搭叠穿，多色可选', qty: 44, amount: 3432, note: '按色分箱并在外箱标注色号' },
    { styleNo: 'KZ-86138', productName: '儿童雪地靴', spec: '防滑保暖', qty: 16, amount: 2384, note: '鞋盒独立包装' },
    { styleNo: 'KZ-86139', productName: '男士加绒衬衫', spec: '内里抓绒，格纹', qty: 26, amount: 2834, note: '常规装箱' },
    { styleNo: 'KZ-86140', productName: '女士针织套装', spec: '开衫加半裙两件套，羊毛混纺，垂顺有型，通勤与约会均可穿着，附赠同色系腰带', qty: 14, amount: 3906, note: '挂装出货，套防尘袋后入箱' },
  ],
};

const columnWidths = [26, 40, 60, 16, 24, 24];
const cellPadding: Padding = { top: 1, right: 1.5, bottom: 1, left: 1.5 };
const tableBorder: BorderConfig = {
  style: 'solid',
  width: 0.2,
  color: '#9ca3af',
  sides: { top: true, right: true, bottom: true, left: true },
};
const detailBorder: BorderConfig = {
  style: 'solid',
  width: 0.2,
  color: '#d1d5db',
  sides: { top: false, right: true, bottom: true, left: true },
};

function tableCell(value: string, columnIndex: number, overrides: Partial<TableCell> = {}): TableCell {
  return {
    id: `tws_cell_${columnIndex + 1}`,
    column: columnIndex,
    text: value,
    width: columnWidths[columnIndex],
    padding: cellPadding,
    ...overrides,
  };
}

function tableRow(id: string, height: number, cells: TableCell[], overrides: Partial<TableRow> = {}): TableRow {
  return { id, height, role: 'normal', verticalAlign: 'middle', ...overrides, cells };
}

function table(id: string, height: number, rows: TableRow[], border: BorderConfig, overrides: Partial<TableComponent> = {}): TableComponent {
  return {
    id,
    name: id,
    type: 'table',
    x: 0,
    y: 0,
    width: 190,
    height,
    rowCount: rows.length,
    columnCount: columnWidths.length,
    rows,
    border,
    padding: cellPadding,
    showBorder: true,
    canBreak: true,
    ...overrides,
  };
}

const headerTable = table('tws-header-table', 8, [
  tableRow('tws-header-row', 8, [
    tableCell('款号', 0),
    tableCell('品名', 1),
    tableCell('规格说明', 2),
    tableCell('数量', 3),
    tableCell('金额', 4),
    tableCell('备注', 5),
  ], {
    font: { size: 9, bold: true, color: '#111827' },
    backgroundColor: '#f3f4f6',
    textAlign: 'center',
  }),
], tableBorder);

const detailTable = table('tws-detail-table', 8, [
  tableRow('tws-detail-row', 8, [
    tableCell('{items.styleNo}', 0),
    tableCell('{items.productName}', 1),
    tableCell('{items.spec}', 2),
    tableCell('{items.qty}', 3, { textAlign: 'right' }),
    tableCell(moneyExpression('items', 'amount'), 4, { textAlign: 'right' }),
    tableCell('{items.note}', 5, { wrap: false }),
  ], {
    font: { size: 9, color: '#111827' },
  }),
], detailBorder, { wrap: true });

const footerTable = table('tws-footer-table', 8, [
  tableRow('tws-footer-row', 8, [
    tableCell('合计', 0, { colSpan: 3, textAlign: 'center' }),
    tableCell('COUNT({items.styleNo})', 3, { textAlign: 'right' }),
    tableCell('FORMAT("N2", SUM({items.amount}))', 4, { textAlign: 'right' }),
    tableCell('', 5),
  ], {
    font: { size: 9, bold: true, color: '#111827' },
    backgroundColor: '#eef2ff',
  }),
], tableBorder);

export const tableWrapShowcaseTemplate = template('table-wrap-showcase', '订单明细（单元格换行演示）', [
  band('tws-title', 'reportTitle', 34, [
    text('tws-title-text', '订单明细', 0, 0, 150, 10, { style: commonTextStyleIds.title, textAlign: 'center' }),
    text('tws-order-label', '订单编号', 0, 13, 20, 6, { style: commonTextStyleIds.header }),
    text('tws-order-no', '{orderNo}', 22, 13, 50, 6, { style: commonTextStyleIds.dataBottomBorder }),
    text('tws-mode-label', '换行设置', 78, 13, 20, 6, { style: commonTextStyleIds.header }),
    text('tws-mode', '整表自动换行，备注列单独关闭', 100, 13, 80, 6, { style: commonTextStyleIds.dataBottomBorder }),
    text('tws-note', '品名与规格说明按列宽换行，行高随内容自动增高；备注列关闭换行，超长内容显示省略号。40 条明细自动分页，表头每页重复，合计仅打印在末页。', 0, 22, 190, 8, {
      style: commonTextStyleIds.pageHeader,
      canGrow: true,
    }),
  ]),
  band('tws-header', 'header', 8, [headerTable]),
  band('tws-data', 'data', 8, [detailTable], {
    dataBand: { dataSourceId: 'items' },
  }),
  band('tws-footer', 'footer', 12, [
    text('tws-count', '共 COUNT({items.styleNo}) 条明细', 0, 0, 100, 6, { style: commonTextStyleIds.footer }),
  ]),
  band('tws-summary', 'footer', 8, [footerTable]),
  band('tws-page-footer', 'pageFooter', 8, [
    text('tws-page-number', '{PageNumber}/{TotalPages}', 70, 1, 50, 6, {
      style: commonTextStyleIds.footerCenter,
    }),
  ]),
]);