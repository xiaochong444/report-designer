import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  root: path.resolve(__dirname),
  resolve: {
    alias: {
      '@report-designer/barcode/register': path.resolve(__dirname, '../barcode/src/register.ts'),
      '@report-designer/barcode': path.resolve(__dirname, '../barcode/src'),
      '@report-designer/chart/register': path.resolve(__dirname, '../chart/src/register.ts'),
      '@report-designer/chart': path.resolve(__dirname, '../chart/src'),
      '@report-designer/monaco/register': path.resolve(__dirname, '../monaco/src/register.ts'),
      '@report-designer/monaco': path.resolve(__dirname, '../monaco/src'),
      '@report-designer/core': path.resolve(__dirname, '../core/src'),
      '@report-designer/designer': path.resolve(__dirname, '../designer/src'),
      '@report-designer/viewer': path.resolve(__dirname, '../viewer/src'),
      '@example-shared': path.resolve(__dirname, '../example/src'),
    },
  },
});
