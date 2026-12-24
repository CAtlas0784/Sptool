import { expect, test } from 'vitest';
import type { Profile } from './api/schemas';
import { inCategory, localCategories } from './features/catalog/localCatalog';
import { changesOf, fromProfile, planSync } from './features/sync/plan';
import { autoBuild, maxOut } from './workspace/autoBuild';
import { breakFor } from './workspace/breakLevel';
import { bestPiece, choicesFor, recommended, statsOf, type CharacterMeta, type Gear } from './workspace/game';
import { buildOf, emptyWorkspace, withBuild, withTeam, type Workspace } from './workspace/workspace';

const IDS = [1001, 1002, 1502, 1503, 1504];
const start = emptyWorkspace(IDS);
const edit = (workspace: Workspace, id: number, change: object) => withBuild(workspace, { ...buildOf(workspace, id), ...change });
const profile = (change: Partial<Profile> = {}): Profile => ({
  schemaVersion: 1, gameVersion: '1.0.1.11', revision: 7, inventory: [], characters: [], teams: [], ...change,
});
const owned = (id: number, change: object = {}) => ({ id, level: 80, breakLevel: 6, talents: [{ id: 1, level: 9 }], motive: null, equipment: [], ...change });

test('ยังไม่ได้แก้อะไร ไม่มีอะไรให้ส่ง แม้หน้าเว็บจะโชว์ทีมตัวอย่าง', () => {
  const { file } = planSync(start, profile({ characters: [owned(1001)] }), null);
  expect(file).toMatchObject({ inventory: [], characters: [], teams: [] });
  expect(file).not.toHaveProperty('activeTeamId');
});

test('ตัวในทีมที่ PS มีแล้วแต่ไม่ได้แก้ ไม่ถูกส่งไปลดเลเวล ส่วนตัวที่ PS ไม่มีถูกเพิ่ม', () => {
  const workspace = withTeam(start, { id: 1, name: ' ทีมหลัก ', characterIds: [1001, 1504] });
  const { file } = planSync(workspace, profile({ characters: [owned(1001)] }), null);
  expect(file.characters.map(({ id, level }) => [id, level])).toEqual([[1504, 1]]);
  expect(file.teams).toEqual([{ id: 1, name: 'ทีมหลัก', characterIds: [1001, 1504] }]);
  expect(file).toMatchObject({ activeTeamId: 1, gameVersion: '1.0.1.11', revision: 7 });
});

test('ใช้ชิ้นที่ PS มีก่อน ไม่ดึงจากตัวอื่น และไม่ใช้ชิ้นเดียวซ้ำ', () => {
  const current = profile({
    inventory: [{ type: 'equipment', id: 11, amount: 1, uniqueId: '501' }, { type: 'currency', id: 1, amount: 999 }],
    characters: [owned(1001, { equipment: [{ uniqueId: '500', id: 11 }] }), owned(1503, { equipment: [{ uniqueId: '900', id: 22 }] })],
  });
  const workspace = edit(edit(start, 1001, { equipment: [{ id: 11 }] }), 1002, { equipment: [{ id: 11 }, { id: 22 }] });
  const { file } = planSync(workspace, current, null);
  expect(file.characters.map(({ equipment }) => equipment.map(({ uniqueId }) => uniqueId))).toEqual([['500'], ['501', '0']]);
  expect(file.inventory).toEqual([]);
});

test('ส่งแล้วส่งซ้ำ ไม่มีอะไรเปลี่ยน', () => {
  const workspace = edit(start, 1001, { level: 80, breakLevel: 6, talents: { 1: 9 }, motive: { id: 5, level: 80, breakLevel: 7, refine: 5 }, equipment: [{ id: 11 }] });
  const before = profile();
  expect(changesOf(before, planSync(workspace, before, null).file)).toEqual([{ kind: 'character', id: 1001, isNew: true, from: null, to: 80 }]);
  // PS ตั้งเลขชิ้นเอง และตอบค่ามากกว่าที่ส่งไป
  const after = profile({
    characters: [owned(1001, {
      talents: [{ id: 1, level: 9 }, { id: 2, level: 0 }],
      motive: { uniqueId: '70', id: 5, level: 80, breakLevel: 7, refine: 5 },
      equipment: [{ uniqueId: '71', id: 11, refineLevels: [0], enchants: [] }],
    })],
  });
  expect(changesOf(after, planSync(workspace, after, null).file)).toEqual([]);
});

test('แก้ทีมเดียว ทีมตัวอย่างไม่ถูกส่งไปทับ และทีมที่ล้างถูกล้างใน PS ยกเว้นทีมที่ใช้อยู่', () => {
  const current = profile({ characters: [owned(1001)], teams: [1, 2, 3].map((id) => ({ id, characterIds: [1001] })), activeTeamId: 1 });
  const one = withTeam(start, { id: 2, name: '', characterIds: [] });
  expect(planSync(one, current, null).file.teams).toEqual([{ id: 2, characterIds: [] }]);
  expect(planSync(withTeam(start, { id: 1, name: '', characterIds: [] }), current, null).file.teams).toEqual([]);
});

test('ตัวละครที่ PS ไม่รู้จักถูกข้าม ทั้งในรายชื่อและในทีม', () => {
  const workspace = withTeam(edit(start, 1504, { level: 5 }), { id: 2, name: '', characterIds: [1001, 1504] });
  const { file, skipped } = planSync(workspace, profile({ characters: [owned(1001)] }), new Set([1001]));
  expect(skipped).toEqual([1504]);
  expect(file.characters).toEqual([]);
  expect(file.teams).toEqual([{ id: 2, characterIds: [1001] }]);
});

test('ดึงจาก PS แล้วส่งกลับทันที ไม่มีอะไรเปลี่ยน', () => {
  const current = profile({
    characters: [owned(1001, { motive: { uniqueId: '1', id: 5, level: 3, breakLevel: 0, refine: 2 }, equipment: [{ uniqueId: '9', id: 11, refineLevels: [1, 2, 0], enchants: [{ id: 4, level: 2 }] }] })],
    teams: [{ id: 3, name: 'x', characterIds: [1001] }],
    activeTeamId: 3,
  });
  const workspace = fromProfile(current, IDS);
  expect(workspace.activeTeamId).toBe(3);
  expect(changesOf(current, planSync(workspace, current, null).file)).toEqual([]);
});

const piece = (slot: number, setId: number, level: number, rare = 5) => ({ slot, setId, level, rare, main: [], sub: [] });
const gear: Gear = {
  items: {
    101: piece(1, 1, 20), 102: piece(1, 1, 70), 103: piece(1, 1, 70, 4), 112: piece(1, 2, 70),
    201: piece(2, 1, 70), 301: piece(3, 1, 70), 401: piece(4, 1, 70),
    501: { ...piece(5, 19, 60), main: [['ATK_Multi', 24, true]], sub: [['ATK_CriticalChance', 2000, 3], ['ATK_Add', 162, 3]] },
  },
  sets: {}, stats: { ATK_Multi: { th: 'ก', en: 'ATK %' } }, motives: {}, motiveRefine: { 9: 1 }, refineScale: { 3: [10000, 12500] },
};
const meta: CharacterMeta = { element: null, records: [19], suits: [1, 2], talents: {}, build: { suit: 1, record: 19, motive: 7 } };

test('บิลด์อัตโนมัติ: ชิ้นเลเวลสูงสุดก่อนแล้วค่อยความหายาก ไม่มีข้อมูลก็ไม่เดา', () => {
  expect(recommended(gear, meta)).toEqual({ pieces: [102, 201, 301, 401, 501], motive: 7 });
  expect(recommended(gear, undefined)).toBeNull();
  expect(recommended(gear, { ...meta, build: null })).toBeNull();
  expect(recommended(gear, { ...meta, build: { suit: null, record: 19, motive: null } })).toEqual({ pieces: [501], motive: null });
  expect(bestPiece(gear, 1, 9)).toBeNull();
  expect(choicesFor(gear, 1, { ...meta, suits: [2, 1] })).toEqual([112, 102]);
});

test('ค่าสถานะคิดตามขั้นขัดเกลา', () => {
  const { main, sub } = statsOf(gear, { id: 501, refineLevels: [1, 1] });
  expect(main).toEqual([{ id: 'ATK_Multi', name: { th: 'ก', en: 'ATK %' }, value: 24, percent: true }]);
  expect(sub.map(({ value, percent }) => [value, percent])).toEqual([[25, true], [202, false]]);
});

test('ขั้นทะลุตามเลเวล: ไม่เปลี่ยนถ้ายังอยู่ในช่วง และไม่เกินเพดาน', () => {
  expect(breakFor(20, 0, 6)).toBe(0);
  expect(breakFor(20, 1, 6)).toBe(1);
  expect(breakFor(80, 0, 6)).toBe(6);
  expect(breakFor(5, 6, 6)).toBe(0);
  expect(breakFor(80, 0, 3)).toBeNull();
  expect(breakFor(999, 0, null)).toBeNull();
});

test('หมวดจากไฟล์เกม: ทุกไอเทมไม่นับตัวละครกับมอนสเตอร์', () => {
  const item = (id: number, type: string) => ({ id, type, name: null, stackable: true, maxStack: null, enabled: true });
  const items = [item(1, 'material'), item(2, 'material'), item(3, 'book'), item(4, 'character'), item(5, 'monster')];
  expect(Object.fromEntries(localCategories(items))).toEqual({ item: 3, material: 2, book: 1, monster: 1 });
  expect(items.filter((entry) => inCategory(entry, 'item')).map(({ id }) => id)).toEqual([1, 2, 3]);
});

test('จัดบิลด์: เก็บขั้นขัดเกลาของชิ้นเดิม เปลี่ยน Motive เฉพาะเมื่อต่างใบ และใส่ซ้ำไม่นับว่าแก้', () => {
  const worn = { ...buildOf(start, 1001), motive: { id: 7, level: 50, breakLevel: 3, refine: 2 }, equipment: [{ id: 501, refineLevels: [4, 0] }, { id: 999 }] };
  const next = autoBuild(gear, meta, worn);
  expect(next?.motive).toEqual(worn.motive);
  expect(next?.equipment).toEqual([{ id: 999 }, { id: 102 }, { id: 201 }, { id: 301 }, { id: 401 }, { id: 501, refineLevels: [4, 0] }]);
  if (!next) throw new Error('no build');
  expect(autoBuild(gear, meta, next)).toBe(next);
  expect(autoBuild(gear, meta, { ...next, motive: null })?.motive).toEqual({ id: 7, level: 1, breakLevel: 0, refine: 1 });
  expect(autoBuild(gear, undefined, next)).toBeNull();
  expect(maxOut(gear, { ...meta, talents: { 1: 9 } }, next)).toMatchObject({ level: 80, talents: { 1: 9 }, motive: { level: 80, refine: 5 } });
  expect(maxOut(gear, meta, next).equipment.at(-1)).toEqual({ id: 501, refineLevels: [5, 5] });
});

test('Motive ที่เกมให้ขัดเกลาแค่ขั้น 1: อัปให้สุดไม่เกิน และงานเก่าที่เกินถูกลดก่อนส่ง', () => {
  const motive = { id: 9, level: 80, breakLevel: 7, refine: 1 };
  expect(maxOut(gear, meta, { ...buildOf(start, 1001), motive }).motive).toEqual(motive);
  const old = edit(start, 1001, { motive: { ...motive, refine: 5 } });
  expect(planSync(old, profile({ characters: [owned(1001)] }), null, gear).file.characters[0]?.motive?.refine).toBe(1);
  const other = edit(start, 1001, { motive: { ...motive, id: 7, refine: 5 } });
  expect(planSync(other, profile({ characters: [owned(1001)] }), null, gear).file.characters[0]?.motive?.refine).toBe(5);
});
