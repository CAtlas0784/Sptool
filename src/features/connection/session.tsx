import { QueryClient, QueryClientProvider, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, normalizeBaseUrl, type Session } from '../../api/client';
import type { Status } from '../../api/schemas';

const URL_KEY = 'sptool.url';

/** สิทธิ์ของเบราว์เซอร์ให้เว็บคุยกับโปรแกรมในเครื่อง ถ้าไม่ได้สิทธิ์ PS จะไม่เห็นคำขอเลย */
export type LocalAccess = 'granted' | 'denied' | 'prompt';

type SessionValue = {
  session: Session;
  access: LocalAccess;
  status: UseQueryResult<Status>;
  /** ยังไม่เคยได้คำตอบจาก PS ตัวนี้ PS หลุดกลางทางไม่นับ ร่างที่แก้ค้างไว้จะได้ไม่หาย */
  offline: boolean;
  /** เริ่มหา PS แม้เบราว์เซอร์จะต้องถามสิทธิ์ */
  ask: () => void;
  setUrl: (baseUrl: string) => void;
};

const SessionContext = createContext<SessionValue | null>(null);

/** เว็บที่ deploy เป็น https ส่วน PS อยู่ในเครื่องของคนที่เปิดเว็บ */
export const hosted = () => window.location.protocol === 'https:';

const savedSession = (): Session => ({
  baseUrl: normalizeBaseUrl(localStorage.getItem(URL_KEY) ?? '') ?? (hosted() ? 'http://127.0.0.1:31004' : window.location.origin),
});

async function findPermission(): Promise<PermissionStatus | null> {
  // ชื่อเปลี่ยนตามรุ่นของ Chrome เบราว์เซอร์ที่ไม่รู้จักจะโยน error
  for (const name of ['loopback-network', 'local-network-access']) {
    try {
      return await navigator.permissions.query({ name: name as PermissionName });
    } catch { /* ลองชื่อถัดไป */ }
  }
  return null;
}

function useLocalAccess(): LocalAccess {
  const [access, setAccess] = useState<LocalAccess>(hosted() ? 'prompt' : 'granted');
  useEffect(() => {
    if (!hosted()) return;
    let active = true;
    let permission: PermissionStatus | null = null;
    const read = () => { if (active && permission) setAccess(permission.state); };
    void findPermission().then((found) => {
      permission = found;
      read();
      if (active) found?.addEventListener('change', read);
    });
    return () => {
      active = false;
      permission?.removeEventListener('change', read);
    };
  }, []);
  return access;
}

function Connection({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(savedSession);
  const [asked, setAsked] = useState(false);
  const access = useLocalAccess();
  const status = useQuery({
    // เคยอนุญาตแล้วต่อให้เลย ถ้ายัง ไม่เด้งถามคนที่แค่เข้ามาดู จนกว่าจะเปิดหน้า Sync
    enabled: access === 'granted' || (access === 'prompt' && asked),
    queryKey: ['status', session.baseUrl],
    queryFn: ({ signal }) => api.status(session, signal),
    refetchInterval: ({ state }) => (state.data ? 15_000 : false),
    notifyOnChangeProps: 'all',
  });
  const ask = useCallback(() => setAsked(true), []);
  const setUrl = useCallback((baseUrl: string) => {
    localStorage.setItem(URL_KEY, baseUrl);
    setSession({ baseUrl });
  }, []);
  const value = useMemo(
    () => ({ session, access, status, offline: status.data === undefined, ask, setUrl }),
    [session, access, status, ask, setUrl],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10_000 } } }));
  return (
    <QueryClientProvider client={queryClient}>
      <Connection>{children}</Connection>
    </QueryClientProvider>
  );
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('SessionProvider is missing');
  return value;
}

export const useStatus = () => useSession().status;
