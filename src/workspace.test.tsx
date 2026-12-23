import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from './App';
import type { Profile } from './api/schemas';
import { MOCK_TOKEN } from './mocks/data';
import { server } from './test/server';

const show = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
const click = async (name: RegExp | string) => userEvent.click(await screen.findByRole('button', { name }));
const fill = async (name: string, value: string) => {
  const input = await screen.findByRole('textbox', { name });
  await userEvent.clear(input);
  await userEvent.type(input, value);
};
const choosePlayer = async () => {
  await screen.findByRole('option', { name: /10001/ });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'ผู้เล่น' }), '10001');
};
let writes: string[];

beforeEach(() => {
  writes = [];
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  server.events.on('request:start', ({ request }) => {
    if (request.method !== 'GET') writes.push(`${request.method} ${new URL(request.url).pathname}`);
  });
});

const offline = () => server.use(http.all('*/sptool/v1/*', () => HttpResponse.error()));

test('ไม่มี PS ก็เปิดกระดาน ปั้นตัวละคร และเปิดใหม่แล้วงานยังอยู่ ไม่มีข้อความ error', async () => {
  offline();
  const first = show('/');
  const photo = await screen.findByRole('link', { name: 'ID 1001 เลเวล 1' });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await userEvent.click(photo);
  await fill('เลเวล', '45');
  // เลเวล 45 ต้องอยู่ขั้นทะลุ 3 ไม่อย่างนั้น PS ไม่รับ
  expect(screen.getByRole('textbox', { name: /^ขั้นทะลุ/ })).toHaveValue('3');
  first.unmount();
  show('/characters/1001');
  expect(await screen.findByRole('textbox', { name: 'เลเวล' })).toHaveValue('45');
  expect(writes).toEqual([]);
});

test('เลเวลที่ผิดไม่ถูกเก็บ ออกจากช่องแล้วกลับเป็นค่าเดิม', async () => {
  show('/characters/1001');
  await fill('เลเวล', '81');
  const level = screen.getByRole('textbox', { name: 'เลเวล' });
  expect(level).toBeInvalid();
  await userEvent.tab();
  expect(level).toHaveValue('8');
});

test('จัดทีม: เรียกคนเข้าแถว เลือกซ้ำไม่ได้ และเปลี่ยนทีมที่ใช้', async () => {
  show('/teams');
  await click('ทีม 2');
  const team = within(await screen.findByRole('group', { name: 'ทีม 2' }));
  expect(team.getByRole('button', { name: 'ใช้ทีมนี้' })).toBeDisabled();
  await userEvent.click(team.getByRole('button', { name: 'ID 1504' }));
  expect(team.getByRole('combobox', { name: /^ช่อง 1/ })).toHaveValue('1504');
  expect(within(team.getByRole('combobox', { name: /^ช่อง 2/ })).getByRole('option', { name: 'ID 1504' })).toBeDisabled();
  await userEvent.click(team.getByRole('button', { name: 'ใช้ทีมนี้' }));
  expect(await screen.findByRole('button', { name: 'ทีม 2 ● กำลังใช้' })).toBeInTheDocument();
  expect(writes).toEqual([]);
});

test('ตัวละครทั้งหมด: ปักหมุด ค้นหา และอัปทุกตัว', async () => {
  show('/characters/all');
  await click('ปักหมุด ID 1504');
  expect(screen.getAllByRole('button', { name: /^ID \d+ ID \d+$/ })[0]).toHaveAccessibleName(/1504/);
  await click('อัปทุกตัวให้สุด');
  await userEvent.type(screen.getByRole('searchbox'), '1001');
  expect(screen.queryByRole('button', { name: /^ID 1504 ID/ })).not.toBeInTheDocument();
  expect(screen.getByText('เลเวล 80')).toBeInTheDocument();
});

test('Sync: ไม่ต่อ PS บอกทางไปเชื่อมต่อ', async () => {
  offline();
  show('/sync');
  expect(within(await screen.findByRole('main')).getByRole('link', { name: 'เชื่อมต่อ PS' })).toHaveAttribute('href', '/connect');
});

const psProfile = async () =>
  ((await (await fetch('http://localhost/sptool/v1/players/10001/profile', { headers: { Authorization: `Bearer ${MOCK_TOKEN}` } })).json()) as { data: Profile }).data;

test('Sync: โชว์สิ่งที่จะเปลี่ยนก่อนส่ง ส่งแล้วของใน PS ที่ไม่เกี่ยวไม่เปลี่ยน', async () => {
  sessionStorage.setItem('sptool.token', MOCK_TOKEN);
  const before = await psProfile();
  const page = show('/characters/1001');
  await fill('เลเวล', '30');
  page.unmount();
  const sync = show('/sync');
  await choosePlayer();
  // mock ตัวนี้ไม่มีตัวละคร 1001 จึงต้องข้ามและบอกเหตุผล
  expect(await screen.findByText(/ยังไม่รู้จัก จึงไม่ส่ง: ID 1001/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'ส่งไปให้ 10001' })).toBeDisabled();
  await click('ดึงจาก 10001');
  expect(await screen.findByText('ดึงข้อมูลจาก PS มาแล้ว')).toBeInTheDocument();
  expect(writes).toEqual([]);

  const stored = JSON.parse(localStorage.getItem('sptool.workspace') ?? '') as { characters: Record<string, { level: number }> };
  const character = stored.characters['910002'];
  if (!character) throw new Error('910002 was not loaded');
  character.level = 60;
  localStorage.setItem('sptool.workspace', JSON.stringify(stored));
  sync.unmount();
  show('/sync');
  await choosePlayer();
  expect(await screen.findByText('เลเวล 20 → 60')).toBeInTheDocument();
  await click('ส่งไปให้ 10001');
  expect(await screen.findByText(/บันทึกแล้วและส่งเข้าเกมแล้ว/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'ส่งไปให้ 10001' })).toBeDisabled());
  const after = await psProfile();
  expect(after.characters.find(({ id }) => id === 910002)?.level).toBe(60);
  expect(after.characters.find(({ id }) => id === 910001)).toEqual(before.characters.find(({ id }) => id === 910001));
  expect(after.inventory).toEqual(before.inventory);
});

test('สำรองข้อมูล: ข้อความที่ไม่ใช่ของ SPtool ไม่ทับงานเดิม และเปิดของเดิมกลับมาได้', async () => {
  show('/backup');
  await click('แก้เป็นข้อความ JSON');
  const text = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'ข้อมูลโปรไฟล์' });
  const good = text.value;
  await userEvent.clear(text);
  await userEvent.click(text);
  await userEvent.paste('{"hello":1}');
  await click('ใช้ข้อความนี้');
  expect(await screen.findByRole('alert')).toHaveTextContent('ไม่ใช่ข้อมูลของ SPtool');
  expect(localStorage.getItem('sptool.workspace')).toBeNull();
  await userEvent.clear(text);
  await userEvent.click(text);
  await userEvent.paste(good.replace('"activeTeamId": 1', '"activeTeamId": 2'));
  await click('ใช้ข้อความนี้');
  expect(await screen.findByText('ใช้ข้อมูลจากไฟล์แล้ว')).toBeInTheDocument();
  expect(localStorage.getItem('sptool.workspace')).toContain('"activeTeamId":2');
});
