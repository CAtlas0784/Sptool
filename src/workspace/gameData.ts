import { z } from 'zod';
import { images } from '../components/images';

const manifestSchema = z.object({
  game: z.object({ version: z.string() }),
  updatedAt: z.string(),
  files: z.record(z.string(), z.string()),
});
export type Manifest = z.infer<typeof manifestSchema>;

async function readJson<T>(url: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(url, init);
    // เว็บที่ไม่มีไฟล์อาจตอบหน้า HTML กลับมาแทน 404
    return response.ok ? schema.parse(await response.json()) : null;
  } catch {
    return null;
  }
}

let manifest: Promise<Manifest | null> | undefined;

/** ข้อมูลเกมอัปเดตเองทุกวันโดยไม่แก้โค้ดเว็บ จึงถาม manifest ใหม่ทุกครั้งที่เปิดเว็บ */
export const loadManifest = () =>
  (manifest ??= __ITEM_IMAGES__ ? readJson(images.data('manifest'), manifestSchema, { cache: 'no-cache' }) : Promise.resolve(null));

/** null คือไม่มีไฟล์หรืออ่านไม่ได้ เว็บยังใช้งานต่อได้โดยเห็นเป็น ID */
export async function fetchGameData<T>(name: 'art' | 'catalog' | 'characters' | 'gear', schema: z.ZodType<T>): Promise<T | null> {
  if (!__ITEM_IMAGES__) return null;
  return readJson(images.data(name, (await loadManifest())?.files[`${name}.json`]), schema);
}
