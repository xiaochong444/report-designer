import type { EventEditorDataContractInput, EventEditorTargetType } from '@report-designer/core';
import {
  buildEventEditorExtraLib,
  buildEventScriptCompletions,
  splitDiagnostics,
  type EventCompletionComponentItem,
  type EventCompletionTextItem,
  type EventCompletionTreeItem,
  type MonacoCompletionConstants,
  type MonacoDiagnostic,
} from './event-script-monaco';
import { getMonacoLoader } from '../../code-editor-registry';
import { h } from '../../ui/dom';

export interface EventScriptEditorDiagnostics {
  blocking: string[];
  warnings: string[];
}

export interface EventScriptMonacoHostOptions {
  ariaLabel: string;
  value: string;
  targetType: EventEditorTargetType;
  eventName: string;
  helperItems?: EventCompletionTextItem[];
  dataContext?: EventEditorDataContractInput;
  dictionaryItems?: EventCompletionTreeItem[];
  componentItems?: EventCompletionTreeItem[];
  textItems?: EventCompletionComponentItem[];
  imageItems?: EventCompletionComponentItem[];
  tableItems?: EventCompletionComponentItem[];
  barcodeItems?: EventCompletionComponentItem[];
  qrcodeItems?: EventCompletionComponentItem[];
  checkboxItems?: EventCompletionComponentItem[];
  richtextItems?: EventCompletionComponentItem[];
  chartItems?: EventCompletionComponentItem[];
  lineItems?: EventCompletionComponentItem[];
  shapeItems?: EventCompletionComponentItem[];
  pageNumberItems?: EventCompletionComponentItem[];
  dateTimeItems?: EventCompletionComponentItem[];
  panelItems?: EventCompletionComponentItem[];
  exampleItems?: EventCompletionTextItem[];
  initialCursor?: { line?: number; column?: number };
  diagnosticLineLabel?: string;
  onChange: (value: string) => void;
  onDiagnostics?: (diagnostics: EventScriptEditorDiagnostics) => void;
}

export interface EventScriptMonacoHostInstance {
  readonly element: HTMLDivElement;
  setValue: (value: string, eventName?: string) => void;
  insertText: (snippet: string) => void;
  focusLine: (line?: number, column?: number) => void;
  destroy: () => void;
}

const EVENT_API_EXTRA_LIB_PATH = 'inmemory://event-scripts/event-api.d.ts';

export function createEventScriptMonacoHost(options: EventScriptMonacoHostOptions): EventScriptMonacoHostInstance {
  let currentValue = options.value;
  let currentEventName = options.eventName;
  let disposed = false;
  let monacoEditor: any = null;
  let monacoApi: any = null;
  let extraLibDisposable: { dispose: () => void } | null = null;
  let completionDisposable: { dispose: () => void } | null = null;
  let markerDisposable: { dispose: () => void } | null = null;
  let syncingExternal = false;

  const root = h('div', {
    className: 'rd-event-editor-monaco-host',
    style: { width: '100%', height: '100%', position: 'relative' },
  });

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
  textarea.addEventListener('input', () => {
    currentValue = textarea.value;
    options.onChange(currentValue);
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
    }
  });
  root.appendChild(textarea);

  const registerExtraLib = (monaco: any) => {
    const jsDefaults = monaco.languages?.typescript?.javascriptDefaults;
    if (!jsDefaults) return;
    extraLibDisposable?.dispose();
    extraLibDisposable = jsDefaults.addExtraLib(
      buildEventEditorExtraLib(options.targetType, currentEventName, options.dataContext),
      EVENT_API_EXTRA_LIB_PATH,
    );
  };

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
        const jsDefaults = (monaco.languages as any)?.typescript?.javascriptDefaults;
        if (jsDefaults) {
          jsDefaults.setCompilerOptions({
            allowNonTsExtensions: true,
            checkJs: true,
            noEmit: true,
            noImplicitAny: false,
            noImplicitThis: false,
            strict: false,
            target: (monaco.languages as any)?.typescript?.ScriptTarget?.ES2020 ?? 7,
          });
          jsDefaults.setDiagnosticsOptions?.({ noSuggestionDiagnostics: true });
        }

        registerExtraLib(monaco);
        textarea.style.display = 'none';
        const monacoContainer = h('div', { style: { width: '100%', height: '100%' } });
        root.appendChild(monacoContainer);

        monacoEditor = monaco.editor.create(monacoContainer, {
          value: currentValue,
          language: 'javascript',
          ariaLabel: options.ariaLabel,
          minimap: { enabled: false },
          fontSize: 13,
          lineNumbers: 'on',
          scrollBeyondLastLine: false,
          wordWrap: 'on',
          automaticLayout: true,
          tabSize: 2,
        });

        monacoEditor.onDidChangeModelContent(() => {
          if (syncingExternal) return;
          currentValue = monacoEditor.getValue();
          textarea.value = currentValue;
          options.onChange(currentValue);
        });

        markerDisposable = monaco.editor.onDidChangeMarkers(() => {
          const model = monacoEditor?.getModel?.();
          if (!model) return;
          const markers = monaco.editor.getModelMarkers({ resource: model.uri }) as unknown as MonacoDiagnostic[];
          options.onDiagnostics?.(splitDiagnostics(markers, options.diagnosticLineLabel));
        });

        completionDisposable = monaco.languages.registerCompletionItemProvider('javascript', {
          provideCompletionItems: () => ({
            suggestions: buildEventScriptCompletions(
              options,
              monaco.languages as unknown as MonacoCompletionConstants,
            ) as any,
          }),
        });

        if (options.initialCursor?.line && options.initialCursor.line >= 1) {
          monacoEditor.setPosition({
            lineNumber: options.initialCursor.line,
            column: options.initialCursor.column && options.initialCursor.column > 0 ? options.initialCursor.column : 1,
          });
          monacoEditor.revealLineInCenter(options.initialCursor.line);
          monacoEditor.focus();
        }
      })
      .catch(() => {
        // Keep textarea fallback
      });
  }

  return {
    element: root,
    setValue(nextValue, nextEventName) {
      currentValue = nextValue;
      textarea.value = nextValue;
      if (nextEventName && nextEventName !== currentEventName) {
        currentEventName = nextEventName;
        if (monacoApi) registerExtraLib(monacoApi);
      }
      if (monacoEditor && monacoEditor.getValue() !== nextValue) {
        syncingExternal = true;
        monacoEditor.setValue(nextValue);
        syncingExternal = false;
      }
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
    },
    focusLine(line, column = 1) {
      if (!line || line < 1 || !monacoEditor) return;
      monacoEditor.setPosition({ lineNumber: line, column: column > 0 ? column : 1 });
      monacoEditor.revealLineInCenter(line);
      monacoEditor.focus();
    },
    destroy() {
      disposed = true;
      markerDisposable?.dispose();
      completionDisposable?.dispose();
      extraLibDisposable?.dispose();
      monacoEditor?.dispose();
      monacoEditor = null;
      root.remove();
    },
  };
}
