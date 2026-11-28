# @report-designer/barcode

Optional full-symbology barcode & 2D code plugin (powered by `bwip-js`) for **Report Designer**.

`@report-designer/viewer` ships a zero-dependency Code 128B & QR SVG fallback out of the box. Install `@report-designer/barcode` when you need full industrial symbologies (EAN-13, EAN-8, UPC-A, Code 39, Code 93, ITF-14, Codabar, DataMatrix, PDF417, Aztec, GS1-128, etc.).

## Install

```bash
pnpm add @report-designer/barcode
```

## Usage

```ts
// Auto-register once at application startup:
import '@report-designer/barcode/register';

// Or register manually with disposal support:
import { registerBwipBarcodeRenderer } from '@report-designer/barcode';
const dispose = registerBwipBarcodeRenderer();
```

## License

MIT
