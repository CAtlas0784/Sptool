import { z } from 'zod';
import { ApiError, ContractError, NetworkError } from './errors';
import {
  catalogPageSchema,
  failSchema,
  grantResultSchema,
  inventorySchema,
  okSchema,
  playerSchema,
  statusSchema,
  type GrantItem,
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

export const api = {
  status: (session: Session, signal?: AbortSignal) =>
    request(session, '/status', statusSchema, { signal: signal ?? null }),

  players: (session: Session, signal?: AbortSignal) =>
    request(session, '/players', z.array(playerSchema), { signal: signal ?? null }),

  catalog: (session: Session, query: { type: string; q: string; page: number }, signal?: AbortSignal) => {
    const params = new URLSearchParams({ q: query.q, page: String(query.page) });
    return request(session, `/catalog/${encodeURIComponent(query.type)}?${params}`, catalogPageSchema, {
      signal: signal ?? null,
    });
  },

  inventory: (session: Session, uid: string, signal?: AbortSignal) =>
    request(session, `/players/${encodeURIComponent(uid)}/inventory`, inventorySchema, { signal: signal ?? null }),

  grant: (session: Session, attempt: { uid: string; key: string; items: GrantItem[] }) =>
    request(session, `/players/${encodeURIComponent(attempt.uid)}/grants`, grantResultSchema, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key },
      body: JSON.stringify({ items: attempt.items }),
    }),
};
