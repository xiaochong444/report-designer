import type { BandEventName, ComponentEventName, EventMap, PageEventName, ReportEventName } from '../event-engine/types';

export type Expression = string;

export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface FontConfig {
  family?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  color?: string;
}

export interface ReportFont {
  id: string;
  name: string;
  family: string;
  fallback?: string;
  source?: {
    url?: string;
    dataUrl?: string;
    format?: 'woff2' | 'woff' | 'truetype' | 'opentype';
  };
  builtin?: boolean;
}

export type RichTextDocument = Record<string, unknown>;

export interface BorderConfig {
  style: 'none' | 'solid' | 'dashed' | 'dotted' | 'double';
  width: number;
  color: string;
  sides: {
    top: boolean;
    right: boolean;
    bottom: boolean;
    left: boolean;
  };
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ConditionRule {
  id: string;
  expression: Expression;
  conditionType?: 'expression' | 'value';
  enabled?: boolean;
  breakIfTrue?: boolean;
  dataType?: 'string' | 'number' | 'date' | 'boolean' | 'expression';
  field?: Expression;
  operator?:
    | 'equalTo'
    | 'notEqualTo'
    | 'between'
    | 'notBetween'
    | 'greaterThan'
    | 'greaterThanOrEqualTo'
    | 'lessThan'
    | 'lessThanOrEqualTo'
    | 'containing'
    | 'notContaining'
    | 'beginningWith'
    | 'endingWith';
  value?: string | number | boolean;
  valueTo?: string | number | boolean;
  overrides: Record<string, any>;
}

export type TextFormatType = 'none' | 'text' | 'number' | 'currency' | 'date' | 'time' | 'dateTime' | 'percent' | 'boolean' | 'custom';
export type TextFormatNegativePattern = 'minus' | 'parentheses';
export type TextFormatPositivePattern = 'plain' | 'plus';
export type TextFormatSymbolPosition = 'prefix' | 'suffix';
export type TextFormatTextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize';

export interface TextFormatConfig {
  type: TextFormatType;
  pattern?: string;
  nullValue?: string;
  trueText?: string;
  falseText?: string;
  decimalDigits?: number;
  decimalSeparator?: string;
  useGroupSeparator?: boolean;
  groupSeparator?: string;
  groupSize?: number;
  useAbbreviation?: boolean;
  positivePattern?: TextFormatPositivePattern;
  negativePattern?: TextFormatNegativePattern;
  currencySymbol?: string;
  currencySymbolPosition?: TextFormatSymbolPosition;
  currencySpace?: boolean;
  percentMultiplier?: 1 | 100;
  percentSymbol?: string;
  percentSymbolPosition?: TextFormatSymbolPosition;
  percentSpace?: boolean;
  dateFormat?: string;
  timeFormat?: string;
  textTransform?: TextFormatTextTransform;
  trimText?: boolean;
  trueValues?: string[];
  falseValues?: string[];
}

export type ChartType =
  // 折线/面积
  | 'line' | 'area' | 'areaPercent'
  // 柱状/条形
  | 'column' | 'columnParallel' | 'columnPercent'
  | 'bar' | 'barParallel' | 'barPercent'
  // 饼/环/玫瑰
  | 'pie' | 'donut' | 'rose'
  // 散点
  | 'scatter'
  // 雷达
  | 'radar'
  // 漏斗
  | 'funnel'
  // 双轴组合
  | 'dualAxis'
  // 热力/直方/箱线
  | 'heatmap' | 'histogram' | 'boxPlot'
  // 层级关系
  | 'sankey' | 'treeMap' | 'sunburst' | 'circlePacking';

export type ChartAggregateMode = 'none' | 'sum' | 'avg' | 'count' | 'min' | 'max';
export type ChartLegendPosition = 'top' | 'right' | 'bottom' | 'left';
export type ChartSortDirection = 'asc' | 'desc';

export interface ChartDimension {
  field: string;
  alias?: string;
}

export interface ChartMeasure {
  field: string;
  alias?: string;
  aggregation?: ChartAggregateMode;
  axis?: 'left' | 'right';
}

export interface ChartBinding {
  dataSourceId?: string;
  arrayPath?: Expression;
  dimensions?: ChartDimension[];
  seriesField?: string;
  measures?: ChartMeasure[];
  sort?: Array<{ field: string; direction: ChartSortDirection }>;
  filterExpression?: Expression;
}

export interface ChartThemeConfig {
  baseTheme: 'light' | 'dark';
  palettePresetId?: string;
  customPalette?: string[];
  linearPalette?: [string, string];
  backgroundColor?: string;
  titleColor?: string;
  subtitleColor?: string;
  axisLabelColor?: string;
  axisTitleColor?: string;
  axisLineColor?: string;
  axisGridColor?: string;
  gridColor?: string;
  labelColor?: string;
  legendLabelColor?: string;
  fontFamily?: string;
  textPrimary?: string;
  textSecondary?: string;
}

export type ChartFontConfig = FontConfig;

export interface ChartTitleConfig {
  visible: boolean;
  text?: string;
  subtitle?: string;
  position?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  font?: ChartFontConfig;
  color?: string;
  subtitleFont?: ChartFontConfig;
  subtitleColor?: string;
  padding?: Partial<Padding>;
}

export interface ChartLegendConfig {
  visible: boolean;
  position: ChartLegendPosition;
  align?: 'start' | 'center' | 'end';
  layout?: 'horizontal' | 'vertical';
  font?: ChartFontConfig;
  color?: string;
  markerShape?: 'circle' | 'square' | 'rect' | 'line' | 'diamond';
  maxRows?: number;
  maxColumns?: number;
}

export interface ChartAxesConfig {
  x?: ChartAxisConfig;
  y?: ChartAxisConfig;
  rightY?: ChartAxisConfig;
}

export interface ChartAxisConfig {
  visible: boolean;
  title?: string;
  titleFont?: ChartFontConfig;
  titleColor?: string;
  labelFont?: ChartFontConfig;
  labelColor?: string;
  labelRotate?: number;
  lineVisible?: boolean;
  lineColor?: string;
  tickVisible?: boolean;
  tickColor?: string;
  gridVisible?: boolean;
  gridColor?: string;
  gridDash?: number[];
  min?: number;
  max?: number;
  nice?: boolean;
  format?: TextFormatConfig;
  axisCount?: number;
  shape?: 'polygon' | 'circle';
}

export interface ChartLabelConfig {
  visible: boolean;
  content: 'name' | 'value' | 'percent' | 'name-value' | 'custom';
  customTemplate?: string;
  position?: 'auto' | 'inside' | 'outside' | 'top' | 'bottom' | 'left' | 'right' | 'spider';
  font?: ChartFontConfig;
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderRadius?: number;
  showLeaderLine?: boolean;
  overlapStrategy?: 'hide' | 'shift' | 'none';
}

export interface ChartBarOptions {
  barWidth?: number;
  cornerRadius?: number;
  fillOpacity?: number;
  borderColor?: string;
  borderWidth?: number;
  labelPosition?: 'inside' | 'top' | 'outside';
}

export interface ChartLineOptions {
  curveType?: 'linear' | 'monotone' | 'step';
  lineWidth?: number;
  showPoint?: boolean;
  pointSize?: number;
  pointShape?: 'circle' | 'square' | 'triangle' | 'diamond';
  connectNulls?: boolean;
}

export interface ChartAreaOptions {
  showArea?: boolean;
  areaOpacity?: number;
}

export interface ChartPieOptions {
  innerRadius?: number;
  outerRadius?: number;
  startAngle?: number;
  padAngle?: number;
  roseType?: 'radius' | 'area';
}

export interface ChartScatterOptions {
  pointSize?: number;
  pointShape?: 'circle' | 'square' | 'triangle' | 'diamond';
  fillOpacity?: number;
  showTrendLine?: boolean;
  trendLineType?: 'linear' | 'polynomial' | 'exponential';
}

export interface ChartRadarOptions {
  shape?: 'polygon' | 'circle';
  showArea?: boolean;
  areaOpacity?: number;
  lineWidth?: number;
  showPoint?: boolean;
  pointSize?: number;
  axisCount?: number;
}

export interface ChartFunnelOptions {
  direction?: 'vertical' | 'horizontal';
  shape?: 'trapezoid' | 'triangle' | 'rect';
  showConversionRate?: boolean;
  gap?: number;
  minSize?: number;
  maxSize?: number;
}

export interface ChartDualAxisOptions {
  primaryType?: 'bar' | 'line';
  secondaryType?: 'bar' | 'line';
}

export interface ChartHeatmapOptions {
  cellGap?: number;
  colorRange?: [string, string];
}

export interface ChartPlotOptions {
  bar?: ChartBarOptions;
  line?: ChartLineOptions;
  area?: ChartAreaOptions;
  pie?: ChartPieOptions;
  scatter?: ChartScatterOptions;
  radar?: ChartRadarOptions;
  funnel?: ChartFunnelOptions;
  dualAxis?: ChartDualAxisOptions;
  heatmap?: ChartHeatmapOptions;
}

export type TextAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';

export interface PageWatermark {
  enabled: boolean;
  text: Expression;
  fontFamily?: string;
  fontSize: number;
  color: string;
  opacity: number;
  angle: number;
  horizontalAlign: TextAlign;
  verticalAlign: VerticalAlign;
  showBehind: boolean;
}

export interface PageBorder {
  enabled: boolean;
  style: BorderConfig['style'];
  width: number;
  color: string;
  sides: BorderConfig['sides'];
  offset: number;
}

export interface ReportStyle {
  id: string;
  name: string;
  category?: 'text';
  font?: Partial<FontConfig>;
  border?: Partial<BorderConfig>;
  backgroundColor?: string;
  textAlign?: TextAlign;
  verticalAlign?: VerticalAlign;
  padding?: Partial<Padding>;
  format?: TextFormatConfig;
  canGrow?: boolean;
  canShrink?: boolean;
  isDefault?: boolean;
}

export interface ConditionalFormat {
  id: string;
  name: string;
  rules: ConditionRule[];
  applyTo: string[];
}

export type JsonFieldType = 'null' | 'boolean' | 'number' | 'date' | 'string';

export interface DataField {
  id?: string;
  name: string;
  path?: string;
  type: JsonFieldType;
  label?: string;
  description?: string;
  nullable?: boolean;
}

export interface DataGroupMeta {
  label?: string;
  description?: string;
}

export type DataFieldDescriptionEntry =
  | string
  | {
      label?: string;
      description?: string;
      type?: JsonFieldType;
    };

export type DataFieldDescriptions = Record<string, DataFieldDescriptionEntry>;

export interface CalculatedColumn {
  id: string;
  name: string;
  expression: Expression;
  type?: JsonFieldType;
  label?: string;
  description?: string;
  dataSourceId?: string;
}

export interface DataRelation {
  id: string;
  name: string;
  parentDataSourceId: string;
  childDataSourceId: string;
  parentField: string;
  childField: string;
}

export interface ReportVariable {
  id: string;
  name: string;
  type?: JsonFieldType;
  value?: unknown;
  expression?: Expression;
  description?: string;
}

export interface DataSource {
  id: string;
  name: string;
  label?: string;
  description?: string;
  groupDescriptions?: Record<string, DataGroupMeta>;
  type: 'json';
  path?: string;
  fields?: DataField[];
  schema?: DataField[];
  calculatedColumns?: CalculatedColumn[];
  data?: Record<string, any>[];
}

export type ComponentType =
  | 'text'
  | 'image'
  | 'chart'
  | 'table'
  | 'crosstab'
  | 'sparkline'
  | 'gauge'
  | 'barcode'
  | 'qrcode'
  | 'checkbox'
  | 'richtext'
  | 'subreport'
  | 'panel'
  | 'line'
  | 'shape'
  | 'pagenumber'
  | 'datetime';

export type ProcessingDuplicatesMode = 'none' | 'merge' | 'hide';

export interface ComponentInteractionConfig {
  sortField?: string;
  drillDownPageId?: string;
  drillDownParameters?: Record<string, Expression>;
  bookmarkExpression?: Expression;
  hyperlinkExpression?: Expression;
}

export interface ReportComponent {
  id: string;
  name?: string;
  type: ComponentType;
  x: number;
  y: number;
  width: number;
  height: number;
  zOrder?: number;
  locked?: boolean;
  rotation?: number;
  opacity?: number;
  backgroundColor?: string;
  border?: BorderConfig;
  padding?: Padding;
  style?: string;
  conditionalFormat?: string;
  visible?: Expression;
  printableExpression?: Expression;
  enabledExpression?: Expression;
  conditions?: ConditionRule[];
  events?: EventMap<ComponentEventName>;
  interaction?: ComponentInteractionConfig;
  anchor?: string;
}

export interface TextComponent extends ReportComponent {
  type: 'text';
  text: Expression;
  format?: TextFormatConfig;
  font: FontConfig;
  textAlign: TextAlign;
  verticalAlign: VerticalAlign;
  border: BorderConfig;
  canGrow: boolean;
  canShrink: boolean;
  processingDuplicates?: ProcessingDuplicatesMode;
  shrinkFontToFit?: boolean;
  lineHeight?: number;
  letterSpacing?: number;
}

export interface ImageComponent extends ReportComponent {
  type: 'image';
  src: Expression;
  fitMode: 'fill' | 'contain' | 'cover' | 'stretch';
}

export interface ChartDataPoint {
  category: string;
  value: number | null;
  measureValues?: Record<string, number | null>;
  measureKey?: string;
  series?: string;
  axis?: 'left' | 'right';
  label?: string;
  x?: number | null;
  y?: number | null;
  source?: string;
  target?: string;
  path?: string[];
  raw: Record<string, unknown>;
}

export interface ChartComponent extends ReportComponent {
  type: 'chart';
  chartType: ChartType;
  binding: ChartBinding;
  title?: ChartTitleConfig;
  legend?: ChartLegendConfig;
  axes?: ChartAxesConfig;
  labels?: ChartLabelConfig;
  theme?: ChartThemeConfig;
  plotOptions?: ChartPlotOptions;
  data?: ChartDataPoint[];
  emptyMessage?: string;
}

export interface TableColumn {
  id: string;
  header: string;
  field: string;
  width?: number;
  cellType: 'text' | 'image' | 'barcode' | 'checkbox';
}

export interface TableStyle {
  backgroundColor?: string;
  font?: FontConfig;
  border?: BorderConfig;
  padding?: Padding;
  textAlign?: TextAlign;
  verticalAlign?: VerticalAlign;
  format?: TextFormatConfig;
  wrap?: boolean;
}

export interface TableCell {
  id?: string;
  row?: number;
  column?: number;
  text?: Expression;
  width?: number;
  rowSpan?: number;
  colSpan?: number;
  backgroundColor?: string;
  font?: FontConfig;
  border?: BorderConfig;
  padding?: Padding;
  textAlign?: TextAlign;
  verticalAlign?: VerticalAlign;
  format?: TextFormatConfig;
  wrap?: boolean;
  style?: TableStyle;
}

export interface TableRow {
  id: string;
  role?: 'header' | 'body' | 'footer' | 'normal';
  height?: number;
  backgroundColor?: string;
  font?: FontConfig;
  border?: BorderConfig;
  padding?: Padding;
  textAlign?: TextAlign;
  verticalAlign?: VerticalAlign;
  format?: TextFormatConfig;
  wrap?: boolean;
  style?: TableStyle;
  cells: TableCell[];
}

export interface TableBinding {
  mode: 'fixed' | 'detail';
  dataSourceId?: string;
  arrayPath?: string;
}

export interface TableComponent extends ReportComponent {
  type: 'table';
  dataSource?: string;
  binding?: TableBinding;
  columns?: TableColumn[];
  rows?: TableRow[];
  rowCount?: number;
  columnCount?: number;
  canBreak?: boolean;
  cells?: TableCell[];
  rowHeight?: number;
  showBorder?: boolean;
  font?: FontConfig;
  textAlign?: TextAlign;
  verticalAlign?: VerticalAlign;
  format?: TextFormatConfig;
  wrap?: boolean;
}

export interface CrossTabFieldConfig {
  field: string;
  label?: string;
  sort?: 'none' | 'asc' | 'desc';
}

export interface CrossTabSummaryConfig {
  field: string;
  label?: string;
  aggregation: 'sum' | 'avg' | 'count' | 'min' | 'max';
  format?: TextFormatConfig;
}

export interface CrossTabComponent extends ReportComponent {
  type: 'crosstab';
  dataSourceId?: string;
  rowFields: CrossTabFieldConfig[];
  columnFields: CrossTabFieldConfig[];
  summaries: CrossTabSummaryConfig[];
  showRowTotals?: boolean;
  showColumnTotals?: boolean;
  showGrandTotal?: boolean;
  cornerText?: string;
  rowTotalLabel?: string;
  columnTotalLabel?: string;
  headerBackgroundColor?: string;
  totalBackgroundColor?: string;
  rowHeight?: number;
  font?: FontConfig;
}

export interface SparklineComponent extends ReportComponent {
  type: 'sparkline';
  sparklineType: 'line' | 'bar' | 'area' | 'winLoss';
  dataSourceId?: string;
  valueField?: string;
  values?: Expression | number[];
  lineColor?: string;
  fillColor?: string;
  highlightMaxColor?: string;
  highlightMinColor?: string;
  lineWidth?: number;
  showPoints?: boolean;
}

export interface GaugeComponent extends ReportComponent {
  type: 'gauge';
  gaugeType: 'radial' | 'semicircle' | 'linear';
  value: Expression | number;
  min?: number;
  max?: number;
  target?: Expression | number;
  label?: Expression;
  unit?: string;
  accentColor?: string;
  trackColor?: string;
  warningThreshold?: number;
  dangerThreshold?: number;
  font?: FontConfig;
}

export type BarcodeFormat =
  | 'CODE128'
  | 'EAN13'
  | 'EAN8'
  | 'UPC'
  | 'CODE39'
  | 'ITF14'
  | 'CODE93'
  | 'CODABAR'
  | 'GS1_128'
  | 'DATA_MATRIX'
  | 'PDF417';
export type QRCodeFormat = 'QR_CODE';

export interface BarcodeComponent extends ReportComponent {
  type: 'barcode';
  value: Expression;
  format: BarcodeFormat;
  showText: boolean;
  foregroundColor?: string;
  font?: FontConfig;
}

export interface QRCodeComponent extends ReportComponent {
  type: 'qrcode';
  value: Expression;
  format: QRCodeFormat;
  foregroundColor?: string;
}

export interface CheckboxComponent extends ReportComponent {
  type: 'checkbox';
  checked: Expression | boolean;
  label?: Expression;
  foregroundColor?: string;
  font?: FontConfig;
}

export interface RichtextComponent extends ReportComponent {
  type: 'richtext';
  html: Expression;
  document?: RichTextDocument;
}

export interface SubreportComponent extends ReportComponent {
  type: 'subreport';
  templateUrl: string;
  parameters: Record<string, Expression>;
}

export interface PanelComponent extends ReportComponent {
  type: 'panel';
  components: ReportComponent[];
  backgroundColor?: string;
  border: BorderConfig;
}

export interface LineComponent extends ReportComponent {
  type: 'line';
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  lineColor: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
}

export interface ShapeComponent extends ReportComponent {
  type: 'shape';
  shapeType: 'rectangle' | 'ellipse' | 'roundRect' | 'triangle';
  fillColor: string;
  borderColor: string;
  borderWidth: number;
  borderStyle: 'solid' | 'dashed' | 'dotted';
}

export interface PageNumberComponent extends ReportComponent {
  type: 'pagenumber';
  format: '1' | '1/N' | 'Page 1 of N' | 'Page 1';
  font: FontConfig;
  textAlign: TextAlign;
  verticalAlign?: VerticalAlign;
}

export interface DateTimeComponent extends ReportComponent {
  type: 'datetime';
  format: string;
  font: FontConfig;
  textAlign: TextAlign;
  verticalAlign?: VerticalAlign;
}

export type ReportComponentUnion =
  | TextComponent
  | ImageComponent
  | ChartComponent
  | TableComponent
  | CrossTabComponent
  | SparklineComponent
  | GaugeComponent
  | BarcodeComponent
  | QRCodeComponent
  | CheckboxComponent
  | RichtextComponent
  | SubreportComponent
  | PanelComponent
  | LineComponent
  | ShapeComponent
  | PageNumberComponent
  | DateTimeComponent;

export const STANDARD_BAND_TYPES = [
  'reportTitle',
  'reportSummary',
  'pageHeader',
  'pageFooter',
  'header',
  'footer',
  'groupHeader',
  'groupFooter',
  'columnHeader',
  'columnFooter',
  'data',
  'hierarchicalData',
  'child',
  'emptyData',
  'overlay',
] as const;

export type StandardBandType = typeof STANDARD_BAND_TYPES[number];
export type BandType = StandardBandType;
export type BandPrintOn = 'allPages' | 'firstPage' | 'exceptFirstPage' | 'lastPage' | 'oddPages' | 'evenPages';

const REPEAT_ON_EVERY_PAGE_BAND_TYPES: readonly BandType[] = [
  'pageHeader',
  'pageFooter',
  'header',
  'groupHeader',
  'columnHeader',
];

export function isRepeatOnEveryPageBandType(type: BandType): boolean {
  return REPEAT_ON_EVERY_PAGE_BAND_TYPES.includes(type);
}

export interface BandBehavior {
  enabled: boolean;
  visibleExpression?: string;
  printOn: BandPrintOn;
  printIfEmpty: boolean;
  printOnAllPages: boolean;
  keepTogether?: boolean;
  canBreak?: boolean;
  breakIfLessThan?: number;
  printAtBottom: boolean;
  autoGrow?: boolean;
  autoShrink?: boolean;
}

export interface DataBandOptions {
  dataSourceId?: string;
  masterBandId?: string;
  relationId?: string;
  filterExpression?: string;
  sort?: Array<{ field: string; direction: 'asc' | 'desc' }>;
  oddRowBackgroundColor?: string;
  evenRowBackgroundColor?: string;
  columns?: { count: number; gap: number; direction: 'downThenAcross' | 'acrossThenDown' };
  hierarchical?: {
    childrenField?: string;
    indentChars?: number;
  };
}

export interface GroupBandOptions {
  conditionExpression?: string;
  sortDirection?: 'none' | 'asc' | 'desc';
}

export interface Band {
  id: string;
  type: StandardBandType;
  name?: string;
  height: number;
  components: ReportComponent[];
  behavior?: BandBehavior;
  dataBand?: DataBandOptions;
  group?: GroupBandOptions;
  dataSource?: string;
  groupField?: string;
  sort?: Array<{ field: string; direction: 'asc' | 'desc' }>;
  visible?: Expression;
  events?: EventMap<BandEventName>;
}

export type PageOrientation = 'portrait' | 'landscape';

export interface Page {
  id: string;
  name?: string;
  width: number;
  height: number;
  unlimitedHeight?: boolean;
  backgroundColor?: string;
  watermark?: PageWatermark;
  pageBorder?: PageBorder;
  events?: EventMap<PageEventName>;
  margins: Margins;
  orientation: PageOrientation;
  bands: Band[];
}

export interface ReportParameterOption {
  label: string;
  value: unknown;
}

export interface ReportParameter {
  id: string;
  name: string;
  label?: string;
  type: JsonFieldType;
  defaultValue?: unknown;
  requestFromUser?: boolean;
  required?: boolean;
  placeholder?: string;
  options?: ReportParameterOption[];
}

export interface ReportTemplate {
  id: string;
  name: string;
  version: '2.0';
  twoPass?: boolean;
  pages: Page[];
  dataSources: DataSource[];
  relations?: DataRelation[];
  variables?: ReportVariable[];
  styles: ReportStyle[];
  conditionalFormats: ConditionalFormat[];
  parameters: ReportParameter[];
  fonts?: ReportFont[];
  events?: EventMap<ReportEventName>;
}

export interface JsonDictionary {
  dataSources: DataSource[];
}

export interface ValidationResult<TError = string> {
  valid: boolean;
  errors: TError[];
}

export type DataContext = Record<string, Record<string, any>[] | Record<string, any>>;

export function mapDataField(
  source: Pick<DataSource, 'id'>,
  field: Pick<DataField, 'name' | 'type' | 'label' | 'description'>,
): DataField {
  return {
    id: `${source.id}.${field.name}`,
    name: field.name,
    path: `${source.id}.${field.name}`,
    type: field.type,
    label: field.label,
    ...(field.description ? { description: field.description } : {}),
    nullable: false,
  };
}
