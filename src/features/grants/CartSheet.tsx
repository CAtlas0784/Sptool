import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/i18n';
import { Cart } from './Cart';
import styles from './grants.module.css';
import { useGrants } from './GrantProvider';

function Sheet({ label, onClose }: { label: string; onClose: () => void }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} className={`sheet ${styles.sheet}`} onClose={onClose} aria-label={label}>
      <button type="button" className={styles.closeSheet} onClick={() => dialog.current?.close()}>{t('closeCart')}</button>
      <Cart />
    </dialog>
  );
}

/** แถบล่างบนจอแคบ จอกว้างซ่อนด้วย CSS */
export function CartSheet() {
  const { t } = useI18n();
  const { uid, lines, phase } = useGrants();
  const [open, setOpen] = useState(false);
  const label = t('cart', { count: lines.length });
  return (
    <>
      <button type="button" className={`sheet ${styles.bar}`} onClick={() => setOpen(true)}>
        <strong>{label}</strong>
        <span>{phase === 'unknown' ? `! ${t('unknownTitle')}` : uid ? `${t('recipient')} ${uid}` : t('recipientMissing')}</span>
      </button>
      {open && <Sheet label={label} onClose={() => setOpen(false)} />}
    </>
  );
}
