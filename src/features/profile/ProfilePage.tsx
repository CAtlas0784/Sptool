import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import { profileSchema, type ImportMode, type Profile } from '../../api/schemas';
import { errorText, typeName, useI18n, type Translate } from '../../i18n/i18n';
import { NeedsToken } from '../connection/NeedsToken';
import { useSession, useStatus } from '../connection/session';
import { grantOutcome } from '../grants/outcome';
import { useGrants } from '../grants/GrantProvider';
import { diffProfiles, type Entry, type ProfileDiff } from './diff';
import styles from './profile.module.css';

type Comparison = {
  file: Profile;
  current: Profile;
  diff: ProfileDiff;
  problems: { path: string; message: string }[];
};

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function entryName(entry: Entry, t: Translate) {
  if (entry.kind === 'team') return t('team', { id: entry.id });
  return `${entry.kind === 'item' ? typeName(entry.type, t) : t('type_character')} ID ${entry.id}`;
}

function Export({ uid }: { uid: string }) {
  const { t } = useI18n();
  const { session } = useSession();
  const command = useMutation({
    mutationFn: () => api.profile(session, uid),
    onSuccess: (profile) => download(`sptool-${uid}-r${profile.revision}.json`, JSON.stringify(profile, null, 2)),
  });
  return (
    <section>
      <h2>{t('exportTitle')}</h2>
      <p className={styles.help}>{t('exportHelp')}</p>
      <button type="button" disabled={command.isPending} onClick={() => command.mutate()}>{t('exportButton')}</button>
      {command.isError && <p role="alert" className="error">{errorText(command.error, t)}</p>}
    </section>
  );
}

function DiffList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className={styles.diff}>
      <summary>{title}</summary>
      <ul>{children}</ul>
    </details>
  );
}

function Compared({ uid, comparison, busy, onApply }: {
  uid: string; comparison: Comparison; busy: boolean; onApply: (mode: ImportMode) => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<ImportMode>('merge');
  const [confirmed, setConfirmed] = useState(false);
  const { file, current, diff, problems } = comparison;
  const removing = mode === 'replace' ? diff.onlyCurrent.length : 0;
  const nothing = !diff.added.length && !diff.changed.length && !removing;

  return (
    <div className={styles.compared}>
      <h3>{t('compareTitle', { uid })}</h3>
      {file.gameVersion !== current.gameVersion && (
        <p className="error">{t('versionDiffers', { file: file.gameVersion, current: current.gameVersion })}</p>
      )}
      {problems.length > 0 && (
        <div role="alert" className="error">
          <strong>{t('problemsTitle')}</strong>
          <ul>{problems.map(({ path, message }) => <li key={path + message}>{path}: {message}</li>)}</ul>
        </div>
      )}
      {!diff.added.length && !diff.changed.length && !diff.onlyCurrent.length && <p>{t('sameData')}</p>}
      {diff.added.length > 0 && (
        <DiffList title={t('added', { count: diff.added.length })}>
          {diff.added.map((entry) => (
            <li key={entry.key}><span>{entryName(entry, t)}</span><span>{entry.value?.toLocaleString()}</span></li>
          ))}
        </DiffList>
      )}
      {diff.changed.length > 0 && (
        <DiffList title={t('changed', { count: diff.changed.length })}>
          {diff.changed.map(({ entry, from, to }) => (
            <li key={entry.key}>
              <span>{entryName(entry, t)}</span>
              <span>{from === to ? t('otherFields') : `${from?.toLocaleString()} → ${to?.toLocaleString()}`}</span>
            </li>
          ))}
        </DiffList>
      )}
      {diff.onlyCurrent.length > 0 && (
        <>
          <DiffList title={t('onlyCurrent', { count: diff.onlyCurrent.length })}>
            {diff.onlyCurrent.map((entry) => (
              <li key={entry.key}><span>{entryName(entry, t)}</span><span>{entry.value?.toLocaleString()}</span></li>
            ))}
          </DiffList>
          <fieldset className={styles.modes}>
            <legend>{t('importMode')}</legend>
            {(['merge', 'replace'] as const).map((value) => (
              <label key={value}>
                <input type="radio" name="mode" checked={mode === value} onChange={() => { setMode(value); setConfirmed(false); }} />
                {t(value === 'merge' ? 'modeMerge' : 'modeReplace')}
              </label>
            ))}
            {removing > 0 && (
              <label className="error">
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                {t('replaceConfirm', { count: removing })}
              </label>
            )}
          </fieldset>
        </>
      )}
      <button
        type="button"
        className="primary"
        disabled={busy || nothing || problems.length > 0 || (removing > 0 && !confirmed)}
        onClick={() => onApply(mode)}
      >
        {busy ? t('saving') : t('importButton', { uid })}
      </button>
    </div>
  );
}

function Import({ uid }: { uid: string }) {
  const { t } = useI18n();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [unreadable, setUnreadable] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const compare = useMutation({
    mutationFn: async (file: Profile): Promise<Comparison> => {
      const current = await api.profile(session, uid);
      // ไฟล์สำรองเก่ามี revision เก่าเสมอ ใช้ค่าของข้อมูลที่เทียบอยู่ PS จะได้จับได้ถ้ามีคนแก้หลังจากนี้
      const candidate = { ...file, revision: current.revision };
      const { valid, problems } = await api.validateProfile(session, uid, candidate);
      return {
        file: candidate,
        current,
        diff: diffProfiles(current, candidate),
        problems: valid || problems.length ? problems : [{ path: 'profile', message: t('problemsTitle') }],
      };
    },
  });

  const apply = useMutation({
    mutationFn: ({ mode, file }: { mode: ImportMode; file: Profile }) => api.saveProfile(session, uid, mode, file),
    onSuccess: () => {
      setDraft(null);
      compare.reset();
      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey.includes(uid) });
    },
    onError: (error, { file }) => {
      const conflict = error instanceof ApiError && error.code === 'PROFILE_CONFLICT';
      if (!conflict && grantOutcome(error) === 'rejected') return;
      // ไม่เขียนทับเอง ให้ผู้ใช้ดูผลเทียบกับข้อมูลล่าสุดแล้วกดใหม่
      setNotice(t(conflict ? 'conflictCompared' : 'saveUnknown'));
      compare.mutate(file);
    },
  });

  const [draft, setDraft] = useState<string | null>(null);
  const edit = useMutation({
    mutationFn: () => api.profile(session, uid),
    onSuccess: (profile) => setDraft(JSON.stringify(profile, null, 2)),
  });

  const open = async (content: string | Promise<string>) => {
    setUnreadable(null);
    setNotice(null);
    apply.reset();
    compare.reset();
    let json: unknown;
    try {
      json = JSON.parse(await content);
    } catch {
      setUnreadable('JSON');
      return;
    }
    const parsed = profileSchema.safeParse(json);
    if (parsed.success) compare.mutate(parsed.data);
    else setUnreadable(parsed.error.issues[0]?.path.join('.') || 'JSON');
  };

  return (
    <section>
      <h2>{t('importTitle')}</h2>
      <p className={styles.help}>{t('importHelp')}</p>
      <label className={styles.file}>
        <span>{t('importFile')}</span>
        {/* ล้างค่าตอนกด เพื่อให้เลือกไฟล์เดิมซ้ำได้หลังแก้ไข */}
        <input type="file" accept="application/json,.json" disabled={compare.isPending || apply.isPending} onClick={(event) => { event.currentTarget.value = ''; }} onChange={(event) => { const chosen = event.target.files?.[0]; if (chosen) void open(chosen.text()); }} />
      </label>
      {draft === null ? (
        <button type="button" disabled={edit.isPending} onClick={() => edit.mutate()}>{t('editJson')}</button>
      ) : (
        <div className={styles.json}>
          <label className="field">
            <span>{t('jsonText')}</span>
            <textarea rows={16} value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck={false} />
          </label>
          <div className={styles.jsonActions}>
            <button type="button" disabled={compare.isPending || apply.isPending} onClick={() => void open(draft)}>{t('compareJson')}</button>
            <button type="button" onClick={() => setDraft(null)}>{t('closeJson')}</button>
          </div>
        </div>
      )}
      {edit.isError && <p role="alert" className="error">{errorText(edit.error, t)}</p>}
      {unreadable && <p role="alert" className="error">{t('importUnreadable', { path: unreadable })}</p>}
      {notice && <p role="alert" className="error">{notice}</p>}
      {apply.isError && !notice && <p role="alert" className="error">{errorText(apply.error, t)}</p>}
      {compare.isPending && <p role="status">{t('comparing')}</p>}
      {compare.isError && (
        <p role="alert" className="error">
          {errorText(compare.error, t)}{' '}
          <button type="button" onClick={() => compare.mutate(compare.variables)}>{t('retry')}</button>
        </p>
      )}
      {compare.data && (
        <Compared
          key={compare.submittedAt}
          uid={uid}
          comparison={compare.data}
          busy={apply.isPending}
          onApply={(mode) => { setNotice(null); apply.mutate({ mode, file: compare.data.file }); }}
        />
      )}
      <p role="status">{apply.data && `✓ ${t(`delivery_${apply.data.delivery}`)}`}</p>
    </section>
  );
}

function Unlock({ uid }: { uid: string }) {
  const { t } = useI18n();
  const { session } = useSession();
  const command = useMutation({ mutationFn: () => api.unlock(session, uid) });
  return (
    <section>
      <h2>{t('unlockTitle')}</h2>
      <p className={styles.help}>{t('unlockHelp')}</p>
      <button type="button" disabled={command.isPending} onClick={() => command.mutate()}>{t('unlockButton', { uid })}</button>
      {command.isError && <p role="alert" className="error">{errorText(command.error, t)}</p>}
      <p role="status">{command.data && `✓ ${t(`delivery_${command.data.delivery}`)}`}</p>
    </section>
  );
}

export function ProfilePage() {
  const { t } = useI18n();
  const { uid } = useGrants();
  const { needsToken } = useSession();
  const canUnlock = useStatus().data?.features.includes('unlock');
  return (
    <main className={styles.page}>
      <h1>{t('navProfile')}{uid && ` ${uid}`}</h1>
      {needsToken ? <NeedsToken /> : !uid ? <p className="notice">{t('profileChoose')}</p> : (
        <div key={uid} className={styles.sections}>
          <Export uid={uid} />
          <Import uid={uid} />
          {canUnlock && <Unlock uid={uid} />}
        </div>
      )}
    </main>
  );
}
