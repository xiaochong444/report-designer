import { describe, expect, it } from 'vitest';
import { expandJsonDataBySources, mergeInferredDataSources, renderReport, type RenderBandBox, type RenderDocument, type RenderText } from '@report-designer/core';
import { sampleGroups, sampleReports } from '../templates';
import { projectRecordData, projectRecordTemplate } from '../templates/project-record';

const EPSILON_MM = 0.001;

function renderedContent(document: RenderDocument): string[] {
  return document.pages
    .flatMap(page => page.items)
    .flatMap(item => item.components)
    .flatMap((component: any) => {
      if (component.type === 'table') {
        return component.rows.flatMap((row: any[]) => row.map(cell => cell.content));
      }
      return [component.content];
    })
    .filter((value: unknown): value is string => value !== undefined && value !== null && value !== '');
}

function bandsOf(document: RenderDocument, bandId: string): RenderBandBox[] {
  return document.pages.flatMap(page => page.items.filter(item => item.bandId === bandId));
}

function remarkOf(band: RenderBandBox): RenderText {
  const remark = band.components.find(component => component.id === 'prj-remark') as RenderText | undefined;
  if (!remark) throw new Error('expected the remark text component');
  return remark;
}

describe('project record auto grow example', () => {
  it('registers the sample in the document print group', () => {
    const sample = sampleReports.find(report => report.key === 'projectRecord');

    expect(sample?.label).toBe('项目记录单自动增长');
    expect(sampleGroups.find(group => group.label === '单据打印')?.samples).toContain('projectRecord');
  });

  it('grows the one line remark box and the report title band with it', () => {
    const modelBand = projectRecordTemplate.pages[0].bands.find(band => band.id === 'prj-report-title');
    const modelRemark = modelBand?.components.find(component => component.id === 'prj-remark');
    expect(modelRemark).toMatchObject({ type: 'text', height: 8, canGrow: true, canShrink: false, verticalAlign: 'top' });

    const document = renderReport(projectRecordTemplate, projectRecordData);
    const [band] = bandsOf(document, 'prj-report-title');
    const remark = remarkOf(band);
    const lineHeight = remark.style?.lineHeightMm ?? 0;
    const lineCount = remark.height / lineHeight;

    expect(document.pages).toHaveLength(1);
    expect(lineHeight).toBeGreaterThan(0);
    // 真实简介有 4 个逻辑行，其中项目简介本身要折行，量出来远超设计时的一行高
    expect(lineCount).toBeGreaterThanOrEqual(4);
    expect(lineCount).toBeCloseTo(Math.round(lineCount), 2);
    expect(remark.height).toBeGreaterThan(modelRemark!.height);
    expect(band.height).toBeCloseTo(remark.y - band.y + remark.height, 3);
    expect(band.height).toBeGreaterThan(modelBand!.height);
    expect(band.overflow).toBe(false);

    for (const component of band.components) {
      expect(component.overflow).toBe(false);
      expect(component.y - band.y + component.height).toBeLessThanOrEqual(band.height + EPSILON_MM);
    }
  });

  it('pushes the sections below the grown title band down', () => {
    const document = renderReport(projectRecordTemplate, projectRecordData);
    const [titleBand] = bandsOf(document, 'prj-report-title');
    const [itemHeaderBand] = bandsOf(document, 'prj-item-header');
    const [summaryBand] = bandsOf(document, 'prj-report-summary');

    expect(itemHeaderBand.y).toBeCloseTo(titleBand.y + titleBand.height, 3);
    expect(summaryBand.overflow).toBe(false);
    expect(document.pages.flatMap(page => page.items).every(item => item.overflow === false)).toBe(true);
  });

  it('grows further when the remark gets longer', () => {
    const short = renderReport(projectRecordTemplate, { ...projectRecordData, Remark: '储值有效性判断' });
    const long = renderReport(projectRecordTemplate, projectRecordData);
    const shortBand = bandsOf(short, 'prj-report-title')[0];
    const longBand = bandsOf(long, 'prj-report-title')[0];

    expect(remarkOf(longBand).height).toBeGreaterThan(remarkOf(shortBand).height);
    expect(longBand.height).toBeGreaterThan(shortBand.height);
    expect(bandsOf(long, 'prj-item-header')[0].y).toBeGreaterThan(bandsOf(short, 'prj-item-header')[0].y);
  });

  it('renders the real project record through the viewer and designer data paths', () => {
    const document = renderReport(projectRecordTemplate, projectRecordData);
    const content = renderedContent(document);

    expect(content).toEqual(expect.arrayContaining([
      '关于会员储值有效性判断解决方案',
      '2026-0046',
      '开发部',
      '周龙',
      '已完成',
      '满意',
      '2026-08-20',
      '6000.00 元',
      '0.00 H',
      '储值表字段新增及程序修改',
      '周龙，缪泽润',
      '优化薪资核算系统',
      '创建人：admin',
      '审核人：张文峰',
      '10.00%',
      '32.50%',
      '1/1',
    ]));

    expect(bandsOf(document, 'prj-item-data')).toHaveLength(projectRecordData.Items.length);
    expect(bandsOf(document, 'prj-contribution-data')).toHaveLength(projectRecordData.ValueContributions.length);

    const runtimeTemplate = mergeInferredDataSources(projectRecordTemplate, projectRecordData);
    const designerData = expandJsonDataBySources(projectRecordData, runtimeTemplate.dataSources);
    expect(renderedContent(renderReport(runtimeTemplate, designerData))).toEqual(content);
  });
});
