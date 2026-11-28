export type MonacoLoader = () => Promise<any>;

let activeMonacoLoader: MonacoLoader | null = null;

/**
 * Register a lazy loader for Monaco Editor (e.g. from `@report-designer/monaco`).
 * When unregistered, expression & event script editors use the zero-dependency built-in code textarea.
 */
export function registerMonacoLoader(loader: MonacoLoader): () => void {
  activeMonacoLoader = loader;
  return () => unregisterMonacoLoader(loader);
}

export function unregisterMonacoLoader(loader?: MonacoLoader): void {
  if (loader && activeMonacoLoader !== loader) return;
  activeMonacoLoader = null;
}

export function getMonacoLoader(): MonacoLoader | null {
  return activeMonacoLoader;
}

export function hasMonacoLoader(): boolean {
  return activeMonacoLoader !== null;
}
