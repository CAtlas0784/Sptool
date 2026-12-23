import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { elementColor } from '../../components/elementColor';
import { itemName, useI18n } from '../../i18n/i18n';
import type { MessageKey } from '../../i18n/messages';
import { still } from '../../motion/motion';
import { SmoothLink } from '../../motion/SmoothLink';
import { useFly } from '../../motion/useFly';
import { autoBuild, maxOut } from '../../workspace/autoBuild';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { buildOf, withBuild, type Build } from '../../workspace/workspace';
import { CatalogCard } from '../catalog/CatalogCard';
import styles from './characters.module.css';
import { useFavorites } from './favorites';

/** รายชื่อทั้งหมด การแก้ทีละตัวอยู่ที่หน้าปั้นบิลด์ */
export function CharactersPage() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const fly = useFly();
  const { game, workspace, update } = useWorkspace();
  const { favorites, toggle } = useFavorites();
  const [text, setText] = useState('');

  const q = text.trim().toLowerCase();
  const shown = game.characterIds
    .map((id) => game.named(id, 'character'))
    .filter(({ id, name }) => [String(id), name?.th, name?.en].some((value) => value?.toLowerCase().includes(q)))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)));

  const count = game.characterIds.length;
  const editAll = (question: MessageKey, change: (build: Build) => Build) => {
    if (!window.confirm(t(question, { count }))) return;
    update((all) => game.characterIds.reduce((next, id) => {
      const build = buildOf(next, id);
      const changed = change(build);
      return changed === build ? next : withBuild(next, changed);
    }, all));
  };

  return (
    <main className="page">
      <h1>{t('allCharacters', { count })}</h1>
      <div className={styles.tools}>
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={t('search')} aria-label={t('search')} />
        <button type="button" onClick={() => editAll('autoAllConfirm', (build) => autoBuild(game.gear, game.metas[build.id], build) ?? build)}>{t('autoAll')}</button>
        <button type="button" onClick={() => editAll('maxAllConfirm', (build) => maxOut(game.gear, game.metas[build.id], build))}>{t('maxAll')}</button>
        <SmoothLink to="/characters" className="button">{t('backToBoard')}</SmoothLink>
      </div>
      {shown.length === 0 && <p className="notice">{t('noResults', { q: text.trim() })}</p>}
      <ul className="tray">
        {shown.map((character) => {
          const favorite = favorites.includes(character.id);
          const name = itemName(character, lang);
          return (
            <li key={character.id}>
              <CatalogCard
                item={{ ...character, type: 'character' }}
                label={`${name} ID ${character.id}`}
                note={`${t('level')} ${buildOf(workspace, character.id).level}`}
                onClick={(event) => (still() ? navigate(`/characters/${character.id}`) : fly(event.currentTarget.querySelector('img') ?? event.currentTarget, character.id, elementColor(game.metas[character.id]?.element)))}
              />
              <button type="button" className={styles.star} aria-pressed={favorite} aria-label={t('favorite', { name })} onClick={() => toggle(character.id)}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M12 3.5 14.6 9l6 .8-4.4 4.2 1.1 6-5.300-2.900-5.300 2.900 1.100-6L3.400 9.800l6-.8Z" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
