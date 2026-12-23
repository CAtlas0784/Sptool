import { z } from 'zod';
import { ApiError, ContractError, NetworkError } from './errors';
import {
  accountSchema,
  catalogPageSchema,
  catalogTypesSchema,
  commandReplySchema,
  commandsSchema,
  failSchema,
  grantResultSchema,
  inventorySchema,
  okSchema,
  pairingSchema,
  pairingStartSchema,
  playerSchema,
  profileSchema,
  rosterSchema,
  savedSchema,
  statusSchema,
  teamsSchema,
  validationSchema,
  type AccountPatch,
  type CharacterPatch,
  type GearPatch,
  type GrantItem,
  type ImportMode,
  type Profile,
  type TeamPatch,
} from './schemas';

/** token เป็น null เมื่อยังไม่ได้ใส่ หรือเมื่อ proxy ในเครื่องแนบให้เอง */
export type Session = { baseUrl: string; token: string | null };

const API_PATH = '/sptool/v1';

/** คืน origin (และ path นำหน้าถ้ามี) หรือ null ถ้า URL ใช้ไม่ได้ */
export function normalizeBaseUrl(input: string): string | null {
  const text = input.trim();
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) return null;
  return (url.origin + url.pathname).replace(/\/+$/, '').replace(/\/sptool\/v1$/, '');
}

async function request<T extends z.ZodType>(
  session: Session,
  path: string,
  data: T,
  init: RequestInit = {},
): Promise<z.infer<T>> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(session.baseUrl + API_PATH + path, {
      ...init,
      headers: { ...init.headers, ...(session.token && { Authorization: `Bearer ${session.token}` }) },
    });
    text = await response.text();
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new NetworkError('No response from server');
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }

  const fail = failSchema.safeParse(body);
  if (fail.success) {
    throw new ApiError({ status: response.status, requestId: fail.data.requestId, ...fail.data.error });
  }
  if (response.status === 401) {
    throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' });
  }
  // proxy ตอบ 5xx ที่ไม่ใช่ JSON เมื่อ PS ปิดอยู่
  if (body === undefined && response.status >= 500) throw new NetworkError('Bad gateway');

  const ok = okSchema.safeParse(body);
  const parsed = data.safeParse(ok.data?.data);
  if (!response.ok || !ok.success || !parsed.success) {
    const requestId = z.object({ requestId: z.string() }).safeParse(body).data?.requestId;
    throw new ContractError(requestId);
  }
  return parsed.data;
}

const send = (method: 'POST' | 'PATCH' | 'PUT', body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});
const player = (uid: string) => `/players/${encodeURIComponent(uid)}`;

export const api = {
  startPairing: (baseUrl: string, signal: AbortSignal) =>
    request({ baseUrl, token: null }, '/pair', pairingStartSchema, { method: 'POST', signal }),

  pairing: (baseUrl: string, id: string, signal: AbortSignal) =>
    request({ baseUrl, token: null }, `/pair/${encodeURIComponent(id)}`, pairingSchema, { signal }),

  status: (session: Session, signal?: AbortSignal) =>
    request(session, '/status', statusSchema, { signal: signal ?? null }),

  players: (session: Session, signal?: AbortSignal) =>
    request(session, '/players', z.array(playerSchema), { signal: signal ?? null }),

  catalogTypes: (session: Session, signal?: AbortSignal) =>
    request(session, '/catalog', catalogTypesSchema, { signal: signal ?? null }),

  catalog: (session: Session, query: { type: string; q: string; page: number }, signal?: AbortSignal) => {
    const params = new URLSearchParams({ q: query.q, page: String(query.page) });
    return request(session, `/catalog/${encodeURIComponent(query.type)}?${params}`, catalogPageSchema, {
      signal: signal ?? null,
    });
  },

  inventory: (session: Session, uid: string, signal?: AbortSignal) =>
    request(session, `${player(uid)}/inventory`, inventorySchema, { signal: signal ?? null }),

  grant: (session: Session, attempt: { uid: string; key: string; items: GrantItem[] }) =>
    request(
      session,
      `${player(attempt.uid)}/grants`,
      grantResultSchema,
      send('POST', { items: attempt.items }, { 'Idempotency-Key': attempt.key }),
    ),

  roster: (session: Session, uid: string, signal?: AbortSignal) =>
    request(session, `${player(uid)}/characters`, rosterSchema, { signal: signal ?? null }),

  addCharacter: (session: Session, uid: string, id: number) =>
    request(
      session,
      `${player(uid)}/characters`,
      savedSchema,
      send('POST', { id }, { 'Idempotency-Key': crypto.randomUUID() }),
    ),

  editCharacter: (session: Session, uid: string, id: number, patch: CharacterPatch) =>
    request(session, `${player(uid)}/characters/${id}`, savedSchema, send('PATCH', patch)),

  maxCharacters: (session: Session, uid: string) =>
    request(session, `${player(uid)}/characters/max`, savedSchema, send('POST', {})),

  /** ตั้งจำนวนเป็นค่าที่กำหนด ต่างจาก grant ที่เพิ่มจากของเดิม */
  setInventory: (session: Session, uid: string, items: GrantItem[]) =>
    request(session, `${player(uid)}/inventory`, savedSchema, send('PATCH', { items })),

  addGear: (session: Session, uid: string, kind: 'motive' | 'equipment', id: number) =>
    request(
      session,
      `${player(uid)}/gear`,
      savedSchema,
      send('POST', { kind, id }, { 'Idempotency-Key': crypto.randomUUID() }),
    ),

  editGear: (session: Session, uid: string, uniqueId: string, patch: GearPatch) =>
    request(session, `${player(uid)}/gear/${encodeURIComponent(uniqueId)}`, savedSchema, send('PATCH', patch)),

  teams: (session: Session, uid: string, signal?: AbortSignal) =>
    request(session, `${player(uid)}/teams`, teamsSchema, { signal: signal ?? null }),

  editTeam: (session: Session, uid: string, id: number, patch: TeamPatch) =>
    request(session, `${player(uid)}/teams/${id}`, savedSchema, send('PATCH', patch)),

  account: (session: Session, uid: string, signal?: AbortSignal) =>
    request(session, `${player(uid)}/account`, accountSchema, { signal: signal ?? null }),

  editAccount: (session: Session, uid: string, patch: AccountPatch) =>
    request(session, `${player(uid)}/account`, savedSchema, send('PATCH', patch)),

  commands: (session: Session, signal?: AbortSignal) =>
    request(session, '/commands', commandsSchema, { signal: signal ?? null }),

  runCommand: (session: Session, uid: string, command: string) =>
    request(
      session,
      `${player(uid)}/commands`,
      commandReplySchema,
      send('POST', { command }, { 'Idempotency-Key': crypto.randomUUID() }),
    ),

  profile: (session: Session, uid: string) => request(session, `${player(uid)}/profile`, profileSchema),

  validateProfile: (session: Session, uid: string, profile: Profile) =>
    request(session, `${player(uid)}/profile/validate`, validationSchema, send('POST', { profile })),

  saveProfile: (session: Session, uid: string, mode: ImportMode, profile: Profile) =>
    request(session, `${player(uid)}/profile`, savedSchema, send('PUT', { mode, profile })),

  unlock: (session: Session, uid: string) => request(session, `${player(uid)}/unlock`, savedSchema, send('POST', {})),
};
