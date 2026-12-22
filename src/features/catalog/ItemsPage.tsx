import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../api/client';
import type { CatalogItem } from '../../api/schemas';
import { TypeIcon } from '../../components/TypeIcon';
import { errorText, itemName, typeName, useI18n } from '../../i18n/i18n';
import { NeedsToken } from '../connection/NeedsToken';
import { useSession } from '../connection/session';
import { Cart } from '../grants/Cart';
import { lineKey } from '../grants/cartLines';
import { CartSheet } from '../grants/CartSheet';
import { useGrants } from '../grants/GrantProvider';
import styles from './catalog.module.css';
import { useDebounced } from './useDebounced';

// สัญญายังไม่มี endpoint บอกรายการหมวด ใช้เฉพาะสองหมวดที่ปรากฏในสัญญา
const TYPES = ['material', 'currency'];

function ItemCard({ item }: { item: CatalogItem }) {
  const { t, lang } = useI18n();
  const { lines, add, locked } = useGrants();
  const name = itemName(item, lang);
  const line = lines.find((entry) => lineKey(entry.item) === lineKey(item));
  return (
    <button
      type="button"
      className={styles.card}
      data-selected={line !== undefined}
      disabled={!item.enabled || locked}
      onClick={() => add(item)}
      aria-label={t('addItem', { name, id: item.id })}
    >
      <span className={styles.art}><TypeIcon type={item.type} /></span>
      <span className={styles.info}>
        <span className={styles.name}>{name}</span>
        <span className={styles.id}>ID {item.id}</span>
        {!item.enabled && <span className={styles.id}>{t('itemDisabled')}</span>}
        {line && <span className={styles.inCart}>✓ {t('inCart', { amount: line.amount })}</span>}
      </span>
    </button>
  );
}

function Catalog() {
  const { t } = useI18n();
  const { session, needsToken } = useSession();
  const [type, setType] = useState('material');
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(text.trim(), 250);
  const catalog = useQuery({
    enabled: !needsToken,
    queryKey: ['catalog', session.baseUrl, type, q, page],
    queryFn: ({ signal }) => api.catalog(session, { type, q, page }, signal),
    placeholderData: keepPreviousData,
  });
  const pages = catalog.data ? Math.max(1, Math.ceil(catalog.data.total / catalog.data.pageSize)) : 1;

  return (
    <section>
      <div className={styles.toolbar}>
        <input
          type="search"
          value={text}
          onChange={(event) => { setText(event.target.value); setPage(1); }}
          placeholder={t('search')}
          aria-label={t('search')}
        />
        <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} aria-label={t('category')}>
          {TYPES.map((value) => <option key={value} value={value}>{typeName(value, t)}</option>)}
        </select>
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
            <div className={styles.grid} aria-busy={catalog.isPlaceholderData}>
              {catalog.data.items.map((item) => <ItemCard key={lineKey(item)} item={item} />)}
            </div>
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
    </section>
  );
}

export function ItemsPage() {
  const { t } = useI18n();
  return (
    <main className={styles.layout}>
      <h1 className="visually-hidden">{t('navItems')}</h1>
      <Catalog />
      <aside className={styles.aside}><Cart /></aside>
      <CartSheet />
    </main>
  );
}
