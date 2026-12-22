import type { CatalogItem } from '../../api/schemas';
import { ItemImage } from '../../components/ItemImage';
import { itemName, useI18n } from '../../i18n/i18n';
import styles from './catalog.module.css';

type Props = {
  item: Pick<CatalogItem, 'id' | 'type' | 'name'>;
  label: string;
  /** ข้อความสถานะใต้ ID */
  note?: string | undefined;
  selected?: boolean;
  disabled?: boolean;
  /** กดไม่ได้เพราะเป็นข้อมูลอ้างอิง ไม่ใช่เพราะใช้ไม่ได้ จึงไม่ทำให้จาง */
  viewOnly?: boolean;
  onClick: () => void;
};

export function CatalogCard({ item, label, note, selected = false, disabled = false, viewOnly = false, onClick }: Props) {
  const { lang } = useI18n();
  return (
    <button type="button" className={styles.card} data-selected={selected} data-view-only={viewOnly} disabled={disabled || viewOnly} onClick={onClick} aria-label={label}>
      <span className={styles.art}><ItemImage type={item.type} id={item.id} /></span>
      <span className={styles.info}>
        <span className={styles.name}>{itemName(item, lang)}</span>
        <span className={styles.id}>ID {item.id}</span>
        {note && <span className={selected ? styles.inCart : styles.id}>{note}</span>}
      </span>
    </button>
  );
}
