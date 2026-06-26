import React from 'react';
import { Viewer } from '@report-designer/viewer';
import type { RenderReportOptions, ReportTemplate } from '@report-designer/core';
import { Canvas } from '../Canvas';
import { useDesignerStore } from '../../store/designer-store';
import { useDesignerI18n } from '../../i18n';
import { resolveExpressionCatalog, type ExpressionCatalogExtensions } from '../../expression/expression-catalog';

interface DesignerCanvasFrameProps {
  subreports?: Record<string, ReportTemplate>;
  expressionExtensions?: ExpressionCatalogExtensions;
  expressionVariables?: RenderReportOptions['expressionVariables'];
  expressionFunctions?: RenderReportOptions['expressionFunctions'];
}

export const DesignerCanvasFrame: React.FC<DesignerCanvasFrameProps> = ({ subreports, expressionExtensions, expressionVariables, expressionFunctions }) => {
  const mode = useDesignerStore(s => s.mode);

  if (mode === 'preview') {
    return (
      <DesignerPreviewFrame
        subreports={subreports}
        expressionExtensions={expressionExtensions}
        expressionVariables={expressionVariables}
        expressionFunctions={expressionFunctions}
      />
    );
  }

  return (
    <main className="rd-canvas-frame" data-testid="designer-canvas-frame">
      <div className="rd-canvas-workspace">
        <Canvas />
      </div>
    </main>
  );
};

const DesignerPreviewFrame: React.FC<DesignerCanvasFrameProps> = ({ subreports, expressionExtensions, expressionVariables, expressionFunctions }) => {
  const { locale } = useDesignerI18n();
  const template = useDesignerStore(s => s.template);
  const dataSources = useDesignerStore(s => s.dataSources);
  const runtimeFunctions = React.useMemo(
    () => ({
      ...resolveExpressionCatalog(expressionExtensions).runtimeFunctions,
      ...(expressionFunctions ?? {}),
    }),
    [expressionExtensions, expressionFunctions],
  );

  return (
    <main className="rd-canvas-frame rd-canvas-frame-preview" data-testid="designer-canvas-frame">
      <div className="rd-preview-workspace">
        <Viewer
          template={template}
          data={dataSources}
          locale={locale}
          subreports={subreports}
          expressionVariables={expressionVariables}
          expressionFunctions={runtimeFunctions}
        />
      </div>
    </main>
  );
};
