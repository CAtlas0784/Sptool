import { z } from 'zod';

/** สัญญาจาก SPTOOL_WEB.md หัวข้อ 5 ส่วนที่เป็นข้อเสนอของฝั่งเว็บจดไว้ใน docs/PROGRESS.md */

const id = z.number().int();

// รับได้ทั้ง number และ string แต่ในเว็บใช้ string ที่เดียว กัน UID ยาวเกิน MAX_SAFE_INTEGER
const uid = z.union([z.number().int(), z.string().regex(/^\d+$/)]).transform(String);

export const failSchema = z.object({
  ok: z.literal(false),
  requestId: z.string(),
  error: z.object({ code: z.string(), message: z.string(), path: z.string().optional() }),
});

export const okSchema = z.object({ ok: z.literal(true), requestId: z.string(), data: z.unknown() });

const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  });

export const statusSchema = z.object({
  apiVersion: z.string(),
  gameVersion: z.string(),
  features: z.array(z.string()),
});

export const playerSchema = z.object({ uid, name: z.string().nullable(), online: z.boolean() });

export const catalogItemSchema = z.object({
  id,
  type: z.string(),
  name: z.object({ th: z.string().nullish(), en: z.string().nullish() }).nullish(),
  stackable: z.boolean(),
  maxStack: z.number().int().positive().nullable(),
  enabled: z.boolean(),
});
export const catalogPageSchema = pageSchema(catalogItemSchema);

export const inventorySchema = z.object({
  items: z.array(
    z.object({
      type: z.string(),
      id,
      amount: z.number().int().nonnegative(),
      uniqueId: z.string().optional(),
      name: catalogItemSchema.shape.name,
    }),
  ),
});

export const deliverySchema = z.enum(['notified', 'relog_required', 'offline']);

export const grantResultSchema = z.object({
  granted: z.array(z.object({ type: z.string(), id, before: z.number(), after: z.number() })),
  // saved ต้องเป็น true เท่านั้น ถ้า API บอกว่าสำเร็จแต่ไม่บันทึก ถือว่าผิดสัญญา
  saved: z.literal(true),
  delivery: deliverySchema,
});

/** ผลของคำสั่งที่แก้ข้อมูลผู้เล่น นอกจากการเสก */
export const savedSchema = z.object({ saved: z.literal(true), delivery: deliverySchema });

const level = z.number().int().nonnegative();
const motiveSchema = z.object({
  uniqueId: z.string(),
  id,
  name: catalogItemSchema.shape.name,
  level,
  breakLevel: level,
  refine: level,
});
const equipmentSchema = z.object({ uniqueId: z.string(), id, name: catalogItemSchema.shape.name });

export const rosterSchema = z.object({
  characters: z.array(
    z.object({
      id,
      name: catalogItemSchema.shape.name,
      level,
      breakLevel: level,
      motiveId: z.string().nullable(),
      equipmentIds: z.array(z.string()),
    }),
  ),
  motives: z.array(motiveSchema),
  equipment: z.array(equipmentSchema),
  /** null คือ PS ไม่ได้บอกเพดาน เว็บจะไม่เดา */
  limits: z.object({ level: level.nullable(), breakLevel: level.nullable() }),
});

// ใช้ looseObject ทั้งไฟล์ field ที่เว็บไม่รู้จักต้องไม่หายระหว่าง export แล้ว import
export const profileSchema = z.looseObject({
  schemaVersion: z.literal(1),
  gameVersion: z.string(),
  revision: z.number().int(),
  inventory: z.array(z.looseObject({ type: z.string(), id, amount: z.number().int().nonnegative(), uniqueId: z.string().optional() })),
  characters: z.array(
    z.looseObject({
      id,
      level,
      breakLevel: level,
      motive: z.looseObject({ uniqueId: z.string(), id }).nullable(),
      equipment: z.array(z.looseObject({ uniqueId: z.string(), id })),
    }),
  ),
  teams: z.array(z.looseObject({ id, characterIds: z.array(id) })),
});

export const validationSchema = z.object({
  valid: z.boolean(),
  problems: z.array(z.object({ path: z.string(), message: z.string() })),
});

export type Delivery = z.infer<typeof deliverySchema>;
export type Roster = z.infer<typeof rosterSchema>;
export type Character = Roster['characters'][number];
export type CharacterPatch = Partial<Pick<Character, 'level' | 'breakLevel' | 'motiveId' | 'equipmentIds'>>;
export type Profile = z.infer<typeof profileSchema>;
export type ImportMode = 'merge' | 'replace';
export type Status = z.infer<typeof statusSchema>;
export type Player = z.infer<typeof playerSchema>;
export type CatalogItem = z.infer<typeof catalogItemSchema>;
export type GrantResult = z.infer<typeof grantResultSchema>;
export type GrantItem = { type: string; id: number; amount: number };
