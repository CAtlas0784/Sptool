import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../../api/client';
import type { Player } from '../../api/schemas';
import { errorText, useI18n } from '../../i18n/i18n';
import { useSession } from '../connection/session';
import { useGrants } from '../grants/GrantProvider';
import styles from './players.module.css';

export function usePlayers() {
  const { session, needsToken } = useSession();
  return useQuery({
    enabled: !needsToken,
    queryKey: ['players', session.baseUrl],
    queryFn: ({ signal }) => api.players(session, signal),
    refetchInterval: 15_000,
  });
}

export function OnlineMark({ player }: { player: Player }) {
  const { t } = useI18n();
  return (
    <span className={player.online ? styles.online : styles.offline}>
      {player.online ? '●' : '○'} {t(player.online ? 'online' : 'offline')}
    </span>
  );
}

export function PlayerSelect() {
  const { t } = useI18n();
  const { needsToken } = useSession();
  const players = usePlayers();
  const { uid, selectPlayer, locked } = useGrants();
  const list = players.data ?? [];
  const selected = list.find((player) => player.uid === uid);
  // มีผู้เล่นคนเดียวไม่ต้องให้เลือก
  const only = list.length === 1 ? list[0]?.uid : undefined;
  useEffect(() => {
    if (only && !uid && !locked) selectPlayer(only);
  }, [only, uid, locked, selectPlayer]);

  return (
    <div className={styles.picker}>
      <label className={styles.label}>
        <span>{t('player')}</span>
        <select value={uid ?? ''} disabled={locked} onChange={(event) => selectPlayer(event.target.value || null)}>
          <option value="">
            {players.isLoading ? t('loading') : t(players.isSuccess && !list.length ? 'noPlayers' : 'choosePlayer')}
          </option>
          {uid && !selected && <option value={uid}>{uid} ({t('playerMissing')})</option>}
          {list.map((player) => (
            <option key={player.uid} value={player.uid}>
              {player.uid}{player.name ? ` ${player.name}` : ''} ({t(player.online ? 'online' : 'offline')})
            </option>
          ))}
        </select>
      </label>
      {players.isError && !needsToken && (
        <p role="alert" className="error">
          {errorText(players.error, t)} <button type="button" onClick={() => players.refetch()}>{t('retry')}</button>
        </p>
      )}
    </div>
  );
}
