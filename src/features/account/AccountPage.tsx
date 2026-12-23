import { useQuery } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { api } from '../../api/client';
import type { Account, AccountPatch } from '../../api/schemas';
import { NumberField, numberProblem } from '../../components/NumberField';
import { useI18n } from '../../i18n/i18n';
import { useSession } from '../connection/session';
import { CommandResult, usePlayerCommand } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';

function AccountForm({ uid, account }: { uid: string; account: Account }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<{ name?: string; gender?: Account['gender']; teamLevel?: string; worldLevel?: string }>({});
  const { name = account.name, gender = account.gender } = draft;
  const teamLevel = draft.teamLevel ?? String(account.teamLevel);
  const worldLevel = draft.worldLevel ?? String(account.worldLevel);
  const command = usePlayerCommand(uid, (session, patch: AccountPatch) => api.editAccount(session, uid, patch));

  const patch: AccountPatch = {};
  if (name.trim() !== account.name) patch.name = name.trim();
  if (gender !== account.gender) patch.gender = gender;
  if (Number(teamLevel) !== account.teamLevel) patch.teamLevel = Number(teamLevel);
  if (Number(worldLevel) !== account.worldLevel) patch.worldLevel = Number(worldLevel);
  const valid =
    name.trim() !== '' &&
    numberProblem(teamLevel, 1, account.limits.teamLevel) === null &&
    numberProblem(worldLevel, 1, account.limits.worldLevel) === null;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (valid && Object.keys(patch).length && !command.isPending) command.mutate(patch, { onSuccess: () => setDraft({}) });
  };

  return (
    <form className="sheet stack" onSubmit={submit} noValidate>
      <label className="field">
        <span>{t('playerName')}</span>
        <input value={name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </label>
      <label className="field">
        <span>{t('gender')}</span>
        <select value={gender} onChange={(event) => setDraft({ ...draft, gender: event.target.value as Account['gender'] })}>
          <option value="male">{t('gender_male')}</option>
          <option value="female">{t('gender_female')}</option>
        </select>
      </label>
      <div className="fields">
        <NumberField label={t('teamLevel')} value={teamLevel} min={1} max={account.limits.teamLevel} onChange={(value) => setDraft({ ...draft, teamLevel: value })} />
        <NumberField label={t('worldLevel')} value={worldLevel} min={1} max={account.limits.worldLevel} onChange={(value) => setDraft({ ...draft, worldLevel: value })} />
      </div>
      <CommandResult command={command} />
      <button type="submit" className="primary" disabled={!valid || !Object.keys(patch).length || command.isPending}>
        {command.isPending ? t('saving') : t('saveFor', { uid })}
      </button>
    </form>
  );
}

function AccountLoader({ uid }: { uid: string }) {
  const { session, needsToken } = useSession();
  const account = useQuery({
    enabled: !needsToken,
    queryKey: ['account', session.baseUrl, uid],
    queryFn: ({ signal }) => api.account(session, uid, signal),
    refetchOnMount: 'always',
  });
  return <QueryView query={account}>{(data) => <AccountForm uid={uid} account={data} />}</QueryView>;
}

export function AccountPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navAccount')}>{(uid) => <AccountLoader uid={uid} />}</PlayerPage>;
}
