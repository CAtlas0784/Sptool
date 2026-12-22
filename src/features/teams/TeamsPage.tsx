import { useQuery } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { api } from '../../api/client';
import type { Roster, Team, TeamPatch, Teams } from '../../api/schemas';
import { ItemImage } from '../../components/ItemImage';
import { itemName, useI18n } from '../../i18n/i18n';
import { useSession } from '../connection/session';
import { CommandResult, usePlayerCommand, useRoster } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './teams.module.css';

function TeamForm({ uid, team, active, size, roster }: { uid: string; team: Team; active: boolean; size: number; roster: Roster }) {
  const { t, lang } = useI18n();
  const [draft, setDraft] = useState<{ name?: string; slots?: (number | null)[] }>({});
  const name = draft.name ?? team.name;
  const slots = draft.slots ?? Array.from({ length: size }, (_, index) => team.characterIds[index] ?? null);
  const command = usePlayerCommand(uid, (session, patch: TeamPatch) => api.editTeam(session, uid, team.id, patch));

  const characterIds = slots.filter((id) => id !== null);
  const patch: TeamPatch = {};
  if (name.trim() !== team.name) patch.name = name.trim();
  if (characterIds.join() !== team.characterIds.join()) patch.characterIds = characterIds;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (Object.keys(patch).length && characterIds.length && !command.isPending) command.mutate(patch, { onSuccess: () => setDraft({}) });
  };

  return (
    <form className={styles.team} onSubmit={submit} aria-label={t('team', { id: team.id })}>
      <h2>{t('team', { id: team.id })}{active && <span className={styles.active}> ● {t('activeTeam')}</span>}</h2>
      <label className="field">
        <span>{t('teamName')}</span>
        <input value={name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </label>
      <div className={styles.slots}>
        {slots.map((id, index) => (
          <label key={index} className={styles.slot}>
            <span className={styles.art}>{id !== null && <ItemImage key={id} type="character" id={id} />}</span>
            <span>{t('slot', { slot: index + 1 })}</span>
            <select
              value={id ?? ''}
              onChange={(event) =>
                setDraft({ ...draft, slots: slots.map((old, at) => (at === index ? Number(event.target.value) || null : old)) })}
            >
              <option value="">{t('emptySlot')}</option>
              {id !== null && !roster.characters.some((character) => character.id === id) && <option value={id}>ID {id}</option>}
              {roster.characters.map((character) => (
                <option key={character.id} value={character.id} disabled={character.id !== id && slots.includes(character.id)}>
                  {itemName(character, lang)} · {t('level')} {character.level}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <CommandResult command={command} />
      <div className={styles.actions}>
        <button type="submit" className="primary" disabled={!Object.keys(patch).length || !characterIds.length || command.isPending}>
          {command.isPending ? t('saving') : t('save')}
        </button>
        {!active && (
          <button type="button" disabled={command.isPending || !team.characterIds.length} onClick={() => command.mutate({ active: true })}>
            {t('useTeam')}
          </button>
        )}
      </div>
    </form>
  );
}

function TeamsView({ uid, teams }: { uid: string; teams: Teams }) {
  const { t } = useI18n();
  return (
    <QueryView query={useRoster(uid)}>
      {(roster) =>
        teams.teams.length === 0 ? <p className="notice">{t('noTeams')}</p> : (
          teams.teams.map((team) => (
            <TeamForm key={team.id} uid={uid} team={team} active={team.id === teams.activeTeamId} size={teams.maxMembers} roster={roster} />
          ))
        )}
    </QueryView>
  );
}

function TeamsLoader({ uid }: { uid: string }) {
  const { session, needsToken } = useSession();
  const teams = useQuery({
    enabled: !needsToken,
    queryKey: ['teams', session.baseUrl, uid],
    queryFn: ({ signal }) => api.teams(session, uid, signal),
    refetchOnMount: 'always',
  });
  return <QueryView query={teams}>{(data) => <TeamsView uid={uid} teams={data} />}</QueryView>;
}

export function TeamsPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navTeams')}>{(uid) => <TeamsLoader uid={uid} />}</PlayerPage>;
}
