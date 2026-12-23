import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { images } from '../../components/images';
import { catalogItemSchema, type CatalogItem } from '../../api/schemas';

/** ชื่อและเพดานจากไฟล์เกมในเครื่อง ใช้แทนเฉพาะตอนที่ PS ไม่มีข้อมูลให้ PS ยังเป็นคนตัดสินว่าเสกได้หรือไม่ */
const localCatalogSchema = z.object({ gameVersion: z.string(), items: z.array(catalogItemSchema) });

export async function loadLocalCatalog(): Promise<CatalogItem[]> {
  if (!__ITEM_IMAGES__) return [];
  const response = await fetch(images.data('catalog'));
  return response.ok ? localCatalogSchema.parse(await response.json()).items : [];
}

export function useLocalCatalog() {
  return useQuery({ queryKey: ['local-catalog'], queryFn: loadLocalCatalog, enabled: __ITEM_IMAGES__, staleTime: Infinity }).data ?? [];
}

/** หมวดในไฟล์เกมยังไม่รู้ความหมายแน่ชัด จึงแยกแค่สิ่งที่มาจากคนละตาราง */
export const localGroup = (item: Pick<CatalogItem, 'type'>) =>
  item.type === 'character' || item.type === 'monster' ? item.type : 'item';

export const matches = (item: Pick<CatalogItem, 'id' | 'name'>, q: string) =>
  [String(item.id), item.name?.th, item.name?.en].some((text) => text?.toLowerCase().includes(q.toLowerCase()));
