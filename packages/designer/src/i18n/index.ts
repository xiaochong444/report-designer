import { designerMessages, type DesignerLocale, type DesignerMessageKey } from './messages';

export interface DesignerI18n {
  readonly locale: DesignerLocale;
  t: (key: DesignerMessageKey, values?: Record<string, string | number>) => string;
}

export function interpolateMessage(message: string, values?: Record<string, string | number>): string {
  if (!values) {
    return message;
  }
  return message.replace(/\{(\w+)\}/g, (match, key) => (
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
  ));
}

export function createDesignerI18n(locale: DesignerLocale = 'zh-CN'): DesignerI18n {
  const messages = designerMessages[locale] ?? designerMessages['zh-CN'];
  return {
    locale,
    t: (key, values) => interpolateMessage(messages[key] ?? designerMessages['en-US'][key] ?? key, values),
  };
}

export { designerMessages };
export type { DesignerLocale, DesignerMessageKey };
