import { http, HttpResponse } from 'msw/http';
import type { CharacterPatch, ImportMode, Profile } from '../api/schemas';
import { mockCatalog, type mockPlayers } from './data';
import type { Entry } from './handlers';

const PLAYER = '*/sptool/v1/players/:uid';
const LIMITS = { level: 80, breakLevel: 6 };

type Context = {
  ok: (data: unknown) => object;
  fail: (status: number, code: string, message: string, path?: string) => Response;
  denied: (request: Request) => Response | null;
  findPlayer: (uid: unknown) => (typeof mockPlayers)[number] | undefined;
  inventories: Map<string, Entry[]>;
  revisions: Map<string, number>;
  touch: (uid: string) => void;
};

type Gear = { uniqueId: string; id: number };
type Motive = Gear & { level: number; breakLevel: number; refine: number };
type State = {
  characters: { id: number; level: number; breakLevel: number; motiveId: string | null; equipmentIds: string[] }[];
  motives: Motive[];
  equipment: Gear[];
  teams: { id: number; name: string; characterIds: number[] }[];
};

/** สัญญาเฟส 2 และ 3 ที่ฝั่งเว็บเสนอ ดู docs/API_PROPOSAL.md */
export function createProfileHandlers({ ok, fail, denied, findPlayer, inventories, revisions, touch }: Context) {
  const states = new Map<string, State>();
  const stateOf = (uid: string): State => {
    const state = states.get(uid) ?? {
      characters: [
        { id: 910001, level: 1, breakLevel: 0, motiveId: 'MOCK-M1', equipmentIds: [] },
        { id: 910002, level: 20, breakLevel: 1, motiveId: null, equipmentIds: ['MOCK-E1'] },
      ],
      motives: [
        { uniqueId: 'MOCK-M1', id: 920001, level: 1, breakLevel: 0, refine: 1 },
        { uniqueId: 'MOCK-M2', id: 920002, level: 40, breakLevel: 2, refine: 5 },
      ],
      equipment: [{ uniqueId: 'MOCK-E1', id: 930001 }, { uniqueId: 'MOCK-E2', id: 930002 }],
      teams: [{ id: 1, name: 'MOCK', characterIds: [910001, 910002] }],
    };
    states.set(uid, state);
    return state;
  };
  const nameOf = (id: number) => mockCatalog.find((item) => item.id === id)?.name;
  const mockName = (kind: string, id: number) => ({ th: `MOCK ${kind} ${id}`, en: `MOCK ${kind} ${id}` });

  /** ตรวจ token และผู้เล่นก่อนทุก route */
  type Player = { uid: string; delivery: string; state: State };
  const guard =
    (handle: (player: Player, request: Request, id: number) => Response | Promise<Response>) =>
    ({ request, params }: { request: Request; params: Record<string, unknown> }) => {
      const player = findPlayer(params.uid);
      const uid = String(params.uid);
      return (
        denied(request) ??
        (player
          ? handle({ uid, delivery: player.delivery, state: stateOf(uid) }, request, Number(params.id))
          : fail(404, 'PLAYER_NOT_FOUND', 'MOCK: ไม่พบผู้เล่น'))
      );
    };
  const saved = ({ uid, delivery }: Player) => {
    touch(uid);
    return HttpResponse.json(ok({ saved: true, delivery }));
  };

  const exportProfile = ({ uid, state }: Player): Profile => ({
    schemaVersion: 1,
    gameVersion: 'MOCK',
    revision: revisions.get(uid) ?? 1,
    inventory: structuredClone(inventories.get(uid) ?? []),
    characters: state.characters.map(({ motiveId, equipmentIds, ...character }) => ({
      ...character,
      motive: structuredClone(state.motives.find((motive) => motive.uniqueId === motiveId)) ?? null,
      equipment: structuredClone(state.equipment.filter((item) => equipmentIds.includes(item.uniqueId))),
    })),
    teams: structuredClone(state.teams),
  });

  const problemsOf = (profile: Profile) => [
    ...(profile.gameVersion === 'MOCK' ? [] : [{ path: 'gameVersion', message: 'MOCK: เวอร์ชันไม่ตรง' }]),
    ...profile.inventory.flatMap((item, index) =>
      mockCatalog.some((known) => known.id === item.id) ? [] : [{ path: `inventory[${index}].id`, message: 'MOCK: ไม่พบไอเทม' }],
    ),
    ...profile.characters.flatMap((character, index) =>
      character.level <= LIMITS.level ? [] : [{ path: `characters[${index}].level`, message: 'MOCK: เกินเพดาน' }],
    ),
  ];

  /** ของในไฟล์ทับของเดิมที่ key ตรงกัน ส่วนของเดิมที่ไม่อยู่ในไฟล์เก็บไว้เฉพาะโหมด merge */
  const combine = <T,>(mode: ImportMode, current: T[], incoming: T[], key: (item: T) => unknown): T[] => {
    const keys = new Set(incoming.map(key));
    return [...(mode === 'merge' ? current.filter((item) => !keys.has(key(item))) : []), ...incoming];
  };

  return [
    http.get(`${PLAYER}/characters`, guard(({ state }) =>
      HttpResponse.json(ok({
        characters: state.characters.map((character) => ({ ...character, name: nameOf(character.id) })),
        motives: state.motives.map((motive) => ({ ...motive, name: mockName('Motive', motive.id) })),
        equipment: state.equipment.map((item) => ({ ...item, name: mockName('อุปกรณ์', item.id) })),
        limits: LIMITS,
      })),
    )),

    http.post(`${PLAYER}/characters`, guard(async (player, request) => {
      const { id } = (await request.json()) as { id: number };
      if (!mockCatalog.some((item) => item.id === id && item.type === 'character')) {
        return fail(404, 'ITEM_NOT_FOUND', 'MOCK: ไม่พบตัวละคร', 'id');
      }
      if (player.state.characters.some((character) => character.id === id)) {
        return fail(409, 'CHARACTER_OWNED', 'MOCK: มีตัวละครนี้แล้ว', 'id');
      }
      player.state.characters.push({ id, level: 1, breakLevel: 0, motiveId: null, equipmentIds: [] });
      return saved(player);
    })),

    http.patch(`${PLAYER}/characters/:id`, guard(async (player, request, id) => {
      const { state } = player;
      const patch = (await request.json()) as CharacterPatch;
      const character = state.characters.find((entry) => entry.id === id);
      if (!character) return fail(404, 'ITEM_NOT_FOUND', 'MOCK: ไม่พบตัวละคร', 'id');
      if ((patch.level ?? 0) > LIMITS.level) return fail(422, 'LIMIT_EXCEEDED', 'MOCK: เกินเพดาน', 'level');
      // ของหนึ่งชิ้นใส่ได้ทีละตัว ย้ายออกจากคนเดิมก่อน
      for (const other of state.characters) {
        if (other === character) continue;
        if (patch.motiveId && other.motiveId === patch.motiveId) other.motiveId = null;
        if (patch.equipmentIds) other.equipmentIds = other.equipmentIds.filter((entry) => !patch.equipmentIds?.includes(entry));
      }
      Object.assign(character, patch);
      return saved(player);
    })),

    http.get(`${PLAYER}/profile`, guard((player) => HttpResponse.json(ok(exportProfile(player))))),

    http.post(`${PLAYER}/profile/validate`, guard(async (_, request) => {
      const problems = problemsOf(((await request.json()) as { profile: Profile }).profile);
      return HttpResponse.json(ok({ valid: problems.length === 0, problems }));
    })),

    http.put(`${PLAYER}/profile`, guard(async (player, request) => {
      const { mode, profile } = (await request.json()) as { mode: ImportMode; profile: Profile };
      const { uid, state } = player;
      const [problem] = problemsOf(profile);
      if (problem) return fail(400, 'INVALID_INPUT', problem.message, problem.path);
      if (profile.revision !== (revisions.get(uid) ?? 1)) return fail(409, 'PROFILE_CONFLICT', 'MOCK: ข้อมูลถูกแก้ก่อนแล้ว');
      inventories.set(uid, combine(mode, inventories.get(uid) ?? [], profile.inventory as Entry[], (item) => `${item.type}:${item.id}:${item.uniqueId ?? ''}`));
      state.motives = combine('merge', state.motives, profile.characters.flatMap(({ motive }) => (motive ? [motive as Motive] : [])), (item) => item.uniqueId);
      state.equipment = combine('merge', state.equipment, profile.characters.flatMap(({ equipment }) => equipment), (item) => item.uniqueId);
      state.characters = combine(
        mode,
        state.characters,
        profile.characters.map(({ motive, equipment, ...character }) => ({
          ...character,
          motiveId: motive?.uniqueId ?? null,
          equipmentIds: equipment.map((item) => item.uniqueId),
        })),
        (character) => character.id,
      );
      state.teams = combine(mode, state.teams, profile.teams as State['teams'], (team) => team.id);
      return saved(player);
    })),

    http.post(`${PLAYER}/unlock`, guard(saved)),
  ];
}
