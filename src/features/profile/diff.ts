import type { Profile } from '../../api/schemas';

export type Entry =
  | { kind: 'item'; key: string; type: string; id: number; value: number }
  | { kind: 'character'; key: string; id: number; value: number }
  | { kind: 'team'; key: string; id: number; value: null };

/** from และ to เท่ากันได้ ถ้าสิ่งที่เปลี่ยนเป็นค่าอื่นที่ไม่ใช่จำนวนหรือเลเวล */
export type Change = { entry: Entry; from: number | null; to: number | null };
export type ProfileDiff = { added: Entry[]; changed: Change[]; onlyCurrent: Entry[] };

/** เรียง key ก่อน เพื่อไม่ให้ลำดับ field ในไฟล์ถูกนับเป็นความต่าง */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, part: unknown) =>
    part && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part,
  );

function index(profile: Profile): Map<string, { entry: Entry; raw: string }> {
  const rows = new Map<string, { entry: Entry; raw: string }>();
  for (const item of profile.inventory) {
    const key = `item:${item.type}:${item.id}:${item.uniqueId ?? ''}`;
    rows.set(key, { entry: { kind: 'item', key, type: item.type, id: item.id, value: item.amount }, raw: canonical(item) });
  }
  for (const character of profile.characters) {
    const key = `character:${character.id}`;
    rows.set(key, { entry: { kind: 'character', key, id: character.id, value: character.level }, raw: canonical(character) });
  }
  for (const team of profile.teams) {
    const key = `team:${team.id}`;
    rows.set(key, { entry: { kind: 'team', key, id: team.id, value: null }, raw: canonical(team) });
  }
  return rows;
}

export function diffProfiles(current: Profile, file: Profile): ProfileDiff {
  const before = index(current);
  const after = index(file);
  const diff: ProfileDiff = { added: [], changed: [], onlyCurrent: [] };
  for (const [key, { entry, raw }] of after) {
    const old = before.get(key);
    if (!old) diff.added.push(entry);
    else if (old.raw !== raw) diff.changed.push({ entry, from: old.entry.value, to: entry.value });
  }
  for (const [key, { entry }] of before) if (!after.has(key)) diff.onlyCurrent.push(entry);
  return diff;
}
