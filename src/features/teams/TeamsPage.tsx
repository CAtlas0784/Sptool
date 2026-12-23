import { useState } from 'react';
import { Art } from '../../components/Art';
import { images } from '../../components/images';
import { itemName, useI18n } from '../../i18n/i18n';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { TEAM_SIZE, withTeam, type Team } from '../../workspace/workspace';
import styles from './teams.module.css';

/** แถวชี้ตัว: คนในทีมยืนตามลำดับช่อง กดหน้าในแถวล่างเพื่อเรียกเข้าหรือให้ออกจากแถว */
function LineUp({ team, active }: { team: Team; active: boolean }) {
  const { t, lang } = useI18n();
  const { game, update } = useWorkspace();
  // ช่องว่างกลางแถวอยู่แค่ในหน้านี้ ข้อมูลทีมเก็บเฉพาะคนที่มี
  const [slots, setSlots] = useState<(number | null)[]>(() => Array.from({ length: TEAM_SIZE }, (_, index) => team.characterIds[index] ?? null));
  const nameOf = (id: number) => itemName(game.named(id, 'character'), lang);
  const place = (index: number, id: number | null) => {
    const next = slots.map((old, at) => (at === index ? id : old));
    setSlots(next);
    update((all) => withTeam(all, { ...team, characterIds: next.filter((entry) => entry !== null) }));
  };

  return (
    <div className={styles.team} role="group" aria-label={t('team', { id: team.id })}>
      <div className={styles.wall} style={{ gridTemplateColumns: `repeat(${TEAM_SIZE}, minmax(0, 1fr))` }}>
        {slots.map((id, index) => (
          <div key={index} className={styles.place} data-empty={id === null}>
            {id !== null && <Art key={id} className={styles.figure} sources={[images.full(id), images.bust(id), images.head(id)]} />}
            <label className={`sheet ${styles.plate}`}>
              <span className="visually-hidden">{t('slot', { slot: index + 1 })}</span>
              <span className={styles.number} aria-hidden="true">{index + 1}</span>
              <select value={id ?? ''} onChange={(event) => place(index, Number(event.target.value) || null)}>
                <option value="">{t('emptySlot')}</option>
                {[...new Set([...game.characterIds, ...(id === null ? [] : [id])])].map((entry) => (
                  <option key={entry} value={entry} disabled={entry !== id && slots.includes(entry)}>{nameOf(entry)}</option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>
      <ul className={styles.bench} aria-label={t('bench')}>
        {game.characterIds.map((id) => {
          const at = slots.indexOf(id);
          const free = slots.indexOf(null);
          return (
            <li key={id}>
              <button type="button" aria-pressed={at >= 0} aria-label={nameOf(id)} title={nameOf(id)} disabled={at < 0 && free < 0} onClick={() => place(at >= 0 ? at : free, at >= 0 ? null : id)}>
                <Art sources={[images.head(id), images.bust(id)]} />
                {at >= 0 && <span>{at + 1}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className={styles.actions}>
        <label className="field">
          <span>{t('teamName')}</span>
          <input value={team.name} onChange={(event) => update((all) => withTeam(all, { ...team, name: event.target.value }))} />
        </label>
        {active ? <strong>● {t('activeTeam')}</strong> : (
          <button type="button" className="primary" disabled={!team.characterIds.length} onClick={() => update((all) => ({ ...withTeam(all, team), activeTeamId: team.id }))}>
            {t('useTeam')}
          </button>
        )}
      </div>
    </div>
  );
}

export function TeamsPage() {
  const { t } = useI18n();
  const { workspace } = useWorkspace();
  const [chosen, setChosen] = useState(workspace.activeTeamId);
  const team = workspace.teams.find(({ id }) => id === chosen) ?? workspace.teams[0];
  if (!team) return null;
  return (
    <main className={styles.page}>
      <h1 className="visually-hidden">{t('navTeams')}</h1>
      <div className={styles.tabs} role="group" aria-label={t('navTeams')}>
        {workspace.teams.map(({ id }) => {
          const active = id === workspace.activeTeamId;
          return (
            <button key={id} type="button" aria-label={`${t('team', { id })}${active ? ` ● ${t('activeTeam')}` : ''}`} aria-pressed={id === team.id} onClick={() => setChosen(id)}>
              {id === team.id ? t('team', { id }) : id}{active && <span> ● {t('activeTeam')}</span>}
            </button>
          );
        })}
      </div>
      <LineUp key={team.id} team={team} active={team.id === workspace.activeTeamId} />
    </main>
  );
}
