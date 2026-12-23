import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { ApiError, NetworkError } from '../../api/errors';

const ASK_EVERY = 1500;

export type Pairing =
  | { step: 'idle' }
  | { step: 'asking' }
  /** รอผู้ใช้กดอนุญาตใน Argent Relay */
  | { step: 'waiting'; code: string; endsAt: number }
  | { step: 'denied' }
  | { step: 'expired' }
  | { step: 'failed'; error: unknown };

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { window.clearTimeout(timer); resolve(); }, { once: true });
  });

/** ขอ token โดยให้ผู้ใช้กดอนุญาตที่ฝั่ง PS id ของคำขอเป็นความลับ จึงอยู่แค่ในฟังก์ชันนี้ */
export function usePairing(onToken: (baseUrl: string, token: string) => Promise<void>) {
  const [pairing, setPairing] = useState<Pairing>({ step: 'idle' });
  const running = useRef<AbortController | null>(null);
  const stop = useCallback(() => {
    running.current?.abort();
    running.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const start = async (baseUrl: string) => {
    stop();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    const show = (next: Pairing) => { if (!signal.aborted) setPairing(next); };
    show({ step: 'asking' });
    try {
      const { id, code, expiresInSeconds } = await api.startPairing(baseUrl, signal);
      const endsAt = Date.now() + expiresInSeconds * 1000;
      show({ step: 'waiting', code, endsAt });
      while (!signal.aborted) {
        await pause(ASK_EVERY, signal);
        if (signal.aborted) return;
        // token ได้ครั้งเดียว ต้องรอคำตอบก่อนถามรอบใหม่เสมอ
        const answer = await api.pairing(baseUrl, id, signal).catch((error: unknown) => {
          // เน็ตสะดุดรอบเดียวถามใหม่ได้จนกว่าจะหมดเวลา
          if (error instanceof NetworkError && Date.now() < endsAt) return null;
          throw error;
        });
        if (!answer || answer.status === 'pending') {
          if (Date.now() > endsAt + ASK_EVERY * 2) return show({ step: 'expired' });
          continue;
        }
        if (answer.status !== 'approved') return show({ step: answer.status });
        if (!answer.token) return show({ step: 'expired' });
        await onToken(baseUrl, answer.token);
        return;
      }
    } catch (error) {
      show({ step: 'failed', error });
    }
  };
  const cancel = () => {
    stop();
    setPairing({ step: 'idle' });
  };
  return { pairing, start, cancel };
}

/** PS รุ่นที่ไม่ได้เปิดระบบนี้ ต้องกรอก token เอง */
export const pairingUnsupported = (pairing: Pairing) =>
  pairing.step === 'failed' && pairing.error instanceof ApiError && pairing.error.code === 'NOT_FOUND';
