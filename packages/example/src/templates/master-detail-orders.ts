import type { ReportTemplate } from '@report-designer/core';

export const masterDetailOrdersData = {
  company: '星辰供应链有限公司',
  orders: [
    { orderId: 'SO-20260101', customer: '华东零售集团', orderDate: '2026-03-10', owner: '张琳' },
    { orderId: 'SO-20260102', customer: '华南优选商贸', orderDate: '2026-03-12', owner: '王明' },
  ],
  orderItems: [
    { orderId: 'SO-20260101', category: '智能终端', sku: 'PD-1001', product: '工业手持终端 Pro', qty: 12, unitPrice: 1280 },
    { orderId: 'SO-20260101', category: '智能终端', sku: 'PD-1002', product: '蓝牙条码扫描枪', qty: 20, unitPrice: 360 },
    { orderId: 'SO-20260101', category: '打印耗材', sku: 'LB-2001', product: '热敏不干胶标签纸 (箱)', qty: 15, unitPrice: 180 },
    { orderId: 'SO-20260102', category: '打印设备', sku: 'PR-3001', product: '高速条码热敏打印机', qty: 8, unitPrice: 1650 },
    { orderId: 'SO-20260102', category: '打印设备', sku: 'PR-3002', product: '便携小票打印机 Mini', qty: 10, unitPrice: 520 },
    { orderId: 'SO-20260102', category: '打印耗材', sku: 'LB-2002', product: '碳带耗材套装', qty: 25, unitPrice: 95 },
  ],
};

export const masterDetailOrdersTemplate: ReportTemplate = {
  id: 'master_detail_orders',
  name: '主从订单明细（含重复值合并与计算列）',
  version: '1.0',
  relations: [
    {
      id: 'rel_order_items',
      name: 'OrderToItems',
      parentDataSourceId: 'orders',
      parentField: 'orderId',
      childDataSourceId: 'orderItems',
      childField: 'orderId',
    },
  ],
  dataSources: [
    {
      id: 'orders',
      name: '主订单列表',
      type: 'json',
      fields: [
        { name: 'orderId', type: 'string', label: '订单号' },
        { name: 'customer', type: 'string', label: '客户名称' },
        { name: 'orderDate', type: 'string', label: '下单日期' },
        { name: 'owner', type: 'string', label: '销售代表' },
      ],
    },
    {
      id: 'orderItems',
      name: '订单商品明细',
      type: 'json',
      fields: [
        { name: 'orderId', type: 'string', label: '订单号' },
        { name: 'category', type: 'string', label: '品类' },
        { name: 'sku', type: 'string', label: '商品编码' },
        { name: 'product', type: 'string', label: '商品名称' },
        { name: 'qty', type: 'number', label: '数量' },
        { name: 'unitPrice', type: 'number', label: '单价' },
      ],
      calculatedColumns: [
        { id: 'calc_subtotal', name: 'lineSubtotal', type: 'number', expression: '{qty} * {unitPrice}' },
      ],
    },
  ],
  styles: [],
  conditionalFormats: [],
  pages: [
    {
      id: 'page_md_1',
      name: '主从订单明细',
      width: 210,
      height: 297,
      orientation: 'portrait',
      margins: { top: 14, right: 14, bottom: 14, left: 14 },
      bands: [
        {
          id: 'md_title',
          name: 'ReportTitle1',
          type: 'reportTitle',
          height: 18,
          components: [
            {
              id: 'md_t1', type: 'text', x: 0, y: 0, width: 182, height: 10,
              text: '{company} — 主从关联销售订单明细表',
              textAlign: 'center', verticalAlign: 'middle',
              font: { family: 'Microsoft YaHei', size: 14, bold: true, color: '#0f172a' },
            },
            {
              id: 'md_t2', type: 'text', x: 0, y: 10, width: 182, height: 6,
              text: '演示特性：Master-Detail 主从数据带关联 + 品类列重复值自动合并 (processingDuplicates: merge) + 计算列小计',
              textAlign: 'center',
              font: { family: 'Microsoft YaHei', size: 8.5, color: '#64748b' },
            },
          ],
        },
        {
          id: 'md_master_band',
          name: 'MasterOrdersBand',
          type: 'data',
          height: 18,
          dataSource: 'orders',
          dataBand: { dataSourceId: 'orders' },
          components: [
            {
              id: 'md_m_bar', type: 'text', x: 0, y: 2, width: 182, height: 8,
              text: '订单号：{orderId}    |    客户：{customer}    |    日期：{orderDate}    |    负责人：{owner}',
              verticalAlign: 'middle',
              backgroundColor: '#e0f2fe',
              padding: { top: 0, right: 3, bottom: 0, left: 3 },
              font: { family: 'Microsoft YaHei', size: 9.5, bold: true, color: '#0369a1' },
              border: { style: 'solid', width: 0.2, color: '#7dd3fc', sides: { top: true, right: true, bottom: true, left: true } },
              interaction: { bookmarkExpression: '{orderId} {customer}' },
            },
            {
              id: 'md_ch_1', type: 'text', x: 0, y: 11, width: 28, height: 7, text: '品类 (合并)', textAlign: 'center', verticalAlign: 'middle',
              backgroundColor: '#f1f5f9', font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: true, right: true, bottom: true, left: true } },
            },
            {
              id: 'md_ch_2', type: 'text', x: 28, y: 11, width: 28, height: 7, text: 'SKU', textAlign: 'center', verticalAlign: 'middle',
              backgroundColor: '#f1f5f9', font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: true, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_ch_3', type: 'text', x: 56, y: 11, width: 62, height: 7, text: '商品名称', textAlign: 'left', verticalAlign: 'middle',
              backgroundColor: '#f1f5f9', padding: { top: 0, right: 2, bottom: 0, left: 2 },
              font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: true, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_ch_4', type: 'text', x: 118, y: 11, width: 18, height: 7, text: '数量', textAlign: 'right', verticalAlign: 'middle',
              backgroundColor: '#f1f5f9', padding: { top: 0, right: 2, bottom: 0, left: 0 },
              font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: true, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_ch_5', type: 'text', x: 136, y: 11, width: 22, height: 7, text: '单价', textAlign: 'right', verticalAlign: 'middle',
              backgroundColor: '#f1f5f9', padding: { top: 0, right: 2, bottom: 0, left: 0 },
              font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: true, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_ch_6', type: 'text', x: 158, y: 11, width: 24, height: 7, text: '小计', textAlign: 'right', verticalAlign: 'middle',
              backgroundColor: '#f1f5f9', padding: { top: 0, right: 2, bottom: 0, left: 0 },
              font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: true, right: true, bottom: true, left: false } },
            },
          ],
        },
        {
          id: 'md_detail_band',
          name: 'DetailItemsBand',
          type: 'data',
          height: 8,
          dataSource: 'orderItems',
          dataBand: {
            dataSourceId: 'orderItems',
            masterBandId: 'md_master_band',
            relationId: 'rel_order_items',
          },
          components: [
            {
              id: 'md_d_1', type: 'text', x: 0, y: 0, width: 28, height: 8, text: '{category}',
              textAlign: 'center', verticalAlign: 'middle',
              processingDuplicates: 'merge',
              backgroundColor: '#f8fafc',
              font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#1e293b' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: false, right: true, bottom: true, left: true } },
            },
            {
              id: 'md_d_2', type: 'text', x: 28, y: 0, width: 28, height: 8, text: '{sku}', textAlign: 'center', verticalAlign: 'middle',
              font: { family: 'Microsoft YaHei', size: 8.5, color: '#475569' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: false, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_d_3', type: 'text', x: 56, y: 0, width: 62, height: 8, text: '{product}', textAlign: 'left', verticalAlign: 'middle',
              padding: { top: 0, right: 2, bottom: 0, left: 2 },
              font: { family: 'Microsoft YaHei', size: 8.5, color: '#0f172a' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: false, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_d_4', type: 'text', x: 118, y: 0, width: 18, height: 8, text: '{qty}', textAlign: 'right', verticalAlign: 'middle',
              padding: { top: 0, right: 2, bottom: 0, left: 0 },
              font: { family: 'Microsoft YaHei', size: 8.5, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: false, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_d_5', type: 'text', x: 136, y: 0, width: 22, height: 8, text: '¥FORMATNUMBER({unitPrice}, 0)', textAlign: 'right', verticalAlign: 'middle',
              padding: { top: 0, right: 2, bottom: 0, left: 0 },
              font: { family: 'Microsoft YaHei', size: 8.5, color: '#334155' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: false, right: true, bottom: true, left: false } },
            },
            {
              id: 'md_d_6', type: 'text', x: 158, y: 0, width: 24, height: 8, text: '¥FORMATNUMBER({lineSubtotal}, 0)', textAlign: 'right', verticalAlign: 'middle',
              padding: { top: 0, right: 2, bottom: 0, left: 0 },
              font: { family: 'Microsoft YaHei', size: 8.5, bold: true, color: '#0f172a' },
              border: { style: 'solid', width: 0.2, color: '#cbd5e1', sides: { top: false, right: true, bottom: true, left: false } },
            },
          ],
        },
        {
          id: 'md_pf',
          name: 'PageFooter1',
          type: 'pageFooter',
          height: 9,
          components: [
            {
              id: 'md_pf_pn', type: 'pagenumber', x: 140, y: 2, width: 42, height: 6,
              format: 'Page 1 of N', textAlign: 'right',
              font: { family: 'Microsoft YaHei', size: 8, color: '#64748b' },
            },
          ],
        },
      ],
    },
  ],
};
