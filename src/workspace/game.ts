import { useQueries } from '@tanstack/react-query';
import { z } from 'zod';
import type { Stat } from '../api/schemas';
import { loadLocalCatalog } from '../features/catalog/localCatalog';
import { fetchGameData, loadManifest } from './gameData';
import { LIMITS, type Piece } from './workspace';

/** ช่องอุปกรณ์ของเกม ช่องสุดท้ายคือบันทึกคดี */
export const SLOTS = [1, 2, 3, 4, 5] as const;
const RECORD = 5;

const nameSchema = z.object({ th: z.string(), en: z.string() });
const metaSchema = z.record(
  z.string(),
  z.object({
    element: z.string().nullable(),
    /** สาย ใช้ตัดสินว่าใส่ Motive ไหนได้ */
    identity: z.number().nullish(),
    /** ลำดับที่เกมแนะนำ: เล่มของบันทึกคดี และเซ็ตของช่อง 1 ถึง 4 */
    records: z.array(z.number()),
    suits: z.array(z.number()),
    /** บิลด์ที่ระบบเลือกไว้: ค่าที่เขียนเองก่อน แล้วค่อยใช้อันดับแรกของเกม ดู evidence/scripts */
    build: z.object({ suit: z.number().nullable(), record: z.number().nullable(), motive: z.number().nullable() }).nullish(),
    /** เพดานของแต่ละโหนด */
    talents: z.record(z.string(), z.number()).default({}),
  }),
);
export type CharacterMeta = z.infer<typeof metaSchema>[string];

const gearSchema = z.object({
  items: z.record(
    z.string(),
    z.object({
      slot: z.number(),
      setId: z.number(),
      level: z.number(),
      rare: z.number(),
      /** [รหัสค่าสถานะ, ค่า, เป็นเปอร์เซ็นต์] */
      main: z.array(z.tuple([z.string(), z.number(), z.boolean()])).default([]),
      /** [รหัสค่าสถานะ, ค่าฐาน, ID ตารางขัดเกลา] */
      sub: z.array(z.tuple([z.string(), z.number(), z.number()])).default([]),
    }),
  ),
  sets: z.record(z.string(), nameSchema.nullable()),
  stats: z.record(z.string(), nameSchema).default({}),
  motives: z.record(z.string(), z.number()).default({}),
  /** เฉพาะ Motive ที่ขัดเกลาได้ไม่ถึงเพดานปกติ */
  motiveRefine: z.record(z.string(), z.number()).default({}),
  refineScale: z.record(z.string(), z.array(z.number())).default({}),
});
export type Gear = z.infer<typeof gearSchema>;

/** ภาพครึ่งตัวอยู่ตรงไหนของภาพเต็มตัว ใช้ซ้อนใบหน้าตอนเปลี่ยนหน้า */
const artSchema = z.record(z.string(), z.object({ x: z.number(), y: z.number(), w: z.number() }));

const NO_META: Record<string, CharacterMeta> = {};
const NO_GEAR: Gear = { items: {}, sets: {}, stats: {}, motives: {}, motiveRefine: {}, refineScale: {} };

// ไม่มีไฟล์เกมก็ยังเปิดดูและจัดทีมได้ แต่จะเห็นเป็น ID
const FALLBACK_IDS = [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1016, 1501, 1502, 1503, 1504, 1505];

export const loadGear = async () => (await fetchGameData('gear', gearSchema)) ?? NO_GEAR;

export type Game = ReturnType<typeof useGame>;

/** ข้อมูลเกมที่ไม่ขึ้นกับผู้เล่น โหลดครั้งเดียว ไม่ต้องมี PS */
export function useGame() {
  const [catalog, meta, gear, manifest, crops] = useQueries({
    queries: [
      { queryKey: ['local-catalog'], queryFn: loadLocalCatalog, staleTime: Infinity },
      { queryKey: ['game-characters'], queryFn: async () => (await fetchGameData('characters', metaSchema)) ?? NO_META, staleTime: Infinity },
      { queryKey: ['game-gear'], queryFn: loadGear, staleTime: Infinity },
      { queryKey: ['game-manifest'], queryFn: loadManifest, staleTime: Infinity },
      { queryKey: ['game-art'], queryFn: async () => (await fetchGameData('art', artSchema)) ?? {}, staleTime: Infinity },
    ],
  });
  const metas = meta.data ?? NO_META;
  // รหัสห้าหลักขึ้นไปคือร่างอื่นของตัวเดิม ไม่ใช่ตัวละครที่เล่นได้แยก
  const known = Object.keys(metas).map(Number).filter((id) => id < 10_000);
  return {
    ready: !catalog.isPending && !meta.isPending && !gear.isPending,
    characterIds: known.length ? known.sort((a, b) => a - b) : FALLBACK_IDS,
    metas,
    gear: gear.data ?? NO_GEAR,
    manifest: manifest.data ?? null,
    crops: crops.data ?? {},
    /** ชื่อจากไฟล์เกม ไม่มีชื่อให้ผู้เรียกแสดง ID */
    named: (id: number, type?: 'character') => ({
      id,
      name: catalog.data?.find((item) => item.id === id && (type ? item.type === type : item.type !== 'character' && item.type !== 'monster'))?.name,
    }),
  };
}

/** ขั้นขัดเกลาสูงสุดของ Motive ใบนี้ */
export const motiveRefineCap = (gear: Gear, id: number) => gear.motiveRefine[id] ?? LIMITS.motiveRefine;

/** ชิ้นที่ดีที่สุดของช่องและเซ็ต: เลเวลสูงสุดก่อน แล้วค่อยดูความหายาก */
export function bestPiece(gear: Gear, slot: number, setId: number): number | null {
  const [best] = Object.entries(gear.items)
    .filter(([, item]) => item.slot === slot && item.setId === setId)
    .sort(([, a], [, b]) => b.level - a.level || b.rare - a.rare);
  return best ? Number(best[0]) : null;
}

/** ตัวเลือกของช่องหนึ่ง เซ็ตละชิ้น เรียงตามที่เกมแนะนำให้ตัวละครนี้ */
export function choicesFor(gear: Gear, slot: number, meta: CharacterMeta | undefined): number[] {
  const sets = [...new Set(Object.values(gear.items).filter((item) => item.slot === slot).map((item) => item.setId))];
  const order = (slot === RECORD ? meta?.records : meta?.suits) ?? [];
  const rank = (setId: number) => (order.includes(setId) ? order.indexOf(setId) : order.length);
  return sets.sort((a, b) => rank(a) - rank(b) || a - b).flatMap((setId) => bestPiece(gear, slot, setId) ?? []);
}

/** บิลด์อัตโนมัติของตัวละคร null คือไม่มีข้อมูล motive เป็น null ได้เมื่อเกมไม่ได้ผูกใบประจำตัวไว้ */
export function recommended(gear: Gear, meta: CharacterMeta | undefined): { pieces: number[]; motive: number | null } | null {
  const build = meta?.build;
  if (!build) return null;
  const pieces = SLOTS.flatMap((slot) => {
    const setId = slot === RECORD ? build.record : build.suit;
    return setId === null ? [] : bestPiece(gear, slot, setId) ?? [];
  });
  return pieces.length || build.motive !== null ? { pieces, motive: build.motive } : null;
}

/** จำนวนค่าย่อยที่ขัดเกลาได้ของชิ้นนี้ */
export const refineSlots = (gear: Gear, id: number) => gear.items[id]?.sub.length ?? 0;

/** ค่าสถานะของชิ้น สูตรเดียวกับ EquipmentData.lua ของเกม */
export function statsOf(gear: Gear, piece: Piece): { main: Stat[]; sub: Stat[] } {
  const item = gear.items[piece.id];
  const stat = (id: string, value: number, percent: boolean): Stat => ({ id, name: gear.stats[id], value, percent });
  return {
    main: item?.main.map(([id, value, percent]) => stat(id, value, percent)) ?? [],
    sub:
      item?.sub.map(([id, base, refineId], index) => {
        const percent = !['MAXHP_Add', 'ATK_Add', 'DEF_Add', 'ATK_Pursue_BreakDEF'].includes(id);
        const scaled = (base * (gear.refineScale[refineId]?.[piece.refineLevels?.[index] ?? 0] ?? 10_000)) / 10_000;
        return stat(id, percent ? Math.round(scaled) / 100 : Math.floor(scaled), percent);
      }) ?? [],
  };
}
