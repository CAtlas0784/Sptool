import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { MemoryRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import { App } from './App';
import { MOCK_TOKEN } from './mocks/data';
import { server } from './test/server';

const GRANTS = '*/sptool/v1/players/:uid/grants';

function open(token: string | null = MOCK_TOKEN, path = '/items') {
  if (token) sessionStorage.setItem('sptool.token', token);
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

/** บันทึกทุก POST ที่เว็บส่งออกไป */
function recordGrants() {
  const sent: { key: string | null; url: string; body: unknown }[] = [];
  server.events.on('request:start', async ({ request }) => {
    if (request.method !== 'POST') return;
    const copy = request.clone();
    sent.push({ key: copy.headers.get('Idempotency-Key'), url: copy.url, body: await copy.json() });
  });
  return sent;
}

const pick = async (uid: string) =>
  userEvent.selectOptions(await screen.findByRole('combobox', { name: 'ผู้เล่น' }), await screen.findByRole('option', { name: new RegExp(uid) }));
const add = async (id: number) => userEvent.click(await screen.findByRole('button', { name: new RegExp(`ใส่ตะกร้า .*ID ${id}$`) }));
const grantButton = () => screen.getByRole('button', { name: /^เสก \d+ รายการ$/ });

test('เปิดเว็บโดยไม่มี token: เข้าหน้าเสกของได้เลย และบอกทางไปเชื่อมต่อ', async () => {
  open(null);
  expect(await screen.findByText('ใส่ token ของ PS เพื่อโหลดข้อมูลและเสกของ')).toBeInTheDocument();
  expect(screen.getByRole('searchbox')).toBeInTheDocument();
  // หน้าที่อ่านจาก PS ไม่อยู่ในเมนูจนกว่าจะต่อได้
  expect(screen.queryByRole('link', { name: 'ของในตัว' })).not.toBeInTheDocument();
});

test('PS ไม่ขอ token จากเว็บ (proxy แนบให้): ใช้ได้โดยไม่ต้องกรอก', async () => {
  server.use(
    http.get('*/sptool/v1/players', ({ request }) => {
      expect(request.headers.has('Authorization')).toBe(false);
      return HttpResponse.json({ ok: true, requestId: 'r', data: [{ uid: 10001, name: null, online: true }] });
    }),
    http.get('*/sptool/v1/status', () =>
      HttpResponse.json({ ok: true, requestId: 'r', data: { apiVersion: '1', gameVersion: 'MOCK', features: ['grants'] } }),
    ),
    http.get('*/sptool/v1/catalog', () => HttpResponse.json({ ok: true, requestId: 'r', data: { gameVersion: 'MOCK', types: [] } })),
    http.get('*/sptool/v1/catalog/:type', () =>
      HttpResponse.json({ ok: true, requestId: 'r', data: { items: [], page: 1, pageSize: 24, total: 0 } }),
    ),
  );
  open(null);
  expect(await screen.findByRole('link', { name: '● เชื่อมต่อแล้ว' })).toBeInTheDocument();
  await pick('10001');
});

test('เชื่อมต่อ: token ผิดแจ้ง error แล้วใส่ใหม่จนสำเร็จ', async () => {
  open(null, '/connect');
  const token = await screen.findByLabelText('Token');
  await userEvent.type(token, 'wrong{Enter}');
  expect(await screen.findByRole('alert')).toHaveTextContent('Token ไม่ถูกต้อง');
  await userEvent.clear(token);
  await userEvent.type(token, `${MOCK_TOKEN}{Enter}`);
  expect(await screen.findByRole('heading', { name: 'Sync' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'เสกของ' }));
  expect(await screen.findByText('37 รายการ')).toBeInTheDocument();
  expect(JSON.stringify(localStorage)).not.toContain(MOCK_TOKEN);
});

test('เชื่อมต่อ: PS ปิดอยู่', async () => {
  server.use(http.get('*/sptool/v1/*', () => HttpResponse.error()));
  open(null, '/connect');
  await userEvent.type(await screen.findByLabelText('Token'), 'x{Enter}');
  expect(await screen.findByRole('alert')).toHaveTextContent('ต่อ PS ไม่ได้');
});

test('token หมดอายุระหว่างใช้งาน แจ้งในหน้าเดิมและล้าง token', async () => {
  open('expired');
  expect(await screen.findByText('Token ไม่ถูกต้องหรือหมดอายุ')).toBeInTheDocument();
  expect(sessionStorage.getItem('sptool.token')).toBeNull();
});

test.each([
  ['900210', '900210'],
  ['วัสดุ 7', '900207'],
  ['Material 8', '900208'],
])('ค้นหา %s', async (text, id) => {
  open();
  await userEvent.type(await screen.findByRole('searchbox'), text);
  await screen.findByText('1 รายการ');
  expect(screen.getByRole('button', { name: new RegExp(`ID ${id}$`) })).toBeInTheDocument();
});

test('ตัวเลือกหมวดมาจาก PS และหมวดที่เว็บไม่รู้จักยังเลือกได้', async () => {
  const asked: string[] = [];
  server.use(
    http.get('*/sptool/v1/catalog', () =>
      HttpResponse.json({
        ok: true,
        requestId: 'r',
        data: { gameVersion: 'MOCK', types: [{ type: 'gem', count: 3 }, { type: 'character', count: 2 }, { type: 'monster', count: 4 }, { type: 'brand-new', count: 1 }] },
      }),
    ),
    http.get('*/sptool/v1/catalog/:type', ({ params }) => {
      asked.push(String(params.type));
      return HttpResponse.json({ ok: true, requestId: 'r', data: { items: [], page: 1, pageSize: 48, total: 0 } });
    }),
  );
  open();
  const select = await screen.findByRole('combobox', { name: 'หมวด' });
  await within(select).findByRole('option', { name: 'มอนสเตอร์ (4)' });
  expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
    'ไอเทมทั้งหมด (4)', 'อัญมณี (3)', 'brand-new (1)', 'มอนสเตอร์ (4)',
  ]);
  await userEvent.selectOptions(select, 'brand-new');
  await waitFor(() => expect(asked).toEqual(['item', 'brand-new']));
});

test('ค้นหาไม่พบ', async () => {
  open();
  await userEvent.type(await screen.findByRole('searchbox'), 'zzz');
  expect(await screen.findByText('ไม่พบไอเทมที่ตรงกับ “zzz”')).toBeInTheDocument();
});

test('ซ่อนเมนูที่ PS ไม่รองรับ', async () => {
  server.use(
    http.get('*/sptool/v1/status', () =>
      HttpResponse.json({ ok: true, requestId: 'r', data: { apiVersion: '1', gameVersion: 'MOCK', features: ['grants'] } }),
    ),
  );
  open();
  expect(await screen.findByRole('link', { name: '● เชื่อมต่อแล้ว' })).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: 'เสกของ' })).not.toHaveLength(0);
  expect(screen.queryByRole('link', { name: 'ของในตัว' })).not.toBeInTheDocument();
});

test.each(['0', '-1', '1.5', '10000', ''])('จำนวน "%s" กดเสกไม่ได้', async (amount) => {
  open();
  await pick('10001');
  await add(900201);
  expect(grantButton()).toBeEnabled();
  const input = screen.getByRole('textbox', { name: /^จำนวน/ });
  await userEvent.clear(input);
  if (amount) await userEvent.type(input, amount);
  expect(grantButton()).toBeDisabled();
  expect(input).toBeInvalid();
});

test('ต้องเลือกผู้เล่นก่อน และเปลี่ยนผู้เล่นแล้วตะกร้ายังอยู่', async () => {
  open();
  await add(900201);
  expect(grantButton()).toBeDisabled();
  await pick('10001');
  await pick('10002');
  const cart = screen.getByRole('complementary');
  expect(within(cart).getByText('10002')).toBeInTheDocument();
  expect(within(cart).getByText('MOCK วัสดุ 1')).toBeInTheDocument();
});

test.each([
  ['10001', 'บันทึกแล้วและส่งเข้าเกมแล้ว'],
  ['10002', 'บันทึกแล้ว ต้องเข้าเกมใหม่จึงจะเห็น'],
  ['10003', 'บันทึกแล้ว ผู้เล่นจะเห็นเมื่อล็อกอิน'],
])('เสกให้ %s แล้วแสดงข้อความ delivery และล้างตะกร้า', async (uid, message) => {
  open();
  await pick(uid);
  await add(900201);
  await userEvent.click(grantButton());
  expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
  expect(screen.getByText('0 → 1')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'ตะกร้า (0)' })).toBeInTheDocument();
});

test('กดเสกรัวๆ ส่งคำขอครั้งเดียว', async () => {
  const sent = recordGrants();
  open();
  await pick('10001');
  await add(900201);
  const button = grantButton();
  button.click();
  button.click();
  button.click();
  await screen.findByText('0 → 1');
  expect(sent).toHaveLength(1);
});

test('เน็ตหลุด: ล็อกตะกร้า แล้วลองใหม่ด้วย key และข้อมูลเดิม ไม่เสกซ้ำ', async () => {
  const sent = recordGrants();
  const view = open();
  await pick('10001');
  await add(900101);
  await userEvent.click(grantButton());
  await screen.findByRole('button', { name: 'ลองใหม่ด้วยคำสั่งเดิม' });
  expect(screen.getByRole('textbox', { name: /^จำนวน/ })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'ผู้เล่น' })).toBeDisabled();

  // รีโหลดหน้าแล้ว key ต้องไม่หาย
  view.unmount();
  open();
  await userEvent.click(await screen.findByRole('button', { name: 'ลองใหม่ด้วยคำสั่งเดิม' }));
  expect(await screen.findByText('0 → 1')).toBeInTheDocument();
  await waitFor(() => expect(sent).toHaveLength(2));
  expect(sent[1]).toEqual(sent[0]);
  expect(sessionStorage.getItem('sptool.pendingGrant')).toBeNull();
});

test('401 ตอนลองใหม่ ยังล็อกคำสั่งเดิมไว้หลังเชื่อมต่อใหม่', async () => {
  open();
  await pick('10001');
  await add(900101);
  await userEvent.click(grantButton());
  const retry = await screen.findByRole('button', { name: 'ลองใหม่ด้วยคำสั่งเดิม' });
  server.use(http.post(GRANTS, () => new HttpResponse(null, { status: 401 }), { once: true }));
  await userEvent.click(retry);
  await userEvent.click((await screen.findAllByRole('link', { name: 'เชื่อมต่อ PS' }))[0] as HTMLElement);
  await userEvent.type(await screen.findByLabelText('Token'), `${MOCK_TOKEN}{Enter}`);
  await screen.findByRole('heading', { name: 'Sync' });
  await userEvent.click(screen.getByRole('link', { name: 'เสกของ' }));
  await userEvent.click(await screen.findByRole('button', { name: 'ลองใหม่ด้วยคำสั่งเดิม' }));
  expect(await screen.findByText('0 → 1')).toBeInTheDocument();
});

test('หนึ่งรายการผิด: ตะกร้ายังอยู่ ชี้รายการถูก และครั้งถัดไปใช้ key ใหม่', async () => {
  const sent = recordGrants();
  open();
  await pick('10001');
  await add(900201);
  await add(900102);
  await userEvent.click(grantButton());
  const wrong = await screen.findByRole('textbox', { name: 'จำนวน MOCK เซิร์ฟเวอร์ไม่รับ' });
  await waitFor(() => expect(wrong).toBeInvalid());
  expect(screen.getByRole('textbox', { name: 'จำนวน MOCK วัสดุ 1' })).toBeValid();

  await userEvent.click(screen.getByRole('button', { name: 'เอา MOCK เซิร์ฟเวอร์ไม่รับ ออก' }));
  await userEvent.click(grantButton());
  // 0 → 1 พิสูจน์ด้วยว่าครั้งที่ถูกปฏิเสธไม่ได้เสกไปบางส่วน
  expect(await screen.findByText('0 → 1')).toBeInTheDocument();
  expect(sent[1]?.key).not.toBe(sent[0]?.key);
});

test('response ผิดรูปแบบ แจ้งพร้อม request ID และไม่บอกว่าสำเร็จ', async () => {
  server.use(http.get('*/sptool/v1/catalog/:type', () => HttpResponse.json({ ok: true, requestId: 'req_bad', data: {} })));
  open();
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('API ไม่ตรงเวอร์ชัน');
  expect(alert).toHaveTextContent('req_bad');
});

test('เสกแล้วเห็นใน inventory และของซ้อนไม่ได้แยกเป็นชิ้น', async () => {
  open();
  await pick('10003');
  await add(900104);
  await add(900104);
  await userEvent.click(grantButton());
  await screen.findByText('0 → 2');
  await userEvent.click(screen.getByRole('link', { name: 'ของในตัว' }));
  expect(await screen.findAllByRole('cell', { name: /MOCK ซ้อนไม่ได้/ })).toHaveLength(2);
});

test('token ไม่ถูกเขียนลง console หรือ URL', async () => {
  const log = vi.spyOn(console, 'log');
  const sent = recordGrants();
  open();
  await pick('10001');
  await add(900201);
  await userEvent.click(grantButton());
  await screen.findByText('0 → 1');
  expect(JSON.stringify(log.mock.calls)).not.toContain(MOCK_TOKEN);
  expect(sent[0]?.url).not.toContain(MOCK_TOKEN);
});
