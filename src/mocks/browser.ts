import { setupWorker } from 'msw/browser';
import { loadLocalCatalog } from '../features/catalog/localCatalog';
import { loadLocalGear } from '../features/characters/loadout';
import { mockCatalog } from './data';
import { createHandlers } from './handlers';

/** ถ้ามี catalog ในเครื่อง mock จะรู้จักไอเทมจริงด้วย และทำตัวเหมือน PS ตอนนี้คือไม่มี route catalog */
export async function createWorker() {
  const local = await loadLocalCatalog().catch(() => []);
  mockCatalog.push(...local);
  const gear = local.length ? await loadLocalGear() : undefined;
  return setupWorker(...createHandlers({ hasCatalog: local.length === 0, gear }));
}
