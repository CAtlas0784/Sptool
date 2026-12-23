import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { images } from '../../components/images';
import type { Character, Equipment, Motive, Roster } from '../../api/schemas';

/** ช่องอุปกรณ์ของเกม ช่องสุดท้ายคือบันทึกคดี */
export const SLOTS = [1, 2, 3, 4, 5] as const;

export type Loadout = {
  motive: Motive | null;
  slots: (Equipment | null)[];
  /** ชิ้นที่ PS ไม่ได้บอกช่อง จึงวางลงช่องไหนไม่ได้ */
  loose: Equipment[];
};

export function loadoutOf(character: Pick<Character, 'motiveId' | 'equipmentIds'>, roster: Roster): Loadout {
  const worn = roster.equipment.filter((item) => character.equipmentIds.includes(item.uniqueId));
  return {
    motive: roster.motives.find((motive) => motive.uniqueId === character.motiveId) ?? null,
    slots: SLOTS.map((slot) => worn.find((item) => item.slot === slot) ?? null),
    loose: worn.filter((item) => !SLOTS.some((slot) => slot === item.slot)),
  };
}

const metaSchema = z.record(
  z.string(),
  z.object({ element: z.string().nullable(), motives: z.array(z.number()), records: z.array(z.number()), suits: z.array(z.number()), identity: z.number().nullish(), talents: z.record(z.string(), z.number()).default({}) }),
);
export type CharacterMeta = z.infer<typeof metaSchema>[string];

// ค่าเดิมทุกครั้ง ไม่อย่างนั้นกระดานจะคิดว่าข้อมูลเปลี่ยนทุกการวาด
const NO_META: Record<string, CharacterMeta> = {};

/** ธาตุและของที่เกมแนะนำ อ่านจากไฟล์เกมในเครื่อง ไม่มีไฟล์ก็ใช้ค่าที่ PS ส่งมาเท่านั้น */
export function useCharacterMeta() {
  return (
    useQuery({
      queryKey: ['character-meta'],
      enabled: __ITEM_IMAGES__,
      staleTime: Infinity,
      queryFn: async () => {
        const response = await fetch(images.data('characters'));
        return response.ok ? metaSchema.parse(await response.json()) : {};
      },
    }).data ?? NO_META
  );
}

const gearSchema = z.object({
  items: z.record(z.string(), z.object({ slot: z.number(), setId: z.number(), level: z.number(), rare: z.number() })),
  sets: z.record(z.string(), z.object({ th: z.string(), en: z.string() }).nullable()),
  /** ชื่อค่าสถานะ key คือรหัสในตารางเกม เช่น ATK_Multi */
  stats: z.record(z.string(), z.object({ th: z.string(), en: z.string() })).default({}),
  /** สายของ Motive แต่ละ ID */
  motives: z.record(z.string(), z.number()).default({}),
});
export type LocalGear = z.infer<typeof gearSchema>;

const NO_GEAR: LocalGear = { items: {}, sets: {}, stats: {}, motives: {} };

/** ช่องและเซ็ตของอุปกรณ์ทุกชิ้นในไฟล์เกม */
export async function loadLocalGear(): Promise<LocalGear> {
  const response = __ITEM_IMAGES__ ? await fetch(images.data('gear')) : null;
  return response?.ok ? gearSchema.parse(await response.json()) : NO_GEAR;
}

export function useLocalGear() {
  return useQuery({ queryKey: ['local-gear'], enabled: __ITEM_IMAGES__, staleTime: Infinity, queryFn: loadLocalGear }).data ?? NO_GEAR;
}

/** สีธาตุจากตาราง C_CharacterElementTable ของเกม */
const ELEMENT_COLORS: Record<string, string> = {
  fire: '#aa1809',
  ice: '#20929a',
  thunder: '#b57a08',
  gravity: '#51239a',
  radiation: '#0b7d2b',
  burst: '#434aa4',
  corrosion: '#770625',
};
export const elementColor = (element: string | null | undefined) => ELEMENT_COLORS[element ?? ''] ?? '#5b4a4d';
