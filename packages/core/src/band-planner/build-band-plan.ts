import type { Band, ReportTemplate } from '../template-model/types';
import type { BandPlan, DataSectionPlan } from './band-plan';

interface PendingBands {
  headers: Band[];
  groupHeaders: Band[];
  columnHeaders: Band[];
}

export function buildBandPlan(template: ReportTemplate): BandPlan {
  const plan: BandPlan = {
    pageBands: { pageHeader: [], pageFooter: [], overlay: [] },
    reportBands: { reportTitle: [], reportSummary: [] },
    dataSections: [],
  };

  for (const page of template.pages) {
    appendPageToPlan(plan, page.bands);
  }

  linkMasterDetailSections(plan);
  return plan;
}

export function buildPageBandPlan(bands: Band[]): BandPlan {
  const plan: BandPlan = {
    pageBands: { pageHeader: [], pageFooter: [], overlay: [] },
    reportBands: { reportTitle: [], reportSummary: [] },
    dataSections: [],
  };
  appendPageToPlan(plan, bands);
  linkMasterDetailSections(plan);
  return plan;
}

function appendPageToPlan(plan: BandPlan, bands: Band[]): void {
  const pending = createPendingBands();
  let currentSection: DataSectionPlan | undefined;
  let lastBand: Band | undefined;

  for (const band of bands) {
    switch (band.type) {
      case 'pageHeader':
        plan.pageBands.pageHeader.push(band);
        break;
      case 'pageFooter':
        plan.pageBands.pageFooter.push(band);
        break;
      case 'overlay':
        plan.pageBands.overlay.push(band);
        break;
      case 'reportTitle':
        plan.reportBands.reportTitle.push(band);
        break;
      case 'reportSummary':
        plan.reportBands.reportSummary.push(band);
        break;
      case 'header':
        pending.headers.push(band);
        break;
      case 'groupHeader':
        pending.groupHeaders.push(band);
        break;
      case 'columnHeader':
        pending.columnHeaders.push(band);
        break;
      case 'data':
      case 'hierarchicalData':
        currentSection = createDataSection(band, pending);
        plan.dataSections.push(currentSection);
        resetPendingBands(pending);
        break;
      case 'emptyData':
        if (currentSection) {
          currentSection.emptyDataBands = [...(currentSection.emptyDataBands ?? []), band];
        } else {
          plan.reportBands.reportSummary.push(band);
        }
        break;
      case 'child':
        if (currentSection && lastBand) {
          const map = currentSection.childBandsByParentId ?? (currentSection.childBandsByParentId = {});
          map[lastBand.id] = [...(map[lastBand.id] ?? []), band];
        } else if (lastBand?.type === 'reportTitle') {
          plan.reportBands.reportTitle.push(band);
        } else {
          plan.reportBands.reportSummary.push(band);
        }
        break;
      case 'groupFooter':
        if (currentSection) {
          attachGroupFooter(currentSection, band);
        }
        break;
      case 'footer':
        currentSection?.footers.push(band);
        break;
      case 'columnFooter':
        currentSection?.columnFooters.push(band);
        break;
    }
    if (band.type !== 'child') {
      lastBand = band;
    }
  }
}

function linkMasterDetailSections(plan: BandPlan): void {
  const byBandId = new Map<string, DataSectionPlan>();
  for (const section of plan.dataSections) {
    byBandId.set(section.dataBand.id, section);
  }
  const nested = new Set<DataSectionPlan>();
  for (const section of plan.dataSections) {
    const masterBandId = section.dataBand.dataBand?.masterBandId;
    if (!masterBandId || masterBandId === section.dataBand.id) continue;
    const parent = byBandId.get(masterBandId);
    if (parent) {
      parent.detailSections = [...(parent.detailSections ?? []), section];
      nested.add(section);
    }
  }
  if (nested.size > 0) {
    plan.dataSections = plan.dataSections.filter(section => !nested.has(section));
  }
}

function createDataSection(dataBand: Band, pending: PendingBands): DataSectionPlan {
  return {
    dataBand,
    headers: [...pending.headers],
    groupPairs: pending.groupHeaders.map((header) => ({ header })),
    columnHeaders: [...pending.columnHeaders],
    columnFooters: [],
    footers: [],
    emptyDataBands: [],
    childBandsByParentId: {},
    detailSections: [],
  };
}

function attachGroupFooter(section: DataSectionPlan, footer: Band): void {
  const pair = [...section.groupPairs]
    .reverse()
    .find((candidate) => !candidate.footer);

  if (pair) {
    pair.footer = footer;
  }
}

function createPendingBands(): PendingBands {
  return { headers: [], groupHeaders: [], columnHeaders: [] };
}

function resetPendingBands(pending: PendingBands): void {
  pending.headers = [];
  pending.groupHeaders = [];
  pending.columnHeaders = [];
}
