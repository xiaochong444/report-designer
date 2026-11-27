import type { EventLogEntry } from '@report-designer/core';
import type { ViewerMessages } from '../i18n';
import { createViewerIcon } from '../ui/icons';

export interface EventLogPanelOptions {
  open: boolean;
  logs: EventLogEntry[];
  onClose: () => void;
  onSelect?: (entry: EventLogEntry) => void;
  onClear?: () => void;
  onExport?: (logs: EventLogEntry[]) => void;
  messages: ViewerMessages;
}

export interface EventLogPanelInstance {
  readonly element: HTMLDivElement;
  update: (options: EventLogPanelOptions) => void;
  destroy: () => void;
}

let radioGroupCounter = 0;

function levelLabel(level: EventLogEntry['level'], messages: ViewerMessages): string {
  if (level === 'warning') return messages.eventLogsWarning;
  if (level === 'error') return messages.eventLogsError;
  return messages.eventLogsInfo;
}

export function createEventLogPanel(initialOptions: EventLogPanelOptions): EventLogPanelInstance {
  let options = { ...initialOptions };
  let levelFilter: EventLogEntry['level'] | 'all' = 'all';
  const radioGroupName = `rd-viewer-log-filter-${++radioGroupCounter}`;
  const doc = document;

  const backdrop = doc.createElement('div');
  backdrop.className = 'rd-viewer-drawer-backdrop';
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      options.onClose();
    }
  });

  const drawer = doc.createElement('div');
  drawer.className = 'rd-viewer-drawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-modal', 'true');
  backdrop.appendChild(drawer);

  const header = doc.createElement('div');
  header.className = 'rd-viewer-drawer-header';
  const titleEl = doc.createElement('span');
  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'rd-viewer-btn';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.appendChild(createViewerIcon('close', doc));
  closeBtn.addEventListener('click', () => options.onClose());
  header.appendChild(titleEl);
  header.appendChild(closeBtn);
  drawer.appendChild(header);

  const body = doc.createElement('div');
  body.className = 'rd-viewer-drawer-body';
  drawer.appendChild(body);

  const onKeyDown = (event: KeyboardEvent) => {
    if (options.open && event.key === 'Escape') {
      options.onClose();
    }
  };
  doc.addEventListener('keydown', onKeyDown);

  const render = () => {
    const { open, logs, messages, onClear, onExport, onSelect } = options;
    backdrop.hidden = !open;
    if (!open) {
      return;
    }

    titleEl.textContent = messages.eventLogs;
    drawer.setAttribute('aria-label', messages.eventLogs);
    body.textContent = '';

    const filteredLogs = levelFilter === 'all' ? logs : logs.filter(entry => entry.level === levelFilter);
    const ownerLabel: Record<EventLogEntry['ownerType'], string> = {
      report: messages.ownerReport,
      page: messages.ownerPage,
      band: messages.ownerBand,
      component: messages.ownerComponent,
    };

    const controls = doc.createElement('div');
    controls.className = 'rd-viewer-drawer-controls';

    const radioGroup = doc.createElement('div');
    radioGroup.className = 'rd-viewer-radio-group';
    radioGroup.setAttribute('role', 'radiogroup');
    const filterItems: Array<{ label: string; value: EventLogEntry['level'] | 'all' }> = [
      { label: messages.eventLogsAll, value: 'all' },
      { label: messages.eventLogsInfo, value: 'info' },
      { label: messages.eventLogsWarning, value: 'warning' },
      { label: messages.eventLogsError, value: 'error' },
    ];
    for (const item of filterItems) {
      const label = doc.createElement('label');
      label.className = `rd-viewer-radio-option${levelFilter === item.value ? ' is-checked' : ''}`;
      const input = doc.createElement('input');
      input.type = 'radio';
      input.name = radioGroupName;
      input.value = item.value;
      input.checked = levelFilter === item.value;
      input.addEventListener('change', () => {
        levelFilter = item.value;
        render();
      });
      label.appendChild(input);
      label.appendChild(doc.createTextNode(item.label));
      radioGroup.appendChild(label);
    }
    controls.appendChild(radioGroup);

    const actionGroup = doc.createElement('div');
    actionGroup.className = 'rd-viewer-toolbar-group';
    if (onExport) {
      const exportBtn = doc.createElement('button');
      exportBtn.type = 'button';
      exportBtn.className = 'rd-viewer-btn';
      exportBtn.setAttribute('aria-label', messages.eventLogsExport);
      exportBtn.title = messages.eventLogsExport;
      exportBtn.disabled = filteredLogs.length === 0;
      exportBtn.appendChild(createViewerIcon('download', doc));
      exportBtn.addEventListener('click', () => onExport(filteredLogs));
      actionGroup.appendChild(exportBtn);
    }
    if (onClear) {
      const clearBtn = doc.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'rd-viewer-btn';
      clearBtn.setAttribute('aria-label', messages.eventLogsClear);
      clearBtn.title = messages.eventLogsClear;
      clearBtn.disabled = logs.length === 0;
      clearBtn.appendChild(createViewerIcon('delete', doc));
      clearBtn.addEventListener('click', () => onClear());
      actionGroup.appendChild(clearBtn);
    }
    controls.appendChild(actionGroup);
    body.appendChild(controls);

    if (filteredLogs.length === 0) {
      const emptyAlert = doc.createElement('div');
      emptyAlert.className = 'rd-viewer-alert';
      emptyAlert.setAttribute('role', 'alert');
      emptyAlert.textContent = messages.eventLogsEmpty;
      body.appendChild(emptyAlert);
      return;
    }

    const list = doc.createElement('div');
    list.className = 'rd-viewer-log-list';
    list.setAttribute('role', 'list');

    for (const entry of filteredLogs) {
      const item = doc.createElement('div');
      item.className = 'rd-viewer-log-item';
      item.setAttribute('role', 'listitem');

      const itemHeader = doc.createElement('div');
      itemHeader.className = 'rd-viewer-log-header';

      const meta = doc.createElement('div');
      meta.className = 'rd-viewer-log-meta';

      const tag = doc.createElement('span');
      tag.className = `rd-viewer-tag rd-viewer-tag-${entry.level}`;
      tag.textContent = levelLabel(entry.level, messages);
      meta.appendChild(tag);

      const ownerSpan = doc.createElement('span');
      ownerSpan.textContent = `${ownerLabel[entry.ownerType]} ${entry.ownerId}`;
      meta.appendChild(ownerSpan);

      const eventSpan = doc.createElement('span');
      eventSpan.textContent = entry.eventName;
      meta.appendChild(eventSpan);

      if (entry.line) {
        const lineSpan = doc.createElement('span');
        lineSpan.textContent = `${messages.line} ${entry.line}${entry.column ? `:${entry.column}` : ''}`;
        meta.appendChild(lineSpan);
      }

      itemHeader.appendChild(meta);

      if (onSelect) {
        const openBtn = doc.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'rd-viewer-btn';
        openBtn.setAttribute('aria-label', messages.eventLogsOpen);
        openBtn.title = messages.eventLogsOpen;
        openBtn.appendChild(createViewerIcon('aim', doc));
        openBtn.addEventListener('click', () => onSelect(entry));
        itemHeader.appendChild(openBtn);
      }

      item.appendChild(itemHeader);

      const msgEl = doc.createElement('div');
      msgEl.className = 'rd-viewer-log-message';
      msgEl.textContent = entry.message;
      item.appendChild(msgEl);

      const timeEl = doc.createElement('div');
      timeEl.className = 'rd-viewer-log-time';
      timeEl.textContent = entry.timestamp;
      item.appendChild(timeEl);

      if (entry.stackExcerpt) {
        const stackEl = doc.createElement('code');
        stackEl.className = 'rd-viewer-log-stack';
        stackEl.textContent = entry.stackExcerpt;
        item.appendChild(stackEl);
      }

      list.appendChild(item);
    }

    body.appendChild(list);
  };

  render();

  return {
    element: backdrop,
    update(nextOptions) {
      options = { ...nextOptions };
      render();
    },
    destroy() {
      doc.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
    },
  };
}
