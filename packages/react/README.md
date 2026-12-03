# @report-designer/react

Thin React 18/19 wrapper for **Report Designer** (`<ReportDesigner />`, `<ReportViewer />`, `useReportDesigner`, `useReportViewer`) with zero Ant Design or Zustand peer dependencies.

## Install

```bash
pnpm add @report-designer/core @report-designer/react
# Optional plugins (install only what you need):
# pnpm add @report-designer/chart @report-designer/barcode @report-designer/monaco
```

## Quick Usage

```tsx
import { useState } from 'react';
import type { ReportTemplate } from '@report-designer/core';
import { ReportDesigner, ReportViewer, type DataFieldDescriptions } from '@report-designer/react';
// Optional plugins:
// import '@report-designer/chart/register';
// import '@report-designer/barcode/register';
// import '@report-designer/monaco/register';

const dataDescriptions: DataFieldDescriptions = {
  root: '采购入库单',
  receiptNo: '入库单号',
  items: '入库明细',
  'items.productName': { label: '商品名称', description: 'SKU 中文名称' },
};

export function App({ initialTemplate, data }: { initialTemplate: ReportTemplate; data: unknown }) {
  const [template, setTemplate] = useState(initialTemplate);
  return (
    <>
      <ReportDesigner
        template={template}
        data={data}
        dataDescriptions={dataDescriptions}
        onTemplateChange={setTemplate}
      />
      <ReportViewer template={template} data={data} />
    </>
  );
}
```

## License

MIT
