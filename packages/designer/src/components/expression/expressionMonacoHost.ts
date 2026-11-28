import type { ReportTemplate } from '@report-designer/core';
import type { DesignerLocale } from '../../i18n/messages';
import type { ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { validateReportExpression, type ExpressionDiagnostic } from '../../expression/expression-validation';
import {
  buildExpressionCompletions,
  registerReportExpressionLanguage,
  REPORT_EXPRESSION_LANGUAGE_ID,
  type MonacoCompletionConstants,
} from './expression-monaco';
import { getMonacoLoader } from '../../code-editor-registry';
import { h } from '../../ui/dom';

export interface ExpressionMonacoHostOptions {
  ariaLabel: string;
  value: string;
  template: ReportTemplate;
  locale: DesignerLocale;
  expressionExtensions?: ExpressionCatalogExtensions;
  height?: number | string;
  onChange: (value: string) => void;
  onDiagnostics: (diagnostics: ExpressionDiagnostic[]) => void;
}

export interface ExpressionMonacoHostInstance {
  readonly element: HTMLDivElement;
  setValue: (value: string) => void;
  insertText: (snippet: string) => void;
  destroy: () => void;
}

export function createExpressionMonacoHost(options: ExpressionMonacoHostOptions): ExpressionMonacoHostInstance {
  let currentValue = options.value;
  let disposed = false;
  let monacoEditor: any = null;
  let monacoApi: any = null;
  let completionDisposable: { dispose: () => void } | null = null;
  let syncingExternal = false;

  const root = h('div', {
    className: 'rd-expression-monaco-host',
    style: {
      height: typeof options.height === 'number' ? `${options.height}px` : options.height ?? '100%',
      width: '100%',
      position: 'relative',
    },
  });

  // Always render an immediately usable textarea; upgrade to Monaco in full browsers if available.
  const textarea = h('textarea', {
    className: 'rd-ui-textarea',
    attrs: { 'aria-label': options.ariaLabel },
    style: {
      width: '100%',
      height: '100%',
      border: '0',
      borderRadius: '0',
      resize: 'none',
      fontFamily: 'Consolas, Monaco, monospace',
      fontSize: 13,
      padding: 10,
      outline: 'none',
    },
  });
  textarea.value = currentValue;

  const runDiagnostics = (text: string) => {
    const diagnostics = validateReportExpression(text, options.template, options.expressionExtensions);
    options.onDiagnostics(diagnostics);
    if (monacoApi?.editor?.setModelMarkers && monacoEditor?.getModel) {
      monacoApi.editor.setModelMarkers(monacoEditor.getModel(), REPORT_EXPRESSION_LANGUAGE_ID, diagnostics);
    }
  };

  textarea.addEventListener('input', () => {
    currentValue = textarea.value;
    options.onChange(currentValue);
    runDiagnostics(currentValue);
  });
  textarea.addEventListener('keydown', (ev) => {
    if (ev.key === 'Tab') {
      ev.preventDefault();
      const start = textarea.selectionStart ?? currentValue.length;
      const end = textarea.selectionEnd ?? currentValue.length;
      const next = `${currentValue.slice(0, start)}  ${currentValue.slice(end)}`;
      currentValue = next;
      textarea.value = next;
      textarea.setSelectionRange?.(start + 2, start + 2);
      options.onChange(next);
      runDiagnostics(next);
    }
  });

  root.appendChild(textarea);
  runDiagnostics(currentValue);

  const monacoLoader = getMonacoLoader();
  const canLoadMonaco = Boolean(monacoLoader)
    && typeof window !== 'undefined'
    && typeof ResizeObserver !== 'undefined'
    && !navigator.userAgent.toLowerCase().includes('jsdom');

  if (canLoadMonaco && monacoLoader) {
    monacoLoader()
      .then((monaco) => {
        if (disposed) return;
        monacoApi = monaco;
        registerReportExpressionLanguage(monaco as any);
        textarea.style.display = 'none';
        const monacoContainer = h('div', { style: { width: '100%', height: '100%' } });
        root.appendChild(monacoContainer);

        monacoEditor = monaco.editor.create(monacoContainer, {
          value: currentValue,
          language: REPORT_EXPRESSION_LANGUAGE_ID,
          ariaLabel: options.ariaLabel,
          minimap: { enabled: false },
          fontSize: 13,
          lineNumbers: 'off',
          scrollBeyondLastLine: false,
          wordWrap: 'on',
          automaticLayout: true,
          tabSize: 2,
          suggestOnTriggerCharacters: true,
        });

        monacoEditor.onDidChangeModelContent(() => {
          if (syncingExternal) return;
          currentValue = monacoEditor.getValue();
          textarea.value = currentValue;
          options.onChange(currentValue);
          runDiagnostics(currentValue);
        });

        completionDisposable = monaco.languages.registerCompletionItemProvider(REPORT_EXPRESSION_LANGUAGE_ID, {
          provideCompletionItems: () => ({
            suggestions: buildExpressionCompletions(
              options.template,
              options.locale,
              monaco.languages as unknown as MonacoCompletionConstants,
              options.expressionExtensions,
            ) as any,
          }),
        });

        runDiagnostics(currentValue);
      })
      .catch(() => {
        // Keep textarea fallback active
      });
  }

  return {
    element: root,
    setValue(nextValue) {
      currentValue = nextValue;
      textarea.value = nextValue;
      if (monacoEditor && monacoEditor.getValue() !== nextValue) {
        syncingExternal = true;
        monacoEditor.setValue(nextValue);
        syncingExternal = false;
      }
      runDiagnostics(nextValue);
    },
    insertText(snippet) {
      if (monacoEditor) {
        const selection = monacoEditor.getSelection();
        if (selection) {
          monacoEditor.executeEdits('insert-snippet', [{ range: selection, text: snippet, forceMoveMarkers: true }]);
          monacoEditor.focus();
          return;
        }
      }
      const start = textarea.selectionStart ?? currentValue.length;
      const end = textarea.selectionEnd ?? currentValue.length;
      const next = `${currentValue.slice(0, start)}${snippet}${currentValue.slice(end)}`;
      this.setValue(next);
      options.onChange(next);
      textarea.focus();
      const cursor = start + snippet.length;
      textarea.setSelectionRange?.(cursor, cursor);
    },
    destroy() {
      disposed = true;
      completionDisposable?.dispose();
      completionDisposable = null;
      monacoEditor?.dispose();
      monacoEditor = null;
      root.remove();
    },
  };
}
