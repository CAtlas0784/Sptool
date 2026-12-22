import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type SubmitEvent } from 'react';
import { api } from '../../api/client';
import type { Character, CharacterPatch, Delivery, Roster } from '../../api/schemas';
import { errorText, itemName, useI18n } from '../../i18n/i18n';
import { CatalogBrowser } from '../catalog/CatalogBrowser';
import { CatalogCard } from '../catalog/CatalogCard';
import { NeedsToken } from '../connection/NeedsToken';
import { useSession } from '../connection/session';
import { useGrants } from '../grants/GrantProvider';
import { grantOutcome } from '../grants/outcome';
import styles from './characters.module.css';

/** คำสั่งที่แก้ตัวละคร โหลดข้อมูลใหม่ทุกครั้งที่จบ รวมถึงตอนที่ไม่รู้ผล */
function useCharacterCommand<T>(uid: string, run: (input: T) => Promise<{ delivery: Delivery }>) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['roster', session.baseUrl, uid] }),
  });
}

function CommandResult({ command }: { command: { data: { delivery: Delivery } | undefined; error: Error | null } }) {
  const { t } = useI18n();
  if (command.error) {
    return (
      <p role="alert" className="error">
        {errorText(command.error, t)}
        {grantOutcome(command.error) === 'unknown' && <><br />{t('saveUnknown')}</>}
      </p>
    );
  }
  return <p role="status">{command.data && `✓ ${t(`delivery_${command.data.delivery}`)}`}</p>;
}

function LevelField({ label, value, min, max, onChange }: {
  label: string; value: string; min: number; max: number | null; onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  const problemId = useId();
  const problem = levelProblem(value, min, max);
  return (
    <div>
      <label className={styles.field}>
        <span>{label}{max !== null && ` (${t('levelTooHigh', { max })})`}</span>
        <input
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value.trim())}
          aria-invalid={problem !== null}
          aria-describedby={problem ? problemId : undefined}
        />
      </label>
      {problem && (
        <p id={problemId} className="error">
          {problem === 'invalid' ? t('levelInvalid', { min }) : t('levelTooHigh', { max: max ?? '' })}
        </p>
      )}
    </div>
  );
}

function levelProblem(text: string, min: number, max: number | null) {
  if (!/^\d+$/.test(text) || Number(text) < min) return 'invalid';
  return max !== null && Number(text) > max ? 'too-high' : null;
}

function Editor({ uid, roster, character }: { uid: string; roster: Roster; character: Character }) {
  const { t, lang } = useI18n();
  const { session } = useSession();
  const [level, setLevel] = useState(String(character.level));
  const [breakLevel, setBreakLevel] = useState(String(character.breakLevel));
  const [motiveId, setMotiveId] = useState(character.motiveId);
  const [equipmentIds, setEquipmentIds] = useState(character.equipmentIds);
  const command = useCharacterCommand(uid, (patch: CharacterPatch) => api.editCharacter(session, uid, character.id, patch));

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
  const valid =
    levelProblem(level, 1, roster.limits.level) === null && levelProblem(breakLevel, 0, roster.limits.breakLevel) === null;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (valid && Object.keys(patch).length && !command.isPending) command.mutate(patch);
  };

  return (
    <form className={styles.editor} onSubmit={submit} noValidate>
      <h2>{itemName(character, lang)}</h2>
      <div className={styles.levels}>
        <LevelField label={t('level')} value={level} min={1} max={roster.limits.level} onChange={setLevel} />
        <LevelField label={t('breakLevel')} value={breakLevel} min={0} max={roster.limits.breakLevel} onChange={setBreakLevel} />
      </div>
      <label className={styles.field}>
        <span>{t('motive')}</span>
        <select value={motiveId ?? ''} onChange={(event) => setMotiveId(event.target.value || null)}>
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
                setEquipmentIds(
                  event.target.checked ? [...equipmentIds, item.uniqueId] : equipmentIds.filter((entry) => entry !== item.uniqueId),
                )}
            />
            <span>{itemName(item, lang)}{wearer(item.uniqueId)}</span>
          </label>
        ))}
      </fieldset>
      <CommandResult command={command} />
      <button type="submit" className="primary" disabled={!valid || !Object.keys(patch).length || command.isPending}>
        {command.isPending ? t('saving') : `${t('save')} · ${uid}`}
      </button>
    </form>
  );
}

function AddCharacter({ uid, roster }: { uid: string; roster: Roster }) {
  const { t, lang } = useI18n();
  const { session } = useSession();
  const command = useCharacterCommand(uid, (id: number) => api.addCharacter(session, uid, id));
  return (
    <section className={styles.editor}>
      <h2>{t('addCharacter')} · {uid}</h2>
      <CommandResult command={command} />
      <CatalogBrowser
        types={['character']}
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
      />
    </section>
  );
}

function RosterView({ uid }: { uid: string }) {
  const { t, lang } = useI18n();
  const { session, needsToken } = useSession();
  const [open, setOpen] = useState<number | 'add' | null>(null);
  const roster = useQuery({
    enabled: !needsToken,
    queryKey: ['roster', session.baseUrl, uid],
    queryFn: ({ signal }) => api.roster(session, uid, signal),
    refetchOnMount: 'always',
  });

  if (needsToken) return <NeedsToken />;
  if (roster.isPending) return <p role="status" className="notice">{t('loading')}</p>;
  if (!roster.data) {
    return (
      <div role="alert" className="notice">
        <p className="error">{errorText(roster.error, t)}</p>
        <button type="button" onClick={() => roster.refetch()}>{t('retry')}</button>
      </div>
    );
  }

  const { characters } = roster.data;
  const selected = characters.find((character) => character.id === open);
  return (
    <div className={styles.layout} data-open={open !== null}>
      <section className={styles.list}>
        <button type="button" onClick={() => setOpen('add')} aria-pressed={open === 'add'}>+ {t('addCharacter')}</button>
        {characters.length === 0 && <p className="notice">{t('charactersEmpty')}</p>}
        <ul>
          {characters.map((character) => (
            <li key={character.id}>
              <CatalogCard
                item={{ ...character, type: 'character' }}
                label={`${itemName(character, lang)} ID ${character.id}`}
                note={`${t('level')} ${character.level}`}
                selected={open === character.id}
                onClick={() => setOpen(character.id)}
              />
            </li>
          ))}
        </ul>
      </section>
      <div className={styles.detail}>
        {open !== null && <button type="button" className={styles.back} onClick={() => setOpen(null)}>← {t('backToList')}</button>}
        {open === 'add' && <AddCharacter uid={uid} roster={roster.data} />}
        {selected && <Editor key={selected.id} uid={uid} roster={roster.data} character={selected} />}
        {open === null && characters.length > 0 && <p className="notice">{t('characterPick')}</p>}
      </div>
    </div>
  );
}

export function CharactersPage() {
  const { t } = useI18n();
  const { uid } = useGrants();
  const { needsToken } = useSession();
  return (
    <main className={styles.page}>
      <h1>{t('navCharacters')}{uid && ` ${uid}`}</h1>
      {uid ? <RosterView key={uid} uid={uid} /> : needsToken ? <NeedsToken /> : <p className="notice">{t('charactersChoose')}</p>}
    </main>
  );
}
