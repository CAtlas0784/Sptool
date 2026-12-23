import { useState } from 'react';
import { images } from './images';

/** ไอคอนกลางตามหมวด วาดเอง ไม่ใช้ภาพจากเกม */
const paths: Record<string, string> = {
  currency: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm0 4.5 4 4-4 4-4-4 4-4Z',
  material: 'M12 3.5 19.5 8v8L12 20.5 4.5 16V8L12 3.5Zm0 8.5v8.5M12 12l7.5-4M12 12 4.5 8',
  character: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6Z',
};

/** ใช้รูปจากโฟลเดอร์ในเครื่องถ้าตั้งไว้ ไม่มีรูปของ ID นี้ก็กลับไปใช้ไอคอนกลาง */
export function ItemImage({ type, id }: { type: string; id: number }) {
  const [missing, setMissing] = useState(false);
  if (__ITEM_IMAGES__ && !missing) {
    return (
      <img
        src={type === 'character' ? images.head(id) : type === 'monster' ? images.monster(id) : images.item(id)}
        alt=""
        loading="lazy"
        onError={() => setMissing(true)}
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[type] ?? paths.material} />
    </svg>
  );
}
