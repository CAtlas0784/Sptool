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
import { useDebounced } from './useDebounced';

type Props = {
  types: [string, ...string[]];
  renderItem: (item: CatalogItem) => ReactNode;
  /** แสดงแทนรายการเมื่อ PS ยังไม่มี route catalog */
  whenMissing?: ReactNode;
};

export function CatalogBrowser({ types, renderItem, whenMissing }: Props) {
  const { t } = useI18n();
  const { session, needsToken } = useSession();
  const [type, setType] = useState(types[0]);
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(text.trim(), 250);
  const catalog = useQuery({
    enabled: !needsToken,
    queryKey: ['catalog', session.baseUrl, type, q, page],
    queryFn: ({ signal }) => api.catalog(session, { type, q, page }, signal),
    placeholderData: keepPreviousData,
  });

  if (!needsToken && whenMissing && catalog.error instanceof ApiError && catalog.error.code === 'NOT_FOUND') return whenMissing;

  const pages = catalog.data ? Math.max(1, Math.ceil(catalog.data.total / catalog.data.pageSize)) : 1;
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
        {types.length > 1 && (
          <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} aria-label={t('category')}>
            {types.map((value) => <option key={value} value={value}>{typeName(value, t)}</option>)}
          </select>
        )}
      </div>
      {needsToken && <NeedsToken />}
      {catalog.isLoading && <p role="status" className="notice">{t('loading')}</p>}
      {catalog.isError && !needsToken && (
        <div role="alert" className="notice">
          <p className="error">{errorText(catalog.error, t)}</p>
          <button type="button" onClick={() => catalog.refetch()}>{t('retry')}</button>
        </div>
      )}
      {catalog.isSuccess && !needsToken && (
        <>
          <p role="status" className={styles.count}>{t('resultCount', { count: catalog.data.total })}</p>
          {catalog.data.items.length === 0 ? (
            <p className="notice">{q ? t('noResults', { q }) : t('emptyCategory')}</p>
          ) : (
            <ul className={styles.grid} aria-busy={catalog.isPlaceholderData}>
              {catalog.data.items.map((item) => <li key={lineKey(item)}>{renderItem(item)}</li>)}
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
