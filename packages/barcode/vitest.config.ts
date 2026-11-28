import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@report-designer/core': path.resolve(__dirname, '../core/src'),
      '@report-designer/viewer': path.resolve(__dirname, '../viewer/src'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
