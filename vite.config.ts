import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { loadEnv, type ProxyOptions } from 'vite';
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

export default defineConfig(({ mode, command }) => {
  const { PS_PROXY_TARGET: target, PS_TOKEN_FILE: tokenFile } = loadEnv(mode, process.cwd(), 'PS_');
  const proxy = target && URL.canParse(target) ? { '/sptool': withToken(target, tokenFile) } : undefined;

  return {
    plugins: [react()],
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
