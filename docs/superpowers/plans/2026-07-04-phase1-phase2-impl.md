# Phase 1-2 功能实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 4 个功能：RunningSum 前缀和优化、文本条件替换、左侧面板搜索一致性、模板导入 UI。

**Architecture:** 四个独立功能按顺序实施。RunningSum 优化在 `aggregate-runtime.ts` 内部引入前缀和缓存。文本条件替换扩展 `ConditionRule.overrides` 模型并在 `resolveText` 中增加覆盖逻辑。搜索一致性提取 `usePanelSearch` hook。模板导入新增 `template-open.ts` 模块并集成到 Ribbon。

**Tech Stack:** TypeScript, React 19, Ant Design 6, Zustand 5, Vitest, pnpm

## Global Constraints

- 不改变现有公共 API 签名（`AggregateRuntimeOptions`、`evaluateFunction` 等保持不变）
- 所有新功能需配套测试
- i18n 新增 key 需同时提供 zh-CN 和 en-US
- 遵循现有代码风格（camelCase 变量、PascalCase 组件、单引号、无分号可选但保持与周围代码一致）
- 测试文件位于 `packages/core/__tests__/` 和 `packages/designer/src/__tests__/`

---

## Task 1: RunningSum 前缀和缓存 — 测试先行

**Files:**
- Create: `packages/core/__tests__/phase-runningsum-perf.test.ts`

**Interfaces:**
- Consumes: `AggregateRuntime` from `packages/core/src/aggregate-engine/aggregate-runtime.ts`
- Produces: 测试用例覆盖前缀和缓存的正确性和性能

- [ ] **Step 1: 创建 RunningSum 性能测试文件**

```typescript
// packages/core/__tests__/phase-runningsum-perf.test.ts
import { describe, expect, it } from 'vitest';
import { AggregateRuntime, evalExpression } from '../src';

function makeRows(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    Name: `Row${i}`,
    Amount: (i + 1) * 10,
  }));
}

describe('RunningSum prefix-sum optimization', () => {
  it('returns correct running sum at each row index', () => {
    const rows = makeRows(5);
    const runtime = new AggregateRuntime({ rowsByBand: { data: rows } });

    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 0,
    })).toBe(10);     // 10
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 1,
    })).toBe(30);     // 10+20
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 2,
    })).toBe(60);     // 10+20+30
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 3,
    })).toBe(100);    // 10+20+30+40
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 4,
    })).toBe(150);    // 10+20+30+40+50
  });

  it('returns 0 for empty data source', () => {
    const runtime = new AggregateRuntime({ rowsByBand: { data: [] } });

    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 0,
    })).toBe(0);
  });

  it('handles negative values in running sum', () => {
    const rows = [
      { Amount: 100 },
      { Amount: -30 },
      { Amount: 50 },
    ];
    const runtime = new AggregateRuntime({ rowsByBand: { data: rows } });

    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 0,
    })).toBe(100);
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 1,
    })).toBe(70);
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 2,
    })).toBe(120);
  });

  it('caches prefix sums across repeated calls with same expression', () => {
    const rows = makeRows(100);
    const runtime = new AggregateRuntime({ rowsByBand: { data: rows } });
    const ctx = { resolveField: () => null as any, rowIndex: 99 };

    // First call builds cache
    const first = runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], ctx);
    // Second call uses cache (should be fast, same result)
    const second = runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], ctx);

    expect(first).toBe(second);
  });

  it('performs well with large datasets (1000 rows)', () => {
    const rows = makeRows(1000);
    const runtime = new AggregateRuntime({ rowsByBand: { data: rows } });

    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
        resolveField: () => null, rowIndex: i,
      });
    }
    const elapsed = performance.now() - start;

    // With prefix sum, 1000 iterations should complete in < 100ms
    expect(elapsed).toBeLessThan(100);

    // Verify final value is correct: sum(10, 20, ..., 10000) = 5005000
    const finalResult = runtime.evaluateFunction('RUNNINGSUM', ['{data.Amount}'], {
      resolveField: () => null, rowIndex: 999,
    });
    expect(finalResult).toBe(5005000);
  });

  it('scopes running sum per data source expression', () => {
    const rows = [
      { A: 10, B: 100 },
      { A: 20, B: 200 },
      { A: 30, B: 300 },
    ];
    const runtime = new AggregateRuntime({ rowsByBand: { data: rows } });

    // Different expressions should have independent caches
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.A}'], {
      resolveField: () => null, rowIndex: 2,
    })).toBe(60);
    expect(runtime.evaluateFunction('RUNNINGSUM', ['{data.B}'], {
      resolveField: () => null, rowIndex: 2,
    })).toBe(600);
  });

  it('works through evalExpression with runtime delegation', () => {
    const rows = makeRows(3);
    const runtime = new AggregateRuntime({ rowsByBand: { data: rows } });

    expect(evalExpression('RUNNINGSUM({data.Amount})', () => null, 0, {}, runtime)).toBe(10);
    expect(evalExpression('RUNNINGSUM({data.Amount})', () => null, 1, {}, runtime)).toBe(30);
    expect(evalExpression('RUNNINGSUM({data.Amount})', () => null, 2, {}, runtime)).toBe(60);
  });
});
```

- [ ] **Step 2: 运行测试确认失败（性能测试会因 O(n²) 而过慢）**

Run: `npx vitest run packages/core/__tests__/phase-runningsum-perf.test.ts`
Expected: 功能测试 PASS（当前实现结果正确），性能测试 FAIL（elapsed > 100ms 或不确定）

- [ ] **Step 3: 提交测试文件**

```bash
git add packages/core/__tests__/phase-runningsum-perf.test.ts
git commit -m "test: add RunningSum prefix-sum performance tests"
```

---

## Task 2: RunningSum 前缀和缓存 — 实现

**Files:**
- Modify: `packages/core/src/aggregate-engine/aggregate-runtime.ts:32-35`

**Interfaces:**
- Consumes: `EvalContext` from expression-engine, existing `calculateRows` method
- Produces: 缓存加速的 RUNNINGSUM 实现

- [ ] **Step 1: 在 AggregateRuntime 中添加前缀和缓存**

修改 `packages/core/src/aggregate-engine/aggregate-runtime.ts`，在类中添加缓存字段和方法，并修改 RUNNINGSUM 分支：

```typescript
// 在类定义中添加缓存字段
export class AggregateRuntime implements AggregateRuntimeContract {
  readonly pageNumber: number;
  readonly totalPages: number;

  // 新增：前缀和缓存，key = `${bandName}::${expression}`
  private prefixCache = new Map<string, number[]>();

  constructor(private readonly options: AggregateRuntimeOptions) {
    this.pageNumber = options.pageNumber ?? 1;
    this.totalPages = options.totalPages ?? 1;
  }

  // ... existing calculate() and evaluateFunction() methods unchanged ...

  // 修改 evaluateFunction 中的 RUNNINGSUM 分支（原 lines 32-35）
  // 替换为：
  if (fnName === 'RUNNINGSUM') {
    const cacheKey = `${bandName}::${expression ?? ''}`;
    let prefixSums = this.prefixCache.get(cacheKey);
    if (!prefixSums) {
      prefixSums = this.buildPrefixSums(bandName, expression);
      this.prefixCache.set(cacheKey, prefixSums);
    }
    const idx = ctx.rowIndex ?? 0;
    return idx < prefixSums.length ? prefixSums[idx] : prefixSums[prefixSums.length - 1] ?? 0;
  }

  // 新增私有方法
  private buildPrefixSums(bandName: string, expression: string | undefined): number[] {
    const rows = this.options.rowsByBand[bandName] ?? [];
    const sums: number[] = [];
    let running = 0;
    for (let i = 0; i < rows.length; i++) {
      running += toNumber(this.evaluateRowExpression(expression, rows[i], i));
      sums.push(running);
    }
    return sums;
  }
}
```

完整的修改后 `evaluateFunction` 方法：

```typescript
  evaluateFunction(functionName: string, args: unknown[], ctx: EvalContext): unknown {
    const fnName = normalizeFunctionName(functionName);

    if (fnName === 'PAGE') return this.pageNumber;
    if (fnName === 'TOTALPAGES') return this.totalPages;

    const [bandName, expression, condition] = normalizeAggregateArgs(
      fnName,
      args,
      this.defaultBandName(),
      new Set(Object.keys(this.options.rowsByBand)),
    );

    if (fnName === 'RUNNINGSUM') {
      const cacheKey = `${bandName}::${expression ?? ''}`;
      let prefixSums = this.prefixCache.get(cacheKey);
      if (!prefixSums) {
        prefixSums = this.buildPrefixSums(bandName, expression);
        this.prefixCache.set(cacheKey, prefixSums);
      }
      const idx = ctx.rowIndex ?? 0;
      return idx < prefixSums.length ? prefixSums[idx] : prefixSums[prefixSums.length - 1] ?? 0;
    }

    return this.calculateRows(fnName, this.options.rowsByBand[bandName] ?? [], expression, condition);
  }

  private buildPrefixSums(bandName: string, expression: string | undefined): number[] {
    const rows = this.options.rowsByBand[bandName] ?? [];
    const sums: number[] = [];
    let running = 0;
    for (let i = 0; i < rows.length; i++) {
      running += toNumber(this.evaluateRowExpression(expression, rows[i], i));
      sums.push(running);
    }
    return sums;
  }
```

- [ ] **Step 2: 运行测试验证通过**

Run: `npx vitest run packages/core/__tests__/phase-runningsum-perf.test.ts`
Expected: 所有测试 PASS，性能测试 elapsed < 100ms

- [ ] **Step 3: 运行全部 core 测试确保无回归**

Run: `npx vitest run packages/core`
Expected: 所有测试 PASS（包括 `phase-2-aggregates.test.ts` 中的 RUNNINGSUM 测试）

- [ ] **Step 4: 提交**

```bash
git add packages/core/src/aggregate-engine/aggregate-runtime.ts
git commit -m "perf: RunningSum uses prefix-sum cache for O(n) evaluation"
```

---

## Task 3: 文本条件替换 — 核心模型与求值

**Files:**
- Modify: `packages/core/src/template-model/types.ts:56-80` (ConditionRule.overrides 类型)
- Modify: `packages/core/src/conditional-format/index.ts` (新增 evaluateConditionalText)
- Create: `packages/core/__tests__/phase-conditional-text.test.ts`

**Interfaces:**
- Consumes: `ConditionRule` from template-model, `evalExpression` from expression-engine
- Produces: `evaluateConditionalText(component, ctx)` 导出函数

- [ ] **Step 1: 创建条件文本替换测试**

```typescript
// packages/core/__tests__/phase-conditional-text.test.ts
import { describe, expect, it } from 'vitest';
import { evalExpression } from '../src';
import { evaluateConditionalText } from '../src/conditional-format';
import type { ConditionRule, TextComponent } from '../src/template-model/types';

const baseCtx = {
  resolveField: (source: string, field: string) => {
    if (source === 'data' && field === 'Status') return 'OK';
    if (source === 'data' && field === 'Amount') return 500;
    if (source === 'data' && field === 'Remark') return 'Express shipping';
    return null;
  },
  rowIndex: 0,
};

function makeTextComponent(conditions: ConditionRule[]): TextComponent {
  return {
    id: 't1',
    type: 'text',
    x: 0, y: 0, width: 50, height: 8,
    text: 'Default Text',
    font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
    textAlign: 'left',
    verticalAlign: 'top',
    border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
    canGrow: false,
    canShrink: false,
    conditions,
  } as TextComponent;
}

describe('Text conditional replacement', () => {
  it('returns undefined when no conditions match', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '{data.Amount} > 1000',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"High Value"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });

  it('returns replacement text when condition matches', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '{data.Status} = "OK"',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"已审核"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('已审核');
  });

  it('supports field references in textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '{data.Status} = "OK"',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '{data.Remark}' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('Express shipping');
  });

  it('supports function calls in textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: 'IF({data.Amount} > 100, "大额", "普通")' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('大额');
  });

  it('takes the last matching rule textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"First"' },
      },
      {
        id: 'r2',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"Second"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('Second');
  });

  it('respects breakIfTrue', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        breakIfTrue: true,
        overrides: { textExpression: '"First"' },
      },
      {
        id: 'r2',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"Second"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('First');
  });

  it('skips rules without textExpression', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { font: { bold: true } },  // no textExpression
      },
      {
        id: 'r2',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '"Matched"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBe('Matched');
  });

  it('returns undefined when textExpression is empty string', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: '' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });

  it('returns undefined on expression evaluation error', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: true,
        overrides: { textExpression: 'UNKNOWN_FUNC()' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });

  it('skips disabled rules', () => {
    const component = makeTextComponent([
      {
        id: 'r1',
        expression: '1 = 1',
        conditionType: 'expression',
        enabled: false,
        overrides: { textExpression: '"Should not appear"' },
      },
    ]);

    const result = evaluateConditionalText(component, baseCtx);
    expect(result).toBeUndefined();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run packages/core/__tests__/phase-conditional-text.test.ts`
Expected: FAIL — `evaluateConditionalText` 未导出

- [ ] **Step 3: 实现 evaluateConditionalText**

在 `packages/core/src/conditional-format/index.ts` 文件末尾新增：

```typescript
import { evalExpression } from '../expression-engine/evaluator';
import type { ReportComponent, ConditionRule } from '../template-model/types';

/**
 * Evaluates conditional text replacement for a component.
 * Returns the replacement text if a matching rule has a textExpression,
 * or undefined if no replacement applies.
 */
export function evaluateConditionalText(
  component: ReportComponent,
  ctx: EvalContext,
): string | undefined {
  const rules = component.conditions ?? [];
  let result: string | undefined;

  for (const rule of rules) {
    if (rule.enabled === false) continue;

    const textExpr = rule.overrides?.textExpression;
    if (!textExpr || textExpr === '') continue;

    if (!evaluateConditionRule(rule, ctx)) continue;

    try {
      const value = evalExpression(
        textExpr,
        ctx.resolveField,
        ctx.rowIndex,
        ctx.variables,
        ctx.reportRuntime,
        ctx.functions,
      );
      result = value != null ? String(value) : undefined;
    } catch {
      // Expression evaluation failed — skip this rule, don't break rendering
    }

    if (rule.breakIfTrue) break;
  }

  return result;
}
```

注意：`evalExpression` 的导入可能已存在（检查文件头部），如果已存在则不重复导入。

- [ ] **Step 4: 确认导出链完整**

`evaluateConditionalText` 已通过 `export function` 声明在 `packages/core/src/conditional-format/index.ts` 中。经验证，`packages/core/src/index.ts` 第 12 行已有 `export * from './conditional-format'`，导出链完整，无需修改。

- [ ] **Step 5: 运行测试验证通过**

Run: `npx vitest run packages/core/__tests__/phase-conditional-text.test.ts`
Expected: 所有测试 PASS

- [ ] **Step 6: 提交**

```bash
git add packages/core/src/conditional-format/index.ts packages/core/__tests__/phase-conditional-text.test.ts
git commit -m "feat: add evaluateConditionalText for conditional text replacement"
```

---

## Task 4: 文本条件替换 — 集成到 resolveText

**Files:**
- Modify: `packages/core/src/layout-engine/layout-band.ts:1236-1268` (resolveText 函数)

**Interfaces:**
- Consumes: `evaluateConditionalText` from conditional-format
- Produces: `resolveText` 在条件匹配时返回替换文本

- [ ] **Step 1: 添加集成测试**

在 `packages/core/__tests__/phase-conditional-text.test.ts` 中追加：

```typescript
import { renderReport } from '../src';
import { band, makeTemplate } from './phase-2-helpers';

describe('Text conditional replacement integration', () => {
  it('replaces text in rendered output when condition matches', () => {
    const template = makeTemplate([
      band('data', 'data', {
        height: 15,
        dataBand: { dataSourceId: 'employees' },
        components: [{
          id: 'status-text',
          type: 'text',
          x: 0, y: 0, width: 50, height: 8,
          text: '{employees.Name}',
          conditions: [
            {
              id: 'cr1',
              expression: '{employees.Name} = "A"',
              conditionType: 'expression',
              enabled: true,
              overrides: { textExpression: '"员工A（已确认）"' },
            },
          ],
          font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
          textAlign: 'left',
          verticalAlign: 'top',
          border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
          canGrow: false,
          canShrink: false,
        }],
      }),
    ]);

    const document = renderReport(template, {
      employees: [
        { Name: 'A' },
        { Name: 'B' },
      ],
    });

    const textContents = document.pages[0].items
      .filter(item => item.bandType === 'data')
      .flatMap(item => item.components)
      .map(c => c.content);

    expect(textContents).toEqual(['员工A（已确认）', 'B']);
  });

  it('preserves original text when no condition matches', () => {
    const template = makeTemplate([
      band('data', 'data', {
        height: 15,
        dataBand: { dataSourceId: 'employees' },
        components: [{
          id: 'static',
          type: 'text',
          x: 0, y: 0, width: 50, height: 8,
          text: '"Hello"',
          conditions: [
            {
              id: 'cr1',
              expression: '{employees.Name} = "Nobody"',
              conditionType: 'expression',
              enabled: true,
              overrides: { textExpression: '"Replaced"' },
            },
          ],
          font: { family: 'Arial', size: 10, bold: false, italic: false, underline: false, strikethrough: false, color: '#000000' },
          textAlign: 'left',
          verticalAlign: 'top',
          border: { style: 'none', width: 0, color: '#000000', sides: { top: false, right: false, bottom: false, left: false } },
          canGrow: false,
          canShrink: false,
        }],
      }),
    ]);

    const document = renderReport(template, {
      employees: [{ Name: 'A' }],
    });

    const content = document.pages[0].items
      .filter(item => item.bandType === 'data')
      .flatMap(item => item.components)
      .map(c => c.content);

    expect(content).toEqual(['Hello']);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run packages/core/__tests__/phase-conditional-text.test.ts`
Expected: 集成测试 FAIL — `resolveText` 尚未调用 `evaluateConditionalText`

- [ ] **Step 3: 修改 resolveText 调用 evaluateConditionalText**

在 `packages/core/src/layout-engine/layout-band.ts` 中：

1. 确保导入 `evaluateConditionalText`（在文件头部已有的 conditional-format import 旁添加）：

```typescript
import { applyConditionalFormatsToStyle, evaluateConditionalText } from '../conditional-format';
```

2. 修改 `resolveText` 函数（原 lines 1236-1268），在 `formatValue` 之后、return 之前，插入条件文本覆盖逻辑：

将原始 `resolveText` 修改为：

```typescript
function resolveText(
  component: TextComponent,
  context: RenderContext,
  rowsByBand: Record<string, Record<string, unknown>[]>,
  pageRowsByBand: Record<string, Record<string, unknown>[]>,
  execution?: EventExecutionState,
): string {
  // 事件覆盖优先级最高
  if (execution?.hasValue) {
    return formatValue(execution.value, component.format);
  }

  if (component.text.includes('{PageNumber}') || component.text.includes('{TotalPages}')) {
    return component.text;
  }

  if (!component.text.includes('{') && !component.text.includes('(') && !component.text.includes('=')) {
    // 静态文本也需要检查条件替换
    const conditionalText = evaluateConditionalText(component, {
      resolveField: (source, field) => resolveField(context, source, field),
      rowIndex: context.rowIndex,
      variables: expressionVariables(context),
      functions: context.expressionFunctions,
      reportRuntime: new AggregateRuntime({
        rowsByBand: context.rowsByBand ?? rowsByBand,
        pageRowsByBand,
        defaultDataSourceId: context.dataSourceId,
      }),
    });
    if (conditionalText !== undefined) {
      return conditionalText;
    }
    return component.text;
  }

  try {
    const evalCtx = {
      resolveField: (source: string, field: string) => resolveField(context, source, field),
      rowIndex: context.rowIndex,
      variables: expressionVariables(context),
      functions: context.expressionFunctions,
      reportRuntime: new AggregateRuntime({
        rowsByBand: context.rowsByBand ?? rowsByBand,
        pageRowsByBand,
        defaultDataSourceId: context.dataSourceId,
      }),
    };

    // 检查条件文本替换
    const conditionalText = evaluateConditionalText(component, evalCtx);
    if (conditionalText !== undefined) {
      return formatValue(conditionalText, component.format);
    }

    const value = evalExpression(
      component.text,
      evalCtx.resolveField,
      evalCtx.rowIndex,
      evalCtx.variables,
      evalCtx.reportRuntime,
      evalCtx.functions,
    );
    return formatValue(value, component.format);
  } catch {
    return resolveTemplateValue(component.text, context, rowsByBand, pageRowsByBand);
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

Run: `npx vitest run packages/core/__tests__/phase-conditional-text.test.ts`
Expected: 所有测试 PASS

- [ ] **Step 5: 运行全部 core 测试确保无回归**

Run: `npx vitest run packages/core`
Expected: 所有测试 PASS

- [ ] **Step 6: 提交**

```bash
git add packages/core/src/layout-engine/layout-band.ts packages/core/__tests__/phase-conditional-text.test.ts
git commit -m "feat: integrate evaluateConditionalText into resolveText pipeline"
```

---

## Task 5: 文本条件替换 — 设计器 UI

**Files:**
- Modify: `packages/designer/src/i18n/messages.ts` (新增 i18n keys)
- Modify: `packages/designer/src/components/ConditionalFormatManager.tsx:260-328` (格式覆盖区域)

**Interfaces:**
- Consumes: `ConditionRule.overrides.textExpression` 字段, `updateRuleOverride` 函数 (line 93)
- Produces: 设计器 UI 中"替换文本"输入框

- [ ] **Step 1: 新增 i18n keys**

在 `packages/designer/src/i18n/messages.ts` 中：

1. 在 `DesignerMessageKey` 类型中添加新的 key（在最后一个 `conditionalFormat.*` key 之后）：

```typescript
| 'conditionalFormat.textReplacement'
| 'conditionalFormat.textReplacementPlaceholder'
```

2. 在 zh-CN messages 对象中添加（在现有 `conditionalFormat.*` 条目之后）：

```typescript
'conditionalFormat.textReplacement': '替换文本',
'conditionalFormat.textReplacementPlaceholder': '输入表达式或文本',
```

3. 在 en-US messages 对象中添加：

```typescript
'conditionalFormat.textReplacement': 'Replace text',
'conditionalFormat.textReplacementPlaceholder': 'Enter expression or text',
```

- [ ] **Step 2: 在条件格式编辑器中添加"替换文本"输入框**

在 `packages/designer/src/components/ConditionalFormatManager.tsx` 中，在格式化区域（lines 260-328）的 `</div>` (line 326) 之后、`</section>` (line 327) 之前，添加替换文本输入：

```tsx
                <div style={{ marginTop: 12 }}>
                  <Form layout="vertical" size="small">
                    <Form.Item label={ct('conditionalFormat.textReplacement')}>
                      <Input
                        aria-label={ct('conditionalFormat.textReplacement')}
                        value={(selectedRule.overrides?.textExpression as string) ?? ''}
                        onChange={event => updateRuleOverride(selectedRule, 'textExpression', event.target.value)}
                        placeholder={ct('conditionalFormat.textReplacementPlaceholder')}
                      />
                    </Form.Item>
                  </Form>
                </div>
```

此输入框对所有组件类型可见（因为条件格式管理是全局的，不区分目标组件类型）。`textExpression` 仅对文本类组件生效（由 core 的 `evaluateConditionalText` 控制——只在 `resolveText` 中调用）。

- [ ] **Step 3: 运行 designer 测试确保无回归**

Run: `npx vitest run packages/designer`
Expected: 所有测试 PASS

- [ ] **Step 4: 提交**

```bash
git add packages/designer/src/i18n/messages.ts packages/designer/src/components/ConditionalFormatManager.tsx
git commit -m "feat: add text replacement field to conditional format editor UI"
```

---

## Task 6: 左侧面板搜索一致性 — usePanelSearch Hook

**Files:**
- Create: `packages/designer/src/components/panels/usePanelSearch.ts`
- Create: `packages/designer/src/__tests__/usePanelSearch.test.ts` (或适当位置的测试)

**Interfaces:**
- Consumes: `PanelSearchBox` props 接口
- Produces: `usePanelSearch<T>(items, options)` hook

- [ ] **Step 1: 创建 usePanelSearch hook**

```typescript
// packages/designer/src/components/panels/usePanelSearch.ts
import { useState, useMemo, useRef, useEffect, useCallback } from 'react';

interface UsePanelSearchOptions<T> {
  matchFn: (item: T, normalizedQuery: string) => boolean;
  debounceMs?: number;
}

interface UsePanelSearchReturn<T> {
  query: string;
  setQuery: (value: string) => void;
  debouncedQuery: string;
  filteredItems: T[];
}

export function usePanelSearch<T>(
  items: T[],
  options: UsePanelSearchOptions<T>,
): UsePanelSearchReturn<T> {
  const { matchFn, debounceMs = 150 } = options;
  const [query, setQueryRaw] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setQuery = useCallback((value: string) => {
    setQueryRaw(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setDebouncedQuery(value.trim().toLowerCase());
    }, debounceMs);
  }, [debounceMs]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = debouncedQuery;
    if (!q) return items;
    return items.filter(item => matchFn(item, q));
  }, [items, debouncedQuery, matchFn]);

  return { query, setQuery, debouncedQuery, filteredItems };
}
```

- [ ] **Step 2: 运行编译检查**

Run: `npx tsc --noEmit -p packages/designer/tsconfig.json`
Expected: 无类型错误

- [ ] **Step 3: 提交**

```bash
git add packages/designer/src/components/panels/usePanelSearch.ts
git commit -m "feat: add usePanelSearch hook for unified panel search"
```

---

## Task 7: 左侧面板搜索一致性 — 接入三个 Tab

**Files:**
- Modify: `packages/designer/src/components/LeftPanel.tsx`

**Interfaces:**
- Consumes: `usePanelSearch` hook from Task 6
- Produces: 三个 tab 统一使用 hook 管理搜索

- [ ] **Step 1: ComponentPalette 接入 usePanelSearch**

在 `LeftPanel.tsx` 的 `ComponentPalette` 组件中（约 lines 80-219）：

替换原有的 `const [query, setQuery] = useState('');` 和手动过滤逻辑为：

```typescript
const { query, setQuery, filteredItems: filteredTypes } = usePanelSearch(
  COMPONENT_TYPES,
  {
    matchFn: (item, q) => {
      const label = t(item.labelKey as DesignerMessageKey).toLowerCase();
      return label.includes(q) || item.type.includes(q);
    },
  },
);
```

然后在渲染中用 `filteredTypes` 替代原来的内联 `.filter()` 结果。

- [ ] **Step 2: DataDictionary 接入 usePanelSearch**

在 `DataDictionary` 组件中（约 lines 310-463）：

替换原有的 `const [searchTerm, setSearchTerm] = useState('');` 和 `filterTreeNodes` 调用：

```typescript
const { query, setQuery, debouncedQuery } = usePanelSearch(
  baseTreeData,
  {
    matchFn: (node, q) => {
      const text = node.searchText ?? node.title ?? '';
      return text.toLowerCase().includes(q);
    },
  },
);

// 用 debouncedQuery 替代 normalizedSearchTerm
const filteredTree = debouncedQuery ? filterTreeNodes(baseTreeData, debouncedQuery) : baseTreeData;
const expandedKeys = debouncedQuery ? collectExpandableDictionaryKeys(filteredTree) : undefined;
```

- [ ] **Step 3: PageTree 接入 usePanelSearch**

在 `PageTree` 组件中（约 lines 640-854）：

替换原有的 `const [searchTerm, setSearchTerm] = useState('');`：

```typescript
const { query, setQuery, debouncedQuery } = usePanelSearch(
  allComponents,
  {
    matchFn: (comp, q) => {
      const componentName = comp.name?.trim() || getComponentNamePrefix(comp.type);
      return matchesSearch([componentName, comp.id, comp.type, getComponentNamePrefix(comp.type)], q)
        || tableStructureMatches(comp, q);
    },
  },
);

// 用 debouncedQuery 替代原来的 normalizedSearchTerm
```

- [ ] **Step 4: 运行 designer 测试确保无回归**

Run: `npx vitest run packages/designer`
Expected: 所有测试 PASS

- [ ] **Step 5: 手动验证**

在设计器中验证：
- 组件面板搜索：输入 "text"，只显示 Text 组件
- 数据字典搜索：输入 "sum"，展开包含 SUM 的节点
- 报表树搜索：输入组件名，高亮匹配节点

- [ ] **Step 6: 提交**

```bash
git add packages/designer/src/components/LeftPanel.tsx
git commit -m "refactor: unify panel search via usePanelSearch hook"
```

---

## Task 8: 模板导入 UI — 核心模块

**Files:**
- Create: `packages/designer/src/components/template-open.ts`

**Interfaces:**
- Consumes: `ReportTemplate` from core, `validateTemplate` from core schema, `loadTemplate` from store
- Produces: `openTemplate(loadTemplate, options)` 函数

- [ ] **Step 1: 确认 validateTemplate 的导出路径**

已验证：`validateTemplate` 在 `packages/core/src/template-model/schema.ts:13` 定义，通过 `template-model/index.ts:3` 导出，最终从 `@report-designer/core` 可用。导入语句：

```typescript
import { validateTemplate } from '@report-designer/core';
```

- [ ] **Step 2: 创建 template-open.ts**

```typescript
// packages/designer/src/components/template-open.ts
import { message, Modal } from 'antd';
import type { ReportTemplate } from '@report-designer/core';
import { validateTemplate } from '@report-designer/core';

export interface OpenTemplateOptions {
  hasUnsavedChanges?: boolean;
  confirmMessage?: string;
  invalidFileMessage?: string;
  parseErrorMessage?: string;
  invalidTemplateMessage?: string;
  fileTooLargeMessage?: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export function openTemplate(
  loadTemplate: (template: ReportTemplate) => void,
  options: OpenTemplateOptions = {},
): void {
  const {
    hasUnsavedChanges = false,
    confirmMessage = 'Current template has unsaved changes. Continue?',
    invalidFileMessage = 'Invalid file format. Please select a JSON file.',
    parseErrorMessage = 'Failed to parse JSON file.',
    invalidTemplateMessage = 'Invalid template format.',
    fileTooLargeMessage = 'File is too large (max 10MB).',
  } = options;

  const doOpen = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';

    input.addEventListener('change', async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;

      if (file.size > MAX_FILE_SIZE) {
        message.error(fileTooLargeMessage);
        input.remove();
        return;
      }

      try {
        const text = await file.text();

        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          message.error(parseErrorMessage);
          input.remove();
          return;
        }

        // Validate template structure using core schema validation
        const result = validateTemplate(parsed as ReportTemplate);
        if (!result.valid) {
          message.error(invalidTemplateMessage);
          input.remove();
          return;
        }

        loadTemplate(parsed as ReportTemplate);
      } catch {
        message.error(invalidFileMessage);
      } finally {
        input.remove();
      }
    });

    document.body.appendChild(input);
    input.click();
  };

  if (hasUnsavedChanges) {
    Modal.confirm({
      content: confirmMessage,
      okText: 'Yes',
      cancelText: 'No',
      onOk: doOpen,
    });
  } else {
    doOpen();
  }
}
```

- [ ] **Step 3: 编译检查**

Run: `npx tsc --noEmit -p packages/designer/tsconfig.json`
Expected: 无类型错误（或仅有预存的错误，不新增）

- [ ] **Step 4: 提交**

```bash
git add packages/designer/src/components/template-open.ts
git commit -m "feat: add template-open module for JSON file import"
```

---

## Task 9: 模板导入 UI — 集成到 Ribbon

**Files:**
- Modify: `packages/designer/src/components/ribbon/DesignerRibbon.tsx:134-136,306-312`
- Modify: `packages/designer/src/components/shell/DesignerShell.tsx` (快速访问工具栏)
- Modify: `packages/designer/src/i18n/messages.ts` (新增 i18n keys)

**Interfaces:**
- Consumes: `openTemplate` from template-open.ts, `loadTemplate` from designer-store
- Produces: Ribbon 和快速访问工具栏中的"打开"按钮

- [ ] **Step 1: 新增 i18n keys**

在 `packages/designer/src/i18n/messages.ts` 中：

1. `DesignerMessageKey` 类型添加：

```typescript
| 'ribbon.openTemplate'
```

2. zh-CN messages 添加：

```typescript
'ribbon.openTemplate': '打开',
```

3. en-US messages 添加：

```typescript
'ribbon.openTemplate': 'Open',
```

- [ ] **Step 2: DesignerRibbon 添加"打开"按钮**

在 `packages/designer/src/components/ribbon/DesignerRibbon.tsx` 中：

1. 添加导入：

```typescript
import { openTemplate } from '../template-open';
```

2. 在 `handleSave` 附近（约 line 134）添加：

```typescript
const handleOpen = () => {
  openTemplate(
    (template) => useDesignerStore.getState().loadTemplate(template),
    { hasUnsavedChanges: false },
  );
};
```

3. 在 Home tab 的 File group（约 lines 308-312）中，在 Save 按钮前添加 Open 按钮：

```tsx
<RibbonGroup title={t('ribbon.file')}>
  <Tooltip title={t('ribbon.openTemplate')}>
    <Button size="small" icon={<FolderOpenOutlined />} onClick={handleOpen} />
  </Tooltip>
  <Tooltip title={t('ribbon.saveTemplate')}>
    <Button size="small" icon={<SaveOutlined />} onClick={handleSave} />
  </Tooltip>
</RibbonGroup>
```

4. 确保导入 `FolderOpenOutlined` 图标：

```typescript
import { SaveOutlined, FolderOpenOutlined } from '@ant-design/icons';
```

- [ ] **Step 3: DesignerShell 快速访问工具栏同步添加**

在 `packages/designer/src/components/shell/DesignerShell.tsx` 中：

1. 添加导入：

```typescript
import { openTemplate } from '../template-open';
import { FolderOpenOutlined } from '@ant-design/icons';
```

2. 在 `QuickAccess` 组件中（约 line 284），在 `handleSave` 之后添加：

```typescript
const handleOpen = () => {
  openTemplate(
    (template) => useDesignerStore.getState().loadTemplate(template),
    { hasUnsavedChanges: false },
  );
};
```

3. 在 Save 按钮（line 295-296）之前添加 Open 按钮：

```tsx
<Tooltip title={t('shell.open')}>
  <Button size="small" type="text" icon={<FolderOpenOutlined />} onClick={handleOpen} />
</Tooltip>
```

4. 在 i18n 中补充 `'shell.open'` key：

zh-CN: `'shell.open': '打开'`
en-US: `'shell.open': 'Open'`

- [ ] **Step 4: 运行 designer 测试**

Run: `npx vitest run packages/designer`
Expected: 所有测试 PASS

- [ ] **Step 5: 手动验证**

在设计器中：
- 点击 Ribbon 的"打开"按钮 → 弹出文件选择器
- 选择一个有效 JSON 模板文件 → 设计器加载该模板
- 取消选择 → 无变化
- 选择无效文件 → 显示错误消息

- [ ] **Step 6: 提交**

```bash
git add packages/designer/src/components/ribbon/DesignerRibbon.tsx packages/designer/src/components/shell/DesignerShell.tsx packages/designer/src/i18n/messages.ts
git commit -m "feat: add Open Template button to Ribbon and quick access toolbar"
```

---

## Task 10: 最终验证

- [ ] **Step 1: 运行全部测试**

Run: `npx vitest run`
Expected: 所有测试 PASS（core + designer + viewer）

- [ ] **Step 2: TypeScript 编译检查**

Run: `npx tsc --noEmit`
Expected: 无类型错误

- [ ] **Step 3: 构建验证**

Run: `pnpm build`
Expected: 所有包构建成功

- [ ] **Step 4: 查看最终 git log**

Run: `git log --oneline -10`
Expected: 看到本次所有 commit
