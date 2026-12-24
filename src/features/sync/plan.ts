import type { Profile } from '../../api/schemas';
import { motiveRefineCap, type Gear } from '../../workspace/game';
import { emptyWorkspace, type Build, type Piece, type Workspace } from '../../workspace/workspace';

type WornPiece = Profile['characters'][number]['equipment'][number];

/** PS ถือว่า uniqueId ที่ไม่รู้จักคือของชิ้นใหม่ และให้เลขจริงเอง */
const NEW = '0';

/**
 * แปลงงานในเว็บเป็นโปรไฟล์ที่ PS รับ ใช้กับโหมด merge เท่านั้น
 * - ส่งเฉพาะตัวละครที่เคยแก้ และตัวในทีมที่ PS ยังไม่มี ไม่อย่างนั้นตัวที่ไม่ได้แตะจะไปลดเลเวลใน PS
 * - ใช้ชิ้นที่ PS มีอยู่ก่อนสร้างใหม่ กด Sync ซ้ำจึงไม่ได้ของเพิ่ม
 * - ไม่ส่งไอเทมในกระเป๋า จำนวนของใน PS จึงไม่เปลี่ยน
 */
export function planSync(workspace: Workspace, current: Profile, supported: Set<number> | null, gear?: Gear) {
  const owned = new Map(current.characters.map((character) => [character.id, character]));
  const teams = workspace.teams.filter(({ edited }) => edited);
  const wanted = new Set([
    ...Object.keys(workspace.characters).map(Number),
    ...teams.flatMap(({ characterIds }) => characterIds).filter((id) => !owned.has(id)),
  ]);
  const skipped = [...wanted].filter((id) => !owned.has(id) && supported && !supported.has(id));
  const sending = [...wanted].filter((id) => !skipped.includes(id));

  // ของที่ว่างอยู่ใน PS หยิบมาใช้ได้ แต่ไม่ดึงจากตัวละครที่ไม่ได้ส่งไปด้วย
  const spare = current.inventory.flatMap(({ id, uniqueId }) => (uniqueId ? [{ id, uniqueId }] : []));
  const used = new Set<string>();
  const match = (piece: Pick<Piece, 'id' | 'uniqueId'>, worn: Pick<WornPiece, 'id' | 'uniqueId'>[]) => {
    const candidates = [...worn, ...spare].filter((entry) => entry.id === piece.id && !used.has(entry.uniqueId));
    const found = candidates.find((entry) => entry.uniqueId === piece.uniqueId) ?? candidates[0];
    if (found) used.add(found.uniqueId);
    return found?.uniqueId ?? NEW;
  };
  const toCharacter = ({ id, level, breakLevel, talents, motive, equipment }: Build): Profile['characters'][number] => {
    const before = owned.get(id);
    return {
      id,
      level,
      breakLevel,
      talents: Object.entries(talents).map(([node, value]) => ({ id: Number(node), level: value })),
      // งานที่บันทึกไว้ก่อนรู้เพดานอาจเกิน และ PS จะปฏิเสธทั้งไฟล์
      motive: motive && { ...motive, refine: gear ? Math.min(motive.refine, motiveRefineCap(gear, motive.id)) : motive.refine, uniqueId: match(motive, before?.motive ? [before.motive] : []) },
      equipment: equipment.map((piece) => ({ ...piece, uniqueId: match(piece, before?.equipment ?? []) })),
    };
  };

  const blank = (id: number): Build => ({ id, level: 1, breakLevel: 0, talents: {}, motive: null, equipment: [] });
  const present = new Set([...owned.keys(), ...sending]);
  const file: Profile = {
    schemaVersion: 1,
    gameVersion: current.gameVersion,
    revision: current.revision,
    inventory: [],
    characters: sending.map((id) => toCharacter(workspace.characters[id] ?? blank(id))),
    teams: teams.flatMap(({ id, name, characterIds }) => {
      const members = characterIds.filter((member) => present.has(member));
      // ทีมที่ล้างเองส่งไปล้างด้วย ยกเว้นทีมที่ PS กำลังใช้ ซึ่งห้ามว่าง
      const cleared = !characterIds.length && id !== current.activeTeamId && !!current.teams.find((team) => team.id === id)?.characterIds.length;
      return members.length || cleared ? [{ id, characterIds: members, ...(name.trim() && { name: name.trim() }) }] : [];
    }),
  };
  if (file.teams.some(({ id, characterIds }) => id === workspace.activeTeamId && characterIds.length)) file.activeTeamId = workspace.activeTeamId;
  return { file, skipped };
}

export type SyncChange =
  | { kind: 'character'; id: number; isNew: boolean; from: number | null; to: number }
  | { kind: 'team'; id: number };

type Loose = Record<string, unknown>;
const talentsOf = (character: Loose | undefined) =>
  (Array.isArray(character?.talents) ? (character.talents as { id: number; level: number }[]) : []);

/** สิ่งที่จะเปลี่ยนใน PS จริงๆ ค่าที่ไม่ได้ส่งไปไม่นับเป็นความต่าง */
export function changesOf(current: Profile, file: Profile): SyncChange[] {
  const same = (sent: unknown, now: unknown): boolean => {
    if (Array.isArray(sent)) return Array.isArray(now) && sent.length === now.length && sent.every((entry, index) => same(entry, now[index]));
    if (sent && typeof sent === 'object') {
      return !!now && typeof now === 'object' && Object.entries(sent).every(([key, value]) => same(value, (now as Loose)[key]));
    }
    return sent === now;
  };
  const byId = <T extends { uniqueId: string }>(pieces: T[]) => [...pieces].sort((a, b) => (a.uniqueId < b.uniqueId ? -1 : 1));
  const characters = file.characters.flatMap((character): SyncChange[] => {
    const before = current.characters.find(({ id }) => id === character.id);
    const now = new Map(talentsOf(before).map(({ id, level }) => [id, level]));
    const equal =
      before !== undefined &&
      same({ level: character.level, breakLevel: character.breakLevel, motive: character.motive }, before) &&
      same(byId(character.equipment), byId(before.equipment)) &&
      talentsOf(character).every(({ id, level }) => (now.get(id) ?? 0) === level);
    return equal ? [] : [{ kind: 'character', id: character.id, isNew: !before, from: before?.level ?? null, to: character.level }];
  });
  const teams = file.teams.flatMap((team): SyncChange[] =>
    same(team, current.teams.find(({ id }) => id === team.id)) ? [] : [{ kind: 'team', id: team.id }],
  );
  return [...characters, ...teams];
}

/** ดึงจาก PS มาแทนงานในเว็บ */
export function fromProfile(profile: Profile, characterIds: number[]): Workspace {
  const base = emptyWorkspace(characterIds);
  const teams = new Map(profile.teams.map((team) => [team.id, team]));
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const number = (value: unknown, fallback: number) => (typeof value === 'number' ? value : fallback);
  return {
    ...base,
    activeTeamId: number(profile.activeTeamId, 1),
    teams: base.teams.map(({ id }) => ({ id, name: text(teams.get(id)?.name), characterIds: teams.get(id)?.characterIds ?? [], edited: true })),
    characters: Object.fromEntries(
      profile.characters.map((character): [number, Build] => [
        character.id,
        {
          id: character.id,
          level: character.level,
          breakLevel: character.breakLevel,
          talents: Object.fromEntries(talentsOf(character).map(({ id, level }) => [id, level])),
          motive: character.motive && {
            uniqueId: character.motive.uniqueId,
            id: character.motive.id,
            level: number(character.motive.level, 1),
            breakLevel: number(character.motive.breakLevel, 0),
            refine: number(character.motive.refine, 1),
          },
          equipment: character.equipment.map(({ uniqueId, id, refineLevels, enchants }) => ({
            uniqueId,
            id,
            ...(Array.isArray(refineLevels) && { refineLevels: refineLevels as number[] }),
            ...(Array.isArray(enchants) && { enchants: enchants as { id: number; level: number }[] }),
          })),
        },
      ]),
    ),
  };
}
