import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { api, normalizeBaseUrl, type Session } from '../../api/client';
import { isUnauthorized } from '../../api/errors';
import { mockToken } from '../../mocks/enabled';

const URL_KEY = 'sptool.url';
const TOKEN_KEY = 'sptool.token';

type Access = {
  session: Session;
  /** PS ไม่ยอมรับคำขอ ต้องใส่ token ก่อนจึงโหลดหรือเสกได้ แต่ยังเปิดดูหน้าเว็บได้ */
  needsToken: boolean;
  /** true เมื่อ token ที่ใส่ไว้ใช้ไม่ได้แล้ว */
  expired: boolean;
};

type SessionValue = Access & {
  connect: (session: Session) => Promise<void>;
  disconnect: () => void;
  /** เรียกเมื่อ PS ตอบ 401 */
  reject: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

/** เว็บที่ deploy เป็น https ส่วน PS อยู่ในเครื่องของคนที่เปิดเว็บ */
export const hosted = () => window.location.protocol === 'https:';
export const savedUrl = () => localStorage.getItem(URL_KEY) ?? (hosted() ? 'http://127.0.0.1:31004' : window.location.origin);

function restoreAccess(): Access {
  const token = sessionStorage.getItem(TOKEN_KEY) ?? mockToken;
  return {
    session: {
      baseUrl: normalizeBaseUrl(savedUrl()) ?? window.location.origin,
      token,
    },
    // ไม่ยิงหาเครื่องของคนที่แค่เข้ามาดู จนกว่าจะกดเชื่อมต่อเอง
    needsToken: hosted() && token === null,
    expired: false,
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [access, setAccess] = useState(restoreAccess);

  const dropToken = useCallback((rejected: boolean) => {
    sessionStorage.removeItem(TOKEN_KEY);
    setAccess(({ session, expired }) => ({
      session: { ...session, token: null },
      needsToken: true,
      expired: rejected && (expired || session.token !== null),
    }));
  }, []);
  const disconnect = useCallback(() => dropToken(false), [dropToken]);
  const reject = useCallback(() => dropToken(true), [dropToken]);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 10_000 } },
        queryCache: new QueryCache({ onError: (error) => void (isUnauthorized(error) && reject()) }),
        mutationCache: new MutationCache({ onError: (error) => void (isUnauthorized(error) && reject()) }),
      }),
  );

  const connect = useCallback(
    async (next: Session) => {
      // เรียก /players ด้วย เพราะสัญญาไม่ได้บอกว่า /status ตรวจ token หรือไม่
      const [status, players] = await Promise.all([api.status(next), api.players(next)]);
      // คำขอเก่าที่ยังค้างอาจตอบ 401 มาทับ token ใหม่
      await queryClient.cancelQueries();
      queryClient.clear();
      queryClient.setQueryData(['status', next.baseUrl], status);
      queryClient.setQueryData(['players', next.baseUrl], players);
      localStorage.setItem(URL_KEY, next.baseUrl);
      if (next.token) sessionStorage.setItem(TOKEN_KEY, next.token);
      setAccess({ session: next, needsToken: false, expired: false });
    },
    [queryClient],
  );

  const value = useMemo(() => ({ ...access, connect, disconnect, reject }), [access, connect, disconnect, reject]);

  return (
    <SessionContext value={value}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SessionContext>
  );
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('SessionProvider is missing');
  return value;
}

export function useStatus() {
  const { session, needsToken } = useSession();
  return useQuery({
    enabled: !needsToken,
    queryKey: ['status', session.baseUrl],
    queryFn: ({ signal }) => api.status(session, signal),
  });
}
