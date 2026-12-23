import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import type { Roster } from '../../api/schemas';
import { itemName, useI18n } from '../../i18n/i18n';
import { CatalogBrowser } from '../catalog/CatalogBrowser';
import { CatalogCard } from '../catalog/CatalogCard';
import { useStatus } from '../connection/session';
import { CommandResult, usePlayerCommand, useRoster } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './characters.module.css';
import { useFavorites } from './favorites';

function AddCharacter({ uid, roster }: { uid: string; roster: Roster }) {
  const { t, lang } = useI18n();
  const command = usePlayerCommand(uid, (session, id: number) => api.addCharacter(session, uid, id));
  return (
    <section>
      <h1>{t('addCharacter')}</h1>
      <CommandResult command={command} />
      <CatalogBrowser
        types={['character']}
        localTypes={['character']}
        renderItem={(item) => {
          const owned = roster.characters.some((character) => character.id === item.id);
          return (
            <CatalogCard
              item={item}
              label={t('addCharacterNamed', { name: itemName(item, lang), id: item.id })}
              note={owned ? t('owned') : undefined}
              disabled={owned || !item.enabled || command.isPending}
              onClick={() => command.mutate(item.id)}
            />
          );
        }}
      />
    </section>
  );
}

function MaxAll({ uid, count }: { uid: string; count: number }) {
  const { t } = useI18n();
  const command = usePlayerCommand<null>(uid, (session) => api.maxCharacters(session, uid));
  return (
    <>
      <button
        type="button"
        disabled={command.isPending || count === 0}
        onClick={() => window.confirm(t('maxAllConfirm', { count, uid })) && command.mutate(null)}
      >
        {t('maxAll')}
      </button>
      <CommandResult command={command} />
    </>
  );
}

function RosterView({ uid, roster }: { uid: string; roster: Roster }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const canMaxAll = useStatus().data?.features.includes('characters-max');
  const { favorites, toggle } = useFavorites();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');

  const q = text.trim().toLowerCase();
  const shown = roster.characters
    .filter(({ id, name }) => [String(id), name?.th, name?.en].some((value) => value?.toLowerCase().includes(q)))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)));

  if (adding) {
    return (
      <>
        <button type="button" className={styles.back} onClick={() => setAdding(false)}>{t('backToList')}</button>
        <AddCharacter uid={uid} roster={roster} />
      </>
    );
  }
  return (
    <>
      <h1>{t('allCharacters', { count: roster.characters.length })}</h1>
      <div className={styles.tools}>
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={t('search')} aria-label={t('search')} />
        <button type="button" onClick={() => setAdding(true)}>+ {t('addCharacter')}</button>
        {canMaxAll && <MaxAll uid={uid} count={roster.characters.length} />}
        <Link to="/characters" className="button">{t('backToBoard')}</Link>
      </div>
      {roster.characters.length === 0 && <p className="notice">{t('charactersEmpty')}</p>}
      {roster.characters.length > 0 && shown.length === 0 && <p className="notice">{t('noResults', { q: text.trim() })}</p>}
      {shown.length > 0 && <ul className="tray">
        {shown.map((character) => {
          const favorite = favorites.includes(character.id);
          return (
            <li key={character.id}>
              <CatalogCard
                item={{ ...character, type: 'character' }}
                label={`${itemName(character, lang)} ID ${character.id}`}
                note={`${t('level')} ${character.level}`}
                onClick={() => navigate(`/characters/${character.id}`)}
              />
              <button
                type="button"
                className={styles.star}
                aria-pressed={favorite}
                aria-label={t('favorite', { name: itemName(character, lang) })}
                onClick={() => toggle(character.id)}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M12 3.5 14.6 9l6 .8-4.4 4.2 1.1 6L12 17.100l-5.300 2.900 1.100-6L3.400 9.800l6-.8Z" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>}
    </>
  );
}

function Characters({ uid }: { uid: string }) {
  return <QueryView query={useRoster(uid)}>{(roster) => <RosterView uid={uid} roster={roster} />}</QueryView>;
}

/** รายชื่อทั้งหมด การแก้ทีละตัวอยู่ที่หน้าปั้นบิลด์ */
export function CharactersPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navCharacters')} bare className="page">{(uid) => <Characters uid={uid} />}</PlayerPage>;
}
