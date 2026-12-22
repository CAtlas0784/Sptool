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

type Props = {
  types: [string, ...string[]];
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
  const [chosen, setType] = useState(types[0]);
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(text.trim(), 250);
  // key เดียวกับหน้าแรกของรายการปกติ จึงไม่ยิงคำขอเพิ่ม แต่ยังรู้ว่า PS ไม่มี route นี้แม้คำค้นจะเปลี่ยน
  const first = useQuery({
    enabled: !needsToken,
    queryKey: ['catalog', session.baseUrl, types[0], '', 1],
    queryFn: ({ signal }) => api.catalog(session, { type: types[0], q: '', page: 1 }, signal),
  });
  const missing = !needsToken && first.error instanceof ApiError && first.error.code === 'NOT_FOUND';
  const local = missing && localItems.length > 0;
  const options = local ? localTypes : types;
  const type = options.includes(chosen) ? chosen : options[0];
  const catalog = useQuery({
    enabled: !needsToken && !missing,
    queryKey: ['catalog', session.baseUrl, type, q, page],
    queryFn: ({ signal }) => api.catalog(session, { type, q, page }, signal),
    placeholderData: keepPreviousData,
  });

  if (missing && !local) return whenMissing ?? <p className="notice">{t('noCatalog')}</p>;

  const found = local ? localItems.filter((item) => localGroup(item) === type && matches(item, q)) : [];
  const data = local
    ? { items: found.slice((page - 1) * LOCAL_PAGE_SIZE, page * LOCAL_PAGE_SIZE), pageSize: LOCAL_PAGE_SIZE, total: found.length }
    : catalog.data;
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
            {options.map((value) => <option key={value} value={value}>{typeName(value, t)}</option>)}
          </select>
        )}
      </div>
      {needsToken && <NeedsToken />}
      {local && <p className={styles.count}>{t('localCatalog')}</p>}
      {catalog.isLoading && <p role="status" className="notice">{t('loading')}</p>}
      {catalog.isError && !needsToken && !missing && (
        <div role="alert" className="notice">
          <p className="error">{errorText(catalog.error, t)}</p>
          <button type="button" onClick={() => catalog.refetch()}>{t('retry')}</button>
        </div>
      )}
      {data && !needsToken && !(catalog.isError && !local) && (
        <>
          <p role="status" className={styles.count}>{t('resultCount', { count: data.total.toLocaleString() })}</p>
          {data.items.length === 0 ? (
            <p className="notice">{q ? t('noResults', { q }) : t('emptyCategory')}</p>
          ) : (
            <ul className={styles.grid} aria-busy={catalog.isPlaceholderData}>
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
