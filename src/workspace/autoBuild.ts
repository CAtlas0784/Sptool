import { motiveRefineCap, recommended, refineSlots, type CharacterMeta, type Gear } from './game';
import { LIMITS, type Build, type Piece } from './workspace';

/** เปลี่ยนชิ้นที่ใส่ ชิ้นเดิมที่ตรงกันเก็บขั้นขัดเกลาไว้ และไม่ทิ้งชิ้นที่ไฟล์เกมไม่รู้จัก */
export const wear = (gear: Gear, build: Build, ids: number[]): Piece[] => [
  ...build.equipment.filter((piece) => gear.items[piece.id] === undefined),
  ...ids.map((id) => build.equipment.find((piece) => piece.id === id) ?? { id }),
];

/** ใส่บิลด์ที่แนะนำ คืนตัวเดิมถ้าใส่ครบอยู่แล้ว null คือไม่มีคำแนะนำ */
export function autoBuild(gear: Gear, meta: CharacterMeta | undefined, build: Build): Build | null {
  const auto = recommended(gear, meta);
  if (!auto) return null;
  const keepsMotive = auto.motive === null || auto.motive === build.motive?.id;
  if (keepsMotive && auto.pieces.every((id) => build.equipment.some((piece) => piece.id === id))) return build;
  return {
    ...build,
    equipment: wear(gear, build, auto.pieces),
    motive: keepsMotive ? build.motive : { id: auto.motive ?? 0, level: 1, breakLevel: 0, refine: 1 },
  };
}

export const refineLevelsOf = (gear: Gear, piece: Piece) =>
  Array.from({ length: refineSlots(gear, piece.id) }, (_, index) => piece.refineLevels?.[index] ?? 0);

export const maxOut = (gear: Gear, meta: CharacterMeta | undefined, build: Build): Build => ({
  ...build,
  level: LIMITS.level,
  breakLevel: LIMITS.breakLevel,
  talents: { ...build.talents, ...meta?.talents },
  motive: build.motive && { ...build.motive, level: LIMITS.motiveLevel, breakLevel: LIMITS.motiveBreakLevel, refine: motiveRefineCap(gear, build.motive.id) },
  equipment: build.equipment.map((piece) => {
    const levels = refineLevelsOf(gear, piece);
    return levels.length ? { ...piece, refineLevels: levels.map(() => LIMITS.equipmentRefine) } : piece;
  }),
});
