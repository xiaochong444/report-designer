# @report-designer/monaco

Optional minimal Monaco code editor plugin for **Report Designer**'s Expression Editor and Event Script Editor.

Imports only `monaco-editor/esm/vs/editor/editor.api` and the JavaScript tokenizer — excluding heavy `ts.worker`, `css/html/json.worker`, and 60+ unused languages. Without this package, `@report-designer/designer` automatically uses its zero-dependency built-in code textarea editor.

## Install

```bash
pnpm add @report-designer/monaco
```

## Usage

```ts
// Auto-register once at application startup:
import '@report-designer/monaco/register';

// Or register manually:
import { registerMonacoEditor } from '@report-designer/monaco';
const dispose = registerMonacoEditor();
```

## License

MIT
