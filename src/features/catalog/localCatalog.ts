import { useQuery } from '@tanstack/react-query';
import { fetchGameData } from '../../workspace/gameData';
import { z } from 'zod';
import { catalogItemSchema, type CatalogItem } from '../../api/schemas';

/** ชื่อและเพดานจากไฟล์เกมในเครื่อง ใช้แทนเฉพาะตอนที่ PS ไม่มีข้อมูลให้ PS ยังเป็นคนตัดสินว่าเสกได้หรือไม่ */
const localCatalogSchema = z.object({ gameVersion: z.string(), items: z.array(catalogItemSchema) });

export async function loadLocalCatalog(): Promise<CatalogItem[]> {
  return (await fetchGameData('catalog', localCatalogSchema))?.items ?? [];
}

export function useLocalCatalog() {
  return useQuery({ queryKey: ['local-catalog'], queryFn: loadLocalCatalog, enabled: __ITEM_IMAGES__, staleTime: Infinity }).data ?? [];
}

/** หมวดที่มีในไฟล์เกม item คือทุกอย่างที่ไม่ใช่ตัวละครหรือมอนสเตอร์ */
export function localCategories(items: CatalogItem[]): Map<string, number> {
  const counts = new Map<string, number>([['item', 0]]);
  for (const { type } of items) {
    if (type === 'character') continue;
    counts.set(type, (counts.get(type) ?? 0) + 1);
    if (type !== 'monster') counts.set('item', (counts.get('item') ?? 0) + 1);
  }
  return counts;
}

export const inCategory = ({ type }: Pick<CatalogItem, 'type'>, category: string) =>
  category === 'item' ? type !== 'character' && type !== 'monster' : type === category;

export const matches = (item: Pick<CatalogItem, 'id' | 'name'>, q: string) =>
  [String(item.id), item.name?.th, item.name?.en].some((text) => text?.toLowerCase().includes(q.toLowerCase()));
