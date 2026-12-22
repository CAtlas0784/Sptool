import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from './App';
import type { Profile } from './api/schemas';
import { diffProfiles } from './features/profile/diff';
import { MOCK_TOKEN } from './mocks/data';
import { server } from './test/server';

type Sent = { method: string; path: string; body: unknown };
let sent: Sent[];

beforeEach(() => {
  sent = [];
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'GET') return;
    const copy = request.clone();
    sent.push({ method: copy.method, path: new URL(copy.url).pathname, body: await copy.json() });
  });
});

async function open(path: string) {
  sessionStorage.setItem('sptool.token', MOCK_TOKEN);
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  await screen.findByRole('option', { name: /10001/ });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'ผู้เล่น' }), '10001');
}

const fetchProfile = async () => {
  const response = await fetch('http://localhost/sptool/v1/players/10001/profile', { headers: { Authorization: `Bearer ${MOCK_TOKEN}` } });
  return ((await response.json()) as { data: Profile }).data;
};
const upload = async (content: unknown) =>
  userEvent.upload(screen.getByLabelText('ไฟล์ JSON'), new File([JSON.stringify(content)], 'p.json', { type: 'application/json' }));

test('PS ไม่มี catalog: ใส่ ID เองแล้วเสกได้', async () => {
  server.use(
    http.get('*/sptool/v1/catalog/:type', () =>
      HttpResponse.json({ ok: false, requestId: 'r', error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 }),
    ),
  );
  await open('/items');
  const id = await screen.findByRole('textbox', { name: 'ID ไอเทม' });
  await userEvent.type(id, 'abc{Enter}');
  expect(id).toBeInvalid();
  await userEvent.clear(id);
  await userEvent.type(id, '900201{Enter}');
  await userEvent.click(screen.getByRole('button', { name: 'เสก 1 รายการ' }));
  expect(await screen.findByText('0 → 1')).toBeInTheDocument();
});

test('แก้ตัวละคร: ส่งเฉพาะค่าที่เปลี่ยน และแสดงค่าที่บันทึก', async () => {
  await open('/characters');
  await userEvent.click(await screen.findByRole('button', { name: /ID 910001$/ }));
  const save = screen.getByRole('button', { name: /^บันทึก/ });
  expect(save).toBeDisabled();
  const level = screen.getByRole('textbox', { name: /^เลเวล/ });
  await userEvent.clear(level);
  await userEvent.type(level, '81');
  expect(save).toBeDisabled();
  await userEvent.clear(level);
  await userEvent.type(level, '60');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Motive' }), 'MOCK-M2');
  await userEvent.click(save);
  expect(await screen.findByText(/บันทึกแล้วและส่งเข้าเกมแล้ว/)).toBeInTheDocument();
  expect(sent).toEqual([
    { method: 'PATCH', path: '/sptool/v1/players/10001/characters/910001', body: { level: 60, motiveId: 'MOCK-M2' } },
  ]);
  expect(await screen.findByText('เลเวล 60')).toBeInTheDocument();
});

test('แก้ตัวละครแล้วเน็ตหลุด: ไม่บอกว่าสำเร็จ', async () => {
  await open('/characters');
  await userEvent.click(await screen.findByRole('button', { name: /ID 910001$/ }));
  server.use(http.patch('*/sptool/v1/players/:uid/characters/:id', () => HttpResponse.error()));
  const level = screen.getByRole('textbox', { name: /^เลเวล/ });
  await userEvent.clear(level);
  await userEvent.type(level, '5');
  await userEvent.click(screen.getByRole('button', { name: /^บันทึก/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('ยังไม่รู้ว่าบันทึกสำเร็จหรือไม่');
  expect(screen.queryByText(/✓ บันทึกแล้ว/)).not.toBeInTheDocument();
});

test('เพิ่มตัวละคร: ตัวที่มีแล้วกดไม่ได้', async () => {
  await open('/characters');
  await userEvent.click(await screen.findByRole('button', { name: '+ เพิ่มตัวละคร' }));
  expect(await screen.findByRole('button', { name: /^เพิ่ม .*ID 910001$/ })).toBeDisabled();
  await userEvent.click(screen.getByRole('button', { name: /^เพิ่ม .*ID 910003$/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: /^เพิ่ม .*ID 910003$/ })).toHaveTextContent('มีแล้ว'));
});

test('diff แยกเพิ่ม เปลี่ยน และไม่มีในไฟล์ โดยไม่สนลำดับ field', () => {
  const base = { schemaVersion: 1 as const, gameVersion: 'MOCK', revision: 1, characters: [], teams: [] };
  const current: Profile = { ...base, inventory: [{ type: 'a', id: 1, amount: 1 }, { type: 'a', id: 2, amount: 2 }, { type: 'a', id: 4, amount: 4 }] };
  const file: Profile = { ...base, inventory: [{ amount: 1, id: 1, type: 'a' }, { type: 'a', id: 2, amount: 9 }, { type: 'a', id: 3, amount: 3 }] };
  const diff = diffProfiles(current, file);
  expect(diff.added.map((entry) => entry.id)).toEqual([3]);
  expect(diff.changed).toMatchObject([{ from: 2, to: 9 }]);
  expect(diff.onlyCurrent.map((entry) => entry.id)).toEqual([4]);
});

test('export: ได้ไฟล์ตรงกับ PS', async () => {
  const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:x');
  Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await open('/profile');
  await userEvent.click(screen.getByRole('button', { name: 'ดาวน์โหลดไฟล์' }));
  await waitFor(() => expect(click).toHaveBeenCalled());
  const text = await createObjectURL.mock.calls[0]?.[0].text();
  expect(JSON.parse(text ?? '')).toEqual(await fetchProfile());
  expect(text).not.toContain(MOCK_TOKEN);
  click.mockRestore();
});

test('import: เทียบก่อน แล้วบันทึกโดยเก็บ field ที่เว็บไม่รู้จัก', async () => {
  await open('/profile');
  const file = await fetchProfile();
  // ไฟล์สำรองเก่ามี revision เก่า แต่ต้องนำเข้าได้
  await upload({ ...file, revision: 0, futureField: 'x', inventory: [{ type: 'currency', id: 900001, amount: 777 }] });
  expect(await screen.findByText('500 → 777')).toBeInTheDocument();
  expect(sent.some(({ method }) => method === 'PUT')).toBe(false);
  await userEvent.click(screen.getByRole('button', { name: 'นำเข้าให้ 10001' }));
  expect(await screen.findByText(/บันทึกแล้วและส่งเข้าเกมแล้ว/)).toBeInTheDocument();
  expect(sent.at(-1)).toMatchObject({ method: 'PUT', body: { mode: 'merge', profile: { futureField: 'x' } } });
  expect((await fetchProfile()).inventory).toEqual([{ type: 'currency', id: 900001, amount: 777 }]);
});

test('import แบบลบทิ้ง ต้องยืนยันก่อน', async () => {
  await open('/profile');
  await upload({ ...(await fetchProfile()), inventory: [] });
  const apply = await screen.findByRole('button', { name: 'นำเข้าให้ 10001' });
  expect(apply).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: 'ลบทิ้ง' }));
  expect(apply).toBeDisabled();
  await userEvent.click(screen.getByRole('checkbox', { name: /ยืนยันว่าจะลบ 1 รายการ/ }));
  await userEvent.click(apply);
  await screen.findByText(/บันทึกแล้วและส่งเข้าเกมแล้ว/);
  expect((await fetchProfile()).inventory).toEqual([]);
});

test('PROFILE_CONFLICT: ไม่เขียนทับ แล้วเทียบกับข้อมูลล่าสุดให้ใหม่', async () => {
  await open('/profile');
  await upload({ ...(await fetchProfile()), inventory: [{ type: 'currency', id: 900001, amount: 777 }] });
  await screen.findByText('500 → 777');
  // มีคนเสกเข้ามาระหว่างที่ดูผลเทียบ
  await fetch('http://localhost/sptool/v1/players/10001/grants', {
    method: 'POST',
    headers: { Authorization: `Bearer ${MOCK_TOKEN}`, 'Idempotency-Key': 'other' },
    body: JSON.stringify({ items: [{ type: 'currency', id: 900001, amount: 5 }] }),
  });
  await userEvent.click(screen.getByRole('button', { name: 'นำเข้าให้ 10001' }));
  expect(await screen.findByText('505 → 777')).toBeInTheDocument();
  expect(screen.getByText(/ข้อมูลใน PS ถูกแก้ก่อนแล้ว จึงยังไม่ได้บันทึก/)).toBeInTheDocument();
  expect((await fetchProfile()).inventory).toMatchObject([{ amount: 505 }]);
});

test('ไฟล์ที่ไม่ใช่โปรไฟล์ และไฟล์ที่ PS ไม่รับ นำเข้าไม่ได้', async () => {
  await open('/profile');
  await upload({ hello: 1 });
  expect(await screen.findByRole('alert')).toHaveTextContent('ผิดที่: schemaVersion');
  await upload({ ...(await fetchProfile()), inventory: [{ type: 'material', id: 1, amount: 1 }] });
  expect(within(await screen.findByRole('alert')).getByText(/inventory\[0\]\.id/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'นำเข้าให้ 10001' })).toBeDisabled();
});
