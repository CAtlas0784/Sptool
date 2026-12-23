import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../api/client';
import type { GrantItem, Inventory } from '../../api/schemas';
import { ItemImage } from '../../components/ItemImage';
import { numberProblem } from '../../components/NumberField';
import { itemName, typeName, useI18n } from '../../i18n/i18n';
import { localGroup, matches, useLocalCatalog } from '../catalog/localCatalog';
import { useSession, useStatus } from '../connection/session';
import { lineKey } from '../grants/cartLines';
import { CommandResult, usePlayerCommand } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './inventory.module.css';

function InventoryTable({ uid, inventory: { items } }: { uid: string; inventory: Inventory }) {
  const { t, lang } = useI18n();
  const canEdit = useStatus().data?.features.includes('inventory-edit');
  // PS ยังไม่ส่งชื่อมา จึงเติมจากไฟล์เกมในเครื่องถ้ามี
  const local = new Map(useLocalCatalog().filter((item) => localGroup(item) === 'item').map((item) => [item.id, item.name]));
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const command = usePlayerCommand(uid, (session, items: GrantItem[]) => api.setInventory(session, uid, items));

  const shown = items
    .map((item) => ({ item, name: item.name ?? local.get(item.id) }))
    .filter(({ item, name }) => matches({ id: item.id, name }, text.trim()));
  const changed = items.filter((item) => {
    const draft = item.uniqueId ? undefined : drafts[lineKey(item)];
    return draft !== undefined && draft !== String(item.amount);
  });
  const valid = changed.every((item) => numberProblem(drafts[lineKey(item)] ?? '', 0, null) === null);
  const save = () =>
    command.mutate(
      changed.map(({ type, id, amount }) => ({ type, id, amount: Number(drafts[lineKey({ type, id })] ?? amount) })),
      { onSuccess: () => setDrafts({}) },
    );

  return (
    <>
      <CommandResult command={command} />
      {items.length === 0 ? <p className="notice">{t('inventoryEmpty')}</p> : (
        <input type="search" className={styles.search} value={text} onChange={(event) => setText(event.target.value)} placeholder={t('search')} aria-label={t('search')} />
      )}
      {items.length > 0 && shown.length === 0 && <p className="notice">{t('noResults', { q: text.trim() })}</p>}
      {shown.length > 0 && (
        <table className={styles.table}>
          <thead>
            <tr><th scope="col">{t('item')}</th><th scope="col">{t('category')}</th><th scope="col">{t('amount')}</th></tr>
          </thead>
          <tbody>
            {shown.map(({ item, name }) => {
              const key = lineKey(item);
              const value = drafts[key] ?? String(item.amount);
              return (
                <tr key={`${key}:${item.uniqueId ?? ''}`}>
                  <td>
                    <span className={styles.item}>
                      <span className={styles.art}><ItemImage type={item.type} id={item.id} /></span>
                      <span>
                        {itemName({ id: item.id, name }, lang)}
                        <span className={styles.id}>ID {item.id}{item.uniqueId && ` · ${item.uniqueId}`}</span>
                        {changed.includes(item) && <span className={styles.pending}>{t('notSaved', { from: item.amount.toLocaleString() })}</span>}
                      </span>
                    </span>
                  </td>
                  <td>{typeName(item.type, t)}</td>
                  <td>
                    {canEdit && !item.uniqueId ? (
                      <input
                        inputMode="numeric"
                        className={styles.amount}
                        value={value}
                        disabled={command.isPending}
                        onChange={(event) => setDrafts({ ...drafts, [key]: event.target.value.trim() })}
                        aria-label={t('amountOf', { name: itemName({ id: item.id, name }, lang) })}
                        aria-invalid={numberProblem(value, 0, null) !== null}
                      />
                    ) : item.amount.toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {changed.length > 0 && (
        <div className={`sheet ${styles.save}`}>
          <button type="button" className="primary" disabled={!valid || command.isPending} onClick={save}>
            {command.isPending ? t('saving') : t('saveCount', { count: changed.length, uid })}
          </button>
          <button type="button" disabled={command.isPending} onClick={() => setDrafts({})}>{t('undoEdits')}</button>
        </div>
      )}
    </>
  );
}

function InventoryLoader({ uid }: { uid: string }) {
  const { session, needsToken } = useSession();
  const inventory = useQuery({
    enabled: !needsToken,
    queryKey: ['inventory', session.baseUrl, uid],
    queryFn: ({ signal }) => api.inventory(session, uid, signal),
    refetchOnMount: 'always',
  });
  return <QueryView query={inventory}>{(data) => <InventoryTable uid={uid} inventory={data} />}</QueryView>;
}

export function InventoryPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('inventoryTitle')}>{(uid) => <InventoryLoader uid={uid} />}</PlayerPage>;
}
