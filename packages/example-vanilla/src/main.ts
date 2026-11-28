import type { EventLogEntry, ReportTemplate } from '@report-designer/core';
import '@report-designer/barcode/register';
import '@report-designer/chart/register';
import '@report-designer/monaco/register';
import {
  createDesigner,
  type DesignerEventNavigationTarget,
  type DesignerInstance,
  type DesignerLocale,
} from '@report-designer/designer';
import { createViewer, type ViewerInstance } from '@report-designer/viewer';
import { sampleReports, sampleSelectOptions } from '../../example/src/templates';
import {
  expressionExtensions,
  expressionFunctions,
  expressionVariables,
} from '../../example/src/expression-extensions';

type ViewMode = 'preview' | 'designer';

const messages: Record<DesignerLocale, {
  badge: string;
  samples: string;
  openDesigner: string;
  returnPreview: string;
}> = {
  'zh-CN': {
    badge: 'Pure JS',
    samples: '报表示例',
    openDesigner: '打开设计器',
    returnPreview: '返回预览',
  },
  'en-US': {
    badge: 'Pure JS',
    samples: 'Report Samples',
    openDesigner: 'Open Designer',
    returnPreview: 'Return to Preview',
  },
};

let sampleKey = sampleReports[0].key;
let viewMode: ViewMode = 'preview';
let locale: DesignerLocale = 'zh-CN';
let eventNavigationTarget: DesignerEventNavigationTarget | undefined;
const drafts: Record<string, ReportTemplate> = {};

let viewerInstance: ViewerInstance | null = null;
let designerInstance: DesignerInstance | null = null;

const app = document.getElementById('app')!;
const shell = document.createElement('div');
shell.className = 'demo-shell';

const header = document.createElement('header');
header.className = 'demo-header';

const badgeEl = document.createElement('span');
badgeEl.className = 'demo-badge';

const titleEl = document.createElement('span');
titleEl.className = 'demo-title';

const sampleSelect = document.createElement('select');
sampleSelect.className = 'demo-select';
sampleSelect.style.minWidth = '200px';
sampleSelect.setAttribute('data-testid', 'vanilla-sample-select');
for (const group of sampleSelectOptions) {
  const optGroupEl = document.createElement('optgroup');
  optGroupEl.label = group.label;
  for (const opt of group.options) {
    const optionEl = document.createElement('option');
    optionEl.value = opt.value;
    optionEl.textContent = opt.label;
    optGroupEl.appendChild(optionEl);
  }
  sampleSelect.appendChild(optGroupEl);
}

const nameEl = document.createElement('span');
nameEl.className = 'demo-sub';

const actions = document.createElement('div');
actions.className = 'demo-actions';

const localeSelect = document.createElement('select');
localeSelect.className = 'demo-select';
localeSelect.setAttribute('data-testid', 'vanilla-locale-select');
for (const item of [
  { value: 'zh-CN', label: '中文' },
  { value: 'en-US', label: 'English' },
]) {
  const optionEl = document.createElement('option');
  optionEl.value = item.value;
  optionEl.textContent = item.label;
  localeSelect.appendChild(optionEl);
}

const toggleBtn = document.createElement('button');
toggleBtn.type = 'button';
toggleBtn.setAttribute('data-testid', 'vanilla-mode-toggle');

actions.append(localeSelect, toggleBtn);
header.append(badgeEl, titleEl, sampleSelect, nameEl, actions);

const stage = document.createElement('main');
stage.className = 'demo-stage';

shell.append(header, stage);
app.appendChild(shell);

function getSelectedSample() {
  return sampleReports.find((item) => item.key === sampleKey) ?? sampleReports[0];
}

function getCurrentTemplate(): ReportTemplate {
  const selected = getSelectedSample();
  return drafts[selected.key] ?? selected.template;
}

function destroyActiveInstance() {
  viewerInstance?.destroy();
  viewerInstance = null;
  designerInstance?.destroy();
  designerInstance = null;
  stage.textContent = '';
}

function syncHeader() {
  const copy = messages[locale];
  const tpl = getCurrentTemplate();
  badgeEl.textContent = copy.badge;
  titleEl.textContent = copy.samples;
  nameEl.textContent = tpl.name;
  sampleSelect.value = sampleKey;
  localeSelect.value = locale;
  toggleBtn.textContent = viewMode === 'preview' ? copy.openDesigner : copy.returnPreview;
  toggleBtn.className = viewMode === 'preview' ? 'demo-btn demo-btn-primary' : 'demo-btn';
}

function renderStage() {
  destroyActiveInstance();
  syncHeader();

  const selected = getSelectedSample();
  const template = getCurrentTemplate();

  if (viewMode === 'preview') {
    viewerInstance = createViewer(stage, {
      template,
      data: selected.data,
      expressionFunctions,
      expressionVariables,
      locale,
      onEventLogSelect: (entry: EventLogEntry) => {
        eventNavigationTarget = {
          ownerType: entry.ownerType,
          ownerId: entry.ownerId,
          eventName: entry.eventName,
          line: entry.line,
          column: entry.column,
          nonce: Date.now(),
        };
        viewMode = 'designer';
        renderStage();
      },
    });
  } else {
    designerInstance = createDesigner(stage, {
      template,
      data: selected.data,
      expressionExtensions,
      expressionFunctions,
      expressionVariables,
      locale,
      eventNavigationTarget,
      onTemplateChange: (next) => {
        drafts[selected.key] = next;
        nameEl.textContent = next.name;
      },
      onClose: () => {
        viewMode = 'preview';
        renderStage();
      },
    });
  }
}

sampleSelect.addEventListener('change', () => {
  sampleKey = sampleSelect.value;
  eventNavigationTarget = undefined;
  renderStage();
});

localeSelect.addEventListener('change', () => {
  locale = localeSelect.value as DesignerLocale;
  syncHeader();
  viewerInstance?.setLocale(locale);
  designerInstance?.setLocale(locale);
});

toggleBtn.addEventListener('click', () => {
  viewMode = viewMode === 'preview' ? 'designer' : 'preview';
  renderStage();
});

renderStage();
