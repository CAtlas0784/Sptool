import type { CatalogItem, GrantItem } from '../../api/schemas';

/** amount เก็บเป็นข้อความตามที่พิมพ์ เพื่อให้ค่าผิดแสดงให้แก้ได้ ไม่ถูกปัดเงียบๆ */
export type CartLine = { item: CatalogItem; amount: string };

export const lineKey = (item: { type: string; id: number }) => `${item.type}:${item.id}`;

/** PS รับไม่เกินนี้ต่อหนึ่งคำขอ (docs/SPTOOL_WEB.md หัวข้อสถานะ API-1A) */
export const MAX_LINES = 50;

export type AmountProblem = 'invalid' | 'too-high' | null;

export function checkAmount({ item, amount }: CartLine): AmountProblem {
  const value = Number(amount);
  if (!/^\d+$/.test(amount) || !Number.isSafeInteger(value) || value < 1) return 'invalid';
  // maxStack เป็น null แปลว่าไม่รู้เพดาน ปล่อยให้เซิร์ฟเวอร์ตัดสิน
  return item.maxStack !== null && value > item.maxStack ? 'too-high' : null;
}

export const toGrantItems = (lines: CartLine[]): GrantItem[] =>
  lines.map(({ item, amount }) => ({ type: item.type, id: item.id, amount: Number(amount) }));

/** "items[1].id" -> 1 */
export function errorIndex(path: string | undefined): number | null {
  const match = path?.match(/^items\[(\d+)\]/);
  return match ? Number(match[1]) : null;
}
