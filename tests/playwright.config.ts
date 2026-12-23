import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  outputDir: '../test-results',
  // ใช้ Chrome ที่ติดตั้งในเครื่อง ไม่ต้องโหลดเบราว์เซอร์ของ Playwright
  use: { baseURL: 'http://127.0.0.1:5181', channel: 'chrome' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile-360', use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
  ],
  webServer: {
    command: 'npm run dev -- --port 5181 --strictPort',
    cwd: '..',
    url: 'http://127.0.0.1:5181',
    env: { VITE_USE_MOCK: 'true', ITEM_IMAGE_DIR: '' },
  },
});
