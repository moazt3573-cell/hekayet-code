import { ar, LocaleDict } from './ar';
import { en } from './en';

export type LocaleCode = 'ar' | 'en';

const DICTIONARIES: Record<LocaleCode, LocaleDict> = { ar, en };

export function getDict(locale: LocaleCode): LocaleDict {
  return DICTIONARIES[locale] ?? ar;
}

export function formatMsg(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`,
  );
}
