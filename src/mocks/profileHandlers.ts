import { http, HttpResponse } from 'msw/http';
import type { AccountPatch, CharacterPatch, GearPatch, GrantItem, ImportMode, Profile, TeamPatch } from '../api/schemas';
import type { LocalGear } from '../features/characters/loadout';
import { mockCatalog, type mockPlayers } from './data';
import type { Entry } from './handlers';

const PLAYER = '*/sptool/v1/players/:uid';
const LIMITS = {
  level: 80, breakLevel: 6, talent: 10, motiveLevel: 80, motiveBreakLevel: 6, motiveRefine: 5, equipmentRefine: 15, enchant: null,
};
const COMMANDS = [
  { name: 'status', usage: 'status' },
  { name: 'worldlevel', usage: 'worldlevel <1..7>' },
  { name: 'clearbag', usage: 'clearbag', destructive: true },
];

type Context = {
  ok: (data: unknown) => object;
  fail: (status: number, code: string, message: string, path?: string) => Response;
  denied: (request: Request) => Response | null;
  findPlayer: (uid: unknown) => (typeof mockPlayers)[number] | undefined;
  inventories: Map<string, Entry[]>;
  revisions: Map<string, number>;
  touch: (uid: string) => void;
  /** มีเฉพาะตอนใช้ไฟล์เกมในเครื่อง */
  gear: LocalGear | undefined;
};

type Gear = { uniqueId: string; id: number };
type Equipment = Gear & { slot?: number; refineLevels: number[]; enchants: { id: number; level: number }[] };
type Motive = Gear & { level: number; breakLevel: number; refine: number };
type State = {
  characters: {
    id: number; level: number; breakLevel: number; motiveId: string | null; equipmentIds: string[]; talents: { id: number; level: number }[];
  }[];
  motives: Motive[];
  equipment: Equipment[];
  teams: { id: number; name: string; characterIds: number[] }[];
  activeTeamId: number;
  account: { name: string; gender: 'male' | 'female'; teamLevel: number; worldLevel: number };
};

/** สัญญาเฟส 2 และ 3 ที่ฝั่งเว็บเสนอ ดู docs/API_PROPOSAL.md */
export function createProfileHandlers({ ok, fail, denied, findPlayer, inventories, revisions, touch, gear }: Context) {
  const states = new Map<string, State>();
  // ใช้ตัวละครจากไฟล์เกมถ้ามี รูปจะได้ขึ้นในโหมดจำลองด้วย
  const real = mockCatalog.filter((item) => item.type === 'character' && item.id > 1000 && item.id < 900000);
  const [one, two] = [real[0]?.id ?? 910001, real[1]?.id ?? 910002];
  /** ผู้เล่นตัวอย่างที่ใช้ตัวละครและของจริง ไว้ดูหน้าตาเว็บ ค่าเลเวลและค่าสถานะเป็นค่าสมมติ */
  const showcase = (): Pick<State, 'characters' | 'motives' | 'equipment' | 'teams'> | null => {
    if (!gear || real.length < 5) return null;
    const team = [1002, 1001, 1502, 1503].filter((id) => real.some((item) => item.id === id));
    const levels = [60, 80, 60, 20];
    const equipment: Equipment[] = [];
    const wear = (ids: number[]) =>
      ids.map((id) => {
        const uniqueId = `MOCK-E${equipment.length + 1}`;
        equipment.push({ uniqueId, id, refineLevels: gear.items[id]?.slot === 5 ? [3, 0, 0] : [], enchants: [] });
        return uniqueId;
      });
    const worn = [
      wear([71705081, 71705072, 71705023, 72605095]),
      wear([71705021, 71705022, 71705023, 71705024, 72805235]),
      wear([71705061, 71705042]),
      [],
    ];
    wear([71705011, 71705012, 71705013, 71705014, 72805195, 71705141, 72205015]);
    return {
      characters: [...team, ...real.map(({ id }) => id).filter((id) => !team.includes(id))].map((id, index) => ({
        id,
        level: levels[index] ?? 1,
        breakLevel: 0,
        motiveId: ['MOCK-M1', 'MOCK-M2', 'MOCK-M3'][index] ?? null,
        equipmentIds: worn[index] ?? [],
        talents: [{ id: 940001, level: 1 }, { id: 940002, level: 0 }],
      })),
      motives: [12051002, 12051001, 12052001, 12053001, 12041001].map((id, index) => ({
        uniqueId: `MOCK-M${index + 1}`, id, level: index === 1 ? 80 : 20, breakLevel: 0, refine: index === 1 ? 5 : 1,
      })),
      equipment,
      teams: [{ id: 1, name: 'MOCK', characterIds: team }, { id: 2, name: 'MOCK 2', characterIds: [1504, 1003, 1505] }, { id: 3, name: '', characterIds: [] }],
    };
  };
  const stateOf = (uid: string): State => {
    const state = states.get(uid) ?? {
      characters: [
        { id: one, level: 1, breakLevel: 0, motiveId: 'MOCK-M1', equipmentIds: [], talents: [{ id: 940001, level: 1 }, { id: 940002, level: 0 }] },
        { id: two, level: 20, breakLevel: 1, motiveId: null, equipmentIds: ['MOCK-E1'], talents: [] },
      ],
      motives: [
        { uniqueId: 'MOCK-M1', id: 920001, level: 1, breakLevel: 0, refine: 1 },
        { uniqueId: 'MOCK-M2', id: 920002, level: 40, breakLevel: 2, refine: 5 },
      ],
      equipment: [
        { uniqueId: 'MOCK-E1', id: 930001, slot: 1, refineLevels: [0, 0, 0], enchants: [{ id: 950001, level: 1 }] },
        { uniqueId: 'MOCK-E2', id: 930002, slot: 2, refineLevels: [3, 0, 0], enchants: [] },
      ],
      teams: [{ id: 1, name: 'MOCK', characterIds: [one, two] }, { id: 2, name: 'MOCK 2', characterIds: [one] }],
      activeTeamId: 1,
      account: { name: findPlayer(uid)?.name ?? 'MOCK', gender: 'male', teamLevel: 1, worldLevel: 1 },
      ...showcase(),
    };
    states.set(uid, state);
    return state;
  };
  const nameOf = (id: number) => mockCatalog.find((item) => item.id === id && item.type === 'character')?.name;
  const mockName = (kind: string, id: number) =>
    mockCatalog.find((item) => item.id === id)?.name ?? { th: `MOCK ${kind} ${id}`, en: `MOCK ${kind} ${id}` };
  const stat = (id: string, th: string, en: string, value: number, percent = true) => ({ id, name: { th, en }, value, percent });
  const MAIN = [
    stat('hp', 'พลังชีวิต', 'HP', 2280, false), stat('atk', 'พลังโจมตี', 'ATK', 441, false), stat('crit', 'อัตราคริติคอล', 'CRIT rate', 22),
    stat('atk%', 'พลังโจมตี', 'ATK', 16), stat('dmg', 'ดาเมจ', 'Damage', 15),
  ];
  const describe = (id: number) => {
    const known = gear?.items[id];
    return known && {
      slot: known.slot,
      level: known.level,
      set: { id: known.setId, name: known.slot === 5 ? null : gear.sets[known.setId] ?? null },
      mainStats: MAIN.slice(known.slot - 1, known.slot),
      subStats: [MAIN[3], stat('ATK_CriticalDamage', 'ดาเมจคริติคอล', 'CRIT DMG', 25)],
    };
  };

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
        equipment: state.equipment.map((item) => ({ ...item, ...describe(item.id), name: mockName('อุปกรณ์', item.id) })),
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
      player.state.characters.push({ id, level: 1, breakLevel: 0, motiveId: null, equipmentIds: [], talents: [] });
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
      const { talents = [], ...rest } = patch;
      Object.assign(character, rest);
      for (const talent of character.talents) talent.level = talents.find((entry) => entry.id === talent.id)?.level ?? talent.level;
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
      state.equipment = combine('merge', state.equipment, profile.characters.flatMap(({ equipment }) => equipment as Equipment[]), (item) => item.uniqueId);
      state.characters = combine(
        mode,
        state.characters,
        profile.characters.map(({ motive, equipment, ...character }) => ({
          talents: [],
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

    http.post(`${PLAYER}/characters/max`, guard((player) => {
      for (const character of player.state.characters) {
        Object.assign(character, { level: LIMITS.level, breakLevel: LIMITS.breakLevel });
        for (const talent of character.talents) talent.level = LIMITS.talent;
      }
      return saved(player);
    })),

    http.patch(`${PLAYER}/inventory`, guard(async (player, request) => {
      const { items } = (await request.json()) as { items: GrantItem[] };
      const bag = inventories.get(player.uid) ?? [];
      for (const [index, item] of items.entries()) {
        const max = mockCatalog.find((known) => known.id === item.id)?.maxStack;
        if (!bag.some((entry) => entry.id === item.id)) return fail(404, 'ITEM_NOT_FOUND', 'MOCK: ไม่มีของชิ้นนี้', `items[${index}].id`);
        if (max && item.amount > max) return fail(422, 'LIMIT_EXCEEDED', 'MOCK: เกินเพดาน', `items[${index}].amount`);
      }
      const amounts = new Map(items.map((item) => [item.id, item.amount]));
      inventories.set(player.uid, bag.map((entry) => ({ ...entry, amount: amounts.get(entry.id) ?? entry.amount })).filter((entry) => entry.amount > 0));
      return saved(player);
    })),

    http.post(`${PLAYER}/gear`, guard(async (player, request) => {
      const { kind, id } = (await request.json()) as { kind: 'motive' | 'equipment'; id: number };
      const range = kind === 'motive' ? 920000 : 930000;
      if (id <= range || id > range + 99) return fail(404, 'ITEM_NOT_FOUND', 'MOCK: ไม่พบ ID นี้', 'id');
      const uniqueId = `MOCK-G${player.state.motives.length + player.state.equipment.length + 1}`;
      if (kind === 'motive') player.state.motives.push({ uniqueId, id, level: 1, breakLevel: 0, refine: 1 });
      else player.state.equipment.push({ uniqueId, id, refineLevels: [0, 0, 0], enchants: [] });
      return saved(player);
    })),

    http.patch(`${PLAYER}/gear/:id`, async ({ request, params }) =>
      guard(async (player, req) => {
        const gear = [...player.state.motives, ...player.state.equipment].find((entry) => entry.uniqueId === params.id);
        if (!gear) return fail(404, 'ITEM_NOT_FOUND', 'MOCK: ไม่พบชิ้นนี้', 'uniqueId');
        Object.assign(gear, (await req.json()) as GearPatch);
        return saved(player);
      })({ request, params }),
    ),

    http.get(`${PLAYER}/teams`, guard(({ state }) =>
      HttpResponse.json(ok({ teams: state.teams, activeTeamId: state.activeTeamId, maxMembers: 4 })),
    )),

    http.patch(`${PLAYER}/teams/:id`, guard(async (player, request, id) => {
      const { active, ...patch } = (await request.json()) as TeamPatch;
      const team = player.state.teams.find((entry) => entry.id === id);
      if (!team) return fail(404, 'TEAM_NOT_FOUND', 'MOCK: ไม่พบทีม', 'id');
      Object.assign(team, patch);
      if (active) player.state.activeTeamId = id;
      return saved(player);
    })),

    http.get(`${PLAYER}/account`, guard(({ state }) =>
      HttpResponse.json(ok({ ...state.account, limits: { teamLevel: null, worldLevel: 7 } })),
    )),

    http.patch(`${PLAYER}/account`, guard(async (player, request) => {
      Object.assign(player.state.account, (await request.json()) as AccountPatch);
      return saved(player);
    })),

    http.get('*/sptool/v1/commands', ({ request }) => denied(request) ?? HttpResponse.json(ok(COMMANDS))),

    http.post(`${PLAYER}/commands`, guard(async (player, request) => {
      const { command } = (await request.json()) as { command: string };
      const [name, value] = command.split(' ');
      if (!COMMANDS.some((known) => known.name === name)) return fail(400, 'INVALID_INPUT', 'MOCK: ไม่รู้จักคำสั่ง', 'command');
      if (name === 'worldlevel') player.state.account.worldLevel = Number(value);
      if (name === 'clearbag') inventories.set(player.uid, []);
      touch(player.uid);
      return HttpResponse.json(ok({ reply: `MOCK: ${command}` }));
    })),
  ];
}
