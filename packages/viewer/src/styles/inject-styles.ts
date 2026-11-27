const STYLE_ELEMENT_ID = 'rd-viewer-styles';

export const VIEWER_BASE_CSS = `
.rd-viewer-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-height: 0;
  background: #e8e8e8;
  color: #1f2937;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Microsoft YaHei", sans-serif;
  box-sizing: border-box;
  position: relative;
}
.rd-viewer-root *, .rd-viewer-root *::before, .rd-viewer-root *::after { box-sizing: border-box; }
.rd-viewer-toolbar-host { flex: 0 0 auto; background: #fafafa; border-bottom: 1px solid #e8e8e8; }
.rd-viewer-toolbar { padding: 6px 12px; background: #fafafa; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.rd-viewer-toolbar-group { display: inline-flex; align-items: center; gap: 6px; }
.rd-viewer-toolbar-divider { border-left: 1px solid #e0e0e0; height: 20px; }
.rd-viewer-toolbar-spacer { flex: 1; }
.rd-viewer-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  min-width: 26px; height: 26px; padding: 0 7px; border: 1px solid #d9d9d9; border-radius: 4px;
  background: #ffffff; color: #1f2937; font-size: 12px; line-height: 1; cursor: pointer;
}
.rd-viewer-btn:hover:not(:disabled) { border-color: #2f78d4; color: #2f78d4; background: #f5f9ff; }
.rd-viewer-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.rd-viewer-select {
  height: 26px; min-width: 80px; padding: 0 6px; border: 1px solid #d9d9d9; border-radius: 4px;
  background: #ffffff; color: #1f2937; font-size: 12px; outline: none;
}
.rd-viewer-select:focus { border-color: #2f78d4; }
.rd-viewer-zoom-label { font-size: 12px; min-width: 40px; text-align: center; user-select: none; }
.rd-viewer-preview-scroll { flex: 1; min-height: 0; overflow: auto; background-color: #e8e8e8; padding: 24px; }
.rd-viewer-drawer-backdrop {
  position: fixed; inset: 0; z-index: 1000; background: rgba(15, 23, 42, 0.35);
  display: flex; justify-content: flex-end;
}
.rd-viewer-drawer-backdrop[hidden] { display: none; }
.rd-viewer-drawer {
  width: min(420px, 100vw); height: 100%; background: #ffffff;
  box-shadow: -4px 0 24px rgba(15, 23, 42, 0.16); display: flex; flex-direction: column; overflow: hidden;
}
.rd-viewer-drawer-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 16px; border-bottom: 1px solid #f0f0f0; font-size: 14px; font-weight: 600;
}
.rd-viewer-drawer-body {
  flex: 1; min-height: 0; overflow: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px;
}
.rd-viewer-drawer-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.rd-viewer-radio-group { display: inline-flex; border: 1px solid #d9d9d9; border-radius: 4px; overflow: hidden; }
.rd-viewer-radio-option {
  position: relative; display: inline-flex; align-items: center; padding: 3px 10px; font-size: 12px;
  cursor: pointer; background: #ffffff; color: #374151; border-right: 1px solid #d9d9d9; user-select: none;
}
.rd-viewer-radio-option:last-child { border-right: 0; }
.rd-viewer-radio-option input[type="radio"] { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; pointer-events: none; }
.rd-viewer-radio-option.is-checked { background: #1677ff; color: #ffffff; }
.rd-viewer-alert { padding: 8px 12px; border-radius: 4px; font-size: 12px; background: #e6f4ff; border: 1px solid #91caff; color: #1f2937; }
.rd-viewer-log-list { display: flex; flex-direction: column; gap: 8px; }
.rd-viewer-log-item { border-bottom: 1px solid #f0f0f0; padding-bottom: 8px; display: flex; flex-direction: column; gap: 4px; }
.rd-viewer-log-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; }
.rd-viewer-log-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; color: #6b7280; }
.rd-viewer-tag { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 3px; font-size: 11px; line-height: 1.4; border: 1px solid transparent; }
.rd-viewer-tag-info { background: #e6f4ff; border-color: #91caff; color: #0958d9; }
.rd-viewer-tag-warning { background: #fffbe6; border-color: #ffe58f; color: #d48806; }
.rd-viewer-tag-error { background: #fff2f0; border-color: #ffccc7; color: #cf1322; }
.rd-viewer-log-message { font-size: 13px; color: #111827; }
.rd-viewer-log-time { font-size: 12px; color: #6b7280; }
.rd-viewer-log-stack {
  margin: 0; padding: 4px 6px; border-radius: 3px; background: #f5f5f5; border: 1px solid #e5e7eb;
  font-family: Consolas, Monaco, monospace; font-size: 11px; white-space: pre-wrap; word-break: break-word;
}
`;

export function ensureViewerStyles(doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc?.head) return;
  if (targetDoc.getElementById(STYLE_ELEMENT_ID)) return;
  const style = targetDoc.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = VIEWER_BASE_CSS;
  targetDoc.head.appendChild(style);
}
