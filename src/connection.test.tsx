// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://sptool.vercel.app/" }
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, test } from 'vitest';
import { http, HttpResponse } from 'msw/http';
import { App } from './App';
import { server } from './test/server';

let asked: string[];
function visit(path: string, state: PermissionState) {
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: { query: () => Promise.resolve(Object.assign(new EventTarget(), { state })) },
  });
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}
beforeEach(() => {
  asked = [];
  server.events.on('request:start', ({ request }) => { if (request.url.includes('/sptool/')) asked.push(request.url); });
  return () => Reflect.deleteProperty(navigator, 'permissions');
});
const connected = () => screen.findByRole('link', { name: '● เชื่อมต่อแล้ว' });

test('เคยอนุญาตแล้ว: เปิดหน้าไหนก็ต่อ PS ในเครื่องให้เอง', async () => {
  visit('/items', 'granted');
  await connected();
  expect(asked[0]).toBe('http://127.0.0.1:31004/sptool/v1/status');
});

test('ยังไม่เคยอนุญาต: หน้าอื่นไม่เรียกหาเครื่องของผู้เข้าชม หน้า Sync จึงจะเรียก', async () => {
  visit('/items', 'prompt');
  await screen.findByText('เปิด PS แล้วต่อ เพื่อโหลดข้อมูลและเสกของ');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(asked).toEqual([]);
  screen.getAllByRole('link', { name: 'เชื่อมต่อ PS' })[0]?.click();
  await connected();
});

test('เบราว์เซอร์บล็อก: บอกวิธีอนุญาต ไม่โทษว่า PS ปิด', async () => {
  visit('/sync', 'denied');
  expect(await screen.findByRole('alert')).toHaveTextContent('เบราว์เซอร์บล็อก');
  expect(asked).toEqual([]);
});

test('PS ปิดอยู่: บอกให้เปิด PS', async () => {
  server.use(http.get('*/sptool/v1/status', () => HttpResponse.error()));
  visit('/sync', 'granted');
  expect(await screen.findByRole('alert')).toHaveTextContent('ไม่เจอ PS');
});
