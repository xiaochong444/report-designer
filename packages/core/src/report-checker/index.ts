import type {
  Band,
  ChartComponent,
  CrossTabComponent,
  ImageComponent,
  ReportComponent,
  ReportTemplate,
  SubreportComponent,
  TableComponent,
  TextComponent,
} from '../template-model/types';
import { tokenize } from '../expression-engine/lexer';
import { parse } from '../expression-engine/parser';

export type ReportCheckSeverity = 'error' | 'warning' | 'info';

export interface ReportCheckIssue {
  id: string;
  severity: ReportCheckSeverity;
  code: string;
  message: string;
  messageEn: string;
  ownerType: 'report' | 'page' | 'band' | 'component';
  ownerId: string;
  pageId?: string;
  bandId?: string;
  componentId?: string;
  ownerName?: string;
}

function validateExpressionSyntax(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  const openCount = (trimmed.match(/\{/g) ?? []).length;
  const closeCount = (trimmed.match(/\}/g) ?? []).length;
  if (openCount !== closeCount) {
    return 'Unbalanced curly braces';
  }
  // Only run expression parser on standalone expressions (not mixed literal templates like "Hello {Name}")
  const looksStandalone = /^\{[^}]+\}$/.test(trimmed) || /^[A-Z_][A-Z0-9_]*\s*\(/i.test(trimmed);
  if (!looksStandalone) return null;
  try {
    parse(tokenize(trimmed));
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

function boxesOverlap(a: ReportComponent, b: ReportComponent): boolean {
  const eps = 0.25;
  return (
    a.x + eps < b.x + b.width
    && a.x + a.width > b.x + eps
    && a.y + eps < b.y + b.height
    && a.y + a.height > b.y + eps
  );
}

export function checkReportTemplate(template: ReportTemplate): ReportCheckIssue[] {
  const issues: ReportCheckIssue[] = [];
  let seq = 1;
  const push = (issue: Omit<ReportCheckIssue, 'id'>) => {
    issues.push({ ...issue, id: `chk_${seq++}` });
  };

  if (!template.pages || template.pages.length === 0) {
    push({
      severity: 'error',
      code: 'REPORT_NO_PAGES',
      message: '报表模板不包含任何页面',
      messageEn: 'Report template has no pages',
      ownerType: 'report',
      ownerId: template.id,
      ownerName: template.name,
    });
    return issues;
  }

  const dataSourceIds = new Set<string>();
  for (const ds of template.dataSources ?? []) {
    dataSourceIds.add(ds.id);
    for (const field of [...(ds.fields ?? []), ...(ds.schema ?? [])]) {
      const parts = field.name.split('.').filter(Boolean);
      for (let i = 1; i < parts.length; i += 1) {
        dataSourceIds.add(parts.slice(0, i).join('.'));
      }
    }
  }
  const relationIds = new Set((template.relations ?? []).map(rel => rel.id));
  const seenNames = new Map<string, { pageId: string; bandId: string; comp: ReportComponent }>();

  for (const rel of template.relations ?? []) {
    if (dataSourceIds.size > 0 && (!dataSourceIds.has(rel.parentDataSourceId) || !dataSourceIds.has(rel.childDataSourceId))) {
      push({
        severity: 'error',
        code: 'RELATION_BROKEN_SOURCE',
        message: `数据关系 "${rel.name}" 引用了不存在的数据源`,
        messageEn: `Data relation "${rel.name}" references a missing data source`,
        ownerType: 'report',
        ownerId: template.id,
        ownerName: rel.name,
      });
    }
  }

  for (const page of template.pages) {
    const printableWidth = Math.max(1, page.width - (page.margins?.left ?? 0) - (page.margins?.right ?? 0));
    const bandIds = new Set(page.bands.map(b => b.id));

    if (page.bands.length === 0) {
      push({
        severity: 'warning',
        code: 'PAGE_EMPTY',
        message: `页面 "${page.name || page.id}" 没有任何区域（Band）`,
        messageEn: `Page "${page.name || page.id}" contains no bands`,
        ownerType: 'page',
        ownerId: page.id,
        pageId: page.id,
        ownerName: page.name || page.id,
      });
    }

    for (const band of page.bands) {
      checkBand(band, page.id, printableWidth, dataSourceIds, relationIds, bandIds, seenNames, push);
    }
  }

  return issues;
}

function checkBand(
  band: Band,
  pageId: string,
  printableWidth: number,
  dataSourceIds: Set<string>,
  relationIds: Set<string>,
  bandIds: Set<string>,
  seenNames: Map<string, { pageId: string; bandId: string; comp: ReportComponent }>,
  push: (issue: Omit<ReportCheckIssue, 'id'>) => void,
) {
  const bandLabel = band.name || band.id;

  if (band.type === 'data' || band.type === 'hierarchicalData') {
    const dsId = band.dataBand?.dataSourceId ?? band.dataSource;
    if (!dsId) {
      push({
        severity: 'warning',
        code: 'DATABAND_NO_SOURCE',
        message: `数据带 "${bandLabel}" 尚未绑定数据源`,
        messageEn: `DataBand "${bandLabel}" has no data source assigned`,
        ownerType: 'band',
        ownerId: band.id,
        pageId,
        bandId: band.id,
        ownerName: bandLabel,
      });
    } else if (dataSourceIds.size > 0 && !dataSourceIds.has(dsId) && !dsId.includes('.')) {
      push({
        severity: 'warning',
        code: 'DATABAND_UNKNOWN_SOURCE',
        message: `数据带 "${bandLabel}" 绑定的数据源 "${dsId}" 未在字典中定义`,
        messageEn: `DataBand "${bandLabel}" references undeclared data source "${dsId}"`,
        ownerType: 'band',
        ownerId: band.id,
        pageId,
        bandId: band.id,
        ownerName: bandLabel,
      });
    }

    if (band.dataBand?.relationId && !relationIds.has(band.dataBand.relationId)) {
      push({
        severity: 'error',
        code: 'DATABAND_UNKNOWN_RELATION',
        message: `数据带 "${bandLabel}" 引用的主从关系 "${band.dataBand.relationId}" 不存在`,
        messageEn: `DataBand "${bandLabel}" references missing relation "${band.dataBand.relationId}"`,
        ownerType: 'band',
        ownerId: band.id,
        pageId,
        bandId: band.id,
        ownerName: bandLabel,
      });
    }
    if (band.dataBand?.masterBandId && !bandIds.has(band.dataBand.masterBandId)) {
      push({
        severity: 'error',
        code: 'DATABAND_UNKNOWN_MASTER',
        message: `数据带 "${bandLabel}" 引用的主数据带 "${band.dataBand.masterBandId}" 不存在`,
        messageEn: `DataBand "${bandLabel}" references missing master band "${band.dataBand.masterBandId}"`,
        ownerType: 'band',
        ownerId: band.id,
        pageId,
        bandId: band.id,
        ownerName: bandLabel,
      });
    }

    const filterErr = validateExpressionSyntax(band.dataBand?.filterExpression);
    if (filterErr) {
      push({
        severity: 'error',
        code: 'BAND_INVALID_FILTER',
        message: `数据带 "${bandLabel}" 的过滤表达式语法有误：${filterErr}`,
        messageEn: `Invalid filter expression on "${bandLabel}": ${filterErr}`,
        ownerType: 'band',
        ownerId: band.id,
        pageId,
        bandId: band.id,
        ownerName: bandLabel,
      });
    }
  }

  if (band.type === 'groupHeader') {
    const expr = band.group?.conditionExpression ?? band.groupField;
    if (!expr?.trim()) {
      push({
        severity: 'warning',
        code: 'GROUP_NO_EXPRESSION',
        message: `分组头 "${bandLabel}" 未配置分组条件表达式`,
        messageEn: `GroupHeader "${bandLabel}" has no grouping condition`,
        ownerType: 'band',
        ownerId: band.id,
        pageId,
        bandId: band.id,
        ownerName: bandLabel,
      });
    }
  }

  const comps = band.components ?? [];
  for (let i = 0; i < comps.length; i += 1) {
    const comp = comps[i];
    const compLabel = comp.name || comp.id;

    if (comp.name?.trim()) {
      const key = comp.name.trim().toLowerCase();
      if (seenNames.has(key)) {
        push({
          severity: 'error',
          code: 'DUPLICATE_COMPONENT_NAME',
          message: `组件名称 "${comp.name}" 重复，可能导致脚本或样式引用冲突`,
          messageEn: `Duplicate component name "${comp.name}"`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      } else {
        seenNames.set(key, { pageId, bandId: band.id, comp });
      }
    }

    if (comp.x < -0.5 || comp.x + comp.width > printableWidth + 0.5) {
      push({
        severity: 'warning',
        code: 'COMPONENT_OUT_OF_WIDTH',
        message: `组件 "${compLabel}" 超出页面可打印宽度 (${Math.round((comp.x + comp.width) * 10) / 10}mm > ${Math.round(printableWidth * 10) / 10}mm)`,
        messageEn: `Component "${compLabel}" exceeds printable page width`,
        ownerType: 'component',
        ownerId: comp.id,
        pageId,
        bandId: band.id,
        componentId: comp.id,
        ownerName: compLabel,
      });
    }

    if (comp.y < -0.5 || comp.y + comp.height > band.height + 0.5) {
      push({
        severity: 'warning',
        code: 'COMPONENT_OUT_OF_BAND',
        message: `组件 "${compLabel}" 底部超出所属区域 "${bandLabel}" 高度`,
        messageEn: `Component "${compLabel}" extends outside band "${bandLabel}" height`,
        ownerType: 'component',
        ownerId: comp.id,
        pageId,
        bandId: band.id,
        componentId: comp.id,
        ownerName: compLabel,
      });
    }

    // Expression checks
    for (const [fieldName, expr] of [
      ['visible', comp.visible],
      ['printableExpression', comp.printableExpression],
      ['enabledExpression', comp.enabledExpression],
    ] as const) {
      const err = validateExpressionSyntax(expr);
      if (err) {
        push({
          severity: 'error',
          code: 'COMPONENT_INVALID_EXPRESSION',
          message: `组件 "${compLabel}" 的 ${fieldName} 表达式语法有误：${err}`,
          messageEn: `Invalid ${fieldName} expression on "${compLabel}": ${err}`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      }
    }

    if (comp.type === 'text') {
      const err = validateExpressionSyntax((comp as TextComponent).text);
      if (err) {
        push({
          severity: 'error',
          code: 'TEXT_INVALID_EXPRESSION',
          message: `文本组件 "${compLabel}" 内容表达式有误：${err}`,
          messageEn: `Invalid text expression on "${compLabel}": ${err}`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      }
    } else if (comp.type === 'image') {
      if (!(comp as ImageComponent).src?.trim()) {
        push({
          severity: 'info',
          code: 'IMAGE_EMPTY_SRC',
          message: `图片组件 "${compLabel}" 未配置图片地址或数据绑定`,
          messageEn: `Image "${compLabel}" has no image source configured`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      }
    } else if (comp.type === 'subreport') {
      if (!(comp as SubreportComponent).templateUrl?.trim()) {
        push({
          severity: 'warning',
          code: 'SUBREPORT_NO_TEMPLATE',
          message: `子报表 "${compLabel}" 未指定子模板标识`,
          messageEn: `Subreport "${compLabel}" has no template key configured`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      }
    } else if (comp.type === 'chart') {
      const chart = comp as ChartComponent;
      if (!chart.binding?.dataSourceId && !chart.binding?.arrayPath) {
        push({
          severity: 'info',
          code: 'CHART_NO_BINDING',
          message: `图表 "${compLabel}" 未绑定数据源`,
          messageEn: `Chart "${compLabel}" has no data source binding`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      }
    } else if (comp.type === 'crosstab') {
      const ct = comp as CrossTabComponent;
      if (!ct.dataSourceId || !ct.rowFields?.length || !ct.columnFields?.length) {
        push({
          severity: 'warning',
          code: 'CROSSTAB_INCOMPLETE',
          message: `交叉表 "${compLabel}" 需配置数据源、行维度与列维度`,
          messageEn: `Cross-Tab "${compLabel}" requires dataSourceId, rowFields, and columnFields`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      }
    } else if (comp.type === 'table') {
      const tbl = comp as TableComponent;
      if (tbl.binding?.mode === 'detail' && !tbl.binding.dataSourceId && !tbl.binding.arrayPath) {
        push({
          severity: 'warning',
          code: 'TABLE_DETAIL_NO_SOURCE',
          message: `明细表格 "${compLabel}" 未绑定数据源`,
          messageEn: `Detail table "${compLabel}" has no data source`,
          ownerType: 'component',
          ownerId: comp.id,
          pageId,
          bandId: band.id,
          componentId: comp.id,
          ownerName: compLabel,
        });
      }
    }

    // Overlap check (skip decorative lines/shapes/panels)
    if (comp.type !== 'line' && comp.type !== 'shape' && comp.type !== 'panel') {
      for (let j = i + 1; j < comps.length; j += 1) {
        const other = comps[j];
        if (other.type === 'line' || other.type === 'shape' || other.type === 'panel') continue;
        if (boxesOverlap(comp, other)) {
          push({
            severity: 'info',
            code: 'COMPONENT_OVERLAP',
            message: `组件 "${compLabel}" 与 "${other.name || other.id}" 存在区域重叠`,
            messageEn: `Component "${compLabel}" overlaps with "${other.name || other.id}"`,
            ownerType: 'component',
            ownerId: comp.id,
            pageId,
            bandId: band.id,
            componentId: comp.id,
            ownerName: compLabel,
          });
        }
      }
    }
  }
}
