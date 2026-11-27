import type { DesignerI18n, DesignerLocale, DesignerMessageKey } from '../i18n';
import type { DesignerStore } from '../store/designer-store';

export interface Disposable {
  dispose: () => void;
}

export class DisposableStore {
  private readonly items: Array<() => void> = [];
  private disposed = false;

  add(cleanup: (() => void) | Disposable | undefined | null): void {
    if (!cleanup) return;
    const fn = typeof cleanup === 'function' ? cleanup : () => cleanup.dispose();
    if (this.disposed) {
      fn();
      return;
    }
    this.items.push(fn);
  }

  on<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    listener: (ev: HTMLElementEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  on<K extends keyof DocumentEventMap>(
    target: Document,
    type: K,
    listener: (ev: DocumentEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  on<K extends keyof WindowEventMap>(
    target: Window,
    type: K,
    listener: (ev: WindowEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  on(
    target: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void {
    target.addEventListener(type, listener, options);
    this.add(() => target.removeEventListener(type, listener, options));
  }

  clear(): void {
    while (this.items.length > 0) {
      this.items.pop()?.();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
  }
}

export interface DesignerContext {
  readonly store: DesignerStore;
  readonly doc: Document;
  getLocale: () => DesignerLocale;
  getI18n: () => DesignerI18n;
  t: (key: DesignerMessageKey, values?: Record<string, string | number>) => string;
  onLocaleChange: (listener: (locale: DesignerLocale) => void) => () => void;
}

export type StyleMap = {
  [K in keyof CSSStyleDeclaration]?: string | number | undefined;
} & Record<string, string | number | undefined>;

export interface ElementProps {
  className?: string;
  id?: string;
  title?: string;
  text?: string;
  html?: string;
  style?: StyleMap;
  attrs?: Record<string, string | number | boolean | undefined | null>;
  dataset?: Record<string, string | undefined>;
  on?: Record<string, EventListener>;
}

export type ChildNodeLike = Node | string | number | null | undefined | false;

const UNITLESS_STYLES = new Set([
  'opacity',
  'zIndex',
  'fontWeight',
  'lineHeight',
  'flex',
  'flexGrow',
  'flexShrink',
  'order',
]);

export function applyStyles(
  el: HTMLElement | SVGElement,
  styles?: StyleMap,
): void {
  if (!styles) return;
  const styleObj = el.style as unknown as Record<string, string>;
  for (const [key, value] of Object.entries(styles)) {
    if (value === undefined || value === null) continue;
    if (key.startsWith('--')) {
      el.style.setProperty(key, String(value));
    } else if (typeof value === 'number' && !UNITLESS_STYLES.has(key)) {
      styleObj[key] = `${value}px`;
    } else {
      styleObj[key] = String(value);
    }
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: ElementProps | null,
  ...children: ChildNodeLike[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    if (props.className) el.className = props.className;
    if (props.id) el.id = props.id;
    if (props.title !== undefined) el.title = props.title;
    if (props.text !== undefined) el.textContent = props.text;
    if (props.html !== undefined) el.innerHTML = props.html;
    if (props.style) applyStyles(el, props.style);
    if (props.attrs) {
      for (const [k, v] of Object.entries(props.attrs)) {
        if (v === undefined || v === null || v === false) continue;
        el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    if (props.dataset) {
      for (const [k, v] of Object.entries(props.dataset)) {
        if (v !== undefined) el.dataset[k] = v;
      }
    }
    if (props.on) {
      for (const [event, handler] of Object.entries(props.on)) {
        el.addEventListener(event, handler);
      }
    }
  }
  appendChildren(el, children);
  return el;
}

export function appendChildren(parent: Node, children: ChildNodeLike[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
    } else {
      parent.appendChild(child);
    }
  }
}

export function clearElement(el: HTMLElement): void {
  el.textContent = '';
}
