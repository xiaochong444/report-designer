import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';

export default defineConfig({
  root: path.resolve(__dirname),
  plugins: [vue()],
  resolve: {
    alias: {
      '@report-designer/chart/register': path.resolve(__dirname, '../chart/src/register.ts'),
      '@report-designer/chart': path.resolve(__dirname, '../chart/src'),
      '@report-designer/core': path.resolve(__dirname, '../core/src'),
      '@report-designer/designer': path.resolve(__dirname, '../designer/src'),
      '@report-designer/viewer': path.resolve(__dirname, '../viewer/src'),
      '@report-designer/vue': path.resolve(__dirname, '../vue/src'),
    },
  },
});
