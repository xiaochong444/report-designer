import { vi } from 'vitest';

// jsdom 没有 canvas 实现，调用 getContext 会打印 not-implemented 噪声。
// 这里静默返回 null，让 viewer 的文本度量器退回 core 的启发式实现，保证测试结果确定。
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}

// Mock @visactor/vseed to avoid ESM module resolution issues in test environment.
// The real VSeed is only needed at runtime for actual chart rendering.
vi.mock('@visactor/vseed', () => {
  const mockBuilder = {
    build: () => {
      // Return a minimal VChart spec that satisfies the ISpec contract
      return {
        type: 'bar',
        data: [{ id: 'mock', values: [] }],
        color: { range: ['#5B8FF9', '#5AD8A6', '#5D7092'] },
        animation: false,
      };
    },
  };

  return {
    Builder: {
      from: () => mockBuilder,
    },
    registerAll: vi.fn(),
    registerLightTheme: vi.fn(),
    registerDarkTheme: vi.fn(),
    lightTheme: () => ({ config: {} }),
    darkTheme: () => ({ config: {} }),
    createTokenThemeConfig: (opts: any) => opts,
  };
});
