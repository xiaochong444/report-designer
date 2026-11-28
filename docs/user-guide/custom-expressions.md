# Custom Variables and Functions

Report Designer uses the same two expression inputs in the designer and viewer:

- `expressionVariables`: runtime values referenced as `{VariableName}`.
- `expressionFunctions`: runtime functions called as `FUNCTION(...)`.

Pass the same variables and functions to `Designer` and `Viewer` so the property expression editor, designer preview, viewer preview, print, and PDF rendering evaluate expressions the same way.

## Custom Variables

Custom variables are host-provided context values such as tenant name, current user, store ID, feature flags, or business date.

```tsx
// React (`@report-designer/react`) — same options work in Vue 3 (`@report-designer/vue`) and pure JS (`createDesigner` / `createViewer`)
import { ReportDesigner, ReportViewer } from '@report-designer/react';

const expressionVariables = {
  TenantName: 'Demo Tenant',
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

Use variables in expressions with braces:

```ts
'Tenant: ' + {TenantName}
IF({StoreCode} = 'SH-001', 'Shanghai', 'Other')
```

Runtime variables automatically appear in the left data dictionary and in property expression editor dialogs.

## Custom Functions

Custom functions are useful for host-specific calculations, masking, permissions, localization, and domain formatting.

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

Use functions in expressions:

```ts
DISCOUNT({items.amount}, 0.9)
MASKPHONE({customer.phone})
```

Function names are normalized to uppercase at runtime and shown in the expression editor by name.

## Resolution Order

If print data and an expression variable have the same field name, print data wins and the variable is only a fallback. For example, `{DepartmentName}` renders `data.DepartmentName` before checking `expressionVariables.DepartmentName`.

## Notes

- Variable names are referenced without a data source, for example `{TenantName}`.
- Keep function implementations deterministic; rendering may evaluate expressions multiple times for preview, print, and PDF.
- Do not put secrets directly into expression variables. Treat rendered output as user-visible.
