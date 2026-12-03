# 数据绑定

数据绑定用于把报表模板连接到运行时 JSON。当前模型下，不需要手动维护多个模板数据源。把 JSON 传给 `Designer`、`Viewer` 或 `renderReport` 后，Report Designer 会自动推断单个 `root` 数据源，并把嵌套数组路径暴露给数据带、表格和图表使用。

## 自动数据源

```ts
// 纯 JS 示例（React 与 Vue 3 中将相同的 `template`、`data` 传给 `<ReportDesigner />` / `<ReportViewer />` 即可）
import { createDesigner } from '@report-designer/designer';
import { createViewer } from '@report-designer/viewer';

const data = {
  orderNo: 'SO-202606-001',
  customer: { name: '华东客户', phone: '13812345678' },
  items: [
    { product: { name: '云服务年包' }, qty: 2, amount: 1000 },
    { product: { name: '实施服务' }, qty: 1, amount: 500 },
  ],
};

createDesigner(designerEl, { template, data });
createViewer(viewerEl, { template, data });
```

运行时会自动推断：

- `root` 作为模板数据源。
- `orderNo`、`customer.name`、`customer.phone`、`items.product.name`、`items.qty`、`items.amount` 等字段。
- `items` 这样的数组行集，可用于数据带、表格和图表。

如果传入顶层数组，系统会包装为 `{ items: [...] }`，因此数组路径仍然是 `items`。

数据带绑定 `items`、`orders.items` 这样的推断数组路径时**不需要**再声明数据源：`validateTemplate` 会把"某个已声明数据源带有 `<路径>.` 前缀字段"视为该路径可用，因此设计器导出的 JSON 模板可以直接再导入。

## DataSource 结构

模板中保存的是自动推断出的单个 `root` 数据源：

```ts
interface DataGroupMeta {
  label?: string;
  description?: string;
}

interface DataSource {
  id: 'root';
  name: 'root';
  label?: string;       // 数据源中文名（例如 "采购入库单"）
  description?: string; // 数据源业务说明
  groupDescriptions?: Record<string, DataGroupMeta>; // 嵌套对象/明细数组中文名与说明（例如 "customer"、"items"）
  type: 'json';
  path?: 'root';
  fields?: DataField[];
  schema?: DataField[];
}
```

字段名是相对于运行时 JSON 的点路径：

```ts
interface DataField {
  id?: string;
  name: string; // 例如 "customer.name" 或 "items.amount"
  path?: string;
  type: 'null' | 'boolean' | 'number' | 'date' | 'string';
  label?: string;       // 中文显示名（在字典树、自动补全、表达式编辑器、向导中优先显示）
  description?: string; // 字段详细说明（在悬停提示和表达式编辑器底部说明区展示）
  nullable?: boolean;
}
```

## 数据源与字段中文说明

为了让业务人员在设计器的左侧字典、画布数据带标题（如 `数据源: 订单明细 (items)`）、`{` / `/` 自动补全、`{x}` 字段选择器、`fx` 表达式编辑器和报表向导中直接看到中文字段名与业务说明，只需向 `createDesigner` / `<ReportDesigner />` 传入 `dataDescriptions`（或直接写在 `template.dataSources` 中）：

```ts
import type { DataFieldDescriptions } from '@report-designer/core';

const dataDescriptions: DataFieldDescriptions = {
  root: { label: '销售订单', description: '销售订单主表与明细行数据' },
  orderNo: '订单号',
  customer: { label: '客户信息', description: '下单客户基础资料' },
  'customer.name': '客户名称',
  items: { label: '订单明细', description: '可循环渲染的商品明细列表' },
  'items.product.name': '商品名称',
  'items.amount': { label: '行金额', description: '含税小计金额（元）' },
};

// 纯 JS（React 使用 dataDescriptions={...}，Vue 3 使用 :data-descriptions="..."）
createDesigner(designerEl, { template, data, dataDescriptions });
// 运行时动态更新：
designer.setDataDescriptions(dataDescriptions);
```

也可以通过 `@report-designer/core` 导出的 `applyDataFieldDescriptions(dataSources, descriptions, { overwrite })` 与 `extractDataFieldDescriptions(dataSources)` 在代码中批量读写说明，或在设计器内直接可视化维护：

- **字典工具栏 →「字段说明」**：集中管理数据源、分组和全部字段的中文名与说明，支持搜索、筛选「仅看未命名」及 **JSON 批量导入/导出**。
- **单节点快捷编辑**：在字典树任意数据源、嵌套分组/列表或字段上悬停点击 `✎` 或右键选择「编辑中文名与说明...」。
- **JSON 数据源弹窗 →「2. 字段中文名与说明」**：粘贴 JSON 的同时即可直接编辑字段中文名与说明，保存后自动随模板持久化。

## 字段表达式

字段引用使用花括号：

```ts
textComponent.text = '{orderNo}';
textComponent.text = '{customer.name}';
textComponent.text = 'FORMAT("N2", {items.amount})';
textComponent.text = 'SUM({items.amount})';
```

在绑定到 `items` 的数据带内，`{product.name}` 和 `{items.product.name}` 都可以从当前明细行解析。通过可视化设计器编写模板时，建议使用表达式编辑器插入的完整路径。

## 数据带

数据带遍历一个行集。使用 `root` 可以遍历根对象单行，使用 `items` 这样的嵌套数组路径可以遍历明细行：

```ts
band.type = 'data';
band.dataBand = {
  dataSourceId: 'items',
  filterExpression: '{items.amount} > 0',
  sort: [{ field: 'amount', direction: 'asc' }],
};
```

| 属性 | 说明 |
| --- | --- |
| `dataSourceId` | `root` 或 JSON 数组路径，例如 `items`、`orders`、`orders.items`。 |
| `filterExpression` | 可选的行过滤表达式。 |
| `sort` | 可选的排序配置。字段名相对于当前行集。 |
| `oddRowBackgroundColor` / `evenRowBackgroundColor` | 奇偶行背景色。 |
| `columns` | 多列布局设置。 |
| `hierarchical.childrenField` | 树形行数据的子数组字段名。 |

## 表格

表格可以是固定结构，也可以绑定明细行。明细表格绑定到对应的数组路径：

```ts
tableComponent.binding = {
  mode: 'detail',
  dataSourceId: 'items',
};

tableComponent.columns = [
  { id: 'col1', header: '品名', field: 'product.name', width: 100, cellType: 'text' },
  { id: 'col2', header: '数量', field: 'qty', width: 40, cellType: 'text' },
  { id: 'col3', header: '金额', field: 'amount', width: 60, cellType: 'text' },
];
```

## 图表

图表使用同样的行集概念：

```ts
chartComponent.binding = {
  dataSourceId: 'items',
  dimensions: [{ field: 'product.name' }],
  measures: [{ field: 'amount', aggregation: 'sum' }],
};
```

## JSON 数据字典对话框

设计器中的 JSON 数据字典对话框用于推断字段，不用于手工建模多个数据源：

1. 在标签页 **「1. JSON 数据与结构」** 粘贴、上传或加载有代表性的 JSON。
2. 对话框自动推断 `root` 字段树和嵌套数组行集。
3. 可切换到标签页 **「2. 字段中文名与说明」** 直接填写数据源、分组和各字段的中文名称与说明（已有中文标签、说明和计算列会自动保留）。
4. 确认后把推断字段与中文说明保存到模板，并刷新设计时行集。

不要手动创建父子数据源。嵌套数组通过 JSON 路径处理，例如 `items` 或 `orders.items`。

