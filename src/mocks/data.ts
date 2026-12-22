import type { CatalogItem } from '../api/schemas';

/** ข้อมูลสมมติทั้งหมด ID และชื่อไม่เกี่ยวกับข้อมูลจริงของเกม */
export const MOCK_TOKEN = 'MOCK-TOKEN';

export const DROP_ONCE_ID = 900101;
export const REJECTED_ID = 900102;

export const mockPlayers = [
  { uid: 10001, name: 'MOCK ผู้เล่น A', online: true, delivery: 'notified' },
  { uid: 10002, name: 'MOCK ผู้เล่น B', online: true, delivery: 'relog_required' },
  { uid: 10003, name: null, online: false, delivery: 'offline' },
] as const;

const material = (id: number, th: string, en: string, rest: Partial<CatalogItem> = {}): CatalogItem => ({
  id,
  type: 'material',
  name: { th: `MOCK ${th}`, en: `MOCK ${en}` },
  stackable: true,
  maxStack: 9999,
  enabled: true,
  ...rest,
});

export const mockCatalog: CatalogItem[] = [
  material(900001, 'เหรียญ', 'Coin', { type: 'currency', maxStack: 1_000_000 }),
  material(900002, 'คริสตัล', 'Crystal', { type: 'currency', maxStack: null }),
  material(DROP_ONCE_ID, 'เน็ตหลุดครั้งแรก', 'Drops connection once'),
  material(REJECTED_ID, 'เซิร์ฟเวอร์ไม่รับ', 'Rejected by server'),
  material(900103, 'ปิดใช้งาน', 'Disabled', { enabled: false }),
  material(900104, 'ซ้อนไม่ได้', 'Not stackable', { stackable: false, maxStack: null }),
  material(900105, '', '', { name: null }),
  ...Array.from({ length: 6 }, (_, i) =>
    material(910001 + i, `ตัวละคร ${i + 1}`, `Character ${i + 1}`, { type: 'character', stackable: false, maxStack: null }),
  ),
  ...Array.from({ length: 30 }, (_, i) => material(900201 + i, `วัสดุ ${i + 1}`, `Material ${i + 1}`)),
];
