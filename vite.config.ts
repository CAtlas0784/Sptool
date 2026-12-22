import { createReadStream, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin, type ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * แนบ token จากไฟล์ของ PS ให้ token จึงไม่ต้องเข้าเบราว์เซอร์
 * แนบเฉพาะคำขอจากหน้าเว็บนี้เอง เว็บอื่นที่เปิดอยู่ในเบราว์เซอร์จะยืมสิทธิ์ไม่ได้
 */
const withToken = (target: string, tokenFile: string | undefined): ProxyOptions => ({
  target,
  configure: (proxy) => {
    if (!tokenFile) return;
    proxy.on('proxyReq', (outgoing, incoming) => {
      if (incoming.headers.authorization || incoming.headers['sec-fetch-site'] !== 'same-origin') return;
      try {
        outgoing.setHeader('Authorization', `Bearer ${readFileSync(tokenFile, 'utf8').trim()}`);
      } catch {
        console.warn('อ่านไฟล์ใน PS_TOKEN_FILE ไม่ได้ จึงไม่ได้แนบ token');
      }
    });
  },
});

/** ให้ dev server อ่านรูปจากโฟลเดอร์ในเครื่อง รูปจึงไม่ต้องอยู่ใน repo */
const itemImages = (directory: string): Plugin => ({
  name: 'item-images',
  configureServer: (server) => {
    server.middlewares.use('/item-images', (request, response) => {
      // รับเฉพาะ /<item|character|monster>/<id>.png กับ /catalog.json จึงอ่านไฟล์นอกโฟลเดอร์ไม่ได้
      const match = /^\/(item|character|monster)\/(\d+)\.png$/.exec(request.url ?? '');
      const catalog = request.url === '/catalog.json';
      const file = catalog ? join(directory, 'catalog.json') : match && join(directory, String(match[1]), `${match[2]}.png`);
      if (!file || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
        response.statusCode = 404;
        response.end();
        return;
      }
      response.setHeader('Content-Type', catalog ? 'application/json' : 'image/png');
      createReadStream(file).pipe(response);
    });
  },
});

export default defineConfig(({ mode, command }) => {
  const { PS_PROXY_TARGET: target, PS_TOKEN_FILE: tokenFile, ITEM_IMAGE_DIR: imageDir } = loadEnv(mode, process.cwd(), ['PS_', 'ITEM_']);
  const proxy = target && URL.canParse(target) ? { '/sptool': withToken(target, tokenFile) } : undefined;

  return {
    plugins: [react(), ...(imageDir ? [itemImages(imageDir)] : [])],
    // test ใช้ข้อมูล MOCK เท่านั้น ผลจึงไม่ขึ้นกับไฟล์ในเครื่อง
    define: { __ITEM_IMAGES__: JSON.stringify(Boolean(imageDir) && !process.env.VITEST) },
    // public/ มีแค่ service worker ของ mock จึงไม่ต้องติดไปกับ build
    publicDir: command === 'build' ? false : 'public',
    server: { host: '127.0.0.1', port: 5180, proxy },
    preview: { host: '127.0.0.1' },
    test: {
      environment: 'jsdom',
      env: { VITE_USE_MOCK: 'false' },
      setupFiles: 'src/test/setup.ts',
      include: ['src/**/*.test.{ts,tsx}'],
    },
  };
});
