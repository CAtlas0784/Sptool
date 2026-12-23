import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n/i18n';
import styles from './picker.module.css';

/** กล่องเลือกของบนกระดาษ เบราว์เซอร์จัดการ Esc และการวนโฟกัสให้ */
export function Picker({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} className={`sheet ${styles.picker}`} onClose={onClose} aria-label={title}>
      <div className={styles.head}>
        <h2>{title}</h2>
        <button type="button" onClick={() => dialog.current?.close()}>{t('close')}</button>
      </div>
      {children}
    </dialog>
  );
}
