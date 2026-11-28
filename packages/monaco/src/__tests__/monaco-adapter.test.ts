import { afterEach, describe, expect, it } from 'vitest';
import { getMonacoLoader, hasMonacoLoader } from '@report-designer/designer';
import { minimalMonacoLoader, registerMonacoEditor, unregisterMonacoEditor } from '../monaco-adapter';

describe('@report-designer/monaco plugin', () => {
  afterEach(() => {
    unregisterMonacoEditor();
  });

  it('registers and unregisters the minimal Monaco loader with designer', () => {
    expect(hasMonacoLoader()).toBe(false);
    const dispose = registerMonacoEditor();
    expect(hasMonacoLoader()).toBe(true);
    expect(getMonacoLoader()).toBe(minimalMonacoLoader);

    dispose();
    expect(hasMonacoLoader()).toBe(false);
    expect(getMonacoLoader()).toBeNull();
  });
});
