import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { ItemImage } from '../../components/ItemImage';
import { errorText, itemName, typeName, useI18n } from '../../i18n/i18n';
import { NeedsToken } from '../connection/NeedsToken';
import { useSession } from '../connection/session';
import { useGrants } from '../grants/GrantProvider';
import styles from './inventory.module.css';

function InventoryTable({ uid }: { uid: string }) {
  const { t, lang } = useI18n();
  const { session, needsToken } = useSession();
  const inventory = useQuery({
    enabled: !needsToken,
    queryKey: ['inventory', session.baseUrl, uid],
    queryFn: ({ signal }) => api.inventory(session, uid, signal),
    refetchOnMount: 'always',
  });

  if (needsToken) return <NeedsToken />;
  if (inventory.isPending) return <p role="status" className="notice">{t('loading')}</p>;
  if (inventory.isError) {
    return (
      <div role="alert" className="notice">
        <p className="error">{errorText(inventory.error, t)}</p>
        <button type="button" onClick={() => inventory.refetch()}>{t('retry')}</button>
      </div>
    );
  }
  if (!inventory.data.items.length) return <p className="notice">{t('inventoryEmpty')}</p>;
  return (
    <table className={styles.table}>
      <thead>
        <tr><th scope="col">{t('item')}</th><th scope="col">{t('category')}</th><th scope="col">{t('amount')}</th></tr>
      </thead>
      <tbody>
        {inventory.data.items.map((item) => (
          <tr key={`${item.type}:${item.id}:${item.uniqueId ?? ''}`}>
            <td>
              <span className={styles.item}>
                <span className={styles.art}><ItemImage type={item.type} id={item.id} /></span>
                <span>
                  {itemName(item, lang)}
                  <span className={styles.id}>ID {item.id}{item.uniqueId && ` · ${item.uniqueId}`}</span>
                </span>
              </span>
            </td>
            <td>{typeName(item.type, t)}</td>
            <td>{item.amount.toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function InventoryPage() {
  const { t } = useI18n();
  const { uid } = useGrants();
  const { needsToken } = useSession();
  return (
    <main className={styles.page}>
      <h1>{t('inventoryTitle')}{uid && ` ${uid}`}</h1>
      {uid ? <InventoryTable uid={uid} /> : needsToken ? <NeedsToken /> : <p className="notice">{t('inventoryChoose')}</p>}
    </main>
  );
}
