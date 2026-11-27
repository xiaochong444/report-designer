import type { Band } from '../template-model/types';
import type { BuiltinFunction } from '../expression-engine/evaluator';

export interface BandPlan {
  pageBands: {
    pageHeader: Band[];
    pageFooter: Band[];
    overlay: Band[];
  };
  reportBands: {
    reportTitle: Band[];
    reportSummary: Band[];
  };
  dataSections: DataSectionPlan[];
}

export interface DataSectionPlan {
  dataBand: Band;
  headers: Band[];
  groupPairs: Array<{ header: Band; footer?: Band }>;
  columnHeaders: Band[];
  columnFooters: Band[];
  footers: Band[];
  emptyDataBands?: Band[];
  childBandsByParentId?: Record<string, Band[]>;
  detailSections?: DataSectionPlan[];
}

export interface RenderContext {
  row?: Record<string, unknown>;
  rowIndex: number;
  line?: number;
  lineThrough?: number;
  groupLine?: number;
  dataSourceId?: string;
  groupValues: Record<string, unknown>;
  parentRow?: Record<string, unknown>;
  parentDataSourceId?: string;
  rowsByBand?: Record<string, Record<string, unknown>[]>;
  parameters?: Record<string, unknown>;
  expressionVariables?: Record<string, unknown>;
  expressionFunctions?: Record<string, BuiltinFunction>;
}

export type LogicalBandItem =
  | {
      kind: 'band';
      band: Band;
      context: RenderContext;
      repeatOnPageBreakBefore?: Band[];
    }
  | { kind: 'pageBreak'; reason: string };
