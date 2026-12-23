import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { MemoryRouter } from 'react-router-dom';
import { expect, test } from 'vitest';
import { App } from './App';
import { MOCK_TOKEN } from './mocks/data';
import { server } from './test/server';

const ID = 'secret-request-id';
const SLOW = { timeout: 4000 };
const ok = (data: unknown) => HttpResponse.json({ ok: true, data, requestId: 'req_test' });

function answer(...answers: { status: string; token: string | null }[]) {
  let asked = 0;
  server.use(
    http.post('*/sptool/v1/pair', () => ok({ id: ID, code: '123456', expiresInSeconds: 120 })),
    http.get('*/sptool/v1/pair/:id', ({ params }) => {
      expect(params.id).toBe(ID);
      return ok(answers[Math.min(asked++, answers.length - 1)]);
    }),
  );
}
async function ask() {
  sessionStorage.clear();
  render(<MemoryRouter initialEntries={['/connect']}><App /></MemoryRouter>);
  await userEvent.click(await screen.findByRole('button', { name: 'ขอเชื่อมต่อ' }));
}

test('จับคู่: แสดงรหัสให้เทียบ ไม่แสดง id แล้วเชื่อมต่อเมื่ออนุญาต', async () => {
  answer({ status: 'pending', token: null }, { status: 'approved', token: MOCK_TOKEN });
  await ask();
  expect(await screen.findByText('123 456')).toBeInTheDocument();
  expect(document.body.innerHTML).not.toContain(ID);
  expect(await screen.findByRole('heading', { level: 1, name: 'Sync' }, SLOW)).toBeInTheDocument();
  expect(sessionStorage.getItem('sptool.token')).toBe(MOCK_TOKEN);
  expect(JSON.stringify({ ...localStorage })).not.toContain(MOCK_TOKEN);
});

test('จับคู่: ถูกปฏิเสธแล้วบอกตรงๆ และขอใหม่ได้', async () => {
  answer({ status: 'denied', token: null });
  await ask();
  expect(await screen.findByText('คำขอถูกปฏิเสธใน Argent Relay', undefined, SLOW)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'ขอเชื่อมต่อ' })).toBeEnabled();
  expect(sessionStorage.getItem('sptool.token')).toBeNull();
});

test('จับคู่: PS ที่ไม่ได้เปิดระบบนี้ ให้ใช้ช่องกรอก token', async () => {
  server.use(http.post('*/sptool/v1/pair', () =>
    HttpResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: '' }, requestId: 'req_test' }, { status: 404 })));
  await ask();
  expect(await screen.findByRole('alert')).toHaveTextContent('ใช้ token แทน');
  expect(screen.getByLabelText('Token')).toBeVisible();
});
