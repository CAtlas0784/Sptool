import { useState, type SubmitEvent } from 'react';
import { api } from '../../api/client';
import type { Character, CharacterPatch, Roster } from '../../api/schemas';
import { NumberField, numberProblem } from '../../components/NumberField';
import { itemName, useI18n } from '../../i18n/i18n';
import { CatalogBrowser } from '../catalog/CatalogBrowser';
import { CatalogCard } from '../catalog/CatalogCard';
import { useStatus } from '../connection/session';
import { CommandResult, usePlayerCommand, useRoster } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './characters.module.css';
import { useFavorites } from './favorites';

type Draft = {
  level?: string;
  breakLevel?: string;
  motiveId?: string | null;
  equipmentIds?: string[];
  talents?: Record<number, string>;
};

function Editor({ uid, roster, character }: { uid: string; roster: Roster; character: Character }) {
  const { t, lang } = useI18n();
  const { limits } = roster;
  // เก็บเฉพาะค่าที่ผู้ใช้แก้ ที่เหลือตาม PS เสมอ จะได้ไม่บันทึกค่าเก่าทับเมื่อข้อมูลเปลี่ยนระหว่างเปิดฟอร์มค้างไว้
  const [draft, setDraft] = useState<Draft>({});
  const edit = (change: Draft) => setDraft({ ...draft, ...change });
  const level = draft.level ?? String(character.level);
  const breakLevel = draft.breakLevel ?? String(character.breakLevel);
  const motiveId = draft.motiveId === undefined ? character.motiveId : draft.motiveId;
  const equipmentIds = draft.equipmentIds ?? character.equipmentIds;
  const talents = character.talents.map((talent) => ({ ...talent, level: draft.talents?.[talent.id] ?? String(talent.level) }));
  const command = usePlayerCommand(uid, (session, patch: CharacterPatch) => api.editCharacter(session, uid, character.id, patch));

  const wearer = (uniqueId: string) => {
    const other = roster.characters.find(
      (entry) => entry.id !== character.id && (entry.motiveId === uniqueId || entry.equipmentIds.includes(uniqueId)),
    );
    return other ? ` (${t('wornBy', { name: itemName(other, lang) })})` : '';
  };

  // ส่งเฉพาะค่าที่เปลี่ยน จะได้ไม่เขียนทับสิ่งที่เกมเพิ่งแก้
  const patch: CharacterPatch = {};
  if (Number(level) !== character.level) patch.level = Number(level);
  if (Number(breakLevel) !== character.breakLevel) patch.breakLevel = Number(breakLevel);
  if (motiveId !== character.motiveId) patch.motiveId = motiveId;
  if ([...equipmentIds].sort().join() !== [...character.equipmentIds].sort().join()) patch.equipmentIds = equipmentIds;
  const changedTalents = talents.filter(({ level: value }, index) => Number(value) !== character.talents[index]?.level);
  if (changedTalents.length) patch.talents = changedTalents.map((talent) => ({ id: talent.id, level: Number(talent.level) }));
  const valid =
    numberProblem(level, 1, limits.level) === null &&
    numberProblem(breakLevel, 0, limits.breakLevel) === null &&
    talents.every((talent) => numberProblem(talent.level, 0, limits.talent) === null);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (valid && Object.keys(patch).length && !command.isPending) command.mutate(patch, { onSuccess: () => setDraft({}) });
  };

  return (
    <form className={styles.editor} onSubmit={submit} noValidate>
      <h2>{itemName(character, lang)}</h2>
      <div className="fields">
        <NumberField label={t('level')} value={level} min={1} max={limits.level} onChange={(value) => edit({ level: value })} />
        <NumberField label={t('breakLevel')} value={breakLevel} min={0} max={limits.breakLevel} onChange={(value) => edit({ breakLevel: value })} />
      </div>
      <label className="field">
        <span>{t('motive')}</span>
        <select value={motiveId ?? ''} onChange={(event) => edit({ motiveId: event.target.value || null })}>
          <option value="">{t('none')}</option>
          {roster.motives.map((motive) => (
            <option key={motive.uniqueId} value={motive.uniqueId}>
              {itemName(motive, lang)} · {t('level')} {motive.level}{wearer(motive.uniqueId)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={styles.equipment}>
        <legend>{t('equipment')}</legend>
        {roster.equipment.length === 0 && <p>{t('noEquipment')}</p>}
        {roster.equipment.map((item) => (
          <label key={item.uniqueId}>
            <input
              type="checkbox"
              checked={equipmentIds.includes(item.uniqueId)}
              onChange={(event) =>
                edit({
                  equipmentIds: event.target.checked
                    ? [...equipmentIds, item.uniqueId]
                    : equipmentIds.filter((entry) => entry !== item.uniqueId),
                })}
            />
            <span>{itemName(item, lang)}{wearer(item.uniqueId)}</span>
          </label>
        ))}
      </fieldset>
      {talents.length > 0 && (
        <fieldset className={styles.equipment}>
          <legend>{t('talents')}</legend>
          <div className="fields">
            {talents.map((talent) => (
              <NumberField
                key={talent.id}
                label={itemName(talent, lang)}
                value={talent.level}
                min={0}
                max={limits.talent}
                onChange={(value) => edit({ talents: { ...draft.talents, [talent.id]: value } })}
              />
            ))}
          </div>
        </fieldset>
      )}
      <CommandResult command={command} />
      <button type="submit" className={`primary ${styles.save}`} disabled={!valid || !Object.keys(patch).length || command.isPending}>
        {command.isPending ? t('saving') : `${t('save')} · ${uid}`}
      </button>
    </form>
  );
}

function AddCharacter({ uid, roster }: { uid: string; roster: Roster }) {
  const { t, lang } = useI18n();
  const command = usePlayerCommand(uid, (session, id: number) => api.addCharacter(session, uid, id));
  return (
    <section className={styles.editor}>
      <h2>{t('addCharacter')} · {uid}</h2>
      <CommandResult command={command} />
      <div><CatalogBrowser
        types={['character']}
        localTypes={['character']}
        renderItem={(item) => {
          const owned = roster.characters.some((character) => character.id === item.id);
          return (
            <CatalogCard
              item={item}
              label={t('addCharacterNamed', { name: itemName(item, lang), id: item.id })}
              note={owned ? t('owned') : item.enabled ? undefined : t('itemDisabled')}
              disabled={owned || !item.enabled || command.isPending}
              onClick={() => command.mutate(item.id)}
            />
          );
        }}
      /></div>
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
  const canMaxAll = useStatus().data?.features.includes('characters-max');
  const { favorites, toggle } = useFavorites();
  const [open, setOpen] = useState<number | 'add' | null>(null);
  const [text, setText] = useState('');

  const q = text.trim().toLowerCase();
  const shown = roster.characters
    .filter(({ id, name }) => [String(id), name?.th, name?.en].some((value) => value?.toLowerCase().includes(q)))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)));
  const selected = roster.characters.find((character) => character.id === open);

  return (
    <div className={styles.layout} data-open={open !== null}>
      <section className={styles.list}>
        <button type="button" onClick={() => setOpen('add')} aria-pressed={open === 'add'}>+ {t('addCharacter')}</button>
        {canMaxAll && <MaxAll uid={uid} count={roster.characters.length} />}
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={t('search')} aria-label={t('search')} />
        {roster.characters.length === 0 && <p className="notice">{t('charactersEmpty')}</p>}
        {roster.characters.length > 0 && shown.length === 0 && <p className="notice">{t('noResults', { q: text.trim() })}</p>}
        <ul>
          {shown.map((character) => {
            const favorite = favorites.includes(character.id);
            return (
              <li key={character.id} className={styles.entry}>
                <CatalogCard
                  item={{ ...character, type: 'character' }}
                  label={`${itemName(character, lang)} ID ${character.id}`}
                  note={`${t('level')} ${character.level}`}
                  selected={open === character.id}
                  onClick={() => setOpen(character.id)}
                />
                <button
                  type="button"
                  className={styles.star}
                  aria-pressed={favorite}
                  aria-label={t('favorite', { name: itemName(character, lang) })}
                  onClick={() => toggle(character.id)}
                >
                  {favorite ? '★' : '☆'}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <div className={styles.detail}>
        {open !== null && <button type="button" className={styles.back} onClick={() => setOpen(null)}>← {t('backToList')}</button>}
        {open === 'add' && <AddCharacter uid={uid} roster={roster} />}
        {selected && <Editor key={selected.id} uid={uid} roster={roster} character={selected} />}
        {open === null && roster.characters.length > 0 && <p className="notice">{t('characterPick')}</p>}
      </div>
    </div>
  );
}

function Characters({ uid }: { uid: string }) {
  return <QueryView query={useRoster(uid)}>{(roster) => <RosterView uid={uid} roster={roster} />}</QueryView>;
}

export function CharactersPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navCharacters')} className={styles.page}>{(uid) => <Characters uid={uid} />}</PlayerPage>;
}
