import { z } from 'zod';

const whole = z.number().int().nonnegative();
const pieceSchema = z.object({
  /** ID ชิ้นของ PS ที่โหลดมา ไม่มีคือชิ้นที่เลือกในเว็บ */
  uniqueId: z.string().optional(),
  id: whole,
  refineLevels: z.array(whole).optional(),
  enchants: z.array(z.object({ id: whole, level: whole })).optional(),
});
const buildSchema = z.object({
  id: whole,
  level: whole,
  breakLevel: whole,
  talents: z.record(z.string(), whole),
  motive: z.object({ uniqueId: z.string().optional(), id: whole, level: whole, breakLevel: whole, refine: whole }).nullable(),
  equipment: z.array(pieceSchema),
});
export const workspaceSchema = z.object({
  sptool: z.literal(1),
  /** มีเฉพาะตัวที่เคยแก้ ตัวที่ไม่มีคือค่าเริ่มต้น และ Sync จะไม่ส่งไปทับของใน PS */
  characters: z.record(z.string(), buildSchema),
  /** edited: ทีมที่ยังไม่เคยแก้เป็นแค่ตัวอย่าง ไม่ส่งไปทับทีมใน PS */
  teams: z.array(z.object({ id: whole, name: z.string(), characterIds: z.array(whole), edited: z.boolean() })),
  activeTeamId: whole,
});
export type Piece = z.infer<typeof pieceSchema>;
export type Build = z.infer<typeof buildSchema>;
export type WornMotive = NonNullable<Build['motive']>;
export type Workspace = z.infer<typeof workspaceSchema>;
export type Team = Workspace['teams'][number];

/** เพดานจากตารางเกม 1.0.1.16 ค่าเดียวกับที่ PS ตอบใน limits */
export const LIMITS = { level: 80, breakLevel: 6, motiveLevel: 80, motiveBreakLevel: 7, motiveRefine: 5, equipmentRefine: 5, enchant: 4 };
export const TEAM_COUNT = 15;
export const TEAM_SIZE = 4;

export const emptyWorkspace = (characterIds: number[]): Workspace => ({
  sptool: 1,
  characters: {},
  teams: Array.from({ length: TEAM_COUNT }, (_, index) => ({ id: index + 1, name: '', characterIds: index ? [] : starters(characterIds), edited: false })),
  activeTeamId: 1,
});

// ทีมตัวอย่างให้กระดานไม่ว่าง ใช้สี่ตัวเดียวกับทีมเริ่มต้นใน PS ถ้ามี
const starters = (ids: number[]) => {
  const preferred = [1002, 1001, 1502, 1503].filter((id) => ids.includes(id));
  return preferred.length === TEAM_SIZE ? preferred : ids.slice(0, TEAM_SIZE);
};

export const buildOf = (workspace: Workspace, id: number): Build =>
  workspace.characters[id] ?? { id, level: 1, breakLevel: 0, talents: {}, motive: null, equipment: [] };

export const withBuild = (workspace: Workspace, build: Build): Workspace => ({
  ...workspace,
  characters: { ...workspace.characters, [build.id]: build },
});

export const withTeam = (workspace: Workspace, team: Omit<Team, 'edited'>): Workspace => ({
  ...workspace,
  teams: workspace.teams.map((entry) => (entry.id === team.id ? { ...team, edited: true } : entry)),
});
