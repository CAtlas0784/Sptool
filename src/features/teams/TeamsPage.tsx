import { useState, type SubmitEvent } from 'react';
import { api } from '../../api/client';
import type { Roster, Team, TeamPatch, Teams } from '../../api/schemas';
import { Art } from '../../components/Art';
import { images } from '../../components/images';
import { itemName, useI18n } from '../../i18n/i18n';
import { CommandResult, usePlayerCommand, useRoster, useTeams } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './teams.module.css';

/** แถวชี้ตัว: คนในทีมยืนตามลำดับช่อง กดหน้าในแถวล่างเพื่อเรียกเข้าหรือให้ออกจากแถว */
function LineUp({ uid, team, active, size, roster }: { uid: string; team: Team; active: boolean; size: number; roster: Roster }) {
  const { t, lang } = useI18n();
  const [draft, setDraft] = useState<{ name?: string; slots?: (number | null)[] }>({});
  const name = draft.name ?? team.name;
  const slots = draft.slots ?? Array.from({ length: size }, (_, index) => team.characterIds[index] ?? null);
  const command = usePlayerCommand(uid, (session, patch: TeamPatch) => api.editTeam(session, uid, team.id, patch));

  const characterIds = slots.filter((id) => id !== null);
  const patch: TeamPatch = {};
  if (name.trim() !== team.name) patch.name = name.trim();
  if (characterIds.join() !== team.characterIds.join()) patch.characterIds = characterIds;

  const place = (index: number, id: number | null) => setDraft({ ...draft, slots: slots.map((old, at) => (at === index ? id : old)) });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (Object.keys(patch).length && characterIds.length && !command.isPending) command.mutate(patch, { onSuccess: () => setDraft({}) });
  };

  return (
    <form className={styles.team} onSubmit={submit} aria-label={t('team', { id: team.id })}>
      <div className={styles.wall} style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {slots.map((id, index) => {
          const character = roster.characters.find((entry) => entry.id === id);
          return (
            <div key={index} className={styles.place} data-empty={id === null}>
              {id !== null && <Art key={id} className={styles.figure} sources={[images.full(id), images.bust(id), images.head(id)]} />}
              <label className={`sheet ${styles.plate}`}>
                <span className="visually-hidden">{t('slot', { slot: index + 1 })}</span>
                <span className={styles.number} aria-hidden="true">{index + 1}</span>
                <select value={id ?? ''} onChange={(event) => place(index, Number(event.target.value) || null)}>
                  <option value="">{t('emptySlot')}</option>
                  {id !== null && !character && <option value={id}>ID {id}</option>}
                  {roster.characters.map((entry) => (
                    <option key={entry.id} value={entry.id} disabled={entry.id !== id && slots.includes(entry.id)}>{itemName(entry, lang)}</option>
                  ))}
                </select>
              </label>
            </div>
          );
        })}
      </div>
      <ul className={styles.bench} aria-label={t('bench')}>
        {roster.characters.map((character) => {
          const at = slots.indexOf(character.id);
          const free = slots.indexOf(null);
          return (
            <li key={character.id}>
              <button
                type="button"
                aria-pressed={at >= 0}
                aria-label={itemName(character, lang)}
                title={itemName(character, lang)}
                disabled={at < 0 && free < 0}
                onClick={() => place(at >= 0 ? at : free, at >= 0 ? null : character.id)}
              >
                <Art sources={[images.head(character.id), images.bust(character.id)]} />
                {at >= 0 && <span>{at + 1}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className={styles.actions}>
        <label className="field">
          <span>{t('teamName')}</span>
          <input value={name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <CommandResult command={command} />
        {active ? <strong>● {t('activeTeam')}</strong> : (
          <button type="button" disabled={command.isPending || !team.characterIds.length} onClick={() => command.mutate({ active: true })}>
            {t('useTeam')}
          </button>
        )}
        <button type="submit" className="primary" disabled={!Object.keys(patch).length || !characterIds.length || command.isPending}>
          {command.isPending ? t('saving') : t('saveFor', { uid })}
        </button>
      </div>
    </form>
  );
}

function TeamsView({ uid, teams, roster }: { uid: string; teams: Teams; roster: Roster }) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState(teams.activeTeamId);
  const team = teams.teams.find(({ id }) => id === chosen) ?? teams.teams[0];
  if (!team) return <div className="page"><h1>{t('navTeams')}</h1><p className="notice">{t('noTeams')}</p></div>;
  return (
    <div className={styles.page}>
      <h1 className="visually-hidden">{t('navTeams')}</h1>
      <div className={styles.tabs} role="group" aria-label={t('navTeams')}>
        {teams.teams.map(({ id }) => (
          <button key={id} type="button" aria-label={`${t('team', { id })}${id === teams.activeTeamId ? ` ● ${t('activeTeam')}` : ''}`} aria-pressed={id === team.id} onClick={() => setChosen(id)}>
            {id === team.id || teams.teams.length <= 4 ? t('team', { id }) : id}{id === teams.activeTeamId && <span> ● {t('activeTeam')}</span>}
          </button>
        ))}
      </div>
      <LineUp key={team.id} uid={uid} team={team} active={team.id === teams.activeTeamId} size={teams.maxMembers} roster={roster} />
    </div>
  );
}

function TeamsLoader({ uid }: { uid: string }) {
  const teams = useTeams(uid);
  const roster = useRoster(uid);
  return (
    <QueryView query={teams}>
      {(data) => <QueryView query={roster}>{(characters) => <TeamsView uid={uid} teams={data} roster={characters} />}</QueryView>}
    </QueryView>
  );
}

export function TeamsPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navTeams')} bare className={styles.main}>{(uid) => <TeamsLoader uid={uid} />}</PlayerPage>;
}
