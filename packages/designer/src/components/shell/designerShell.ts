import type { RenderReportOptions, ReportTemplate } from '@report-designer/core';
import { createRuntimeExpressionCatalogExtensions, type ExpressionCatalogExtensions } from '../../expression/expression-catalog';
import { saveTemplate, saveTemplateAsJson, type DesignerSaveHandler } from '../template-save';
import { openTemplate } from '../template-open';
import { createDesignerCanvasFrame } from '../canvas/designerCanvasFrame';
import { createLeftPanel, type LeftPanelTabKey } from '../leftPanel';
import { createDesignerPropertyPanel } from '../panels/designerPropertyPanel';
import { createDesignerRibbon } from '../ribbon/designerRibbon';
import { createDesignerStatusBar } from './designerStatusBar';
import { openTextStyleLibraryDialog } from '../textStyleLibraryDialog';
import { openConditionalFormatManager } from '../conditionalFormatManager';
import { openReportCheckerDialog } from '../dialogs/reportCheckerDialog';
import { openReportWizardDialog } from '../dialogs/reportWizardDialog';
import { DisposableStore, h, type DesignerContext } from '../../ui/dom';
import {
  createButton,
  openFloatingMenu,
  openModal,
  showToast,
  syncOpenPortalThemes,
  type ContextMenuEntry,
  type ModalController,
} from '../../ui/controls';

type DockMode = 'pinned' | 'auto';
const LEFT_DOCK_STORAGE_KEY = 'rd-designer-left-panel-dock';
const PROPERTY_DOCK_STORAGE_KEY = 'rd-designer-property-panel-dock';
const LEFT_WIDTH_STORAGE_KEY = 'rd-designer-left-panel-width';
const PROPERTY_WIDTH_STORAGE_KEY = 'rd-designer-property-panel-width';
const DEFAULT_LEFT_WIDTH = 270;
const DEFAULT_PROPERTY_WIDTH = 310;
const MIN_DOCK_WIDTH = 200;
const MAX_DOCK_WIDTH = 460;
const DOCK_TAB_WIDTH = '30px';

function readDockMode(storageKey: string): DockMode {
  try {
    return window.localStorage.getItem(storageKey) === 'auto' ? 'auto' : 'pinned';
  } catch {
    return 'pinned';
  }
}

function writeDockMode(storageKey: string, mode: DockMode): void {
  try {
    window.localStorage.setItem(storageKey, mode);
  } catch {
    // ignore storage errors
  }
}

function readDockWidth(storageKey: string, fallback: number): number {
  try {
    const raw = Number(window.localStorage.getItem(storageKey));
    if (Number.isFinite(raw) && raw >= MIN_DOCK_WIDTH && raw <= MAX_DOCK_WIDTH) {
      return Math.round(raw);
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writeDockWidth(storageKey: string, width: number): void {
  try {
    window.localStorage.setItem(storageKey, String(Math.round(width)));
  } catch {
    // ignore storage errors
  }
}

export interface DesignerShellOptions {
  className?: string;
  subreports?: Record<string, ReportTemplate>;
  expressionExtensions?: ExpressionCatalogExtensions;
  expressionVariables?: RenderReportOptions['expressionVariables'];
  expressionFunctions?: RenderReportOptions['expressionFunctions'];
  onSave?: DesignerSaveHandler;
  showClose?: boolean;
  onClose?: () => void;
  enableCharts?: boolean;
}

export interface DesignerShellInstance {
  readonly element: HTMLDivElement;
  update: (options: Partial<DesignerShellOptions>) => void;
  destroy: () => void;
}

export function createDesignerShell(ctx: DesignerContext, initialOptions: DesignerShellOptions = {}): DesignerShellInstance {
  const disposables = new DisposableStore();
  let options: DesignerShellOptions = { showClose: true, ...initialOptions };
  let leftDockMode: DockMode = readDockMode(LEFT_DOCK_STORAGE_KEY);
  let propertyDockMode: DockMode = readDockMode(PROPERTY_DOCK_STORAGE_KEY);
  let leftWidth = readDockWidth(LEFT_WIDTH_STORAGE_KEY, DEFAULT_LEFT_WIDTH);
  let propertyWidth = readDockWidth(PROPERTY_WIDTH_STORAGE_KEY, DEFAULT_PROPERTY_WIDTH);
  let leftActiveTab: LeftPanelTabKey = 'tree';
  let leftOpen = false;
  let propertyOpen = false;
  let textStyleModal: ModalController | null = null;
  let conditionalFormatModal: ModalController | null = null;

  const openKeyboardShortcutsModal = () => {
    const isEn = ctx.getLocale() === 'en-US';
    const lbl = (zh: string, en: string) => (isEn ? en : zh);
    const groups: Array<{ title: string; items: Array<[string, string]> }> = [
      {
        title: lbl('通用与文件', 'General & File'),
        items: [
          ['Ctrl + S', lbl('保存报表模板', 'Save report template')],
          ['Ctrl + Z / Ctrl + Y', lbl('撤销 / 重做', 'Undo / Redo')],
          ['F5', lbl('切换设计 / 打印预览模式', 'Toggle Design / Print Preview')],
          ['Escape', lbl('取消当前拖拽/插入/选择', 'Cancel drag / insert / selection')],
        ],
      },
      {
        title: lbl('画布与组件操作', 'Canvas & Components'),
        items: [
          ['F2 / 双击', lbl('内联编辑文本或单元格（Shift+Enter 换行，Esc 取消）', 'Inline edit text / cell (Shift+Enter newline, Esc cancel)')],
          ['Ctrl + C / X / V / D', lbl('复制 / 剪切 / 粘贴 / 快速克隆', 'Copy / Cut / Paste / Duplicate')],
          ['Delete / Backspace', lbl('删除组件或清空选中单元格区域', 'Delete component or clear selected cells')],
          ['Alt + 拖拽组件', lbl('原地克隆并拖拽放置副本 / 临时跳过吸附', 'Clone on drag / bypass snap')],
          ['Shift + 拖拽 / 缩放', lbl('水平或垂直轴向锁定 / 等比缩放', 'Axis lock move / Aspect ratio resize')],
          ['Space + 拖拽 / Ctrl + 滚轮', lbl('抓手平移画布 / 指针居中缩放', 'Pan canvas / Cursor-centered zoom')],
          ['方向键 / Shift + 方向键', lbl('微调位置 / 微调尺寸（Alt 更精细，Ctrl 按网格）', 'Nudge move / resize (Alt fine, Ctrl grid)')],
        ],
      },
      {
        title: lbl('表达式与表格', 'Expressions & Tables'),
        items: [
          ['{ / / / Ctrl + Space', lbl('任意表达式框触发字段与函数智能补全', 'Trigger field & function autocomplete')],
          ['Ctrl + Enter', lbl('表达式弹窗中快捷确认应用', 'Confirm in Expression Editor')],
          ['Tab / Shift + Tab / 方向键', lbl('表格单元格间切换焦点（Shift+方向键框选区域）', 'Navigate table cells (Shift+Arrow range)')],
          ['拖拽 ⊞ 手柄', lbl('选中并整体拖动表格位置', 'Select & drag whole table')],
        ],
      },
    ];

    const bodyEl = h('div', { style: { display: 'grid', gap: 12, maxHeight: '62vh', overflowY: 'auto' } });
    for (const grp of groups) {
      const card = h('div', {
        style: {
          border: '1px solid var(--rd-border, #e5e7eb)',
          borderRadius: 6,
          padding: '8px 10px',
          background: 'var(--rd-surface-alt, #fafafa)',
        },
      });
      card.appendChild(h('div', {
        text: grp.title,
        style: { fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--rd-text, #1f2937)' },
      }));
      for (const [keys, desc] of grp.items) {
        card.appendChild(
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '3px 0', fontSize: 12 } },
            h('span', { text: desc, style: { color: 'var(--rd-muted, #475569)' } }),
            h('kbd', {
              text: keys,
              style: {
                padding: '1px 6px',
                borderRadius: 4,
                border: '1px solid var(--rd-border, #cbd5e1)',
                background: 'var(--rd-surface, #ffffff)',
                color: 'var(--rd-text, #0f172a)',
                fontFamily: 'Consolas, Monaco, monospace',
                fontSize: 11,
                whiteSpace: 'nowrap',
              },
            }),
          ),
        );
      }
      bodyEl.appendChild(card);
    }

    const modal = openModal({
      title: lbl('键盘快捷键速查', 'Keyboard Shortcuts'),
      width: 560,
      body: bodyEl,
      onClose: () => modal.close(),
      footer: [createButton({ label: lbl('知道了', 'Got it'), variant: 'primary', onClick: () => modal.close() })],
    });
  };

  const resolveExprExtensions = (): ExpressionCatalogExtensions | undefined => {
    const runtime = createRuntimeExpressionCatalogExtensions(options.expressionVariables, options.expressionFunctions);
    if (!options.expressionExtensions) return runtime;
    return {
      variables: [...(options.expressionExtensions.variables ?? []), ...(runtime?.variables ?? [])],
      functions: [...(options.expressionExtensions.functions ?? []), ...(runtime?.functions ?? [])],
      formats: options.expressionExtensions.formats,
    };
  };

  const root = h('div', {
    className: options.className ? `rd-designer-shell ${options.className}` : 'rd-designer-shell',
    attrs: { 'data-testid': 'designer-shell' },
  });

  // 1. Quick Access Bar
  const quickAccess = h('header', { className: 'rd-quick-access', attrs: { 'data-testid': 'designer-quick-access' } });
  const quickBtns = h('div', { className: 'rd-quick-access-buttons' });
  const quickTitle = h('div', { className: 'rd-quick-access-title' });
  const quickMeta = h('div', { className: 'rd-quick-access-meta' });
  quickAccess.appendChild(quickBtns);
  quickAccess.appendChild(quickTitle);
  quickAccess.appendChild(quickMeta);

  let canvasFrame!: ReturnType<typeof createDesignerCanvasFrame>;
  const openChecker = () => openReportCheckerDialog(ctx, {
    onLocate: issue => {
      if (issue.componentId) {
        canvasFrame.scrollToComponent(issue.componentId);
      }
    },
  });

  // 2. Ribbon
  const ribbon = createDesignerRibbon(ctx, {
    onSave: options.onSave,
    enableCharts: options.enableCharts,
    onOpenReportChecker: openChecker,
  });

  // 3. Body (Left Dock + Canvas + Property Dock)
  const body = h('div', { className: 'rd-designer-body', attrs: { 'data-testid': 'designer-body' } });

  const leftPanel = createLeftPanel(ctx, {
    activeTab: leftActiveTab,
    enableCharts: options.enableCharts,
    expressionExtensions: resolveExprExtensions(),
    onActiveTabChange: key => {
      leftActiveTab = key;
      syncDockLayout();
    },
  });

  canvasFrame = createDesignerCanvasFrame(ctx, {
    subreports: options.subreports,
    enableCharts: options.enableCharts,
    expressionExtensions: resolveExprExtensions(),
    expressionVariables: options.expressionVariables,
    expressionFunctions: options.expressionFunctions,
    onSave: options.onSave,
  });

  const propertyPanel = createDesignerPropertyPanel(ctx, {
    expressionExtensions: resolveExprExtensions(),
  });

  const bindDockSplitter = (side: 'left' | 'right'): HTMLDivElement => {
    const splitter = h('div', {
      className: `rd-dock-splitter rd-dock-splitter-${side}`,
      attrs: { 'data-testid': `designer-${side}-splitter`, role: 'separator', 'aria-orientation': 'vertical' },
    });
    splitter.addEventListener('mousedown', (ev: MouseEvent) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const startX = ev.clientX;
      const startW = side === 'left' ? leftWidth : propertyWidth;
      splitter.classList.add('is-dragging');
      const onMove = (moveEv: MouseEvent) => {
        const delta = side === 'left' ? (moveEv.clientX - startX) : (startX - moveEv.clientX);
        const next = Math.max(MIN_DOCK_WIDTH, Math.min(MAX_DOCK_WIDTH, Math.round(startW + delta)));
        if (side === 'left') leftWidth = next;
        else propertyWidth = next;
        syncDockLayout();
      };
      const onUp = () => {
        splitter.classList.remove('is-dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (side === 'left') writeDockWidth(LEFT_WIDTH_STORAGE_KEY, leftWidth);
        else writeDockWidth(PROPERTY_WIDTH_STORAGE_KEY, propertyWidth);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
    return splitter;
  };

  // Left Dock wrapper
  const leftDock = h('div', { attrs: { 'data-testid': 'designer-left-dock' } });
  const leftStrip = h('div', { className: 'rd-dock-strip', attrs: { 'data-testid': 'designer-left-dock-strip' } });
  const leftContent = h('div', { className: 'rd-dock-content' }, leftPanel.element);
  const leftSplitter = bindDockSplitter('left');
  leftDock.appendChild(leftStrip);
  leftDock.appendChild(leftContent);
  leftDock.appendChild(leftSplitter);

  // Right Dock wrapper
  const rightDock = h('div', { attrs: { 'data-testid': 'designer-property-dock' } });
  const rightStrip = h('div', { className: 'rd-dock-strip', attrs: { 'data-testid': 'designer-property-dock-strip' } });
  const rightContent = h('div', { className: 'rd-dock-content' }, propertyPanel.element);
  const rightSplitter = bindDockSplitter('right');
  rightDock.appendChild(rightSplitter);
  rightDock.appendChild(rightStrip);
  rightDock.appendChild(rightContent);

  body.appendChild(leftDock);
  body.appendChild(canvasFrame.element);
  body.appendChild(rightDock);

  // 4. Status Bar
  const statusBar = createDesignerStatusBar(ctx, { onOpenReportChecker: openChecker });

  root.appendChild(quickAccess);
  root.appendChild(ribbon.element);
  root.appendChild(body);
  root.appendChild(statusBar.element);

  const renderQuickAccess = () => {
    const t = ctx.t;
    const st = ctx.store.getState();
    quickBtns.textContent = '';
    quickBtns.appendChild(
      createButton({
        ariaLabel: t('shell.open'),
        title: t('shell.open'),
        icon: 'open',
        variant: 'text',
        onClick: () => openTemplate(tpl => ctx.store.getState().loadTemplate(tpl), { hasUnsavedChanges: ctx.store.getState().isDirty, t }),
      }),
    );
    quickBtns.appendChild(
      createButton({
        ariaLabel: t('shell.save'),
        title: `${t('shell.save')} (Ctrl+S)`,
        icon: 'save',
        variant: 'text',
        onClick: () => {
          const isEnSave = ctx.getLocale() === 'en-US';
          void saveTemplate(ctx.store.getState().template, options.onSave, {
            onSuccess: () => {
              ctx.store.getState().markSaved();
              showToast(isEnSave ? 'Report saved' : '报表已保存', 'success');
            },
            onError: (err) => {
              showToast(isEnSave ? `Save failed: ${String(err)}` : `保存失败：${String(err)}`, 'error');
            },
          });
        },
      }),
    );
    quickBtns.appendChild(
      createButton({
        ariaLabel: t('common.saveAsJson'),
        title: t('common.saveAsJson'),
        icon: 'download',
        variant: 'text',
        onClick: () => saveTemplateAsJson(ctx.store.getState().template),
      }),
    );
    quickBtns.appendChild(h('span', { className: 'rd-quick-access-separator' }));
    quickBtns.appendChild(
      createButton({
        ariaLabel: t('shell.undo'),
        title: t('shell.undo'),
        icon: 'undo',
        variant: 'text',
        disabled: !st.canUndo(),
        onClick: () => ctx.store.getState().undo(),
      }),
    );
    quickBtns.appendChild(
      createButton({
        ariaLabel: t('shell.redo'),
        title: t('shell.redo'),
        icon: 'redo',
        variant: 'text',
        disabled: !st.canRedo(),
        onClick: () => ctx.store.getState().redo(),
      }),
    );

    const isEn = ctx.getLocale() === 'en-US';
    const timeline = st.getHistoryTimeline();
    const totalHistorySteps = timeline.past.length + timeline.future.length;
    quickBtns.appendChild(
      createButton({
        testId: 'designer-history-btn',
        ariaLabel: isEn ? 'History Timeline' : '操作历史记录',
        title: isEn ? 'Undo/Redo History Timeline' : '查看操作历史并跳转任意步骤',
        icon: 'down',
        variant: 'text',
        disabled: totalHistorySteps === 0,
        onClick: (ev) => {
          const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
          const currentTimeline = ctx.store.getState().getHistoryTimeline();
          const currentLen = currentTimeline.past.length;
          const items: ContextMenuEntry[] = [
            {
              key: 'hist-0',
              label: isEn ? 'Initial State' : '初始状态',
              checked: currentLen === 0,
              onClick: () => ctx.store.getState().jumpToHistory(0),
            },
            ...currentTimeline.past.map(entry => ({
              key: `hist-${entry.index}`,
              label: `${entry.index}. ${entry.label}`,
              checked: entry.index === currentLen,
              onClick: () => ctx.store.getState().jumpToHistory(entry.index),
            })),
            ...(currentTimeline.future.length > 0 ? [{ type: 'divider' as const, key: 'hist-div' }] : []),
            ...currentTimeline.future.map(entry => ({
              key: `hist-f-${entry.index}`,
              label: `${entry.index}. ${entry.label} (${isEn ? 'redo' : '重做'})`,
              onClick: () => ctx.store.getState().jumpToHistory(entry.index),
            })),
          ];
          openFloatingMenu({ x: rect.left, y: rect.bottom + 4, testId: 'designer-history-menu', items });
        },
      }),
    );

    const baseTitle = st.template.name || t('shell.untitledReport');
    quickTitle.textContent = st.isDirty ? `● ${baseTitle}` : baseTitle;
    quickTitle.title = st.isDirty
      ? (isEn ? `${baseTitle} (Unsaved changes)` : `${baseTitle}（有未保存的更改）`)
      : baseTitle;
    const activeTheme = st.designerTheme ?? 'light';
    root.dataset.theme = activeTheme;
    syncOpenPortalThemes(activeTheme);

    quickMeta.textContent = '';
    quickMeta.appendChild(
      createButton({
        testId: 'open-report-wizard-btn',
        ariaLabel: isEn ? 'Report Wizard' : '报表向导',
        title: isEn ? 'One-Click Report Wizard' : '一键报表向导（根据当前数据自动生成报表）',
        label: isEn ? 'Wizard' : '向导',
        icon: 'appstore',
        variant: 'text',
        onClick: () => openReportWizardDialog(ctx),
      }),
    );
    quickMeta.appendChild(
      createButton({
        testId: 'toggle-live-data-preview',
        ariaLabel: isEn ? 'Live Data Preview' : '画布实时数据预览',
        title: isEn ? 'Toggle Live JSON Data Values on Canvas' : '切换画布实时数据预览（直接查看绑定字段真实值）',
        label: st.liveDataPreview ? (isEn ? 'Live Data: On' : '实时数据: 开') : (isEn ? 'Live Data' : '实时数据'),
        icon: 'eye',
        variant: st.liveDataPreview ? 'primary' : 'text',
        onClick: () => ctx.store.getState().setLiveDataPreview(!st.liveDataPreview),
      }),
    );
    quickMeta.appendChild(
      createButton({
        testId: 'quick-report-checker',
        ariaLabel: isEn ? 'Report Checker' : '报表体检',
        title: isEn ? 'Report Checker' : '报表体检',
        icon: 'checker',
        variant: 'text',
        onClick: openChecker,
      }),
    );
    quickMeta.appendChild(
      createButton({
        testId: 'designer-shortcuts-btn',
        ariaLabel: isEn ? 'Keyboard Shortcuts' : '键盘快捷键',
        title: isEn ? 'Keyboard Shortcuts Cheat Sheet' : '查看键盘快捷键速查表',
        label: '?',
        variant: 'text',
        onClick: openKeyboardShortcutsModal,
      }),
    );
    quickMeta.appendChild(
      createButton({
        testId: 'designer-theme-switcher',
        ariaLabel: isEn ? 'Switch Theme' : '切换主题',
        title: isEn ? 'Switch Designer Theme' : '切换设计器主题 (浅色 / 暗色 / Office蓝)',
        icon: 'palette',
        variant: 'text',
        onClick: (ev) => {
          const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
          openFloatingMenu({
            x: Math.max(8, rect.right - 130),
            y: rect.bottom + 4,
            testId: 'designer-theme-menu',
            items: [
              {
                key: 'light',
                label: `${st.designerTheme === 'light' ? '✓ ' : ''}${isEn ? 'Light' : '浅色默认'}`,
                onClick: () => ctx.store.getState().setDesignerTheme('light'),
              },
              {
                key: 'office-blue',
                label: `${st.designerTheme === 'office-blue' ? '✓ ' : ''}${isEn ? 'Office Blue' : 'Office 蓝'}`,
                onClick: () => ctx.store.getState().setDesignerTheme('office-blue'),
              },
              {
                key: 'dark',
                label: `${st.designerTheme === 'dark' ? '✓ ' : ''}${isEn ? 'Dark' : '深色夜间'}`,
                onClick: () => ctx.store.getState().setDesignerTheme('dark'),
              },
            ],
          });
        },
      }),
    );
    quickMeta.appendChild(h('span', { text: t('shell.designerName') }));
    if (options.showClose !== false) {
      quickMeta.appendChild(
        createButton({
          testId: 'designer-close-button',
          ariaLabel: t('shell.close'),
          title: t('shell.close'),
          icon: 'close',
          variant: 'text',
          onClick: () => options.onClose?.(),
        }),
      );
    }
  };

  const syncDockLayout = () => {
    const t = ctx.t;
    const leftWidthPx = `${leftWidth}px`;
    const propWidthPx = `${propertyWidth}px`;
    const leftCol = leftDockMode === 'pinned' ? leftWidthPx : DOCK_TAB_WIDTH;
    const propCol = propertyDockMode === 'pinned' ? propWidthPx : DOCK_TAB_WIDTH;
    body.style.gridTemplateColumns = `${leftCol} minmax(360px, 1fr) ${propCol}`;

    leftDock.className = `rd-dock-panel rd-dock-panel-left ${leftDockMode === 'pinned' ? 'rd-dock-panel-pinned' : 'rd-dock-panel-auto'}${leftOpen ? ' rd-dock-panel-open' : ''}`;
    leftDock.style.setProperty('--rd-dock-width', leftWidthPx);
    leftSplitter.style.display = leftDockMode === 'pinned' ? '' : 'none';

    rightDock.className = `rd-dock-panel rd-dock-panel-right ${propertyDockMode === 'pinned' ? 'rd-dock-panel-pinned' : 'rd-dock-panel-auto'}${propertyOpen ? ' rd-dock-panel-open' : ''}`;
    rightDock.style.setProperty('--rd-dock-width', propWidthPx);
    rightSplitter.style.display = propertyDockMode === 'pinned' ? '' : 'none';

    // Pin buttons
    leftContent.querySelector('.rd-dock-pin-button')?.remove();
    const leftPin = createButton({
      className: `rd-dock-pin-button ${leftDockMode === 'pinned' ? 'rd-dock-pin-button-vertical' : 'rd-dock-pin-button-horizontal'}`,
      ariaLabel: leftDockMode === 'pinned' ? t('shell.unpinLeftPanel') : t('shell.pinLeftPanel'),
      title: leftDockMode === 'pinned' ? t('shell.unpinLeftPanel') : t('shell.pinLeftPanel'),
      icon: 'pin',
      variant: 'text',
      onClick: () => {
        leftDockMode = leftDockMode === 'pinned' ? 'auto' : 'pinned';
        leftOpen = false;
        writeDockMode(LEFT_DOCK_STORAGE_KEY, leftDockMode);
        syncDockLayout();
      },
    });
    leftContent.appendChild(leftPin);

    rightContent.querySelector('.rd-dock-pin-button')?.remove();
    const rightPin = createButton({
      className: `rd-dock-pin-button ${propertyDockMode === 'pinned' ? 'rd-dock-pin-button-vertical' : 'rd-dock-pin-button-horizontal'}`,
      ariaLabel: propertyDockMode === 'pinned' ? t('shell.unpinPropertyPanel') : t('shell.pinPropertyPanel'),
      title: propertyDockMode === 'pinned' ? t('shell.unpinPropertyPanel') : t('shell.pinPropertyPanel'),
      icon: 'pin',
      variant: 'text',
      onClick: () => {
        propertyDockMode = propertyDockMode === 'pinned' ? 'auto' : 'pinned';
        propertyOpen = false;
        writeDockMode(PROPERTY_DOCK_STORAGE_KEY, propertyDockMode);
        syncDockLayout();
      },
    });
    rightContent.appendChild(rightPin);

    // Auto-hide strips
    leftStrip.textContent = '';
    const leftTabs: Array<{ key: LeftPanelTabKey; label: string; testId: string }> = [
      { key: 'palette', label: t('leftPanel.components'), testId: 'designer-left-dock-tab-palette' },
      { key: 'data', label: t('leftPanel.dictionary'), testId: 'designer-left-dock-tab-data' },
      { key: 'tree', label: t('leftPanel.report'), testId: 'designer-left-dock-tab-tree' },
    ];
    for (const tab of leftTabs) {
      leftStrip.appendChild(
        h('button', {
          className: `rd-dock-strip-tab${leftActiveTab === tab.key ? ' rd-dock-strip-tab-active' : ''}`,
          text: tab.label,
          attrs: { type: 'button', 'data-testid': tab.testId },
          on: {
            click: () => {
              leftActiveTab = tab.key;
              leftOpen = true;
              leftPanel.setActiveTab(tab.key);
              syncDockLayout();
            },
          },
        }),
      );
    }

    rightStrip.textContent = '';
    rightStrip.appendChild(
      h('button', {
        className: 'rd-dock-strip-tab rd-dock-strip-tab-active',
        text: t('shell.propertyPanel'),
        attrs: { type: 'button', 'data-testid': 'designer-property-dock-tab-properties' },
        on: {
          click: () => {
            propertyOpen = !propertyOpen;
            syncDockLayout();
          },
        },
      }),
    );
  };

  const syncGlobalModals = () => {
    const st = ctx.store.getState();
    if (st.textStyleLibraryOpen && !textStyleModal) {
      textStyleModal = openTextStyleLibraryDialog(ctx, () => {
        textStyleModal = null;
        if (ctx.store.getState().textStyleLibraryOpen) {
          ctx.store.getState().closeTextStyleLibrary();
        }
      });
    } else if (!st.textStyleLibraryOpen && textStyleModal) {
      textStyleModal.close();
      textStyleModal = null;
    }

    if (st.conditionalFormatLibraryOpen && !conditionalFormatModal) {
      conditionalFormatModal = openConditionalFormatManager(ctx, () => {
        conditionalFormatModal = null;
        if (ctx.store.getState().conditionalFormatLibraryOpen) {
          ctx.store.getState().closeConditionalFormatLibrary();
        }
      });
    } else if (!st.conditionalFormatLibraryOpen && conditionalFormatModal) {
      conditionalFormatModal.close();
      conditionalFormatModal = null;
    }
  };

  const onStoreUpdate = () => {
    renderQuickAccess();
    syncGlobalModals();
  };

  const onLocaleUpdate = () => {
    renderQuickAccess();
    syncDockLayout();
  };

  // Close unpinned auto-hide docks when clicking outside or pressing Escape
  disposables.on(document, 'mousedown', (ev: MouseEvent) => {
    const target = ev.target as Node | null;
    if (!target) return;
    let changed = false;
    if (leftDockMode === 'auto' && leftOpen && !leftDock.contains(target) && !(target instanceof Element && target.closest('.rd-ui-popover, .rd-ui-modal-backdrop, .rd-ui-menu'))) {
      leftOpen = false;
      changed = true;
    }
    if (propertyDockMode === 'auto' && propertyOpen && !rightDock.contains(target) && !(target instanceof Element && target.closest('.rd-ui-popover, .rd-ui-modal-backdrop, .rd-ui-menu'))) {
      propertyOpen = false;
      changed = true;
    }
    if (changed) syncDockLayout();
  }, true);

  disposables.on(document, 'keydown', (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && ((leftDockMode === 'auto' && leftOpen) || (propertyDockMode === 'auto' && propertyOpen))) {
      leftOpen = false;
      propertyOpen = false;
      syncDockLayout();
    }
  });

  disposables.add(ctx.store.subscribe(onStoreUpdate));
  disposables.add(ctx.onLocaleChange(onLocaleUpdate));
  renderQuickAccess();
  syncDockLayout();
  syncGlobalModals();

  return {
    element: root,
    update(next) {
      options = { ...options, ...next };
      root.className = options.className ? `rd-designer-shell ${options.className}` : 'rd-designer-shell';
      const exprExt = resolveExprExtensions();
      ribbon.update({ onSave: options.onSave, enableCharts: options.enableCharts, onOpenReportChecker: openChecker });
      leftPanel.update({ expressionExtensions: exprExt, enableCharts: options.enableCharts });
      propertyPanel.update({ expressionExtensions: exprExt });
      canvasFrame.update({
        subreports: options.subreports,
        enableCharts: options.enableCharts,
        expressionExtensions: exprExt,
        expressionVariables: options.expressionVariables,
        expressionFunctions: options.expressionFunctions,
        onSave: options.onSave,
      });
      renderQuickAccess();
    },
    destroy() {
      textStyleModal?.close();
      textStyleModal = null;
      conditionalFormatModal?.close();
      conditionalFormatModal = null;
      ribbon.destroy();
      leftPanel.destroy();
      canvasFrame.destroy();
      propertyPanel.destroy();
      statusBar.destroy();
      disposables.dispose();
      root.remove();
    },
  };
}
