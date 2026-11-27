import type { App, Plugin } from 'vue';
import { ReportDesigner } from './ReportDesigner';
import { ReportViewer } from './ReportViewer';

export interface ReportDesignerPluginOptions {
  prefix?: string;
}

export const ReportDesignerPlugin: Plugin<[ReportDesignerPluginOptions?]> = {
  install(app: App, options: ReportDesignerPluginOptions = {}) {
    const prefix = options.prefix ?? '';
    app.component(`${prefix}ReportViewer`, ReportViewer);
    app.component(`${prefix}ReportDesigner`, ReportDesigner);
  },
};
