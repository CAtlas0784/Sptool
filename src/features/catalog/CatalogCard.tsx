import type { MouseEvent } from 'react';
import type { CatalogItem } from '../../api/schemas';
import { ItemImage } from '../../components/ItemImage';
import { itemName, useI18n } from '../../i18n/i18n';
import styles from './catalog.module.css';

type Props = {
  item: Pick<CatalogItem, 'id' | 'type' | 'name'>;
  label: string;
  /** ข้อความใต้ชื่อ */
  note?: string | undefined;
  /** ป้ายที่ผูกไว้กับของ เช่นจำนวนที่หยิบ */
  tag?: string | undefined;
  selected?: boolean;
  disabled?: boolean;
  /** กดไม่ได้เพราะเป็นข้อมูลอ้างอิง ไม่ใช่เพราะใช้ไม่ได้ จึงไม่ล็อกช่อง */
  viewOnly?: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
};

export function CatalogCard({ item, label, note, tag, selected = false, disabled = false, viewOnly = false, onClick }: Props) {
  const { lang } = useI18n();
  const name = itemName(item, lang);
  return (
    <button type="button" className={styles.cell} data-selected={selected} data-view-only={viewOnly} disabled={disabled || viewOnly} onClick={onClick} aria-label={label}>
      <span className={styles.art}><ItemImage type={item.type} id={item.id} /></span>
      <span className={styles.name}>{name}</span>
      {/* ของที่ไม่มีชื่อใช้ ID เป็นชื่อไปแล้ว ไม่ต้องบอกซ้ำ */}
      {name !== `ID ${item.id}` && <span className={styles.sub}>{item.id}</span>}
      {note && <span className={styles.sub}>{note}</span>}
      {tag && <span key={tag} className={styles.tag}>{tag}</span>}
      {disabled && !viewOnly && (
        <svg className={styles.lock} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M4 7h8v6H4z" fill="currentColor" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )}
    </button>
  );
}
