import type { Character, Equipment, Roster } from '../../api/schemas';
import { SLOTS, type CharacterMeta } from './loadout';

export type Missing = { slot: number; setId: number };

const RECORD = 5;
const SUIT_SLOTS = SLOTS.filter((slot) => slot !== RECORD);

/** ยิ่งน้อยยิ่งดี ของที่เกมไม่ได้จัดอันดับไว้ท้ายสุด */
const rank = (order: number[], id: number | undefined) => {
  const at = id === undefined ? -1 : order.indexOf(id);
  return at < 0 ? order.length : at;
};

/**
 * จัดชุดจากลำดับในตาราง C_EquipmentAutoWearTable ของเกม โดยใช้เฉพาะของที่ผู้เล่นมี
 * ไม่ดึงของที่ตัวละครอื่นใส่อยู่ missing คือช่องที่ยังไม่ได้อันดับแรกของเกม
 */
export function recommend(character: Character, roster: Roster, meta: CharacterMeta | undefined) {
  if (!meta || (!meta.records.length && !meta.suits.length)) return null;
  const taken = new Set(roster.characters.filter(({ id }) => id !== character.id).flatMap(({ equipmentIds }) => equipmentIds));
  const free = roster.equipment.filter(({ uniqueId }) => !taken.has(uniqueId));
  const best = (slot: number, order: number[], only?: number): Equipment | undefined =>
    free
      .filter((item) => item.slot === slot && (only === undefined || item.set?.id === only))
      .sort(
        (a, b) =>
          rank(order, a.set?.id) - rank(order, b.set?.id) ||
          (b.level ?? 0) - (a.level ?? 0) ||
          // เท่ากันทุกอย่างให้ใช้ชิ้นที่ใส่อยู่ จะได้ไม่นับเป็นการแก้
          Number(character.equipmentIds.includes(b.uniqueId)) - Number(character.equipmentIds.includes(a.uniqueId)),
      )[0];

  // เซ็ตครบสี่ชิ้นสำคัญกว่าชิ้นเดี่ยวอันดับสูง จึงหาเซ็ตแรกในลำดับที่มีครบก่อน
  const whole = meta.suits.find((suit) => SUIT_SLOTS.every((slot) => best(slot, meta.suits, suit)));
  const picks = [
    ...SUIT_SLOTS.map((slot) => best(slot, meta.suits, whole)),
    best(RECORD, meta.records),
  ];
  const loose = roster.equipment.filter((item) => character.equipmentIds.includes(item.uniqueId) && !item.slot);
  const missing = SLOTS.flatMap((slot, index): Missing[] => {
    const wanted = (slot === RECORD ? meta.records : meta.suits)[0];
    return wanted === undefined || picks[index]?.set?.id === wanted ? [] : [{ slot, setId: wanted }];
  });
  return { equipmentIds: [...picks.flatMap((item) => item?.uniqueId ?? []), ...loose.map(({ uniqueId }) => uniqueId)], missing };
}
