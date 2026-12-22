import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from './App';
import { MOCK_TOKEN } from './mocks/data';
import { server } from './test/server';

let sent: { method: string; path: string; body: unknown }[];
const confirm = vi.fn<() => boolean>();

beforeEach(() => {
  sent = [];
  vi.stubGlobal('confirm', confirm.mockReset().mockReturnValue(true));
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'GET') return;
    const copy = request.clone();
    sent.push({ method: copy.method, path: new URL(copy.url).pathname.replace('/sptool/v1/players/10001', ''), body: await copy.json() });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function open(path: string) {
  sessionStorage.setItem('sptool.token', MOCK_TOKEN);
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  await screen.findByRole('option', { name: /10001/ });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'ผู้เล่น' }), '10001');
}
async function fill(name: RegExp, value: string) {
  const input = await screen.findByRole('textbox', { name });
  await userEvent.clear(input);
  await userEvent.type(input, value);
}
const click = async (name: RegExp | string) => userEvent.click(await screen.findByRole('button', { name }));
const saved = () => screen.findByText('✓ บันทึกแล้วและส่งเข้าเกมแล้ว');

test('แก้จำนวนของ: แสดงว่ายังไม่บันทึก แล้วส่งเฉพาะรายการที่แก้', async () => {
  await open('/inventory');
  await fill(/^จำนวน/, '42');
  expect(screen.getByText('ยังไม่บันทึก เดิม 500')).toBeInTheDocument();
  expect(sent).toEqual([]);
  await click('บันทึก 1 รายการให้ 10001');
  await saved();
  expect(sent).toEqual([{ method: 'PATCH', path: '/inventory', body: { items: [{ type: 'currency', id: 900001, amount: 42 }] } }]);
  expect(screen.queryByText(/ยังไม่บันทึก/)).not.toBeInTheDocument();
});

test('บันทึกจำนวนไม่ผ่าน: ค่าที่พิมพ์ไว้ยังอยู่', async () => {
  await open('/inventory');
  await fill(/^จำนวน/, '9999999');
  await click(/^บันทึก 1/);
  expect(await screen.findByRole('alert')).toHaveTextContent('เกินจำนวนสูงสุด');
  expect(screen.getByRole('textbox', { name: /^จำนวน/ })).toHaveValue('9999999');
});

test('คลังอุปกรณ์: แก้ Motive ส่งเฉพาะค่าที่เปลี่ยน และเพิ่มชิ้นใหม่ได้', async () => {
  await open('/gear');
  await click(/#MOCK-M1$/);
  await fill(/^ขั้นขัดเกลา/, '6');
  expect(screen.getByRole('button', { name: /^บันทึก/ })).toBeDisabled();
  await fill(/^ขั้นขัดเกลา/, '5');
  await click(/^บันทึก/);
  await saved();
  expect(sent).toEqual([{ method: 'PATCH', path: '/gear/MOCK-M1', body: { refine: 5 } }]);

  await userEvent.type(screen.getByRole('textbox', { name: 'ID ที่จะเพิ่ม' }), '920009');
  await click('เพิ่ม');
  expect(await screen.findByRole('button', { name: /ID 920009 #/ })).toBeInTheDocument();
});

test('คลังอุปกรณ์: ขัดเกลาส่งทั้งชุด ไม่แตะเอนแชนต์', async () => {
  await open('/gear');
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'หมวด' }), 'equipment');
  await click(/#MOCK-E1$/);
  await fill(/^ขัดเกลาช่อง 2/, '4');
  await click(/^บันทึก/);
  await saved();
  expect(sent).toEqual([{ method: 'PATCH', path: '/gear/MOCK-E1', body: { refineLevels: [0, 4, 0] } }]);
});

test('ทีม: เปลี่ยนสมาชิก เลือกซ้ำไม่ได้ และเปลี่ยนทีมที่ใช้', async () => {
  await open('/teams');
  const second = within(await screen.findByRole('form', { name: 'ทีม 2' }));
  const slot = second.getByRole('combobox', { name: 'ช่อง 2' });
  expect(within(slot).getByRole('option', { name: /ตัวละคร 1/ })).toBeDisabled();
  await userEvent.selectOptions(slot, '910002');
  await userEvent.click(second.getByRole('button', { name: 'บันทึก' }));
  await second.findByText(/บันทึกแล้ว/);
  await userEvent.click(second.getByRole('button', { name: 'ใช้ทีมนี้' }));
  await waitFor(() => expect(second.getByRole('heading')).toHaveTextContent('กำลังใช้'));
  expect(sent).toEqual([
    { method: 'PATCH', path: '/teams/2', body: { characterIds: [910001, 910002] } },
    { method: 'PATCH', path: '/teams/2', body: { active: true } },
  ]);
});

test('บัญชี: แก้เลเวลโลกตามเพดานที่ PS บอก', async () => {
  await open('/account');
  await fill(/^เลเวลโลก/, '8');
  expect(screen.getByRole('button', { name: /^บันทึก/ })).toBeDisabled();
  await fill(/^เลเวลโลก/, '7');
  await click(/^บันทึก/);
  await saved();
  expect(sent).toEqual([{ method: 'PATCH', path: '/account', body: { worldLevel: 7 } }]);
});

test('คำสั่ง GM: แสดงผล และคำสั่งที่ลบข้อมูลต้องยืนยัน', async () => {
  await open('/console');
  await userEvent.type(await screen.findByRole('combobox', { name: 'คำสั่ง GM' }), '/status{Enter}');
  expect(await screen.findByText('MOCK: status')).toBeInTheDocument();
  confirm.mockReturnValue(false);
  await userEvent.type(screen.getByRole('combobox', { name: 'คำสั่ง GM' }), 'clearbag{Enter}');
  expect(confirm).toHaveBeenCalledOnce();
  expect(sent).toHaveLength(1);
});

test('คำสั่ง GM ที่ไม่รู้ผล เตือนก่อนส่งซ้ำ', async () => {
  server.use(http.post('*/sptool/v1/players/:uid/commands', () => HttpResponse.error()));
  await open('/console');
  await userEvent.type(await screen.findByRole('combobox', { name: 'คำสั่ง GM' }), 'status{Enter}');
  expect(await screen.findByText(/คำสั่งอาจทำงานไปแล้ว/)).toBeInTheDocument();
});

test('ตัวละคร: ค้นหา ปักหมุดขึ้นบนสุด แก้ทาเลนต์ และอัปทุกตัว', async () => {
  await open('/characters');
  await click('ปักหมุด MOCK ตัวละคร 2');
  const cards = screen.getAllByRole('button', { name: /ID 91000\d$/ });
  expect(cards[0]).toHaveAccessibleName(/910002/);
  await userEvent.type(screen.getByRole('searchbox'), '910001');
  expect(screen.queryByRole('button', { name: /ID 910002$/ })).not.toBeInTheDocument();
  await click(/ID 910001$/);
  await fill(/^ID 940002/, '3');
  await click(/^บันทึก/);
  await saved();
  await click('อัปทุกตัวให้สุด');
  expect(await screen.findByText('เลเวล 80')).toBeInTheDocument();
  // ฟอร์มที่เปิดค้างไว้ต้องตามค่าใหม่ ไม่อย่างนั้นกดบันทึกแล้วเลเวลจะลดกลับ
  expect(screen.getByRole('textbox', { name: /^เลเวล/ })).toHaveValue('80');
  expect(screen.getByRole('button', { name: /^บันทึก/ })).toBeDisabled();
  expect(sent).toEqual([
    { method: 'PATCH', path: '/characters/910001', body: { talents: [{ id: 940002, level: 3 }] } },
    { method: 'POST', path: '/characters/max', body: {} },
  ]);
});

test('แก้โปรไฟล์เป็นข้อความ ต้องผ่านการเทียบก่อนบันทึก', async () => {
  await open('/profile');
  await click('แก้เป็นข้อความ JSON');
  const text = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'ข้อมูลโปรไฟล์' });
  const edited = text.value.replace('"amount": 500', '"amount": 321');
  await userEvent.clear(text);
  await userEvent.click(text);
  await userEvent.paste(edited);
  await click('เทียบก่อนบันทึก');
  expect(await screen.findByText('500 → 321')).toBeInTheDocument();
  expect(sent.some(({ method }) => method === 'PUT')).toBe(false);
  await click('นำเข้าให้ 10001');
  await saved();
});
