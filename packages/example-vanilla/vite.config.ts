import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  root: path.resolve(__dirname),
  resolve: {
    alias: {
      '@report-designer/chart/register': path.resolve(__dirname, '../chart/src/register.ts'),
      '@report-designer/chart': path.resolve(__dirname, '../chart/src'),
      '@report-designer/core': path.resolve(__dirname, '../core/src'),
      '@report-designer/designer': path.resolve(__dirname, '../designer/src'),
      '@report-designer/viewer': path.resolve(__dirname, '../viewer/src'),
      '@example-shared': path.resolve(__dirname, '../example/src'),
    },
  },
});
