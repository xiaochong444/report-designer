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
import { createButton, openFloatingMenu, syncOpenPortalThemes, type ContextMenuEntry, type ModalController } from '../../ui/controls';

type DockMode = 'pinned' | 'auto';
const LEFT_DOCK_STORAGE_KEY = 'rd-designer-left-panel-dock';
const PROPERTY_DOCK_STORAGE_KEY = 'rd-designer-property-panel-dock';
const LEFT_PANEL_WIDTH = '270px';
const PROPERTY_PANEL_WIDTH = '310px';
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
  let leftActiveTab: LeftPanelTabKey = 'tree';
  let leftOpen = false;
  let propertyOpen = false;
  let textStyleModal: ModalController | null = null;
  let conditionalFormatModal: ModalController | null = null;

  const resolveExprExtensions = (): ExpressionCatalogExtensions | undefined => {
    const runtime = createRuntimeExpressionCatalogExtensions(options.expressionVariables, options.expressionFunctions);
    if (!options.expressionExtensions) return runtime;
    return {
      variables: [...(options.expressionExtensions.variables ?? []), ...(runtime?.variables ?? [])],
      functions: [...(options.expressionExtensions.functions ?? []), ...(runtime?.functions ?? [])],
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

  // 2. Ribbon
  const ribbon = createDesignerRibbon(ctx, { onSave: options.onSave, enableCharts: options.enableCharts });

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

  const canvasFrame = createDesignerCanvasFrame(ctx, {
    subreports: options.subreports,
    enableCharts: options.enableCharts,
    expressionExtensions: resolveExprExtensions(),
    expressionVariables: options.expressionVariables,
    expressionFunctions: options.expressionFunctions,
  });

  const propertyPanel = createDesignerPropertyPanel(ctx, {
    expressionExtensions: resolveExprExtensions(),
  });

  // Left Dock wrapper
  const leftDock = h('div', { attrs: { 'data-testid': 'designer-left-dock' } });
  const leftStrip = h('div', { className: 'rd-dock-strip', attrs: { 'data-testid': 'designer-left-dock-strip' } });
  const leftContent = h('div', { className: 'rd-dock-content' }, leftPanel.element);
  leftDock.appendChild(leftStrip);
  leftDock.appendChild(leftContent);

  // Right Dock wrapper
  const rightDock = h('div', { attrs: { 'data-testid': 'designer-property-dock' } });
  const rightStrip = h('div', { className: 'rd-dock-strip', attrs: { 'data-testid': 'designer-property-dock-strip' } });
  const rightContent = h('div', { className: 'rd-dock-content' }, propertyPanel.element);
  rightDock.appendChild(rightStrip);
  rightDock.appendChild(rightContent);

  body.appendChild(leftDock);
  body.appendChild(canvasFrame.element);
  body.appendChild(rightDock);

  // 4. Status Bar
  const statusBar = createDesignerStatusBar(ctx);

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
        onClick: () => openTemplate(tpl => ctx.store.getState().loadTemplate(tpl), { hasUnsavedChanges: false, t }),
      }),
    );
    quickBtns.appendChild(
      createButton({
        ariaLabel: t('shell.save'),
        title: t('shell.save'),
        icon: 'save',
        variant: 'text',
        onClick: () => saveTemplate(ctx.store.getState().template, options.onSave),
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

    quickTitle.textContent = st.template.name || t('shell.untitledReport');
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
        onClick: () => openReportCheckerDialog(ctx),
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
    const leftCol = leftDockMode === 'pinned' ? LEFT_PANEL_WIDTH : DOCK_TAB_WIDTH;
    const propCol = propertyDockMode === 'pinned' ? PROPERTY_PANEL_WIDTH : DOCK_TAB_WIDTH;
    body.style.gridTemplateColumns = `${leftCol} minmax(360px, 1fr) ${propCol}`;

    leftDock.className = `rd-dock-panel rd-dock-panel-left ${leftDockMode === 'pinned' ? 'rd-dock-panel-pinned' : 'rd-dock-panel-auto'}${leftOpen ? ' rd-dock-panel-open' : ''}`;
    leftDock.style.setProperty('--rd-dock-width', LEFT_PANEL_WIDTH);

    rightDock.className = `rd-dock-panel rd-dock-panel-right ${propertyDockMode === 'pinned' ? 'rd-dock-panel-pinned' : 'rd-dock-panel-auto'}${propertyOpen ? ' rd-dock-panel-open' : ''}`;
    rightDock.style.setProperty('--rd-dock-width', PROPERTY_PANEL_WIDTH);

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
      ribbon.update({ onSave: options.onSave, enableCharts: options.enableCharts });
      leftPanel.update({ expressionExtensions: exprExt, enableCharts: options.enableCharts });
      propertyPanel.update({ expressionExtensions: exprExt });
      canvasFrame.update({
        subreports: options.subreports,
        enableCharts: options.enableCharts,
        expressionExtensions: exprExt,
        expressionVariables: options.expressionVariables,
        expressionFunctions: options.expressionFunctions,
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
