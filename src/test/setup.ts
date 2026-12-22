import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { createHandlers } from '../mocks/handlers';
import { server } from './server';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => server.resetHandlers(...createHandlers()));
afterEach(() => {
  cleanup();
  server.events.removeAllListeners();
  sessionStorage.clear();
  localStorage.clear();
});
afterAll(() => server.close());
