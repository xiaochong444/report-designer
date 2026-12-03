import { tokenize } from './lexer';
import { parse } from './parser';
import type { ASTNode, LiteralNode, FieldRefNode, BinaryOpNode, UnaryOpNode, FunctionCallNode } from './ast';
import { ASTNodeType } from './ast';
import type { DataContext } from '../template-model/types';
import { evaluateReportFunction } from './report-functions';

/** Evaluation context extends DataContext with current row data */
export interface EvalContext {
  /** Field value resolver: given source.field path, return the value */
  resolveField: (source: string, field: string) => any;
  /** Current row index (0-based) */
  rowIndex?: number;
  /** Optional variables map */
  variables?: Record<string, any>;
  /** Optional host-provided function registry */
  functions?: Record<string, BuiltinFunction>;
  /** Optional report runtime for aggregate and page functions */
  reportRuntime?: ReportFunctionRuntime;
}

/** Built-in function registry */
export type BuiltinFunction = (args: any[], ctx: EvalContext) => any;
export const builtinFunctions: Record<string, BuiltinFunction> = {};

export interface ReportFunctionRuntime {
  pageNumber?: number;
  totalPages?: number;
  evaluateFunction: (functionName: string, args: any[], ctx: EvalContext) => any;
}

function reg(name: string, fn: BuiltinFunction) {
  builtinFunctions[name.toUpperCase()] = fn;
}

// ---- Utility functions ----

function toNumber(v: any): number {
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}

function toString(v: any): string {
  if (v === null || v === undefined) return '';
  return String(v);
}

function isNumeric(v: any): boolean {
  return !Number.isNaN(Number(v)) && v !== null && v !== undefined && v !== '';
}

function coerceCompare(a: any, b: any): [any, any] {
  if (isNumeric(a) && isNumeric(b)) return [toNumber(a), toNumber(b)];
  return [toString(a), toString(b)];
}

function evalArg(arg: ASTNode, ctx: EvalContext): any {
  return evaluate(arg, ctx);
}

function evalNumericArg(arg: ASTNode, ctx: EvalContext): number {
  return toNumber(evalArg(arg, ctx));
}

const RUNTIME_AGGREGATE_FUNCTIONS = new Set(['SUM', 'AVG', 'MIN', 'MAX', 'COUNT', 'COUNTDISTINCT', 'SUMIF', 'COUNTIF', 'RUNNINGSUM']);

// ---- Built-in Functions ----

reg('IF', (args, ctx) => {
  if (args.length !== 3) throw new Error('IF requires exactly 3 arguments');
  return args[0] ? args[1] : args[2];
});

reg('IIF', (args, ctx) => {
  if (args.length !== 3) throw new Error('IIF requires exactly 3 arguments');
  return args[0] ? args[1] : args[2];
});

reg('ISNULL', (args, ctx) => {
  if (args.length < 1) throw new Error('ISNULL requires at least 1 argument');
  return args[0] === null || args[0] === undefined;
});

reg('COALESCE', (args, ctx) => {
  for (const arg of args) {
    if (arg !== null && arg !== undefined) return arg;
  }
  return null;
});

reg('SUM', (args, ctx) => {
  return evaluateReportFunction('SUM', args, ctx, (scalarArgs) => scalarArgs.reduce((acc, v) => acc + toNumber(v), 0));
});

reg('AVG', (args, ctx) => {
  return evaluateReportFunction('AVG', args, ctx, (scalarArgs) => {
    if (scalarArgs.length === 0) return 0;
    return scalarArgs.reduce((acc, v) => acc + toNumber(v), 0) / scalarArgs.length;
  });
});

reg('MIN', (args, ctx) => {
  return evaluateReportFunction('MIN', args, ctx, (scalarArgs) => {
    if (scalarArgs.length === 0) return null;
    return Math.min(...scalarArgs.map(toNumber));
  });
});

reg('MAX', (args, ctx) => {
  return evaluateReportFunction('MAX', args, ctx, (scalarArgs) => {
    if (scalarArgs.length === 0) return null;
    return Math.max(...scalarArgs.map(toNumber));
  });
});

reg('COUNT', (args, ctx) => {
  return evaluateReportFunction('COUNT', args, ctx, (scalarArgs) => scalarArgs.filter(v => v !== null && v !== undefined).length);
});

reg('COUNTDISTINCT', (args, ctx) => {
  return evaluateReportFunction('COUNTDISTINCT', args, ctx, (scalarArgs) => new Set(scalarArgs.filter(v => v !== null && v !== undefined)).size);
});

reg('SUMIF', (args, ctx) => {
  return evaluateReportFunction('SUMIF', args, ctx, () => 0);
});

reg('COUNTIF', (args, ctx) => {
  return evaluateReportFunction('COUNTIF', args, ctx, () => 0);
});

reg('RUNNINGSUM', (args, ctx) => {
  return evaluateReportFunction('RUNNINGSUM', args, ctx, () => 0);
});

reg('PAGE', (args, ctx) => {
  return evaluateReportFunction('PAGE', args, ctx, () => 1);
});

reg('TOTALPAGES', (args, ctx) => {
  return evaluateReportFunction('TOTALPAGES', args, ctx, () => 1);
});

reg('RMBUPPER', (args, ctx) => {
  return evaluateReportFunction('RMBUPPER', args, ctx, () => '');
});

reg('ROUND', (args, ctx) => {
  const v = toNumber(args[0]);
  const d = args.length > 1 ? toNumber(args[1]) : 0;
  const factor = Math.pow(10, d);
  return Math.round(v * factor) / factor;
});

reg('CEIL', (args, ctx) => {
  return Math.ceil(toNumber(args[0]));
});

reg('FLOOR', (args, ctx) => {
  return Math.floor(toNumber(args[0]));
});

reg('ABS', (args, ctx) => {
  return Math.abs(toNumber(args[0]));
});

reg('POWER', (args, ctx) => {
  return Math.pow(toNumber(args[0]), toNumber(args[1]));
});

reg('SQRT', (args, ctx) => {
  return Math.sqrt(toNumber(args[0]));
});

reg('MAXVALUE', (args, ctx) => {
  return Math.max(...args.map(toNumber));
});

reg('MINVALUE', (args, ctx) => {
  return Math.min(...args.map(toNumber));
});

reg('CONCAT', (args, ctx) => {
  return args.map(toString).join('');
});

reg('LEN', (args, ctx) => {
  return toString(args[0]).length;
});

reg('UPPER', (args, ctx) => {
  return toString(args[0]).toUpperCase();
});

reg('LOWER', (args, ctx) => {
  return toString(args[0]).toLowerCase();
});

reg('CONTAINS', (args, ctx) => {
  return toString(args[0]).includes(toString(args[1]));
});

reg('STARTSWITH', (args, ctx) => {
  return toString(args[0]).startsWith(toString(args[1]));
});

reg('ENDSWITH', (args, ctx) => {
  return toString(args[0]).endsWith(toString(args[1]));
});

reg('TRIM', (args, ctx) => {
  return toString(args[0]).trim();
});

reg('SUBSTRING', (args, ctx) => {
  const str = toString(args[0]);
  const start = toNumber(args[1]);
  if (args.length > 2) {
    const len = toNumber(args[2]);
    return str.substring(start, start + len);
  }
  return str.substring(start);
});

reg('LEFT', (args, ctx) => {
  return toString(args[0]).slice(0, Math.max(0, toNumber(args[1])));
});

reg('RIGHT', (args, ctx) => {
  const str = toString(args[0]);
  const count = Math.max(0, toNumber(args[1]));
  return str.slice(Math.max(0, str.length - count));
});

reg('REPLACE', (args, ctx) => {
  return toString(args[0]).split(toString(args[1])).join(toString(args[2]));
});

reg('INDEXOF', (args, ctx) => {
  return toString(args[0]).indexOf(toString(args[1]));
});

reg('FORMAT', (args, ctx) => {
  const pattern = toString(args[0]);
  const value = args[1];
  if (pattern.toUpperCase().startsWith('N')) {
    const parsed = parseInt(pattern.substring(1), 10);
    const decimals = Number.isNaN(parsed) ? 2 : Math.max(0, parsed);
    return Number(value).toFixed(decimals);
  }
  if (pattern.toUpperCase() === 'C') {
    return '$' + Number(value).toFixed(2);
  }
  if (pattern.toUpperCase() === 'P') {
    return (Number(value) * 100).toFixed(1) + '%';
  }
  if (pattern.toUpperCase() === 'D') {
    return new Date(value).toLocaleDateString();
  }
  if (pattern.toUpperCase() === 'T') {
    return new Date(value).toLocaleTimeString();
  }
  if (pattern.toUpperCase() === 'BOOL') {
    return Boolean(value) ? 'Yes' : 'No';
  }
  if (pattern.toUpperCase() === 'CN_DATE') {
    const date = new Date(value);
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return toString(value);
});

reg('TOSTRING', (args, ctx) => {
  return toString(args[0]);
});

reg('TONUMBER', (args, ctx) => {
  return toNumber(args[0]);
});

reg('ISNUMBER', (args, ctx) => {
  return isNumeric(args[0]);
});

reg('ISDATE', (args, ctx) => {
  return !Number.isNaN(new Date(args[0]).getTime());
});

reg('ISEMPTY', (args, ctx) => {
  return args[0] === null || args[0] === undefined || args[0] === '';
});

reg('NOW', (args, ctx) => {
  return new Date();
});

reg('TODAY', (args, ctx) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
});

reg('ROWINDEX', (args, ctx) => {
  return ctx.rowIndex ?? 0;
});

reg('YEAR', (args, ctx) => {
  return new Date(args[0]).getFullYear();
});

reg('MONTH', (args, ctx) => {
  return new Date(args[0]).getMonth() + 1;
});

reg('DAY', (args, ctx) => {
  return new Date(args[0]).getDate();
});

reg('DATEFORMAT', (args, ctx) => {
  const date = new Date(args[0]);
  const pattern = toString(args[1]) || 'yyyy-MM-dd';
  return pattern
    .replace(/yyyy/g, String(date.getFullYear()))
    .replace(/MM/g, String(date.getMonth() + 1).padStart(2, '0'))
    .replace(/dd/g, String(date.getDate()).padStart(2, '0'))
    .replace(/HH/g, String(date.getHours()).padStart(2, '0'))
    .replace(/mm/g, String(date.getMinutes()).padStart(2, '0'))
    .replace(/ss/g, String(date.getSeconds()).padStart(2, '0'));
});

reg('DATEADD', (args, ctx) => {
  const date = new Date(args[0]);
  const unit = toString(args[1]).toLowerCase();
  const amount = toNumber(args[2]);
  switch (unit) {
    case 'year': date.setFullYear(date.getFullYear() + amount); break;
    case 'month': date.setMonth(date.getMonth() + amount); break;
    case 'day': date.setDate(date.getDate() + amount); break;
    case 'hour': date.setHours(date.getHours() + amount); break;
    case 'minute': date.setMinutes(date.getMinutes() + amount); break;
    case 'second': date.setSeconds(date.getSeconds() + amount); break;
    default: throw new Error(`Unknown date unit: ${unit}`);
  }
  return date;
});

reg('DATEDIFF', (args, ctx) => {
  const d1 = new Date(args[0]).getTime();
  const d2 = new Date(args[1]).getTime();
  const unit = toString(args[2]).toLowerCase();
  const diffMs = Math.abs(d2 - d1);
  switch (unit) {
    case 'day': return Math.floor(diffMs / (1000 * 60 * 60 * 24));
    case 'hour': return Math.floor(diffMs / (1000 * 60 * 60));
    case 'minute': return Math.floor(diffMs / (1000 * 60));
    case 'second': return Math.floor(diffMs / 1000);
    default: throw new Error(`Unknown date unit: ${unit}`);
  }
});

// ---- Extended Stimulsoft-Compatible Functions ----

reg('SWITCH', (args) => {
  if (args.length < 3) return null;
  const target = args[0];
  for (let i = 1; i + 1 < args.length; i += 2) {
    const [a, b] = coerceCompare(target, args[i]);
    if (a === b) return args[i + 1];
  }
  return args.length % 2 === 0 ? args[args.length - 1] : null;
});

reg('DEFAULT', (args) => {
  const val = args[0];
  return val === null || val === undefined || val === '' ? args[1] : val;
});

reg('IN', (args) => {
  if (args.length < 2) return false;
  const target = args[0];
  for (let i = 1; i < args.length; i += 1) {
    const [a, b] = coerceCompare(target, args[i]);
    if (a === b) return true;
  }
  return false;
});

reg('BETWEEN', (args) => {
  if (args.length < 3) return false;
  const v = toNumber(args[0]);
  return v >= toNumber(args[1]) && v <= toNumber(args[2]);
});

reg('CLAMP', (args) => {
  const v = toNumber(args[0]);
  const lo = toNumber(args[1]);
  const hi = toNumber(args[2]);
  return Math.max(lo, Math.min(hi, v));
});

reg('SIGN', (args) => Math.sign(toNumber(args[0])));

reg('MOD', (args) => {
  const d = toNumber(args[1]);
  return d === 0 ? null : toNumber(args[0]) % d;
});

reg('PADLEFT', (args) => toString(args[0]).padStart(Math.max(0, toNumber(args[1])), toString(args[2] ?? ' ')));

reg('PADRIGHT', (args) => toString(args[0]).padEnd(Math.max(0, toNumber(args[1])), toString(args[2] ?? ' ')));

reg('REPEAT', (args) => toString(args[0]).repeat(Math.max(0, Math.min(1000, Math.floor(toNumber(args[1]))))));

reg('SPLIT', (args) => {
  const parts = toString(args[0]).split(toString(args[1] ?? ','));
  if (args.length >= 3) {
    const idx = Math.floor(toNumber(args[2]));
    return parts[idx] ?? '';
  }
  return parts;
});

reg('REGEXMATCH', (args) => {
  try {
    return new RegExp(toString(args[1]), toString(args[2] ?? '')).test(toString(args[0]));
  } catch {
    return false;
  }
});

reg('REGEXREPLACE', (args) => {
  try {
    return toString(args[0]).replace(new RegExp(toString(args[1]), toString(args[3] ?? 'g')), toString(args[2] ?? ''));
  } catch {
    return toString(args[0]);
  }
});

reg('FORMATNUMBER', (args) => {
  const num = toNumber(args[0]);
  const decimals = args.length > 1 ? Math.max(0, Math.min(10, Math.floor(toNumber(args[1])))) : 2;
  return num.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
});

reg('FORMATPERCENT', (args) => {
  const num = toNumber(args[0]);
  const decimals = args.length > 1 ? Math.max(0, Math.min(6, Math.floor(toNumber(args[1])))) : 1;
  return (num * 100).toFixed(decimals) + '%';
});

reg('WEEKDAY', (args) => new Date(args[0]).getDay());

reg('QUARTER', (args) => Math.floor(new Date(args[0]).getMonth() / 3) + 1);

reg('HOUR', (args) => new Date(args[0]).getHours());

reg('MINUTE', (args) => new Date(args[0]).getMinutes());

reg('SECOND', (args) => new Date(args[0]).getSeconds());

reg('MEDIAN', (args) => {
  const flat = args.flat().filter(isNumeric).map(toNumber).sort((a, b) => a - b);
  if (flat.length === 0) return 0;
  const mid = Math.floor(flat.length / 2);
  return flat.length % 2 === 0 ? (flat[mid - 1] + flat[mid]) / 2 : flat[mid];
});

reg('STDEV', (args) => {
  const flat = args.flat().filter(isNumeric).map(toNumber);
  if (flat.length < 2) return 0;
  const mean = flat.reduce((s, n) => s + n, 0) / flat.length;
  const variance = flat.reduce((s, n) => s + (n - mean) ** 2, 0) / (flat.length - 1);
  return Math.sqrt(variance);
});

// ---- Core Evaluator ----

export function evaluate(node: ASTNode, ctx: EvalContext): any {
  switch (node.type) {
    case ASTNodeType.Literal:
      return (node as LiteralNode).value;

    case ASTNodeType.FieldRef: {
      const fr = node as FieldRefNode;
      const fieldValue = ctx.resolveField(fr.source, fr.field);
      if (fieldValue !== undefined) {
        return fieldValue;
      }
      if (!fr.source && ctx.variables && Object.prototype.hasOwnProperty.call(ctx.variables, fr.field)) {
        return ctx.variables[fr.field];
      }
      return fieldValue;
    }

    case ASTNodeType.BinaryOp: {
      const bin = node as BinaryOpNode;
      const left = evalArg(bin.left, ctx);
      const right = evalArg(bin.right, ctx);
      return evalBinaryOp(bin.operator, left, right);
    }

    case ASTNodeType.UnaryOp: {
      const un = node as UnaryOpNode;
      const val = evalArg(un.operand, ctx);
      return evalUnaryOp(un.operator, val);
    }

    case ASTNodeType.FunctionCall: {
      const fn = node as FunctionCallNode;
      const fnName = fn.name.toUpperCase();
      const args = ctx.reportRuntime && RUNTIME_AGGREGATE_FUNCTIONS.has(fnName)
        ? fn.args.map(a => aggregateArgValue(a, ctx))
        : fn.args.map(a => evalArg(a, ctx));
      const fnImpl = ctx.functions?.[fnName] ?? builtinFunctions[fnName];
      if (!fnImpl) {
        throw new Error(`Unknown function: ${fn.name}`);
      }
      return fnImpl(args, ctx);
    }

    default:
      throw new Error(`Unknown AST node type: ${(node as any).type}`);
  }
}

function aggregateArgValue(arg: ASTNode, ctx: EvalContext): any {
  if (arg.type === ASTNodeType.FieldRef) {
    const fieldRef = arg as FieldRefNode;
    return fieldRef.source ? `{${fieldRef.source}.${fieldRef.field}}` : `{${fieldRef.field}}`;
  }
  return evalArg(arg, ctx);
}

function isNonNumericString(val: unknown): boolean {
  return typeof val === 'string' && val.trim() !== '' && Number.isNaN(Number(val));
}

function evalBinaryOp(op: string, left: any, right: any): any {
  // Arithmetic / string concatenation operators
  if (op === '+') {
    if (isNonNumericString(left) || isNonNumericString(right)) {
      return `${left ?? ''}${right ?? ''}`;
    }
    return toNumber(left) + toNumber(right);
  }
  if (op === '-') return toNumber(left) - toNumber(right);
  if (op === '*') return toNumber(left) * toNumber(right);
  if (op === '/') {
    const r = toNumber(right);
    if (r === 0) return null;
    return toNumber(left) / r;
  }
  if (op === '%') {
    const r = toNumber(right);
    if (r === 0) return null;
    return toNumber(left) % r;
  }

  // Comparison operators
  if (op === '=' || op === '==') {
    const [a, b] = coerceCompare(left, right);
    return a === b;
  }
  if (op === '!=') {
    const [a, b] = coerceCompare(left, right);
    return a !== b;
  }
  if (op === '>') {
    const [a, b] = coerceCompare(left, right);
    return a > b;
  }
  if (op === '<') {
    const [a, b] = coerceCompare(left, right);
    return a < b;
  }
  if (op === '>=') {
    const [a, b] = coerceCompare(left, right);
    return a >= b;
  }
  if (op === '<=') {
    const [a, b] = coerceCompare(left, right);
    return a <= b;
  }

  // Logical operators
  if (op === 'AND') return Boolean(left) && Boolean(right);
  if (op === 'OR') return Boolean(left) || Boolean(right);

  throw new Error(`Unknown binary operator: ${op}`);
}

function evalUnaryOp(op: string, val: any): any {
  if (op === 'NOT') return !Boolean(val);
  if (op === '-') return -toNumber(val);
  if (op === '+') return +toNumber(val);
  throw new Error(`Unknown unary operator: ${op}`);
}

/** Convenience: tokenize + parse + evaluate */
export function evalExpression(
  expression: string,
  resolveField: (source: string, field: string) => any,
  rowIndex?: number,
  variables?: Record<string, any>,
  reportRuntime?: ReportFunctionRuntime,
  functions?: Record<string, BuiltinFunction>,
): any {
  const tokens = tokenize(expression);
  const ast = parse(tokens);
  return evaluate(ast, { resolveField, rowIndex, variables, reportRuntime, functions });
}
