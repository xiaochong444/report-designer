import type {
  BorderConfig,
  ChartAggregateMode,
  ChartAxesConfig,
  ChartBinding,
  ChartDataPoint,
  ChartLabelConfig,
  ChartLegendConfig,
  ChartLegendPosition,
  ChartPlotOptions,
  ChartThemeConfig,
  ChartTitleConfig,
  ChartType,
  FontConfig,
  Padding,
  PageBorder,
  PageWatermark,
  ReportFont,
  TableColumn,
  TextFormatConfig,
} from '../template-model/types';
import type { EventLogEntry } from '../event-engine/types';

export interface RenderBookmark {
  title: string;
  pageNumber: number;
  y: number;
  componentId?: string;
}

export interface RenderDocument {
  pages: RenderPage[];
  fonts?: ReportFont[];
  eventLogs?: EventLogEntry[];
  bookmarks?: RenderBookmark[];
}

export interface RenderPage {
  id: string;
  pageNumber: number;
  totalPages: number;
  width: number;
  height: number;
  backgroundColor?: string;
  watermark?: PageWatermark;
  pageBorder?: PageBorder;
  items: RenderBandBox[];
}

export interface RenderBandBox {
  id: string;
  bandId: string;
  bandType: string;
  x: number;
  y: number;
  width: number;
  height: number;
  backgroundColor?: string;
  components: RenderComponentBox[];
  overflow?: boolean;
}

export interface RenderStyle {
  font?: FontConfig;
  border?: BorderConfig;
  backgroundColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  padding?: Padding;
  format?: TextFormatConfig;
  canGrow?: boolean;
  canShrink?: boolean;
  wrap?: boolean;
  /** 布局时采用的行盒高度，渲染端必须用同一值，否则预览/PDF 会与分页结果不一致 */
  lineHeightMm?: number;
  /** 行盒顶部到文字基线的距离 */
  ascentMm?: number;
  lineHeight?: number;
  letterSpacing?: number;
  shrinkFontToFit?: boolean;
}

export interface RenderInteraction {
  sortField?: string;
  drillDownPageId?: string;
  drillDownParameters?: Record<string, unknown>;
  hyperlink?: string;
}

export interface RenderComponentBase {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style?: RenderStyle;
  overflow?: boolean;
  rotation?: number;
  opacity?: number;
  processingDuplicates?: 'none' | 'merge' | 'hide';
  sourceComponentId?: string;
  bookmark?: string;
  interaction?: RenderInteraction;
}

export interface RenderContainerBase extends RenderComponentBase {
  children: RenderComponentBox[];
}

export interface RenderText extends RenderComponentBase {
  type: 'text';
  content: string;
}

export interface RenderImage extends RenderComponentBase {
  type: 'image';
  src: string;
  fitMode?: 'fill' | 'contain' | 'cover' | 'stretch';
}

export interface RenderChart extends RenderComponentBase {
  type: 'chart';
  chartType: ChartType;
  data: ChartDataPoint[];
  rawData: Record<string, unknown>[];
  binding: ChartBinding;
  title?: string;
  subtitle?: string;
  showLegend: boolean;
  legendPosition: ChartLegendPosition;
  showAxes: boolean;
  showGrid: boolean;
  showLabels: boolean;
  labelType?: 'name' | 'value' | 'percent' | 'name-value';
  axisTitleX?: string;
  axisTitleY?: string;
  axisLabelRotation?: number;
  titleConfig?: ChartTitleConfig;
  legendConfig?: ChartLegendConfig;
  axesConfig?: ChartAxesConfig;
  labelsConfig?: ChartLabelConfig;
  theme?: ChartThemeConfig;
  plotOptions?: ChartPlotOptions;
  aggregate: ChartAggregateMode;
  imageDataUrl?: string;
  emptyMessage?: string;
}

export interface RenderRichText extends RenderComponentBase {
  type: 'richtext';
  html: string;
}

export interface RenderLine extends RenderComponentBase {
  type: 'line';
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
  lineColor?: string;
  lineWidth?: number;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
}

export interface RenderShape extends RenderComponentBase {
  type: 'shape';
  shapeType?: 'rectangle' | 'ellipse' | 'roundRect' | 'triangle';
  fillColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
}

export interface RenderCheckbox extends RenderComponentBase {
  type: 'checkbox';
  checked: boolean;
  label?: string;
  foregroundColor?: string;
  font?: FontConfig;
}

export interface RenderBarcode extends RenderComponentBase {
  type: 'barcode';
  value: string;
  format?: string;
  showText?: boolean;
  foregroundColor?: string;
  font?: FontConfig;
}

export interface RenderQRCode extends RenderComponentBase {
  type: 'qrcode';
  value: string;
  format?: string;
  foregroundColor?: string;
}

export interface RenderTableCell {
  row: number;
  column: number;
  content: string;
  field?: string;
  rowSpan: number;
  colSpan: number;
  height: number;
  style?: RenderStyle;
}

export interface RenderTable extends RenderComponentBase {
  type: 'table';
  columns: TableColumn[];
  rows: RenderTableCell[][];
  showBorder: boolean;
}

export interface RenderCrossTab extends RenderComponentBase {
  type: 'crosstab';
  columnWidths: number[];
  rows: RenderTableCell[][];
  rowHeaderCount: number;
  colHeaderCount: number;
  showBorder: boolean;
}

export interface RenderSparkline extends RenderComponentBase {
  type: 'sparkline';
  sparklineType: 'line' | 'bar' | 'area' | 'winLoss';
  values: number[];
  lineColor?: string;
  fillColor?: string;
  highlightMaxColor?: string;
  highlightMinColor?: string;
  lineWidth?: number;
  showPoints?: boolean;
}

export interface RenderGauge extends RenderComponentBase {
  type: 'gauge';
  gaugeType: 'radial' | 'semicircle' | 'linear';
  value: number;
  min: number;
  max: number;
  target?: number;
  label?: string;
  unit?: string;
  accentColor?: string;
  trackColor?: string;
  warningThreshold?: number;
  dangerThreshold?: number;
  font?: FontConfig;
}

export interface RenderPanel extends RenderContainerBase {
  type: 'panel';
}

export interface RenderSubreport extends RenderContainerBase {
  type: 'subreport';
  templateUrl: string;
  missing: boolean;
}

export type RenderComponentBox =
  | RenderText
  | RenderImage
  | RenderChart
  | RenderRichText
  | RenderLine
  | RenderShape
  | RenderCheckbox
  | RenderBarcode
  | RenderQRCode
  | RenderTable
  | RenderCrossTab
  | RenderSparkline
  | RenderGauge
  | RenderPanel
  | RenderSubreport
  | RenderComponentBase;
