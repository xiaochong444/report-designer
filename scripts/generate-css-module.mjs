import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [, , outputArg, ...cssArgs] = process.argv;

if (!outputArg || cssArgs.length === 0) {
  console.error('Usage: node scripts/generate-css-module.mjs <output.ts> <file1.css> [file2.css...]');
  process.exit(1);
}

const css = cssArgs
  .map((file) => readFileSync(resolve(process.cwd(), file), 'utf8'))
  .join('\n\n');

const content = `// Auto-generated from ${cssArgs.join(', ')}. Do not edit manually.
const STYLE_ELEMENT_ID = 'rd-designer-styles';

export const DESIGNER_STYLES_CSS = ${JSON.stringify(css)};

export function ensureDesignerStyles(doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc?.head) return;
  if (targetDoc.getElementById(STYLE_ELEMENT_ID)) return;
  const style = targetDoc.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = DESIGNER_STYLES_CSS;
  targetDoc.head.appendChild(style);
}
`;

writeFileSync(resolve(process.cwd(), outputArg), content, 'utf8');
