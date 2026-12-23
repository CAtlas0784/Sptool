import { expect, test } from 'vitest';
import type { Character, Roster } from './api/schemas';
import { recommend } from './features/characters/recommend';

const piece = (uniqueId: string, slot: number, setId: number, level = 70) => ({
  uniqueId, id: 1, slot, level, set: { id: setId }, mainStats: [], subStats: [], refineLevels: [], enchants: [],
});
const character = (id: number, equipmentIds: string[] = []): Character => ({ id, level: 1, breakLevel: 0, motiveId: null, equipmentIds, talents: [] });
const roster = (equipment: Roster['equipment'], ...characters: Character[]): Roster => ({ characters, motives: [], equipment, limits: {} });
const meta = { element: null, motives: [], records: [19, 1], suits: [1, 11, 13] };
const suit = (name: string, setId: number) => [1, 2, 3, 4].map((slot) => piece(`${name}${slot}`, slot, setId));

test('เลือกเซ็ตครบสี่ชิ้นก่อนชิ้นเดี่ยวอันดับสูงกว่า และบอกช่องที่ยังไม่ได้อันดับแรก', () => {
  const me = character(1);
  const result = recommend(me, roster([piece('a1', 1, 1), ...suit('b', 11), piece('r1', 5, 1)], me), meta);
  expect(result?.equipmentIds).toEqual(['b1', 'b2', 'b3', 'b4', 'r1']);
  expect(result?.missing).toEqual([1, 2, 3, 4].map((slot) => ({ slot, setId: 1 })).concat({ slot: 5, setId: 19 }));
});

test('ไม่ดึงของที่ตัวละครอื่นใส่อยู่', () => {
  const me = character(1);
  const result = recommend(me, roster([...suit('a', 1), ...suit('b', 13), piece('r', 5, 19)], me, character(2, ['a1'])), meta);
  expect(result?.equipmentIds).toEqual(['b1', 'b2', 'b3', 'b4', 'r']);
});

test('ไม่มีเซ็ตครบ ใช้ชิ้นอันดับดีสุดต่อช่อง เลเวลสูงก่อน และชิ้นที่ใส่อยู่ชนะเมื่อเท่ากัน', () => {
  const me = character(1, ['same2']);
  const result = recommend(me, roster([piece('low', 1, 1, 20), piece('high', 1, 1, 70), piece('same1', 2, 1), piece('same2', 2, 1)], me), meta);
  expect(result?.equipmentIds).toEqual(['high', 'same2']);
});

test('เกมไม่มีคำแนะนำ ไม่เดาให้', () => {
  const me = character(1);
  expect(recommend(me, roster(suit('a', 1), me), undefined)).toBeNull();
  expect(recommend(me, roster(suit('a', 1), me), { ...meta, records: [], suits: [] })).toBeNull();
});
