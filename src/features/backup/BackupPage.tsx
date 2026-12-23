import { useState } from 'react';
import { profileSchema } from '../../api/schemas';
import { useI18n } from '../../i18n/i18n';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { emptyWorkspace, workspaceSchema, type Workspace } from '../../workspace/workspace';
import profileStyles from '../profile/profile.module.css';
import { download } from '../profile/download';
import { fromProfile } from '../sync/plan';

/** งานในเบราว์เซอร์หายได้ถ้าล้างข้อมูลเว็บ หน้านี้ให้เก็บเป็นไฟล์และเปิดไฟล์กลับมา */
export function BackupPage() {
  const { t } = useI18n();
  const { game, workspace, update } = useWorkspace();
  const [text, setText] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const json = () => JSON.stringify(workspace, null, 2);

  const read = (content: string): Workspace | null => {
    let value: unknown;
    try {
      value = JSON.parse(content);
    } catch {
      return null;
    }
    const own = workspaceSchema.safeParse(value);
    if (own.success) return own.data;
    // ไฟล์ที่สำรองจาก PS ก็ใช้ได้
    const profile = profileSchema.safeParse(value);
    return profile.success ? fromProfile(profile.data, game.characterIds) : null;
  };
  const apply = (content: string) => {
    const next = read(content);
    if (!next) return setResult({ ok: false, text: t('backupUnreadable') });
    if (!window.confirm(t('backupReplace'))) return;
    update(() => next);
    setText(null);
    setResult({ ok: true, text: t('backupLoaded') });
  };

  return (
    <main className="page">
      <h1>{t('navBackup')}</h1>
      <div className={profileStyles.sections}>
        <section>
          <h2>{t('exportTitle')}</h2>
          <p className={profileStyles.help}>{t('backupHelp')}</p>
          <button type="button" onClick={() => download('sptool-builds.json', json())}>{t('exportButton')}</button>
        </section>
        <section>
          <h2>{t('importTitle')}</h2>
          <label className={profileStyles.file}>
            <span>{t('importFile')}</span>
            {/* ล้างค่าตอนกด เพื่อให้เลือกไฟล์เดิมซ้ำได้ */}
            <input type="file" accept="application/json,.json" onClick={(event) => { event.currentTarget.value = ''; }} onChange={(event) => { void event.target.files?.[0]?.text().then(apply); }} />
          </label>
          {text === null ? <button type="button" onClick={() => setText(json())}>{t('editJson')}</button> : (
            <div className={profileStyles.json}>
              <label className="field">
                <span>{t('jsonText')}</span>
                <textarea rows={16} value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} />
              </label>
              <div className={profileStyles.jsonActions}>
                <button type="button" onClick={() => apply(text)}>{t('applyJson')}</button>
                <button type="button" onClick={() => setText(null)}>{t('closeJson')}</button>
              </div>
            </div>
          )}
          {result && <p role={result.ok ? 'status' : 'alert'} className={result.ok ? undefined : 'error'}>{result.text}</p>}
        </section>
        <section>
          <h2>{t('resetTitle')}</h2>
          <button type="button" onClick={() => { if (window.confirm(t('resetConfirm'))) update(() => emptyWorkspace(game.characterIds)); }}>{t('resetButton')}</button>
        </section>
      </div>
    </main>
  );
}
