import type { ReportTemplate } from '@report-designer/core';
import { parse, tokenize } from '@report-designer/core';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from './expression-catalog';

export interface ExpressionDiagnostic {
  severity: 'error' | 'warning';
  message: string;
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
}

export interface ValidateExpressionOptions {
  /** 'auto' treats mixed literal+placeholder strings as templates; 'expression' enforces standalone AST; 'template' always allows literal text. */
  mode?: 'auto' | 'expression' | 'template';
}

function offsetToLineCol(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let col = 1;
  const clamped = Math.max(0, Math.min(offset, text.length));
  for (let i = 0; i < clamped; i += 1) {
    if (text[i] === '\n') {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
  }
  return { line, column: col };
}

function diagnosticAt(
  text: string,
  message: string,
  startOffset = 0,
  length = 1,
  severity: ExpressionDiagnostic['severity'] = 'error',
): ExpressionDiagnostic {
  const start = offsetToLineCol(text, startOffset);
  const end = offsetToLineCol(text, startOffset + Math.max(1, length));
  return {
    severity,
    message,
    startLineNumber: start.line,
    startColumn: start.column,
    endLineNumber: end.line,
    endColumn: Math.max(end.column, start.column + 1),
  };
}

/**
 * Strip string literals (replacing contents with spaces of equal length) so
 * character-offset regexes never match inside "..." or '...'.
 */
function maskStringLiterals(expression: string): { masked: string; unclosedQuoteOffset: number | null } {
  let out = '';
  let quote: '"' | "'" | null = null;
  let quoteStart = -1;

  for (let i = 0; i < expression.length; i += 1) {
    const ch = expression[i];
    if (quote) {
      if (ch === '\\' && i + 1 < expression.length) {
        out += '  ';
        i += 1;
        continue;
      }
      if (ch === quote) {
        out += ch;
        quote = null;
        quoteStart = -1;
      } else {
        out += ch === '\n' ? '\n' : ' ';
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      quoteStart = i;
      out += ch;
    } else {
      out += ch;
    }
  }

  return { masked: out, unclosedQuoteOffset: quote ? quoteStart : null };
}

function isMixedLiteralTemplate(expression: string, masked: string): boolean {
  const trimmed = expression.trim();
  if (!trimmed.includes('{')) return false;
  // Pure single placeholder like "{Orders.Amount}"
  if (/^\{[^{}]+\}$/.test(trimmed)) return false;
  // Check whether text outside {...} looks like literal prose rather than expression operators/functions
  const stripped = masked.replace(/\{[^{}]*\}/g, ' ').trim();
  if (!stripped) return false;
  // Pure expression tokens: identifiers/functions, operators, numbers, quotes, commas, parens, whitespace
  const pureExprOutside = /^[\sA-Za-z0-9_.,()+\-*/%=<>!&|'"?]+$/;
  if (!pureExprOutside.test(stripped)) {
    return true;
  }
  // Phrases like "Page 1 of 2" or "Order: " have non-keyword words next to spaces/colons
  if (/[:：]/.test(stripped)) return true;
  // Words not followed by '(' and not operators/keywords indicate literal prose
  const words = stripped.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) ?? [];
  const keywords = new Set(['AND', 'OR', 'NOT', 'TRUE', 'FALSE', 'NULL']);
  for (const word of words) {
    if (keywords.has(word.toUpperCase())) continue;
    const fnRe = new RegExp(`\\b${word}\\s*\\(`);
    if (!fnRe.test(stripped)) return true;
  }
  return false;
}

export function validateReportExpression(
  expression: string,
  template: ReportTemplate,
  extensions?: ExpressionCatalogExtensions,
  options?: ValidateExpressionOptions,
): ExpressionDiagnostic[] {
  const trimmed = expression.trim();
  if (!trimmed) return [];
  const catalog = resolveExpressionCatalog(extensions);
  const { masked, unclosedQuoteOffset } = maskStringLiterals(expression);
  const mode = options?.mode ?? 'auto';
  const treatAsMixedTemplate = mode === 'template' || (mode === 'auto' && isMixedLiteralTemplate(expression, masked));

  const diagnostics: ExpressionDiagnostic[] = [];

  // 1. Balanced braces / parens / strings
  diagnostics.push(...validateBalancedCharacters(expression, masked, unclosedQuoteOffset, treatAsMixedTemplate));

  // 2. Function names (outside string literals)
  diagnostics.push(
    ...validateFunctionNames(expression, masked, catalog.functions.map(item => item.name), treatAsMixedTemplate),
  );

  // 3. Field references (outside string literals in expression mode)
  diagnostics.push(
    ...validateFieldReferences(expression, treatAsMixedTemplate ? expression : masked, template, catalog.variables.map(item => item.name)),
  );

  // 4. Full AST parse for standalone expressions (skip prose in mixed templates)
  if (!treatAsMixedTemplate && diagnostics.filter(d => d.severity === 'error').length === 0) {
    try {
      parse(tokenize(expression));
    } catch (error) {
      diagnostics.push(diagnosticAt(expression, error instanceof Error ? error.message : String(error), 0, Math.min(expression.length, 16)));
    }
  }

  return diagnostics;
}

function validateBalancedCharacters(
  raw: string,
  masked: string,
  unclosedQuoteOffset: number | null,
  treatAsMixedTemplate: boolean,
): ExpressionDiagnostic[] {
  const diagnostics: ExpressionDiagnostic[] = [];

  if (!treatAsMixedTemplate && unclosedQuoteOffset !== null) {
    diagnostics.push(diagnosticAt(raw, 'String literal is not closed', unclosedQuoteOffset, 1));
  }

  const braceSource = treatAsMixedTemplate ? raw : masked;
  if (countMatches(braceSource, /\{/g) !== countMatches(braceSource, /\}/g)) {
    const idx = Math.max(0, braceSource.indexOf('{'));
    diagnostics.push(diagnosticAt(raw, 'Brace count does not match', idx, 1));
  }

  if (!treatAsMixedTemplate && countMatches(masked, /\(/g) !== countMatches(masked, /\)/g)) {
    const idx = Math.max(0, masked.indexOf('('));
    diagnostics.push(diagnosticAt(raw, 'Parenthesis count does not match', idx, 1));
  }

  return diagnostics;
}

function countMatches(value: string, regex: RegExp): number {
  return (value.match(regex) ?? []).length;
}

function validateFunctionNames(
  raw: string,
  masked: string,
  functionNames: string[],
  treatAsMixedTemplate: boolean,
): ExpressionDiagnostic[] {
  const supported = new Set(functionNames.map(name => name.toUpperCase()));
  const diagnostics: ExpressionDiagnostic[] = [];
  const functionCallPattern = /\b([A-Za-z][A-Za-z0-9_]*)\s*\(/g;
  let match: RegExpExecArray | null;

  while ((match = functionCallPattern.exec(masked))) {
    const functionName = match[1];
    const upper = functionName.toUpperCase();
    // In mixed literal templates like "金额(元): {amount}", only flag ALL-CAPS / known-style calls or expressions containing braces
    if (treatAsMixedTemplate && functionName !== upper && !supported.has(upper)) {
      continue;
    }
    if (!supported.has(upper)) {
      diagnostics.push(diagnosticAt(raw, `Unknown function: ${functionName}`, match.index, functionName.length));
    }
  }

  return diagnostics;
}

function validateFieldReferences(
  expression: string,
  scanSource: string,
  template: ReportTemplate,
  variableNames: string[],
): ExpressionDiagnostic[] {
  const fields = new Set<string>();
  const leafFields = new Set<string>();
  for (const source of template.dataSources ?? []) {
    for (const field of [...(source.schema ?? []), ...(source.fields ?? [])]) {
      const lowerName = field.name.toLowerCase();
      fields.add(lowerName);
      fields.add(`${source.id}.${field.name}`.toLowerCase());
      const parts = lowerName.split('.');
      for (let i = 1; i < parts.length; i += 1) {
        fields.add(parts.slice(i).join('.'));
      }
      if (parts.length > 0) leafFields.add(parts[parts.length - 1]);
    }
    for (const calc of source.calculatedColumns ?? []) {
      const lowerName = calc.name.toLowerCase();
      fields.add(lowerName);
      fields.add(`${source.id}.${calc.name}`.toLowerCase());
      if (calc.dataSourceId) {
        fields.add(`${calc.dataSourceId}.${calc.name}`.toLowerCase());
      }
      leafFields.add(lowerName.split('.').pop() ?? lowerName);
    }
  }

  const variables = new Set(variableNames.map(name => name.trim().replace(/^\{/, '').replace(/\}$/, '').toLowerCase()));
  for (const param of template.parameters ?? []) {
    const lower = param.name.toLowerCase();
    variables.add(lower);
    fields.add(`parameters.${lower}`);
    fields.add(`parameter.${lower}`);
    fields.add(`params.${lower}`);
  }
  for (const v of template.variables ?? []) {
    variables.add(v.name.toLowerCase());
  }

  const runtimePrefixes = new Set(['parameters', 'parameter', 'params', 'group', 'groups', 'parent']);
  const diagnostics: ExpressionDiagnostic[] = [];
  const fieldPattern = /\{([^{}]+)\}/g;
  let match: RegExpExecArray | null;

  while ((match = fieldPattern.exec(scanSource))) {
    const fieldPath = match[1].trim();
    if (!fieldPath) {
      diagnostics.push(diagnosticAt(expression, 'Empty field placeholder {}', match.index, match[0].length));
      continue;
    }
    const lower = fieldPath.toLowerCase();
    if (!fieldPath.includes('.')) {
      if (variables.has(lower) || fields.has(lower) || leafFields.has(lower)) {
        continue;
      }
      if ((template.dataSources?.length ?? 0) > 0 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(fieldPath)) {
        diagnostics.push(diagnosticAt(expression, `Unknown field: {${fieldPath}}`, match.index, match[0].length, 'warning'));
      }
      continue;
    }

    const prefix = lower.split('.')[0];
    if (runtimePrefixes.has(prefix)) {
      if (['parameters', 'parameter', 'params'].includes(prefix) && (template.parameters?.length ?? 0) > 0 && !fields.has(lower)) {
        diagnostics.push(diagnosticAt(expression, `Unknown parameter: {${fieldPath}}`, match.index, match[0].length, 'warning'));
      }
      continue;
    }
    if (!fields.has(lower)) {
      diagnostics.push(diagnosticAt(expression, `Unknown field: {${fieldPath}}`, match.index, match[0].length));
    }
  }

  return diagnostics;
}
