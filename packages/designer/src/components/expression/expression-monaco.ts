import type { ReportTemplate } from '@report-designer/core';
import type { DesignerLocale } from '../../i18n/messages';
import { formatExpressionFunctionDocumentation } from '../../expression/function-catalog';
import {
  resolveExpressionCatalog,
  type ExpressionCatalogExtensions,
} from '../../expression/expression-catalog';
import { formatDataFieldExpression, formatDataFieldLabel } from '../../data-source-fields';

export const REPORT_EXPRESSION_LANGUAGE_ID = 'report-expression';

export interface MonacoCompletionConstants {
  CompletionItemKind?: {
    Function: number;
    Field: number;
    Variable: number;
    Snippet: number;
  };
  CompletionItemInsertTextRule?: {
    InsertAsSnippet: number;
  };
  languages?: MonacoCompletionConstants & {
    register?: (language: { id: string }) => void;
    setMonarchTokensProvider?: (languageId: string, provider: unknown) => void;
    setLanguageConfiguration?: (languageId: string, configuration: unknown) => void;
  };
}

export interface ExpressionCompletionItem {
  label: string;
  kind: number;
  insertText: string;
  detail?: string;
  documentation?: string;
  filterText?: string;
  insertTextRules?: number;
}

export function getExpressionModelPath(): string {
  return 'inmemory://report-expression/expression.expr';
}

export function registerReportExpressionLanguage(monaco: MonacoCompletionConstants): void {
  monaco.languages?.register?.({ id: REPORT_EXPRESSION_LANGUAGE_ID });
  monaco.languages?.setMonarchTokensProvider?.(REPORT_EXPRESSION_LANGUAGE_ID, {
    tokenizer: {
      root: [
        [/{[^}]*}/, 'variable'],
        [/"([^"\\]|\\.)*$/, 'string.invalid'],
        [/"([^"\\]|\\.)*"/, 'string'],
        [/'([^'\\]|\\.)*$/, 'string.invalid'],
        [/'([^'\\]|\\.)*'/, 'string'],
        [/\b(?:AND|OR|NOT|TRUE|FALSE|NULL)\b/i, 'keyword'],
        [/\b[A-Za-z][A-Za-z0-9_]*(?=\s*\()/, 'keyword'],
        [/[0-9]+(?:\.[0-9]+)?/, 'number'],
        [/[()+\-*/%=<>!]+/, 'operator'],
      ],
    },
  });
  monaco.languages?.setLanguageConfiguration?.(REPORT_EXPRESSION_LANGUAGE_ID, {
    brackets: [
      ['{', '}'],
      ['(', ')'],
      ['[', ']'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
  });
}

export function buildExpressionCompletions(
  template: ReportTemplate,
  locale: DesignerLocale,
  monaco: MonacoCompletionConstants,
  extensions?: ExpressionCatalogExtensions,
): ExpressionCompletionItem[] {
  const constants = getCompletionConstants(monaco);
  const catalog = resolveExpressionCatalog(extensions);
  const functionCompletions = catalog.functions.map(item => ({
    label: item.name,
    kind: constants.CompletionItemKind.Function,
    detail: item.signature,
    documentation: formatExpressionFunctionDocumentation(item, locale),
    insertText: item.insertText,
    insertTextRules: constants.CompletionItemInsertTextRule.InsertAsSnippet,
  }));
  const fieldCompletions = (template.dataSources ?? []).flatMap(source => [
    ...(source.schema ?? source.fields ?? []).map(field => {
      const insertText = formatDataFieldExpression(source.id, field.name);
      const displayPath = formatDataFieldLabel(source.id, field.name);
      const docLines = [
        ...(field.label && field.label !== field.name ? [field.label] : []),
        ...(field.description ? [field.description] : []),
      ];
      return {
        label: displayPath,
        kind: constants.CompletionItemKind.Field,
        detail: field.label || field.name,
        ...(docLines.length > 0 ? { documentation: `${docLines.join('\n')}\n${insertText} (${field.type})` } : {}),
        filterText: `${displayPath} ${field.label ?? ''} ${field.description ?? ''}`.trim(),
        insertText,
      };
    }),
    ...(source.calculatedColumns ?? []).map(calc => {
      const targetName = calc.dataSourceId && !calc.name.startsWith(`${calc.dataSourceId}.`)
        ? `${calc.dataSourceId}.${calc.name}`
        : calc.name;
      const insertText = formatDataFieldExpression(source.id, targetName);
      return {
        label: calc.label || targetName,
        kind: constants.CompletionItemKind.Field,
        detail: `= ${calc.expression}`,
        insertText,
      };
    }),
  ]);
  const parameterCompletions = (template.parameters ?? []).map(param => ({
    label: `{Parameters.${param.name}}`,
    kind: constants.CompletionItemKind.Variable,
    detail: param.label || param.name,
    insertText: `{Parameters.${param.name}}`,
  }));
  const variableCompletions = (template.variables ?? []).map(v => ({
    label: `{${v.name}}`,
    kind: constants.CompletionItemKind.Variable,
    detail: v.description || v.expression || v.name,
    insertText: `{${v.name}}`,
  }));
  const systemVariables = catalog.variables.map(variable => ({
    label: variable.name,
    kind: constants.CompletionItemKind.Variable,
    insertText: variable.insertText ?? variable.name,
    documentation: variable.description[locale],
  }));
  const formatSnippets = catalog.formats.map(item => ({
    label: item.name,
    detail: item.detail[locale],
    documentation: item.description[locale],
    insertText: item.insertText,
    kind: constants.CompletionItemKind.Snippet,
    insertTextRules: constants.CompletionItemInsertTextRule.InsertAsSnippet,
  }));

  return [
    ...functionCompletions,
    ...fieldCompletions,
    ...parameterCompletions,
    ...variableCompletions,
    ...systemVariables,
    ...formatSnippets,
  ];
}

function getCompletionConstants(monaco: MonacoCompletionConstants): Required<Pick<MonacoCompletionConstants, 'CompletionItemKind' | 'CompletionItemInsertTextRule'>> {
  const source = monaco.languages ?? monaco;
  const kind = source.CompletionItemKind ?? monaco.CompletionItemKind;
  const insertTextRule = source.CompletionItemInsertTextRule ?? monaco.CompletionItemInsertTextRule;

  if (
    typeof kind?.Function !== 'number' ||
    typeof kind.Field !== 'number' ||
    typeof kind.Variable !== 'number' ||
    typeof kind.Snippet !== 'number' ||
    typeof insertTextRule?.InsertAsSnippet !== 'number'
  ) {
    throw new Error('Monaco completion constants are not available.');
  }

  return {
    CompletionItemKind: kind,
    CompletionItemInsertTextRule: insertTextRule,
  };
}
