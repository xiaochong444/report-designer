export {
  createVChartRenderer,
  registerVChartRenderer,
  unregisterVChartRenderer,
  vchartRenderer,
} from './vchart-adapter';
export { buildVChartSpec } from './chart-spec';
export type { ChartSpecSize } from './chart-spec';
export { buildVSeedInput } from './chart-vseed';
export {
  buildChartDataset,
  getDimensionField,
  getSecondDimensionField,
  getMeasureField,
  getSecondMeasureField,
} from './chart-data';
export { applyReportChartSpecPatch } from './chart-spec-patch';
export { CHART_PALETTE_PRESETS, resolveChartTheme, resolvePalette } from './chart-theme';
export type { ResolvedChartTheme } from './chart-theme';
export { COLOR_PALETTES, resolveColorPalette, buildVChartTheme, applyThemeToSpec } from './chart-themes';
export {
  CHART_TYPE_CAPABILITIES,
  getChartTypeCapability,
  isBarLikeChart,
  isLineLikeChart,
  isPieLikeChart,
  isCartesianChart,
  mapVSeedChartType,
} from './chart-type-capabilities';
export type { ChartFieldKey, ChartFieldRole, ChartFieldRequirement, ChartTypeCapability } from './chart-type-capabilities';
