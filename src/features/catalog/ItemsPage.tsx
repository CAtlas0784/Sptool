import { useState, type SubmitEvent } from 'react';
import type { CatalogItem } from '../../api/schemas';
import { itemName, typeName, useI18n } from '../../i18n/i18n';
import { Cart } from '../grants/Cart';
import { lineKey } from '../grants/cartLines';
import { CartSheet } from '../grants/CartSheet';
import { useGrants } from '../grants/GrantProvider';
import styles from './catalog.module.css';
import { CatalogBrowser } from './CatalogBrowser';
import { CatalogCard } from './CatalogCard';

// สัญญายังไม่มี endpoint บอกรายการหมวด ใช้เฉพาะสองหมวดที่ปรากฏในสัญญา
const TYPES: [string, ...string[]] = ['material', 'currency'];
const LOCAL_TYPES: [string, ...string[]] = ['item', 'monster'];

function ItemCard({ item }: { item: CatalogItem }) {
  const { t, lang } = useI18n();
  const { lines, add, locked } = useGrants();
  const line = lines.find((entry) => lineKey(entry.item) === lineKey(item));
  return (
    <CatalogCard
      item={item}
      label={t('addItem', { name: itemName(item, lang), id: item.id })}
      note={!item.enabled ? t(item.type === 'monster' ? 'viewOnly' : 'itemDisabled') : line && `✓ ${t('inCart', { amount: line.amount })}`}
      selected={line !== undefined}
      disabled={!item.enabled || locked}
      viewOnly={item.type === 'monster'}
      onClick={() => add(item)}
    />
  );
}

/** ใช้ตอน PS ยังไม่มี catalog เว็บไม่รู้ชื่อหรือเพดานของไอเทม จึงให้ PS เป็นคนตัดสินทั้งหมด */
function AddById() {
  const { t } = useI18n();
  const { add, locked } = useGrants();
  const [type, setType] = useState(TYPES[0]);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const id = Number(text);
    const valid = /^\d+$/.test(text) && Number.isSafeInteger(id) && id > 0;
    setInvalid(!valid);
    if (!valid) return;
    add({ id, type, name: null, stackable: true, maxStack: null, enabled: true });
    setText('');
  };

  return (
    <form onSubmit={submit} className={styles.byId} noValidate>
      <p>{t('noCatalog')}</p>
      <div className={styles.toolbar}>
        <input
          inputMode="numeric"
          value={text}
          onChange={(event) => { setText(event.target.value.trim()); setInvalid(false); }}
          placeholder={t('itemId')}
          aria-label={t('itemId')}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'by-id-problem' : undefined}
        />
        <select value={type} onChange={(event) => setType(event.target.value)} aria-label={t('category')}>
          {TYPES.map((value) => <option key={value} value={value}>{typeName(value, t)}</option>)}
        </select>
        <button type="submit" disabled={locked}>{t('addToCart')}</button>
      </div>
      {invalid && <p id="by-id-problem" className="error">{t('itemIdInvalid')}</p>}
    </form>
  );
}

export function ItemsPage() {
  const { t } = useI18n();
  return (
    <main className={styles.layout}>
      <h1 className="visually-hidden">{t('navItems')}</h1>
      <section>
        <CatalogBrowser types={TYPES} localTypes={LOCAL_TYPES} renderItem={(item) => <ItemCard item={item} />} whenMissing={<AddById />} />
      </section>
      <aside className={styles.aside}><Cart /></aside>
      <CartSheet />
    </main>
  );
}
