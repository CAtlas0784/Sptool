import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Session } from '../../api/client';
import type { Delivery } from '../../api/schemas';
import { errorText, useI18n } from '../../i18n/i18n';
import { useSession } from '../connection/session';
import { grantOutcome } from '../grants/outcome';

/** คำสั่งที่แก้ข้อมูลผู้เล่น โหลดข้อมูลของคนนั้นใหม่ทุกครั้งที่จบ รวมถึงตอนที่ไม่รู้ผล */
export function usePlayerCommand<T>(uid: string, run: (session: Session, input: T) => Promise<{ delivery: Delivery }>) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: T) => run(session, input),
    onSettled: () => queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey.includes(uid) }),
  });
}

export function CommandResult({ command }: { command: { data: { delivery: Delivery } | undefined; error: Error | null } }) {
  const { t } = useI18n();
  if (command.error) {
    return (
      <p role="alert" className="error">
        {errorText(command.error, t)}
        {grantOutcome(command.error) === 'unknown' && <><br />{t('saveUnknown')}</>}
      </p>
    );
  }
  return <p role="status">{command.data && `✓ ${t(`delivery_${command.data.delivery}`)}`}</p>;
}

/** enabled เป็น false เมื่อ PS ไม่มีฟีเจอร์ทีม */
export function useTeams(uid: string, enabled = true) {
  const { session, needsToken } = useSession();
  return useQuery({
    enabled: enabled && !needsToken,
    queryKey: ['teams', session.baseUrl, uid],
    queryFn: ({ signal }) => api.teams(session, uid, signal),
    refetchOnMount: 'always',
  });
}

export function useRoster(uid: string) {
  const { session, needsToken } = useSession();
  return useQuery({
    enabled: !needsToken,
    queryKey: ['roster', session.baseUrl, uid],
    queryFn: ({ signal }) => api.roster(session, uid, signal),
    refetchOnMount: 'always',
  });
}
