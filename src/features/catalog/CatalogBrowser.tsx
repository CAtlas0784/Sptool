import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { CatalogItem } from '../../api/schemas';
import { errorText, typeName, useI18n } from '../../i18n/i18n';
import { NeedsToken } from '../connection/NeedsToken';
import { useSession } from '../connection/session';
import { lineKey } from '../grants/cartLines';
import styles from './catalog.module.css';
import { localGroup, matches, useLocalCatalog } from './localCatalog';
import { useDebounced } from './useDebounced';

const LOCAL_PAGE_SIZE = 48;

/** ทุกไอเทมไม่แยกหมวด PS รู้จักคำนี้แต่ไม่ได้อยู่ในรายชื่อหมวด */
const ALL_ITEMS = 'item';

type Props = {
  /** ใช้เฉพาะหมวดเหล่านี้ ถ้าไม่ระบุ ให้เลือกจากทุกหมวดที่ PS มี ยกเว้นตัวละครซึ่งมีหน้าของตัวเอง */
  types?: [string, ...string[]];
  /** หมวดที่ใช้เมื่อค้นจากไฟล์เกมในเครื่อง */
  localTypes: [string, ...string[]];
  renderItem: (item: CatalogItem) => ReactNode;
  /** แสดงเมื่อ PS ยังไม่มี route catalog */
  whenMissing?: ReactNode;
};

export function CatalogBrowser({ types, localTypes, renderItem, whenMissing }: Props) {
  const { t } = useI18n();
  const { session, needsToken } = useSession();
  const localItems = useLocalCatalog();
  const [chosen, setType] = useState(types?.[0] ?? ALL_ITEMS);
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(text.trim(), 250);
  // PS ที่ยังไม่มี catalog ตอบ NOT_FOUND ที่ route นี้
  const index = useQuery({
    enabled: !needsToken,
    queryKey: ['catalog-types', session.baseUrl],
    queryFn: ({ signal }) => api.catalogTypes(session, signal),
  });
  const missing = !needsToken && index.error instanceof ApiError && index.error.code === 'NOT_FOUND';
  // ดูรายการได้เสมอ ต่อ PS เมื่อไรจึงใช้รายการของ PS
  const local = (missing || needsToken || index.isError) && localItems.length > 0;
  const counts = new Map(local ? [] : index.data?.types.map((entry) => [entry.type, entry.count]));
  const categories = [...counts.keys()].filter((value) => value !== 'character' && value !== 'monster');
  if (categories.length) counts.set(ALL_ITEMS, categories.reduce((sum, value) => sum + (counts.get(value) ?? 0), 0));
  const options = local ? localTypes : types ?? [ALL_ITEMS, ...categories, ...(counts.has('monster') ? ['monster'] : [])];
  const type = options.includes(chosen) ? chosen : options[0] ?? ALL_ITEMS;
  const catalog = useQuery({
    enabled: !needsToken && !missing && index.data !== undefined,
    queryKey: ['catalog', session.baseUrl, type, q, page],
    queryFn: ({ signal }) => api.catalog(session, { type, q, page }, signal),
    placeholderData: keepPreviousData,
  });

  if (missing && !local) return whenMissing ?? <p className="notice">{t('noCatalog')}</p>;

  const found = local ? localItems.filter((item) => localGroup(item) === type && matches(item, q)) : [];
  const data = local
    ? { items: found.slice((page - 1) * LOCAL_PAGE_SIZE, page * LOCAL_PAGE_SIZE), pageSize: LOCAL_PAGE_SIZE, total: found.length }
    : catalog.data;
  const current = index.data ? catalog : index;
  const failed = !local && !needsToken && !missing && current.isError ? current : null;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <div className={styles.toolbar}>
        <input
          type="search"
          value={text}
          onChange={(event) => { setText(event.target.value); setPage(1); }}
          placeholder={t('search')}
          aria-label={t('search')}
        />
        {options.length > 1 && (
          <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} aria-label={t('category')}>
            {options.map((value) => (
              <option key={value} value={value}>
                {typeName(value, t)}{counts.has(value) && ` (${counts.get(value)?.toLocaleString()})`}
              </option>
            ))}
          </select>
        )}
      </div>
      {needsToken && !local && <NeedsToken />}
      {(index.isLoading || catalog.isLoading) && <p role="status" className="notice">{t('loading')}</p>}
      {failed && (
        <div role="alert" className="notice">
          <p className="error">{errorText(failed.error, t)}</p>
          <button type="button" onClick={() => failed.refetch()}>{t('retry')}</button>
        </div>
      )}
      {data && (local || !needsToken) && !failed && (
        <>
          <p className={styles.count}>
            <span role="status">{t('resultCount', { count: data.total.toLocaleString() })}</span>
            {local && <span>{t('localCatalog')}</span>}
            {type !== 'monster' && data.items.some((item) => !item.enabled) && <span>{t('lockedHint')}</span>}
          </p>
          {data.items.length === 0 ? (
            <p className="notice">{q ? t('noResults', { q }) : t('emptyCategory')}</p>
          ) : (
            <ul className="tray" aria-busy={catalog.isPlaceholderData}>
              {data.items.map((item) => <li key={lineKey(item)}>{renderItem(item)}</li>)}
            </ul>
          )}
          {pages > 1 && (
            <div className={styles.pager}>
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('previousPage')}</button>
              <span>{t('pageOf', { page, pages })}</span>
              <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('nextPage')}</button>
            </div>
          )}
        </>
      )}
    </>
  );
}
