import type { ReportTemplate } from '@report-designer/core';
import type { DesignerLocale } from '../../i18n/messages';
import type { ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { expandExpressionSnippet } from '../../expression/function-catalog';
import {
  validateReportExpression,
  type ExpressionDiagnostic,
  type ValidateExpressionOptions,
} from '../../expression/expression-validation';
import {
  buildExpressionCompletions,
  registerReportExpressionLanguage,
  REPORT_EXPRESSION_LANGUAGE_ID,
  type MonacoCompletionConstants,
} from './expression-monaco';
import { attachExpressionAutocomplete } from './expressionFieldControl';
import { getMonacoLoader } from '../../code-editor-registry';
import { resolveDesignerTheme } from '../../ui/controls';
import { h } from '../../ui/dom';

export interface ExpressionMonacoHostOptions {
  ariaLabel: string;
  value: string;
  template: ReportTemplate;
  locale: DesignerLocale;
  dataSources?: Record<string, Record<string, unknown>[]>;
  preferredDataSourceId?: string;
  validationMode?: ValidateExpressionOptions['mode'];
  expressionExtensions?: ExpressionCatalogExtensions;
  height?: number | string;
  onChange: (value: string) => void;
  onDiagnostics: (diagnostics: ExpressionDiagnostic[]) => void;
  onConfirmShortcut?: () => void;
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

  // Always render an immediately usable textarea with zero-dependency built-in `{` autocomplete;
  // upgrade to Monaco in full browsers if `@report-designer/monaco` is registered.
  const textarea = h('textarea', {
    className: 'rd-ui-textarea',
    attrs: {
      'aria-label': options.ariaLabel,
      placeholder: options.locale === 'en-US'
        ? 'Type expression or { / Ctrl+Space for suggestions...'
        : '输入表达式，键入 { 或 / 或 Ctrl+Space 触发字段与函数补全...',
    },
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
    const diagnostics = validateReportExpression(text, options.template, options.expressionExtensions, {
      mode: options.validationMode ?? 'auto',
    });
    options.onDiagnostics(diagnostics);
    if (monacoApi?.editor?.setModelMarkers && monacoEditor?.getModel) {
      monacoApi.editor.setModelMarkers(
        monacoEditor.getModel(),
        REPORT_EXPRESSION_LANGUAGE_ID,
        diagnostics.map(d => ({
          ...d,
          severity: d.severity === 'error' ? 8 : 4,
        })),
      );
    }
  };

  const detachAutocomplete = attachExpressionAutocomplete(textarea, {
    getTemplate: () => options.template,
    getDataSources: () => options.dataSources ?? {},
    getLocale: () => options.locale,
    expressionExtensions: options.expressionExtensions,
    preferredDataSourceId: options.preferredDataSourceId,
    onValueUpdated: (nextVal) => {
      currentValue = nextVal;
      options.onChange(currentValue);
      runDiagnostics(currentValue);
    },
  });

  textarea.addEventListener('input', () => {
    currentValue = textarea.value;
    options.onChange(currentValue);
    runDiagnostics(currentValue);
  });
  textarea.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
      ev.preventDefault();
      options.onConfirmShortcut?.();
      return;
    }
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

        const isDark = resolveDesignerTheme() === 'dark';
        monacoEditor = monaco.editor.create(monacoContainer, {
          value: currentValue,
          language: REPORT_EXPRESSION_LANGUAGE_ID,
          theme: isDark ? 'vs-dark' : 'vs',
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

        if (monacoEditor.addCommand && monaco.KeyMod && monaco.KeyCode) {
          monacoEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
            options.onConfirmShortcut?.();
          });
        }

        completionDisposable = monaco.languages.registerCompletionItemProvider(REPORT_EXPRESSION_LANGUAGE_ID, {
          triggerCharacters: ['{', '.', '('],
          provideCompletionItems: (model: any, position: any) => {
            const lineContent: string = model?.getLineContent?.(position.lineNumber) ?? '';
            const beforeCursor = lineContent.slice(0, position.column - 1);
            const afterCursor = lineContent.slice(position.column - 1);
            const openBraceMatch = beforeCursor.match(/\{[^{}\s]*$/);
            const word = model?.getWordUntilPosition?.(position);
            const startColumn = openBraceMatch
              ? position.column - openBraceMatch[0].length
              : (word?.startColumn ?? position.column);
            const hasClosingBrace = Boolean(openBraceMatch && afterCursor.startsWith('}'));
            const endColumn = hasClosingBrace
              ? position.column + 1
              : (word?.endColumn ?? position.column);
            const range = {
              startLineNumber: position.lineNumber,
              endLineNumber: position.lineNumber,
              startColumn,
              endColumn,
            };
            const rawItems = buildExpressionCompletions(
              options.template,
              options.locale,
              monaco.languages as unknown as MonacoCompletionConstants,
              options.expressionExtensions,
            );
            return {
              suggestions: rawItems.map(item => ({ ...item, range })) as any,
            };
          },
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
        const snippetCtrl = monacoEditor.getContribution?.('snippetController2');
        if (snippetCtrl && typeof snippetCtrl.insert === 'function' && snippet.includes('${')) {
          monacoEditor.focus();
          snippetCtrl.insert(snippet);
          return;
        }
        const selection = monacoEditor.getSelection();
        if (selection) {
          const expanded = expandExpressionSnippet(snippet);
          monacoEditor.executeEdits('insert-snippet', [{ range: selection, text: expanded.text, forceMoveMarkers: true }]);
          monacoEditor.focus();
          return;
        }
      }
      const expanded = expandExpressionSnippet(snippet);
      const start = textarea.selectionStart ?? currentValue.length;
      const end = textarea.selectionEnd ?? currentValue.length;
      const next = `${currentValue.slice(0, start)}${expanded.text}${currentValue.slice(end)}`;
      this.setValue(next);
      options.onChange(next);
      textarea.focus();
      const selStart = expanded.selectionStart !== undefined ? start + expanded.selectionStart : start + expanded.text.length;
      const selEnd = expanded.selectionEnd !== undefined ? start + expanded.selectionEnd : selStart;
      textarea.setSelectionRange?.(selStart, selEnd);
    },
    destroy() {
      disposed = true;
      detachAutocomplete();
      completionDisposable?.dispose();
      completionDisposable = null;
      monacoEditor?.dispose();
      monacoEditor = null;
      root.remove();
    },
  };
}
