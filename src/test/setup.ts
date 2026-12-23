import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { createHandlers } from '../mocks/handlers';
import { server } from './server';

// jsdom ยังไม่มีสองคำสั่งนี้ของ <dialog>
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event('close'));
};

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
  server.resetHandlers(...createHandlers());
  // test เดิมเขียนด้วยข้อความไทย ค่าเริ่มต้นที่เป็นอังกฤษมี test ของตัวเอง
  localStorage.setItem('sptool.language', 'th');
});
afterEach(() => {
  cleanup();
  server.events.removeAllListeners();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());
