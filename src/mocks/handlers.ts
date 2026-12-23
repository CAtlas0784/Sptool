import { http, HttpResponse } from 'msw/http';
import type { GrantItem } from '../api/schemas';
import type { Gear } from '../workspace/game';
import { createProfileHandlers } from './profileHandlers';
import { DROP_ONCE_ID, MOCK_TOKEN, mockCatalog, mockPlayers, REJECTED_ID } from './data';

const BASE = '*/sptool/v1';
const PAGE_SIZE = 24;

export type Entry = { type: string; id: number; amount: number; uniqueId?: string };

/** สร้าง state ใหม่ทุกครั้งที่เรียก test แต่ละข้อจึงไม่ปนกัน */
export function createHandlers({ hasCatalog = true, gear }: { hasCatalog?: boolean; gear?: Gear | undefined } = {}) {
  const inventories = new Map<string, Entry[]>([['10001', [{ type: 'currency', id: 900001, amount: 500 }]]]);
  const answered = new Map<string, object>();
  // ไอเทมจริงมีเฉพาะตอนโหลด catalog ในเครื่องแล้ว
  if (!hasCatalog) inventories.get('10001')?.push({ type: 'material', id: 11201002, amount: 12 });
  const revisions = new Map<string, number>();
  const touch = (uid: string) => revisions.set(uid, (revisions.get(uid) ?? 1) + 1);
  let requests = 0;
  let uniqueIds = 0;

  const nextId = () => `mock_req_${++requests}`;
  const ok = (data: unknown) => ({ ok: true, requestId: nextId(), data });
  const fail = (status: number, code: string, message: string, path?: string) =>
    HttpResponse.json({ ok: false, requestId: nextId(), error: { code, message, path } }, { status });
  const denied = (request: Request) =>
    request.headers.get('Authorization') === `Bearer ${MOCK_TOKEN}`
      ? null
      : fail(401, 'UNAUTHORIZED', 'MOCK: token ไม่ถูกต้อง');
  const findPlayer = (uid: unknown) => mockPlayers.find((player) => String(player.uid) === uid);

  return [
    ...createProfileHandlers({ ok, fail, denied, findPlayer, inventories, revisions, touch, gear }),

    http.get(`${BASE}/status`, ({ request }) =>
      denied(request) ??
      HttpResponse.json(ok({ apiVersion: 'MOCK-1', gameVersion: 'MOCK', features: [...(hasCatalog ? ['catalog'] : []), 'players', 'inventory', 'grants', 'characters', 'profile', 'unlock', 'inventory-edit', 'characters-max', 'gear', 'teams', 'account', 'commands'] })),
    ),

    http.get(`${BASE}/players`, ({ request }) =>
      denied(request) ??
      HttpResponse.json(ok(mockPlayers.map(({ uid, name, online }) => ({ uid, name, online })))),
    ),

    http.get(`${BASE}/catalog`, ({ request }) => {
      const error = denied(request);
      if (error) return error;
      if (!hasCatalog) return fail(404, 'NOT_FOUND', 'MOCK: ไม่มี route นี้');
      const counts = new Map<string, number>();
      for (const { type } of mockCatalog) counts.set(type, (counts.get(type) ?? 0) + 1);
      return HttpResponse.json(ok({ gameVersion: 'MOCK', types: [...counts].map(([type, count]) => ({ type, count })) }));
    }),

    http.get(`${BASE}/catalog/:type`, ({ request, params }) => {
      const error = denied(request);
      if (error) return error;
      if (!hasCatalog) return fail(404, 'NOT_FOUND', 'MOCK: ไม่มี route นี้');
      const search = new URL(request.url).searchParams;
      const q = (search.get('q') ?? '').trim().toLowerCase();
      const page = Number(search.get('page') ?? 1);
      const found = mockCatalog.filter(
        (item) =>
          (params.type === 'item' ? item.type !== 'character' : item.type === params.type) &&
          [String(item.id), item.name?.th, item.name?.en].some((text) => text?.toLowerCase().includes(q)),
      );
      return HttpResponse.json(
        ok({ items: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), page, pageSize: PAGE_SIZE, total: found.length }),
      );
    }),

    http.get(`${BASE}/players/:uid/inventory`, ({ request, params }) => {
      const error = denied(request);
      if (error) return error;
      if (!findPlayer(params.uid)) return fail(404, 'PLAYER_NOT_FOUND', 'MOCK: ไม่พบผู้เล่น');
      const items = (inventories.get(String(params.uid)) ?? []).map((entry) => ({
        ...entry,
        name: mockCatalog.find((item) => item.id === entry.id)?.name,
      }));
      return HttpResponse.json(ok({ items }));
    }),

    http.post(`${BASE}/players/:uid/grants`, async ({ request, params }) => {
      const error = denied(request);
      if (error) return error;
      const player = findPlayer(params.uid);
      if (!player) return fail(404, 'PLAYER_NOT_FOUND', 'MOCK: ไม่พบผู้เล่น');
      const key = request.headers.get('Idempotency-Key');
      if (!key) return fail(400, 'INVALID_INPUT', 'MOCK: ไม่มี Idempotency-Key');
      const previous = answered.get(key);
      if (previous) return HttpResponse.json(previous);

      const { items } = (await request.json()) as { items: GrantItem[] };
      // ตรวจครบทุกรายการก่อนแก้ข้อมูล: สำเร็จทั้งหมดหรือไม่ทำเลย
      for (const [index, item] of items.entries()) {
        const known = mockCatalog.find((entry) => entry.id === item.id && entry.type === item.type);
        if (!known?.enabled || item.id === REJECTED_ID) {
          return fail(404, 'ITEM_NOT_FOUND', 'MOCK: ไม่พบไอเทม', `items[${index}].id`);
        }
        if (!Number.isSafeInteger(item.amount) || item.amount < 1) {
          return fail(400, 'INVALID_INPUT', 'MOCK: จำนวนผิด', `items[${index}].amount`);
        }
        if (known.maxStack !== null && item.amount > known.maxStack) {
          return fail(422, 'LIMIT_EXCEEDED', 'MOCK: เกินเพดาน', `items[${index}].amount`);
        }
      }

      const bag = inventories.get(String(params.uid)) ?? [];
      inventories.set(String(params.uid), bag);
      const granted = items.map((item) => {
        const owned = bag.filter((entry) => entry.id === item.id);
        const before = owned.reduce((sum, entry) => sum + entry.amount, 0);
        const stackable = mockCatalog.find((entry) => entry.id === item.id)?.stackable;
        if (!stackable) {
          for (let i = 0; i < item.amount; i++) {
            bag.push({ type: item.type, id: item.id, amount: 1, uniqueId: `MOCK-${++uniqueIds}` });
          }
        } else if (owned[0]) {
          owned[0].amount += item.amount;
        } else {
          bag.push({ ...item });
        }
        return { type: item.type, id: item.id, before, after: before + item.amount };
      });

      touch(String(params.uid));
      const answer = ok({ granted, saved: true, delivery: player.delivery });
      answered.set(key, answer);
      // บันทึกแล้วแต่คำตอบหายกลางทาง: กรณีที่ทำให้เสกซ้ำได้ถ้าเว็บสร้าง key ใหม่
      if (items.some((item) => item.id === DROP_ONCE_ID)) return HttpResponse.error();
      return HttpResponse.json(answer);
    }),
  ];
}
