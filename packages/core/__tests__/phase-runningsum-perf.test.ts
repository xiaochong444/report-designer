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
