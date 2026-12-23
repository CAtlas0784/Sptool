import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, ContractError, NetworkError } from '../api/errors';
import type { CatalogItem } from '../api/schemas';
import { messages, type Lang, type MessageKey } from './messages';

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

// ชื่อใหม่ เพราะรุ่นก่อนบันทึกภาษาไทยไว้ให้เองทั้งที่ผู้ใช้ไม่ได้เลือก
const STORAGE_KEY = 'sptool.language';
const I18nContext = createContext<{ lang: Lang; t: Translate; toggle: () => void } | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(STORAGE_KEY) === 'th' ? 'th' : 'en'));

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo(() => {
    const t: Translate = (key, vars = {}) =>
      messages[lang][key].replace(/\{(\w+)\}/g, (match, name: string) => String(vars[name] ?? match));
    return { lang, t, toggle: () => {
      const next = lang === 'th' ? 'en' : 'th';
      localStorage.setItem(STORAGE_KEY, next);
      setLang(next);
    } };
  }, [lang]);

  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n() {
  const value = use(I18nContext);
  if (!value) throw new Error('I18nProvider is missing');
  return value;
}

/** ไม่มีชื่อให้แสดง ID ห้ามแต่งชื่อเอง */
export function itemName(item: { id: number; name?: CatalogItem['name'] }, lang: Lang): string {
  return item.name?.[lang] || item.name?.en || item.name?.th || `ID ${item.id}`;
}

export function typeName(type: string, t: Translate): string {
  const key = `type_${type}`;
  return key in messages.th ? t(key as MessageKey) : type;
}

export function errorText(error: unknown, t: Translate): string {
  if (error instanceof NetworkError) return t('errorNetwork');
  if (error instanceof ContractError) {
    return t('errorContract') + (error.requestId ? ` (request ID: ${error.requestId})` : '');
  }
  if (error instanceof ApiError) {
    const key = `error_${error.code}`;
    const text = key in messages.th ? t(key as MessageKey) : `${error.code}: ${error.message}`;
    return text + (error.requestId ? ` (request ID: ${error.requestId})` : '');
  }
  return t('errorUnexpected');
}
