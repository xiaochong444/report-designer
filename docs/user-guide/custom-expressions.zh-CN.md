# 自定义变量和函数

Report Designer 在设计器和 viewer 中使用同样两个表达式输入：

- `expressionVariables`：运行时变量，通过 `{VariableName}` 引用。
- `expressionFunctions`：运行时函数，通过 `FUNCTION(...)` 调用。

把同一份变量和函数传给 `Designer` 和 `Viewer`，这样控件属性里的表达式编辑器、设计器预览、viewer 预览、打印和 PDF 导出都会按同一套逻辑求值。

## 自定义变量

自定义变量由宿主系统注入，适合放租户名称、当前用户、门店编号、功能开关、业务日期等上下文。

```tsx
// React 示例（`@report-designer/react`）；Vue 3（`@report-designer/vue`）与纯 JS（`createDesigner` / `createViewer`）传入相同配置项
import { ReportDesigner, ReportViewer } from '@report-designer/react';

const expressionVariables = {
  TenantName: '演示租户',
  StoreCode: 'SH-001',
};

<ReportDesigner
  template={template}
  data={data}
  expressionVariables={expressionVariables}
/>

<ReportViewer
  template={template}
  data={data}
  expressionVariables={expressionVariables}
/>
```

在表达式里用花括号引用变量：

```ts
'租户：' + {TenantName}
IF({StoreCode} = 'SH-001', '上海', '其他')
```

运行时变量会自动显示在左侧数据字典和控件属性的表达式编辑器弹窗中。

## 自定义函数

自定义函数适合处理业务计算、脱敏、权限判断、本地化和领域格式化。

```ts
import type { BuiltinFunction } from '@report-designer/core';

const expressionFunctions: Record<string, BuiltinFunction> = {
  DISCOUNT: ([price, rate]) => Number(price) * Number(rate),
  MASKPHONE: ([phone]) => String(phone ?? '').replace(/^(\d{3})\d{4}(\d+)$/, '$1****$2'),
};

<ReportDesigner
  template={template}
  data={data}
  expressionVariables={expressionVariables}
  expressionFunctions={expressionFunctions}
/>

<ReportViewer
  template={template}
  data={data}
  expressionVariables={expressionVariables}
  expressionFunctions={expressionFunctions}
/>
```

在表达式中调用函数：

```ts
DISCOUNT({items.amount}, 0.9)
MASKPHONE({customer.phone})
```

运行时会把函数名规范化为大写，并按函数名显示在表达式编辑器中。

## 解析顺序

如果打印数据字段和表达式变量同名，优先使用打印数据字段，变量只作为兜底。例如 `{DepartmentName}` 会先渲染 `data.DepartmentName`，再检查 `expressionVariables.DepartmentName`。

## 注意事项

- 变量不带数据源前缀，例如 `{TenantName}`。
- 函数实现应保持确定性；预览、打印和 PDF 导出可能多次求值。
- 不要把敏感信息直接放入表达式变量，渲染结果默认对用户可见。
