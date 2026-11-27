import { vi } from 'vitest';

// jsdom 没有 canvas 实现，viewer 的文本度量器探测 2d context 时会打印 not-implemented 噪声。
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}

vi.mock('@visactor/vchart', () => ({
  default: class VChartMock {},
}));

vi.mock('@visactor/vdataset', () => ({}));

vi.mock('@visactor/vseed', () => {
  return {
    Builder: {
      from: (input: Record<string, any>) => ({
        build: () => ({
          type: input.chartType === 'donut' ? 'pie' : input.chartType === 'column' ? 'bar' : input.chartType,
          data: [{ id: input.chartType ?? 'mock', values: input.dataset ?? [] }],
          xField: input.xField,
          yField: input.yField,
          categoryField: input.categoryField,
          valueField: input.angleField ?? input.valueField,
          color: { range: ['#5B8FF9', '#5AD8A6', '#5D7092'] },
          animation: false,
        }),
      }),
    },
    registerAll: vi.fn(),
    registerLightTheme: vi.fn(),
    registerDarkTheme: vi.fn(),
    lightTheme: () => ({ config: {} }),
    darkTheme: () => ({ config: {} }),
    createTokenThemeConfig: (opts: unknown) => opts,
  };
});
