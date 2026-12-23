import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Session } from '../../api/client';
import type { Delivery } from '../../api/schemas';
import { errorText, useI18n } from '../../i18n/i18n';
import { useSession } from '../connection/session';
import { grantOutcome } from '../grants/outcome';

/** คำสั่งที่แก้ข้อมูลผู้เล่น โหลดข้อมูลของคนนั้นใหม่ทุกครั้งที่จบ รวมถึงตอนที่ไม่รู้ผล */
export function usePlayerCommand<T, R = { delivery: Delivery }>(uid: string, run: (session: Session, input: T) => Promise<R>) {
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
