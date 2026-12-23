import { cpSync, createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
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

const IMAGE_FOLDERS = ['item', 'character', 'monster', 'bust', 'full', 'motive', 'element', 'board'];
const DATA_FILES = ['manifest.json', 'art.json', 'catalog.json', 'characters.json', 'gear.json'];
const IMAGE_PATH = new RegExp(`^/((?:${IMAGE_FOLDERS.join('|')})/[\\w-]+\\.webp|${DATA_FILES.map((name) => name.replace('.', '\\.')).join('|')})$`);

/** รูปเกมอยู่นอก repo: dev server อ่านจากโฟลเดอร์ ส่วน build คัดลอกเฉพาะที่เว็บใช้ */
const itemImages = (directory: string): Plugin => ({
  name: 'item-images',
  configureServer: (server) => {
    server.middlewares.use('/item-images', (request, response) => {
      // รับเฉพาะชื่อที่รู้จัก จึงอ่านไฟล์นอกโฟลเดอร์ไม่ได้
      const name = IMAGE_PATH.exec(request.url?.split('?')[0] ?? '')?.[1];
      const file = join(directory, name ?? '');
      if (!name || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
        response.statusCode = 404;
        response.end();
        return;
      }
      response.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : 'image/webp');
      createReadStream(file).pipe(response);
    });
  },
  writeBundle: ({ dir }) => {
    for (const name of [...IMAGE_FOLDERS, ...DATA_FILES]) {
      const from = join(directory, name);
      if (dir && existsSync(from)) cpSync(from, join(dir, 'item-images', name), { recursive: true });
    }
  },
});

export default defineConfig(({ mode, command }) => {
  const { PS_PROXY_TARGET: target, PS_TOKEN_FILE: tokenFile, ...env } = loadEnv(mode, process.cwd(), ['PS_', 'ITEM_', 'BASE_']);
  const imageDir = env.ITEM_IMAGE_DIR ?? (existsSync('.images') ? '.images' : '');
  // remote: เซิร์ฟเวอร์ที่โฮสต์เว็บส่งต่อ /item-images ไปที่อื่นเอง ดู vercel.json
  const folder = imageDir === 'remote' ? '' : imageDir;
  const proxy = target && URL.canParse(target) ? { '/sptool': withToken(target, tokenFile) } : undefined;

  return {
    // GitHub Pages อยู่ใต้ /ชื่อ-repo/
    base: `${env.BASE_PATH ?? ''}/`,
    plugins: [react(), ...(folder ? [itemImages(folder)] : [])],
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
