import { registerMonacoLoader, unregisterMonacoLoader, type MonacoLoader } from '@report-designer/designer';

let cachedMonacoPromise: Promise<any> | null = null;

/**
 * Load a lean Monaco Editor instance containing ONLY the core editor API,
 * JavaScript tokenizer, autocomplete suggestions, find/replace, bracket matching,
 * and comment toggling — omitting the 6.7 MB TS worker, CSS/HTML/JSON workers,
 * and 60+ unused language grammars.
 */
export async function loadMinimalMonaco(): Promise<any> {
  if (!cachedMonacoPromise) {
    cachedMonacoPromise = (async () => {
      const [monaco] = await Promise.all([
        import('monaco-editor/esm/vs/editor/editor.api.js' as string),
        import('monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js' as string),
        import('monaco-editor/esm/vs/editor/contrib/suggest/browser/suggestController.js' as string),
        import('monaco-editor/esm/vs/editor/contrib/find/browser/findController.js' as string),
        import('monaco-editor/esm/vs/editor/contrib/bracketMatching/browser/bracketMatching.js' as string),
        import('monaco-editor/esm/vs/editor/contrib/comment/browser/comment.js' as string),
      ]);
      return monaco;
    })();
  }
  return cachedMonacoPromise;
}

export const minimalMonacoLoader: MonacoLoader = loadMinimalMonaco;

/**
 * Register the minimal Monaco editor plugin with `@report-designer/designer`.
 * Returns a disposer function that unregisters the loader.
 */
export function registerMonacoEditor(): () => void {
  return registerMonacoLoader(minimalMonacoLoader);
}

/**
 * Unregister the minimal Monaco editor plugin from `@report-designer/designer`.
 */
export function unregisterMonacoEditor(): void {
  unregisterMonacoLoader(minimalMonacoLoader);
}
