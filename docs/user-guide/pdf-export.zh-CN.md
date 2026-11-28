# PDF 导出

`@report-designer/viewer` 支持将 `RenderDocument` 导出为与浏览器预览/打印保持一致的矢量 PDF，涵盖分页、边框、排版样式、条码、二维码、迷你图、仪表盘、交叉表与图表。`pdf-lib` 与 `@pdf-lib/fontkit` 均采用**按需动态懒加载**，仅在用户真正点击导出 PDF 时才加载对应异步分包，首屏体积 **0 字节**。

## 基本导出

```ts
import { exportToPDF, downloadPDF } from '@report-designer/viewer';
import type { RenderDocument } from '@report-designer/core';

async function handleExport(document: RenderDocument) {
  const pdfBytes = await exportToPDF(document);
  await downloadPDF(pdfBytes, 'my-report.pdf');
}
```

也可以直接调用 `createViewer` 实例（或 React / Vue `<ReportViewer />` 的 ref）上的 `viewer.exportPDF('my-report.pdf')`。

## PdfExportOptions

```ts
interface PdfExportOptions {
  /** 默认嵌入的矢量字体字节（TTF/OTF/WOFF，中文推荐配置）。 */
  fontBytes?: Uint8Array;
  /** 按字体族名分别指定字体字节，例如 { 'Noto Sans SC': bytes, 'SimSun': bytes }。 */
  fontBytesByFamily?: Record<string, Uint8Array>;
  /** 是否自动从模板字体与页面 document.fonts 中解析并嵌入矢量字体（默认 true）。 */
  autoEmbedDocumentFonts?: boolean;
  /** PDF 元数据。 */
  title?: string;
  author?: string;
  subject?: string;
}
```

## 中文字体自动与手动嵌入

PDF 标准内置字体仅支持拉丁字符。Report Designer 提供三种矢量中文字体处理方式：

### 方案 1：零配置自动嵌入（推荐）

只要模板 `fonts` 注册了字体 URL/dataUrl，或者宿主页面通过 `@font-face` 加载了中文字体，`exportToPDF` 在默认开启 `autoEmbedDocumentFonts: true` 时会自动拉取、缓存并通过 `@pdf-lib/fontkit` 嵌入矢量字体。

### 方案 2：使用内置缓存加载器（`loadPdfFontBytes`）

```ts
import { exportToPDF, loadPdfFontBytes } from '@report-designer/viewer';

const fontBytes = await loadPdfFontBytes('/fonts/NotoSansSC-Regular.ttf');
const pdfBytes = await exportToPDF(document, {
  fontBytes,
  title: '月度销售报表',
  author: '财务部',
});
```

`loadPdfFontBytes(url)` 会在内存中自动缓存已加载的字体字节，多次导出无需重复请求；需要清理时可调用 `clearPdfFontCache()`。

### 方案 3：按字体族名分别映射（`fontBytesByFamily`）

```ts
const pdfBytes = await exportToPDF(document, {
  fontBytesByFamily: {
    'Noto Sans SC': notoSansBytes,
    'Microsoft YaHei': yaheiBytes,
    'SimSun': simsunBytes,
  },
});
```

## PDF 中的图表与条码

- **图表**：注册 `@report-designer/chart/register` 后，`exportToPDF` 会自动通过 `resolveChartSnapshots` 截取高清图表快照嵌入 PDF。
- **条码与二维码**：以高精度矢量路径绘制（内置零依赖 `CODE128` / `QR_CODE`；注册 `@report-designer/barcode/register` 支持全制式工业条码）。

## 性能注意事项

- `pdf-lib` 与 `@pdf-lib/fontkit` 仅在首次调用 `exportToPDF` / `exportRenderDocumentToPDF` 时按需下载。
- 嵌入中文字体后 `fontkit` 会自动做字形子集化以控制 PDF 体积。
- 超大批量（数百页以上）导出任务建议在服务端 Node.js 结合 `@report-designer/core` 批量生成。
