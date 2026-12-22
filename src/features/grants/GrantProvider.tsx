import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useRef, useState, type ReactNode } from 'react';
import { api } from '../../api/client';
import { ApiError, isUnauthorized } from '../../api/errors';
import type { CatalogItem, GrantResult } from '../../api/schemas';
import { useSession } from '../connection/session';
import { checkAmount, errorIndex, lineKey, MAX_LINES, toGrantItems, type CartLine } from './cartLines';
import { grantOutcome } from './outcome';

/** การกดเสกหนึ่งครั้ง ทุกค่าต้องคงเดิมจนกว่าจะรู้ผล */
type Attempt = { key: string; uid: string; baseUrl: string; lines: CartLine[] };

type GrantState = {
  uid: string | null;
  lines: CartLine[];
  phase: 'editing' | 'sending' | 'unknown';
  attempt: Attempt | null;
  failure: { error: unknown; line: string | null } | null;
  receipt: { uid: string; result: GrantResult; lines: CartLine[] } | null;
};

type GrantValue = GrantState & {
  locked: boolean;
  selectPlayer: (uid: string | null) => void;
  add: (item: CatalogItem) => void;
  setAmount: (key: string, amount: string) => void;
  remove: (key: string) => void;
  submit: () => void;
  retry: () => void;
  discard: () => void;
};

const ATTEMPT_KEY = 'sptool.pendingGrant';
const GrantContext = createContext<GrantValue | null>(null);

// เก็บคำสั่งที่ยังไม่รู้ผลไว้ข้ามการรีโหลด ไม่อย่างนั้น key จะหายและกดเสกซ้ำได้
function restore(): GrantState {
  let attempt: Attempt | null = null;
  try {
    attempt = JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? 'null') as Attempt | null;
  } catch {
    sessionStorage.removeItem(ATTEMPT_KEY);
  }
  return {
    uid: attempt?.uid ?? null,
    lines: attempt?.lines ?? [],
    phase: attempt ? 'unknown' : 'editing',
    attempt,
    failure: null,
    receipt: null,
  };
}

export function GrantProvider({ children }: { children: ReactNode }) {
  const { session, needsToken, reject } = useSession();
  const queryClient = useQueryClient();
  const [state, setState] = useState(restore);
  // state อัปเดตไม่ทันการกดรัวในเฟรมเดียว จึงกันด้วย ref
  const inFlight = useRef(false);
  const locked = state.phase !== 'editing';

  const send = async (attempt: Attempt, isRetry: boolean) => {
    if (needsToken || inFlight.current) return;
    inFlight.current = true;
    sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt));
    setState((prev) => ({ ...prev, phase: 'sending', attempt, failure: null, receipt: null }));
    try {
      const result = await api.grant(session, {
        uid: attempt.uid,
        key: attempt.key,
        items: toGrantItems(attempt.lines),
      });
      sessionStorage.removeItem(ATTEMPT_KEY);
      setState((prev) => ({
        ...prev,
        phase: 'editing',
        attempt: null,
        lines: [],
        receipt: { uid: attempt.uid, result, lines: attempt.lines },
      }));
      void queryClient.invalidateQueries({ queryKey: ['inventory', attempt.baseUrl, attempt.uid] });
    } catch (error) {
      // 401 ตอนลองใหม่ไม่ได้บอกอะไรเกี่ยวกับครั้งแรก จึงยังต้องล็อกไว้
      const unknown = (isRetry && isUnauthorized(error)) || grantOutcome(error) === 'unknown';
      if (!unknown) sessionStorage.removeItem(ATTEMPT_KEY);
      const index = error instanceof ApiError ? errorIndex(error.path) : null;
      const wrongLine = index === null ? undefined : attempt.lines[index];
      setState((prev) => ({
        ...prev,
        phase: unknown ? 'unknown' : 'editing',
        attempt: unknown ? attempt : null,
        failure: { error, line: wrongLine ? lineKey(wrongLine.item) : null },
      }));
      if (isUnauthorized(error)) reject();
    } finally {
      inFlight.current = false;
    }
  };

  const edit = (change: (prev: GrantState) => Partial<GrantState>) =>
    setState((prev) =>
      prev.phase === 'editing' ? { ...prev, failure: null, receipt: null, ...change(prev) } : prev,
    );

  const value: GrantValue = {
    ...state,
    locked,
    selectPlayer: (uid) => edit(() => ({ uid })),
    add: (item) =>
      edit(({ lines }) => {
        const key = lineKey(item);
        if (!lines.some((line) => lineKey(line.item) === key)) return { lines: [...lines, { item, amount: '1' }] };
        return {
          lines: lines.map((line) =>
            lineKey(line.item) === key ? { ...line, amount: String((Number(line.amount) || 0) + 1) } : line,
          ),
        };
      }),
    setAmount: (key, amount) =>
      edit(({ lines }) => ({
        lines: lines.map((line) => (lineKey(line.item) === key ? { ...line, amount } : line)),
      })),
    remove: (key) => edit(({ lines }) => ({ lines: lines.filter((line) => lineKey(line.item) !== key) })),
    submit: () => {
      const { uid, lines } = state;
      if (locked || !uid || !lines.length || lines.length > MAX_LINES || lines.some(checkAmount)) return;
      void send({ key: crypto.randomUUID(), uid, baseUrl: session.baseUrl, lines }, false);
    },
    retry: () => {
      const { attempt } = state;
      if (attempt && attempt.baseUrl === session.baseUrl) void send(attempt, true);
    },
    discard: () => {
      if (state.phase !== 'unknown') return;
      sessionStorage.removeItem(ATTEMPT_KEY);
      setState((prev) => ({ ...prev, phase: 'editing', attempt: null, failure: null }));
    },
  };

  return <GrantContext value={value}>{children}</GrantContext>;
}

export function useGrants() {
  const value = use(GrantContext);
  if (!value) throw new Error('GrantProvider is missing');
  return value;
}
