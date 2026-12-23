import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { api } from '../../api/client';
import type { GmCommand } from '../../api/schemas';
import { errorText, useI18n } from '../../i18n/i18n';
import { useSession } from '../connection/session';
import { grantOutcome } from '../grants/outcome';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './console.module.css';

type Entry = { id: number; command: string; reply: string; failed: boolean };

function Console({ uid, commands }: { uid: string; commands: GmCommand[] }) {
  const { t } = useI18n();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [log, setLog] = useState<Entry[]>([]);
  const known = commands.find((command) => command.name === text.trim().replace(/^\//, '').split(/\s+/)[0]?.toLowerCase());

  const run = useMutation({
    mutationFn: (command: string) => api.runCommand(session, uid, command),
    onSettled: (data, error, command) => {
      const reply = error
        ? errorText(error, t) + (grantOutcome(error) === 'unknown' ? ` ${t('commandUnknown')}` : '')
        : data?.reply ?? '';
      setLog((old) => [{ id: (old[0]?.id ?? 0) + 1, command, reply, failed: Boolean(error) }, ...old]);
      return queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey.includes(uid) });
    },
  });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const command = text.trim().replace(/^\//, '');
    if (!command || run.isPending) return;
    if (known?.destructive && !window.confirm(t('commandConfirm', { command, uid }))) return;
    run.mutate(command, { onSuccess: () => setText('') });
  };

  return (
    <>
      <form onSubmit={submit} className={`sheet ${styles.form}`}>
        <label className="field">
          <span>{t('command')}</span>
          <input value={text} onChange={(event) => setText(event.target.value)} list="gm-commands" autoComplete="off" spellCheck={false} aria-describedby="command-usage" />
        </label>
        <datalist id="gm-commands">
          {commands.map((command) => <option key={command.name} value={command.name}>{command.usage}</option>)}
        </datalist>
        <button type="submit" className="primary" disabled={!text.trim() || run.isPending}>{t('runFor', { uid })}</button>
      </form>
      <p id="command-usage" className={styles.usage}>{known ? known.usage : t('commandHelp')}</p>
      <ol role="log" aria-label={t('commandLog')} className={styles.log}>
        {log.map((entry) => (
          <li key={entry.id}>
            <code>&gt; {entry.command}</code>
            <p className={entry.failed ? 'error' : undefined}>{entry.reply}</p>
          </li>
        ))}
      </ol>
      <h2>{t('commandList')}</h2>
      <ul className={styles.commands}>
        {commands.map((command) => (
          <li key={command.name}>
            <button type="button" onClick={() => setText(`${command.name} `)}><code>{command.usage}</code></button>
          </li>
        ))}
      </ul>
    </>
  );
}

function ConsoleLoader({ uid }: { uid: string }) {
  const { session, needsToken } = useSession();
  const commands = useQuery({
    enabled: !needsToken,
    queryKey: ['commands', session.baseUrl],
    queryFn: ({ signal }) => api.commands(session, signal),
  });
  return <QueryView query={commands}>{(data) => <Console uid={uid} commands={data} />}</QueryView>;
}

export function ConsolePage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navConsole')}>{(uid) => <ConsoleLoader uid={uid} />}</PlayerPage>;
}
