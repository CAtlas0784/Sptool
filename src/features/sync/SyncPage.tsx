import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import { errorText, itemName, useI18n } from '../../i18n/i18n';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useSession, useStatus } from '../connection/session';
import { grantOutcome } from '../grants/outcome';
import { useGrants } from '../grants/GrantProvider';
import { CommandResult, usePlayerCommand } from '../players/command';
import { PlayerSelect } from '../players/PlayerSelect';
import { changesOf, fromProfile, planSync, type SyncChange } from './plan';
import styles from './sync.module.css';

function ChangeRow({ change }: { change: SyncChange }) {
  const { t, lang } = useI18n();
  const { game } = useWorkspace();
  if (change.kind === 'team') return <li><span>{t('team', { id: change.id })}</span></li>;
  const { from, to } = change;
  return (
    <li>
      <span>{itemName(game.named(change.id, 'character'), lang)}</span>
      <span>{from === null ? t('newCharacter') : from === to ? t('buildChanges') : `${t('level')} ${from} → ${to}`}</span>
    </li>
  );
}

function Sync({ uid }: { uid: string }) {
  const { t, lang } = useI18n();
  const { session } = useSession();
  const { game, workspace, update } = useWorkspace();
  const features = useStatus().data?.features ?? [];
  const current = useQuery({
    queryKey: ['profile', session.baseUrl, uid],
    queryFn: () => api.profile(session, uid),
    refetchOnMount: 'always',
  });
  // PS รับเฉพาะตัวละครที่ตัวเองรู้จัก PS ที่ไม่มี catalog ให้ตรวจเองตอนส่ง
  const supported = useQuery({
    enabled: features.includes('catalog'),
    queryKey: ['ps-characters', session.baseUrl],
    queryFn: async ({ signal }) => {
      const ids = new Set<number>();
      for (let page = 1; ; page++) {
        const result = await api.catalog(session, { type: 'character', q: '', page }, signal);
        for (const item of result.items) if (item.enabled) ids.add(item.id);
        if (page * result.pageSize >= result.total || !result.items.length) return ids;
      }
    },
  });
  const [notice, setNotice] = useState<string | null>(null);
  const plan = current.data && planSync(workspace, current.data, supported.data ?? null, game.gear);
  const changes = plan && current.data ? changesOf(current.data, plan.file) : [];

  const send = usePlayerCommand(uid, async (_, file: NonNullable<typeof plan>['file']) => {
    // ตรวจทั้งไฟล์ก่อน จะได้บอกปัญหาครบทุกข้อในครั้งเดียว
    const { valid, problems } = await api.validateProfile(session, uid, file);
    if (!valid) {
      setNotice([t('problemsTitle'), ...problems.map(({ path, message }) => `${path}: ${message}`)].join('\n'));
      return null;
    }
    return api.saveProfile(session, uid, 'merge', file);
  });
  const load = useMutation({
    mutationFn: () => api.profile(session, uid),
    onSuccess: (profile) => { update(() => fromProfile(profile, game.characterIds)); setNotice(t('loadedFromPs')); },
  });

  if (current.isError) {
    return (
      <div role="alert" className="notice">
        <p className="error">{errorText(current.error, t)}</p>
        <button type="button" onClick={() => void current.refetch()}>{t('retry')}</button>
      </div>
    );
  }
  if (!plan || (features.includes('catalog') && supported.isPending)) return <p role="status" className="notice">{t('comparing')}</p>;

  const submit = () => {
    setNotice(null);
    send.mutate(plan.file, {
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'PROFILE_CONFLICT') setNotice(t('conflictCompared'));
        else if (grantOutcome(error) === 'unknown') setNotice(t('saveUnknown'));
      },
    });
  };

  return (
    <div className={`sheet ${styles.sync}`}>
      {changes.length ? (
        <>
          <h2>{t('willChange', { count: changes.length })}</h2>
          <ul className={styles.changes}>{changes.map((change) => <ChangeRow key={`${change.kind}${change.id}`} change={change} />)}</ul>
        </>
      ) : <p>{t(Object.keys(workspace.characters).length || workspace.teams.some(({ edited }) => edited) ? 'sameData' : 'nothingYet')}</p>}
      {plan.skipped.length > 0 && (
        <p>{t('skippedCharacters', { names: plan.skipped.map((id) => itemName(game.named(id, 'character'), lang)).join(', ') })}</p>
      )}
      <p className={styles.help}>{t('syncHelp')}</p>
      {notice && <p role="alert" className={styles.notice}>{notice}</p>}
      {send.isError && !notice && <p role="alert" className="error">{errorText(send.error, t)}</p>}
      {load.isError && <p role="alert" className="error">{errorText(load.error, t)}</p>}
      <p role="status">{send.data && `✓ ${t(`delivery_${send.data.delivery}`)}`}</p>
      <div className={styles.actions}>
        <button type="button" className="primary" disabled={!changes.length || send.isPending || current.isFetching} onClick={submit}>
          {send.isPending ? t('saving') : t('sendTo', { uid })}
        </button>
        <button type="button" disabled={load.isPending || send.isPending} onClick={() => window.confirm(t('loadConfirm', { uid })) && load.mutate()}>
          {t('loadFrom', { uid })}
        </button>
      </div>
    </div>
  );
}

function Unlock({ uid }: { uid: string }) {
  const { t } = useI18n();
  const command = usePlayerCommand<null>(uid, (session) => api.unlock(session, uid));
  return (
    <section className={styles.unlock}>
      <h2>{t('unlockTitle')}</h2>
      <p>{t('unlockHelp')}</p>
      <button type="button" disabled={command.isPending} onClick={() => command.mutate(null)}>{t('unlockButton', { uid })}</button>
      <CommandResult command={command} />
    </section>
  );
}

export function SyncPage() {
  const { t } = useI18n();
  const { needsToken } = useSession();
  const { uid } = useGrants();
  const status = useStatus();
  const features = status.data?.features;
  const connected = status.isSuccess && !needsToken;
  return (
    <main className="page">
      <h1>{t('navSync')}</h1>
      {!connected ? (
        <div className={`sheet ${styles.sync}`}>
          <p>{t('syncOffline')}</p>
          <Link to="/connect" className="button primary">{t('connectTitle')}</Link>
        </div>
      ) : !features?.includes('profile') ? <p className="notice">{t('notSupported')}</p> : (
        <>
          <div className={styles.player}><PlayerSelect /></div>
          {uid && <Sync key={uid} uid={uid} />}
          {uid && features.includes('unlock') && <Unlock uid={uid} />}
        </>
      )}
    </main>
  );
}
