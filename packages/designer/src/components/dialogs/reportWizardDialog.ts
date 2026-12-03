import type { Band, DataField, PageOrientation, ReportComponent, ReportTemplate, TableComponent, TextComponent } from '@report-designer/core';
import { createDefaultTemplate } from '@report-designer/core';
import { formatGroupDisplayLabel } from '../../data-source-fields';
import { createButton, createCheckbox, createFormItem, createInput, createSelect, openModal, showToast } from '../../ui/controls';
import { h, type DesignerContext } from '../../ui/dom';

interface WizardPalette {
  id: string;
  zh: string;
  en: string;
  primary: string;
  headerBg: string;
  headerText: string;
  totalBg: string;
  border: string;
}

const WIZARD_THEMES: WizardPalette[] = [
  { id: 'blue', zh: '商务蓝', en: 'Business Blue', primary: '#1e40af', headerBg: '#eff6ff', headerText: '#1e3a8a', totalBg: '#f8fafc', border: '#bfdbfe' },
  { id: 'slate', zh: '极简灰', en: 'Minimal Slate', primary: '#1f2937', headerBg: '#f3f4f6', headerText: '#111827', totalBg: '#f9fafb', border: '#d1d5db' },
  { id: 'emerald', zh: '财务绿', en: 'Finance Green', primary: '#047857', headerBg: '#ecfdf5', headerText: '#065f46', totalBg: '#f0fdf4', border: '#a7f3d0' },
  { id: 'crimson', zh: '行政红', en: 'Executive Red', primary: '#b91c1c', headerBg: '#fef2f2', headerText: '#991b1b', totalBg: '#fff7ed', border: '#fecaca' },
];

type PaperPresetId = 'a4p' | 'a4l' | 'a5p' | 'receipt80';

const PAPER_PRESETS: Record<PaperPresetId, { zh: string; en: string; width: number; height: number; orientation: PageOrientation; margin: number; unlimitedHeight?: boolean }> = {
  a4p: { zh: 'A4 纵向 (210×297mm)', en: 'A4 Portrait (210×297mm)', width: 210, height: 297, orientation: 'portrait', margin: 10 },
  a4l: { zh: 'A4 横向 (297×210mm)', en: 'A4 Landscape (297×210mm)', width: 297, height: 210, orientation: 'landscape', margin: 10 },
  a5p: { zh: 'A5 纵向 (148×210mm)', en: 'A5 Portrait (148×210mm)', width: 148, height: 210, orientation: 'portrait', margin: 8 },
  receipt80: { zh: '80mm 热敏小票 (无限长页)', en: '80mm Receipt (Continuous)', width: 80, height: 180, orientation: 'portrait', margin: 4, unlimitedHeight: true },
};

interface DiscoveredArraySource {
  id: string;
  label: string;
  rowCount: number;
  fields: Array<{ name: string; label: string; type: string }>;
}

function discoverWizardSchema(ctx: DesignerContext): {
  headerFields: Array<{ name: string; label: string; type: string }>;
  arraySources: DiscoveredArraySource[];
} {
  const st = ctx.store.getState();
  const rootDs = st.template.dataSources.find(d => d.id === 'root') ?? st.template.dataSources[0];
  const fields: DataField[] = rootDs?.fields ?? rootDs?.schema ?? [];

  // Identify array keys from runtime dataSources (everything other than 'root')
  const arrayKeys = new Set<string>(
    Object.entries(st.dataSources ?? {})
      .filter(([k, rows]) => k !== 'root' && Array.isArray(rows))
      .map(([k]) => k),
  );

  const headerFields: Array<{ name: string; label: string; type: string }> = [];
  const arrayFieldBuckets = new Map<string, Array<{ name: string; label: string; type: string }>>();

  for (const field of fields) {
    const segs = field.name.split('.');
    const matchedArray = segs.length > 1 && arrayKeys.has(segs[0]) ? segs[0] : null;
    if (matchedArray) {
      const leaf = segs.slice(1).join('.');
      const list = arrayFieldBuckets.get(matchedArray) ?? [];
      list.push({ name: leaf, label: field.label || leaf, type: field.type || 'string' });
      arrayFieldBuckets.set(matchedArray, list);
    } else if (!arrayKeys.has(field.name)) {
      headerFields.push({ name: field.name, label: field.label || field.name.split('.').at(-1) || field.name, type: field.type || 'string' });
    }
  }

  // Also infer fields directly from runtime array rows if template schema didn't list them
  for (const key of arrayKeys) {
    if ((arrayFieldBuckets.get(key)?.length ?? 0) > 0) continue;
    const rows = st.dataSources?.[key] ?? [];
    const first = rows[0];
    if (first && typeof first === 'object') {
      const inferred = Object.entries(first)
        .filter(([k, v]) => !k.startsWith(`${key}.`) && (typeof v !== 'object' || v === null))
        .map(([k, v]) => ({
          name: k,
          label: k,
          type: typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'boolean' : 'string',
        }));
      if (inferred.length > 0) arrayFieldBuckets.set(key, inferred);
    }
  }

  const arraySources: DiscoveredArraySource[] = Array.from(arrayFieldBuckets.entries()).map(([id, cols]) => ({
    id,
    label: `${formatGroupDisplayLabel(st.template.dataSources, id)} (${st.dataSources?.[id]?.length ?? 0})`,
    rowCount: st.dataSources?.[id]?.length ?? 0,
    fields: cols,
  }));

  return { headerFields, arraySources };
}

export function buildWizardReportTemplate(args: {
  baseTemplate: ReportTemplate;
  title: string;
  paper: PaperPresetId;
  themeId: string;
  headerColumns: 2 | 3;
  selectedHeaderFields: Array<{ name: string; label: string; type: string }>;
  detailArrayId: string;
  selectedDetailFields: Array<{ name: string; label: string; type: string }>;
  includeTotals: boolean;
  includePageFooter: boolean;
  locale?: 'zh-CN' | 'en-US';
}): ReportTemplate {
  const isEn = args.locale === 'en-US';
  const paper = PAPER_PRESETS[args.paper] ?? PAPER_PRESETS.a4p;
  const theme = WIZARD_THEMES.find(t => t.id === args.themeId) ?? WIZARD_THEMES[0];
  const tpl = createDefaultTemplate();
  tpl.id = args.baseTemplate.id || tpl.id;
  tpl.name = args.title.trim() || (isEn ? 'New Report' : '新建报表');
  tpl.dataSources = args.baseTemplate.dataSources;
  tpl.parameters = args.baseTemplate.parameters;
  tpl.variables = args.baseTemplate.variables;
  tpl.relations = args.baseTemplate.relations;

  const contentW = paper.width - paper.margin * 2;
  const bands: Band[] = [];
  let compSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${compSeq++}`;

  // 1. Report Title Band
  const titleComponents: ReportComponent[] = [
    {
      id: nextId('wiz_title'),
      name: 'ReportTitleText',
      type: 'text',
      x: 0,
      y: 2,
      width: contentW,
      height: 11,
      text: tpl.name,
      font: { family: 'Microsoft YaHei', size: 16, bold: true, color: theme.primary },
      textAlign: 'center',
      verticalAlign: 'middle',
    } as TextComponent,
    {
      id: nextId('wiz_line'),
      name: 'TitleDivider',
      type: 'line',
      x: 0,
      y: 14,
      width: contentW,
      height: 1,
      startX: 0,
      startY: 0.5,
      endX: contentW,
      endY: 0.5,
      lineColor: theme.primary,
      lineWidth: 0.6,
      lineStyle: 'solid',
    } as ReportComponent,
  ];

  // Header info key-value grid
  const cols = paper.width <= 100 ? 1 : args.headerColumns;
  const colW = Math.floor((contentW / cols) * 10) / 10;
  let curY = 17;
  args.selectedHeaderFields.forEach((f, idx) => {
    const colIdx = idx % cols;
    const rowIdx = Math.floor(idx / cols);
    const x = Math.round(colIdx * colW * 10) / 10;
    const y = curY + rowIdx * 7;
    const labelW = Math.min(24, Math.floor(colW * 0.35));
    titleComponents.push(
      {
        id: nextId('wiz_hdr_lbl'),
        name: `HeaderLabel_${idx + 1}`,
        type: 'text',
        x,
        y,
        width: labelW,
        height: 6,
        text: `${f.label}:`,
        font: { family: 'Microsoft YaHei', size: 9, bold: true, color: '#475569' },
        textAlign: 'left',
        verticalAlign: 'middle',
      } as TextComponent,
      {
        id: nextId('wiz_hdr_val'),
        name: `HeaderValue_${idx + 1}`,
        type: 'text',
        x: x + labelW,
        y,
        width: Math.max(10, colW - labelW - 2),
        height: 6,
        text: `{${f.name}}`,
        font: { family: 'Microsoft YaHei', size: 9, color: '#111827' },
        textAlign: 'left',
        verticalAlign: 'middle',
      } as TextComponent,
    );
  });
  const headerRows = Math.ceil(args.selectedHeaderFields.length / cols);
  const titleBandHeight = Math.max(18, curY + headerRows * 7 + 3);
  bands.push({
    id: 'band_wizard_title',
    name: 'ReportTitle1',
    type: 'reportTitle',
    height: titleBandHeight,
    components: titleComponents,
  });

  // 2. Detail Header + Data Band + Optional Summary Footer
  if (args.detailArrayId && args.selectedDetailFields.length > 0) {
    const colCount = args.selectedDetailFields.length;
    const eachW = Math.round((contentW / colCount) * 10) / 10;
    const borderCfg = {
      style: 'solid' as const,
      width: 0.2,
      color: theme.border,
      sides: { top: true, right: true, bottom: true, left: true },
    };

    const headerTable: TableComponent = {
      id: nextId('wiz_tbl_hdr'),
      name: 'DetailHeaderTable',
      type: 'table',
      x: 0,
      y: 0,
      width: contentW,
      height: 8,
      showBorder: true,
      border: borderCfg,
      columns: args.selectedDetailFields.map((f, i) => ({
        id: `col_h_${i}`,
        header: f.label,
        field: f.name,
        width: i === colCount - 1 ? Math.max(8, Math.round((contentW - eachW * (colCount - 1)) * 10) / 10) : eachW,
        cellType: 'text',
      })),
      rows: [
        {
          id: 'row_hdr',
          height: 8,
          backgroundColor: theme.headerBg,
          cells: args.selectedDetailFields.map((f, i) => ({
            id: `ch_${i}`,
            text: f.label,
            width: i === colCount - 1 ? Math.max(8, Math.round((contentW - eachW * (colCount - 1)) * 10) / 10) : eachW,
            textAlign: f.type === 'number' ? 'right' : 'left',
            verticalAlign: 'middle',
            font: { family: 'Microsoft YaHei', size: 9, bold: true, color: theme.headerText },
            backgroundColor: theme.headerBg,
            border: borderCfg,
          })),
        },
      ],
    };

    bands.push({
      id: 'band_wizard_header',
      name: 'Header1',
      type: 'header',
      height: 8,
      components: [headerTable],
    });

    const dataTable: TableComponent = {
      id: nextId('wiz_tbl_data'),
      name: 'DetailDataTable',
      type: 'table',
      x: 0,
      y: 0,
      width: contentW,
      height: 7.5,
      showBorder: true,
      border: borderCfg,
      columns: args.selectedDetailFields.map((f, i) => ({
        id: `col_d_${i}`,
        header: f.label,
        field: f.name,
        width: i === colCount - 1 ? Math.max(8, Math.round((contentW - eachW * (colCount - 1)) * 10) / 10) : eachW,
        cellType: 'text',
      })),
      rows: [
        {
          id: 'row_data',
          height: 7.5,
          cells: args.selectedDetailFields.map((f, i) => ({
            id: `cd_${i}`,
            text: `{${args.detailArrayId}.${f.name}}`,
            width: i === colCount - 1 ? Math.max(8, Math.round((contentW - eachW * (colCount - 1)) * 10) / 10) : eachW,
            textAlign: f.type === 'number' ? 'right' : 'left',
            verticalAlign: 'middle',
            font: { family: 'Microsoft YaHei', size: 9, color: '#111827' },
            border: borderCfg,
          })),
        },
      ],
    };

    bands.push({
      id: 'band_wizard_data',
      name: 'DataBand1',
      type: 'data',
      height: 7.5,
      dataSource: args.detailArrayId,
      dataBand: { dataSourceId: args.detailArrayId },
      components: [dataTable],
    });

    if (args.includeTotals) {
      const footerTable: TableComponent = {
        id: nextId('wiz_tbl_sum'),
        name: 'DetailSummaryTable',
        type: 'table',
        x: 0,
        y: 0,
        width: contentW,
        height: 8,
        showBorder: true,
        border: borderCfg,
        columns: args.selectedDetailFields.map((f, i) => ({
          id: `col_f_${i}`,
          header: '',
          field: f.name,
          width: i === colCount - 1 ? Math.max(8, Math.round((contentW - eachW * (colCount - 1)) * 10) / 10) : eachW,
          cellType: 'text',
        })),
        rows: [
          {
            id: 'row_sum',
            height: 8,
            backgroundColor: theme.totalBg,
            cells: args.selectedDetailFields.map((f, i) => ({
              id: `cf_${i}`,
              text: i === 0
                ? (isEn ? 'Total' : '合计')
                : f.type === 'number'
                  ? `SUM({${args.detailArrayId}.${f.name}})`
                  : '',
              width: i === colCount - 1 ? Math.max(8, Math.round((contentW - eachW * (colCount - 1)) * 10) / 10) : eachW,
              textAlign: f.type === 'number' ? 'right' : 'left',
              verticalAlign: 'middle',
              font: { family: 'Microsoft YaHei', size: 9, bold: true, color: theme.headerText },
              backgroundColor: theme.totalBg,
              border: borderCfg,
            })),
          },
        ],
      };

      bands.push({
        id: 'band_wizard_footer',
        name: 'Footer1',
        type: 'footer',
        height: 10,
        components: [footerTable],
      });
    }
  } else {
    bands.push({
      id: 'band_wizard_data',
      name: 'DataBand1',
      type: 'data',
      height: 30,
      components: [],
    });
  }

  // 3. Optional Page Footer
  if (args.includePageFooter) {
    bands.push({
      id: 'band_wizard_page_footer',
      name: 'PageFooter1',
      type: 'pageFooter',
      height: 10,
      components: [
        {
          id: nextId('wiz_pf_date'),
          name: 'PrintDateText',
          type: 'text',
          x: 0,
          y: 2,
          width: contentW * 0.5,
          height: 6,
          text: isEn ? 'Print Date: {Today}' : '打印日期: {Today}',
          font: { family: 'Microsoft YaHei', size: 8, color: '#64748b' },
          textAlign: 'left',
          verticalAlign: 'middle',
        } as TextComponent,
        {
          id: nextId('wiz_pf_page'),
          name: 'PageNumberText',
          type: 'text',
          x: contentW * 0.5,
          y: 2,
          width: contentW * 0.5,
          height: 6,
          text: isEn ? 'Page {PageNumber} of {TotalPages}' : '第 {PageNumber} 页 / 共 {TotalPages} 页',
          font: { family: 'Microsoft YaHei', size: 8, color: '#64748b' },
          textAlign: 'right',
          verticalAlign: 'middle',
        } as TextComponent,
      ],
    });
  }

  tpl.pages = [
    {
      id: args.baseTemplate.pages[0]?.id || 'page_1',
      name: isEn ? 'Page 1' : '页面 1',
      width: paper.width,
      height: paper.height,
      orientation: paper.orientation,
      unlimitedHeight: paper.unlimitedHeight,
      margins: { top: paper.margin, right: paper.margin, bottom: paper.margin, left: paper.margin },
      bands,
    },
  ];
  return tpl;
}

export function openReportWizardDialog(ctx: DesignerContext): void {
  const isEn = ctx.getLocale() === 'en-US';
  const lbl = (zh: string, en: string) => (isEn ? en : zh);
  const st = ctx.store.getState();
  const { headerFields, arraySources } = discoverWizardSchema(ctx);

  let title = st.template.name || lbl('新建业务报表', 'New Business Report');
  let paper: PaperPresetId = 'a4p';
  let themeId = 'blue';
  let headerColumns: 2 | 3 = 2;
  const selectedHeaderSet = new Set(headerFields.slice(0, 6).map(f => f.name));
  let detailArrayId = arraySources[0]?.id ?? '';
  let selectedDetailSet = new Set((arraySources[0]?.fields ?? []).slice(0, 6).map(f => f.name));
  let includeTotals = true;
  let includePageFooter = true;

  const body = h('div', {
    className: 'rd-ui-form',
    attrs: { 'data-testid': 'report-wizard-dialog' },
    style: { display: 'flex', flexDirection: 'column', gap: 12 },
  });

  const existingCompCount = st.template.pages.reduce(
    (sum, p) => sum + p.bands.reduce((bs, b) => bs + b.components.length, 0),
    0,
  );
  if (existingCompCount > 0) {
    body.appendChild(
      h('div', {
        style: {
          padding: '6px 10px',
          borderRadius: 4,
          fontSize: 12,
          background: 'var(--rd-surface-alt, #fffbeb)',
          border: '1px solid var(--rd-border, #fcd34d)',
          color: 'var(--rd-text, #92400e)',
        },
        text: lbl(
          `提示：当前模板已有 ${existingCompCount} 个组件，生成后将替换当前画布内容（支持 Ctrl+Z 一键撤销）。`,
          `Note: Current template has ${existingCompCount} component(s) and will be replaced (press Ctrl+Z to undo).`,
        ),
      }),
    );
  }

  body.appendChild(
    createFormItem(
      lbl('报表标题', 'Report Title'),
      createInput({ ariaLabel: lbl('报表标题', 'Report Title'), value: title, onChange: v => { title = v; } }),
    ),
  );

  body.appendChild(
    createFormItem(
      lbl('纸张与版式', 'Paper Preset'),
      createSelect<PaperPresetId>({
        ariaLabel: lbl('纸张与版式', 'Paper Preset'),
        value: paper,
        options: (Object.entries(PAPER_PRESETS) as Array<[PaperPresetId, typeof PAPER_PRESETS[PaperPresetId]]>).map(([k, v]) => ({
          value: k,
          label: lbl(v.zh, v.en),
        })),
        onChange: v => { if (v) paper = v; },
      }),
    ),
  );

  body.appendChild(
    createFormItem(
      lbl('配色风格', 'Style Theme'),
      createSelect<string>({
        ariaLabel: lbl('配色风格', 'Style Theme'),
        value: themeId,
        options: WIZARD_THEMES.map(th => ({ value: th.id, label: lbl(th.zh, th.en) })),
        onChange: v => { if (v) themeId = v; },
      }),
    ),
  );

  // Header fields checklist
  if (headerFields.length > 0) {
    body.appendChild(
      createFormItem(
        lbl('主表头列数', 'Header Columns'),
        createSelect<string>({
          ariaLabel: lbl('主表头列数', 'Header Columns'),
          value: String(headerColumns),
          options: [
            { value: '2', label: lbl('2 列排布', '2 Columns') },
            { value: '3', label: lbl('3 列排布', '3 Columns') },
          ],
          onChange: v => { headerColumns = v === '3' ? 3 : 2; },
        }),
      ),
    );
    const headerGrid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, maxHeight: 110, overflowY: 'auto', padding: 6, border: '1px solid var(--rd-border, #e5e7eb)', borderRadius: 4 } });
    for (const f of headerFields) {
      headerGrid.appendChild(
        createCheckbox({
          checked: selectedHeaderSet.has(f.name),
          label: f.label,
          onChange: checked => {
            if (checked) selectedHeaderSet.add(f.name);
            else selectedHeaderSet.delete(f.name);
          },
        }),
      );
    }
    body.appendChild(createFormItem(lbl('主表头字段', 'Header Fields'), headerGrid));
  }

  // Detail array selector + columns
  const detailColsHost = h('div');
  const renderDetailCols = () => {
    detailColsHost.textContent = '';
    const src = arraySources.find(a => a.id === detailArrayId);
    if (!src) {
      detailColsHost.appendChild(h('div', { className: 'rd-prop-hint', text: lbl('当前数据源无数组明细，可先导入 JSON 数据后再使用明细表生成。', 'No array data source detected.') }));
      return;
    }
    const colGrid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, maxHeight: 120, overflowY: 'auto', padding: 6, border: '1px solid var(--rd-border, #e5e7eb)', borderRadius: 4 } });
    for (const f of src.fields) {
      colGrid.appendChild(
        createCheckbox({
          checked: selectedDetailSet.has(f.name),
          label: `${f.label}${f.type === 'number' ? lbl(' (数值)', ' (Number)') : ''}`,
          onChange: checked => {
            if (checked) selectedDetailSet.add(f.name);
            else selectedDetailSet.delete(f.name);
          },
        }),
      );
    }
    detailColsHost.appendChild(colGrid);
  };

  if (arraySources.length > 0) {
    body.appendChild(
      createFormItem(
        lbl('明细数据源', 'Detail Array'),
        createSelect<string>({
          ariaLabel: lbl('明细数据源', 'Detail Array'),
          value: detailArrayId,
          options: arraySources.map(a => ({ value: a.id, label: a.label })),
          onChange: v => {
            detailArrayId = v ?? '';
            const nextSrc = arraySources.find(a => a.id === detailArrayId);
            selectedDetailSet = new Set((nextSrc?.fields ?? []).slice(0, 6).map(f => f.name));
            renderDetailCols();
          },
        }),
      ),
    );
    body.appendChild(createFormItem(lbl('明细表格列', 'Detail Columns'), detailColsHost));
    renderDetailCols();
  }

  const optionsRow = h('div', { style: { display: 'flex', gap: 16, flexWrap: 'wrap' } });
  optionsRow.appendChild(createCheckbox({ checked: includeTotals, label: lbl('自动生成数值合计行 (SUM)', 'Auto SUM Totals Row'), onChange: v => { includeTotals = v; } }));
  optionsRow.appendChild(createCheckbox({ checked: includePageFooter, label: lbl('自动添加页脚（日期与页码）', 'Add Page Footer (Date & Page #)'), onChange: v => { includePageFooter = v; } }));
  body.appendChild(createFormItem(lbl('附加选项', 'Options'), optionsRow));

  const modal = openModal({
    title: lbl('一键报表向导', 'One-Click Report Wizard'),
    width: 600,
    body,
    onClose: () => modal.close(),
    footer: [
      createButton({ label: lbl('取消', 'Cancel'), onClick: () => modal.close() }),
      createButton({
        label: lbl('一键生成报表', 'Generate Report'),
        variant: 'primary',
        testId: 'report-wizard-generate-btn',
        onClick: () => {
          const detailSrc = arraySources.find(a => a.id === detailArrayId);
          const nextTemplate = buildWizardReportTemplate({
            baseTemplate: ctx.store.getState().template,
            title,
            paper,
            themeId,
            headerColumns,
            selectedHeaderFields: headerFields.filter(f => selectedHeaderSet.has(f.name)),
            detailArrayId,
            selectedDetailFields: (detailSrc?.fields ?? []).filter(f => selectedDetailSet.has(f.name)),
            includeTotals,
            includePageFooter,
            locale: ctx.getLocale(),
          });
          ctx.store.getState().applyWizardTemplate(nextTemplate);
          showToast(lbl('已通过向导生成报表模板（可随时 Ctrl+Z 撤销）', 'Report generated (press Ctrl+Z to undo)'), 'success');
          modal.close();
        },
      }),
    ],
  });
}
