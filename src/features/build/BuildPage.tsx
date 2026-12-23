import { useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { CatalogItem, Character, CharacterPatch, Equipment, GearPatch, Motive, Roster, Stat } from '../../api/schemas';
import { Art } from '../../components/Art';
import { images } from '../../components/images';
import { ItemImage } from '../../components/ItemImage';
import { NumberField, numberProblem } from '../../components/NumberField';
import { Picker } from '../../components/Picker';
import { errorText, itemName, useI18n } from '../../i18n/i18n';
import type { MessageKey } from '../../i18n/messages';
import { loadLocalCatalog } from '../catalog/localCatalog';
import { breakFor } from '../characters/breakLevel';
import { elementColor, loadLocalGear, loadoutOf, SLOTS, useCharacterMeta, useLocalGear } from '../characters/loadout';
import { recommend, type Missing } from '../characters/recommend';
import { useSession, useStatus } from '../connection/session';
import { useGrants } from '../grants/GrantProvider';
import { CommandResult, usePlayerCommand, useRoster, useTeams } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './build.module.css';

/** เก็บเฉพาะค่าที่ผู้ใช้แก้ ที่เหลือตาม PS เสมอ gear ใช้ uniqueId เป็น key */
type Draft = {
  level?: string;
  breakLevel?: string;
  motiveId?: string | null;
  equipmentIds?: string[];
  talents?: Record<number, string>;
  gear?: Record<string, { level?: string; breakLevel?: string; refine?: string; refineLevels?: Record<number, string> }>;
};
type Edits = { character: CharacterPatch; gear: [string, GearPatch][] };

const slotName = (slot: number) => `slot_${slot}` as MessageKey;

/** เพดานของทาเลนต์หนึ่งโหนด */
type TalentMax = (talent: Character['talents'][number]) => number | null | undefined;

function useEdits(character: Character, roster: Roster, draft: Draft, talentMax: TalentMax) {
  const { limits } = roster;
  const patch: CharacterPatch = {};
  let count = 0;
  let valid = true;
  /** คืนค่าใหม่เมื่อเปลี่ยนจริง และจดว่าค่าที่พิมพ์ใช้ได้หรือไม่ */
  const changed = (text: string | undefined, now: number, min: number, max: number | null | undefined) => {
    if (text === undefined) return undefined;
    if (numberProblem(text, min, max) !== null) {
      valid = false;
      return undefined;
    }
    if (Number(text) === now) return undefined;
    count += 1;
    return Number(text);
  };

  const level = changed(draft.level, character.level, 1, limits.level);
  if (level !== undefined) patch.level = level;
  const breakLevel = changed(draft.breakLevel, character.breakLevel, 0, limits.breakLevel);
  if (breakLevel !== undefined) patch.breakLevel = breakLevel;
  if (draft.motiveId !== undefined && draft.motiveId !== character.motiveId) {
    patch.motiveId = draft.motiveId;
    count += 1;
  }
  if (draft.equipmentIds) {
    const before = new Set(character.equipmentIds);
    const after = new Set(draft.equipmentIds);
    const moved = Math.max([...after].filter((id) => !before.has(id)).length, [...before].filter((id) => !after.has(id)).length);
    if (moved) {
      patch.equipmentIds = draft.equipmentIds;
      count += moved;
    }
  }
  const talents = character.talents.flatMap((talent) => {
    const value = changed(draft.talents?.[talent.id], talent.level, 0, talentMax(talent));
    return value === undefined ? [] : [{ id: talent.id, level: value }];
  });
  if (talents.length) patch.talents = talents;

  const gear = Object.entries(draft.gear ?? {}).flatMap(([uniqueId, values]): Edits['gear'] => {
    const result: GearPatch = {};
    const motive = roster.motives.find((entry) => entry.uniqueId === uniqueId);
    if (motive) {
      const fields = [
        ['level', 1, limits.motiveLevel],
        ['breakLevel', 0, limits.motiveBreakLevel],
        ['refine', 1, limits.motiveRefine],
      ] as const;
      for (const [key, min, max] of fields) {
        const value = changed(values[key], motive[key], min, max);
        if (value !== undefined) result[key] = value;
      }
    }
    const item = roster.equipment.find((entry) => entry.uniqueId === uniqueId);
    if (item) {
      const next = item.refineLevels.map((now, index) => changed(values.refineLevels?.[index], now, 0, limits.equipmentRefine) ?? now);
      if (next.join() !== item.refineLevels.join()) result.refineLevels = next;
    }
    return Object.keys(result).length ? [[uniqueId, result]] : [];
  });
  return { edits: { character: patch, gear } satisfies Edits, count, valid };
}

function StatList({ stats }: { stats: Stat[] }) {
  const { lang } = useI18n();
  const names = useLocalGear().stats;
  return stats.map((stat) => (
    <span key={stat.id} className={styles.stat}>
      <span>{stat.name?.[lang] ?? stat.name?.en ?? names[stat.id]?.[lang] ?? stat.id}</span>
      <strong>{stat.value.toLocaleString()}{stat.percent && '%'}</strong>
    </span>
  ));
}

type Choice = { uniqueId: string; id: number; name?: CatalogItem['name']; note: string };

function ChoiceList({ type, choices, chosen, empty, onPick }: {
  type: 'motive' | 'equipment';
  choices: Choice[];
  chosen: string[];
  empty: string;
  onPick: (uniqueId: string) => void;
}) {
  const { lang } = useI18n();
  if (!choices.length) return <p className="notice">{empty}</p>;
  return (
    <ul className={type === 'motive' ? styles.motives : 'tray'}>
      {choices.map((choice) => (
        <li key={choice.uniqueId}>
          <button type="button" className={styles.choice} aria-pressed={chosen.includes(choice.uniqueId)} onClick={() => onPick(choice.uniqueId)}>
            {type === 'motive' ? <Art sources={[images.motive(choice.id), images.item(choice.id)]} /> : <span><ItemImage type={type} id={choice.id} /></span>}
            <strong>{itemName(choice, lang)}</strong>
            <small>{choice.note}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** หาไอเทมจาก PS ก่อน PS ที่ยังไม่มี catalog ใช้รายการจากไฟล์เกม */
async function findItems(session: Parameters<typeof api.catalog>[0], ids: number[]): Promise<CatalogItem[]> {
  try {
    const pages = await Promise.all(ids.map((id) => api.catalog(session, { type: 'item', q: String(id), page: 1 })));
    return pages.flatMap(({ items }, index) => items.find((item) => item.id === ids[index] && item.enabled) ?? []);
  } catch (error) {
    if (!(error instanceof ApiError && error.code === 'NOT_FOUND')) throw error;
    return (await loadLocalCatalog()).filter((item) => ids.includes(item.id) && item.enabled);
  }
}

/** บอกว่าขาดชิ้นไหนจากอันดับแรกของเกม และพาไปเสกที่หน้าเสกของ */
function MissingGear({ missing }: { missing: Missing[] }) {
  const { t } = useI18n();
  const { session } = useSession();
  const { add } = useGrants();
  const navigate = useNavigate();
  const canGrant = useStatus().data?.features.includes('grants') ?? false;
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const addAll = async () => {
    setBusy(true);
    try {
      const { items } = await loadLocalGear();
      // ชิ้นที่ดีที่สุดของช่องและเซ็ตนั้น
      const ids = missing.flatMap(({ slot, setId }) => {
        const [best] = Object.entries(items)
          .filter(([, item]) => item.slot === slot && item.setId === setId)
          .sort(([, a], [, b]) => b.level - a.level || b.rare - a.rare);
        return best ? [Number(best[0])] : [];
      });
      const found = await findItems(session, ids);
      if (!found.length) return setProblem(t('missingLocked'));
      found.forEach(add);
      navigate('/items');
    } catch (error) {
      setProblem(errorText(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.missing}>
      <p>{t('recommendMissing', { slots: missing.map(({ slot }) => t(slotName(slot))).join(', ') })}</p>
      {problem ? <p role="alert">{problem}</p> : canGrant && <button type="button" disabled={busy} onClick={() => void addAll()}>{t('addMissing')}</button>}
    </div>
  );
}

function Build({ uid, roster, character, draft, setDraft, teammates }: {
  uid: string;
  roster: Roster;
  character: Character;
  draft: Draft;
  setDraft: (draft: Draft) => void;
  teammates: Character[];
}) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const meta = useCharacterMeta()[character.id];
  const localGear = useLocalGear();
  const { limits } = roster;
  const element = character.element ?? meta?.element;
  const talentMax: TalentMax = (talent) => talent.max ?? meta?.talents[talent.id] ?? limits.talent;
  const [slot, setSlot] = useState<number>(1);
  const [picking, setPicking] = useState<'motive' | 'gear' | 'loose' | null>(null);
  const [advice, setAdvice] = useState<{ text: MessageKey; missing: Missing[] } | null>(null);
  const { edits, count, valid } = useEdits(character, roster, draft, talentMax);
  const command = usePlayerCommand(uid, async (session, { character: patch, gear }: Edits) => {
    // ส่งทีละคำสั่ง หยุดที่คำสั่งแรกที่พลาด ส่วนที่บันทึกไปแล้วจะหายจากจำนวนที่แก้เองเมื่อโหลดข้อมูลใหม่
    let last: Awaited<ReturnType<typeof api.editCharacter>> | null = null;
    for (const [uniqueId, change] of gear) last = await api.editGear(session, uid, uniqueId, change);
    if (Object.keys(patch).length || !last) last = await api.editCharacter(session, uid, character.id, patch);
    return last;
  });

  const edit = (change: Draft) => {
    command.reset();
    setDraft({ ...draft, ...change });
  };
  const editGear = (uniqueId: string, change: NonNullable<Draft['gear']>[string]) =>
    edit({ gear: { ...draft.gear, [uniqueId]: { ...draft.gear?.[uniqueId], ...change } } });

  const name = itemName(character, lang);
  const level = draft.level ?? String(character.level);
  const equipmentIds = draft.equipmentIds ?? character.equipmentIds;
  const motiveId = draft.motiveId === undefined ? character.motiveId : draft.motiveId;
  const { motive, slots, loose } = loadoutOf({ motiveId, equipmentIds }, roster);
  const selected = slots[slot - 1] ?? null;
  const looseGear = roster.equipment.filter((item) => !SLOTS.some((entry) => entry === item.slot));
  /** เปลี่ยนเลเวลแล้วเลื่อนขั้นทะลุตาม ไม่อย่างนั้น PS จะไม่รับ */
  const editLevel = (text: string) => {
    const now = Number(draft.breakLevel ?? character.breakLevel);
    const next = numberProblem(text, 1, limits.level) === null ? breakFor(Number(text), now, limits.breakLevel) : null;
    edit({ level: text, ...(next !== null && next !== now && { breakLevel: String(next) }) });
  };
  const editMotiveLevel = (entry: Motive, text: string) => {
    const now = Number(draft.gear?.[entry.uniqueId]?.breakLevel ?? entry.breakLevel);
    const next = numberProblem(text, 1, limits.motiveLevel) === null ? breakFor(Number(text), now, limits.motiveBreakLevel) : null;
    editGear(entry.uniqueId, { level: text, ...(next !== null && next !== now && { breakLevel: String(next) }) });
  };
  const setName = (item: Equipment | undefined) => {
    const names = item?.set?.name ?? (item?.slot === 5 ? null : localGear.sets[item?.set?.id ?? 0]);
    return names?.[lang] ?? names?.en;
  };
  const talentName = (talent: Character['talents'][number]) => (talent.name ? itemName(talent, lang) : t('talentNode', { id: talent.id }));
  // Motive ใส่ได้เฉพาะสายเดียวกัน ถ้าไม่มีไฟล์เกมก็แสดงทั้งหมดแล้วให้ PS ตัดสิน
  const fitsMotive = ({ id }: Motive) => meta?.identity == null || localGear.motives[id] === undefined || localGear.motives[id] === meta.identity;
  const levelBad = numberProblem(level, 1, limits.level) !== null;
  const top = limits.level ?? null;
  const motiveDraft = motive && draft.gear?.[motive.uniqueId];
  const refine = Number(motiveDraft?.refine ?? motive?.refine ?? 0);

  // เซ็ตที่ใส่อยู่มากที่สุดเป็นหัวข้อของแถวอุปกรณ์
  const sets = new Map<number, { count: number; item: Equipment }>();
  for (const item of slots.slice(0, 4)) if (item?.set) sets.set(item.set.id, { count: (sets.get(item.set.id)?.count ?? 0) + 1, item });
  const main = [...sets.values()].sort((a, b) => b.count - a.count)[0];

  const wearer = (uniqueId: string) => {
    const other = roster.characters.find((entry) => entry.id !== character.id && (entry.motiveId === uniqueId || entry.equipmentIds.includes(uniqueId)));
    return other && t('wornBy', { name: itemName(other, lang) });
  };
  const motiveNote = (entry: Motive) => [`${t('level')} ${entry.level}`, `${t('refine')} ${entry.refine}`, wearer(entry.uniqueId)].filter(Boolean).join(', ');
  const gearNote = (item: Equipment) => [setName(item), item.level != null && `${t('level')} ${item.level}`, wearer(item.uniqueId)].filter(Boolean).join(', ');

  const maxOut = () => {
    const change: Draft = {};
    if (limits.level != null) change.level = String(limits.level);
    if (limits.breakLevel != null) change.breakLevel = String(limits.breakLevel);
    change.talents = Object.fromEntries(character.talents.map((talent) => [talent.id, String(talentMax(talent) ?? talent.level)]));
    if (motive) {
      const next = { ...motiveDraft };
      if (limits.motiveLevel != null) next.level = String(limits.motiveLevel);
      if (limits.motiveBreakLevel != null) next.breakLevel = String(limits.motiveBreakLevel);
      if (limits.motiveRefine != null) next.refine = String(limits.motiveRefine);
      change.gear = { ...draft.gear, [motive.uniqueId]: next };
    }
    edit(change);
  };

  const autoGear = () => {
    const result = recommend(character, roster, meta);
    if (!result) return setAdvice({ text: 'recommendNone', missing: [] });
    const same = [...result.equipmentIds].sort().join() === [...equipmentIds].sort().join();
    if (!same) edit({ equipmentIds: result.equipmentIds });
    setAdvice({ text: same ? 'recommendSame' : 'recommendDone', missing: result.missing });
  };

  const pickGear = (uniqueId: string | null) => {
    edit({ equipmentIds: [...equipmentIds.filter((entry) => entry !== selected?.uniqueId), ...(uniqueId ? [uniqueId] : [])] });
    setPicking(null);
  };

  return (
    <form
      className={styles.build}
      style={{ '--c': elementColor(element) } as CSSProperties}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && count && !command.isPending) command.mutate(edits, { onSuccess: () => setDraft({}) });
      }}
    >
      <section className={styles.stage}>
        <Link
          to="/characters"
          className={styles.back}
          onClick={(event) => count > 0 && !window.confirm(t('leaveEdits', { count })) && event.preventDefault()}
        >
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M8 1 3 6l5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          {t('backToBoard')}
        </Link>
        <h1 style={{ '--n': Math.max(5, name.length) } as CSSProperties}>{name}</h1>
        <Art key={character.id} className={styles.hero} sources={[images.full(character.id), images.bust(character.id), images.head(character.id)]} />
        <div className={styles.level}>
          {element && __ITEM_IMAGES__ && <img className={styles.element} src={images.element(element)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
          <label>
            <span>{t('level')}</span>
            <input
              inputMode="numeric"
              value={level}
              aria-invalid={levelBad}
              aria-describedby={levelBad ? 'level-problem' : undefined}
              onChange={(event) => editLevel(event.target.value.trim())}
            />
          </label>
          {levelBad && <p id="level-problem" className={styles.problem}>{top !== null && Number(level) > top ? t('levelTooHigh', { max: top }) : t('levelInvalid', { min: 1 })}</p>}
          {top !== null && (
            <>
              <input
                type="range"
                min={1}
                max={top}
                value={Number(level) || 1}
                aria-label={t('level')}
                style={{ '--at': ((Number(level) || 1) - 1) / Math.max(1, top - 1) } as CSSProperties}
                onChange={(event) => editLevel(event.target.value)}
              />
              <span className={styles.marks} aria-hidden="true"><span>1</span><span>{top}</span></span>
            </>
          )}
        </div>
        {teammates.length > 1 && (
          <nav className={styles.mates} aria-label={t('teamMembers')}>
            {teammates.map((mate) => (
              <button
                key={mate.id}
                type="button"
                aria-pressed={mate.id === character.id}
                aria-label={itemName(mate, lang)}
                onClick={() => navigate(`/characters/${mate.id}`, { replace: true })}
              >
                <Art sources={[images.head(mate.id), images.bust(mate.id)]} />
              </button>
            ))}
          </nav>
        )}
      </section>

      <section className={styles.pane}>
        <div className={styles.motive}>
          {motive && <Art key={motive.id} sources={[images.motive(motive.id), images.item(motive.id)]} />}
          <div className={styles.motiveText}>
            <h2>{motive ? itemName(motive, lang) : t('noMotive')}</h2>
            {motive && (
              <div className={styles.motiveFields}>
                <label>
                  <span>{t('motiveLevel')}</span>
                  <input
                    inputMode="numeric"
                    value={motiveDraft?.level ?? String(motive.level)}
                    aria-invalid={numberProblem(motiveDraft?.level ?? String(motive.level), 1, limits.motiveLevel) !== null}
                    onChange={(event) => editMotiveLevel(motive, event.target.value.trim())}
                  />
                </label>
                {limits.motiveRefine != null && (
                  <div role="group" aria-label={t('refine')} className={styles.pips}>
                    <span>{t('refine')}</span>
                    {Array.from({ length: limits.motiveRefine }, (_, index) => index + 1).map((step) => (
                      <button
                        key={step}
                        type="button"
                        aria-label={`${t('refine')} ${step}`}
                        aria-pressed={step === refine}
                        data-on={step <= refine}
                        onClick={() => editGear(motive.uniqueId, { refine: String(step) })}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <button type="button" className={styles.paper} onClick={() => setPicking('motive')}>{t('changeMotive')}</button>
        </div>

        <div className={styles.set}>
          <h2>{setName(main?.item) ?? t('equipment')}</h2>
          {main && <span>{t('setPieces', { count: main.count })}</span>}
          {looseGear.length > 0 && <button type="button" onClick={() => setPicking('loose')}>{t('otherGear')} ({loose.length}/{looseGear.length})</button>}
        </div>
        <div className={styles.slots} role="group" aria-label={t('equipment')}>
          {slots.map((item, index) => (
            <button key={index} type="button" aria-pressed={slot === index + 1} data-empty={item === null} onClick={() => setSlot(index + 1)}>
              <span>{t(slotName(index + 1))}</span>
              <span className={styles.gearArt}>{item && <ItemImage type="equipment" id={item.id} />}</span>
              {item?.mainStats[0] && <StatList stats={item.mainStats.slice(0, 1)} />}
            </button>
          ))}
        </div>
        <div className={`sheet ${styles.detail}`}>
          <div className={styles.piece}>
            <strong>{selected ? itemName(selected, lang) : t('emptyGear')}</strong>
            <span>{[t(slotName(slot)), selected?.level != null && `${t('level')} ${selected.level}`].filter(Boolean).join(', ')}</span>
          </div>
          {selected && <StatList stats={selected.subStats} />}
          {selected?.refineLevels.map((value, index) => (
            <NumberField
              key={`${selected.uniqueId}${index}`}
              label={t('refineSlot', { slot: index + 1 })}
              value={draft.gear?.[selected.uniqueId]?.refineLevels?.[index] ?? String(value)}
              min={0}
              max={limits.equipmentRefine}
              onChange={(text) => editGear(selected.uniqueId, { refineLevels: { ...draft.gear?.[selected.uniqueId]?.refineLevels, [index]: text } })}
            />
          ))}
          <button type="button" onClick={() => setPicking('gear')}>{t('changeSlot', { slot: t(slotName(slot)) })}</button>
        </div>

        <details className={styles.growth} open>
          <summary>{t('growth')}</summary>
          <div className="fields">
            <NumberField label={t('breakLevel')} value={draft.breakLevel ?? String(character.breakLevel)} min={0} max={limits.breakLevel} onChange={(value) => edit({ breakLevel: value })} />
            {character.talents.filter((talent) => talentMax(talent) !== 1).map((talent) => (
              <NumberField
                key={talent.id}
                label={talentName(talent)}
                value={draft.talents?.[talent.id] ?? String(talent.level)}
                min={0}
                max={talentMax(talent)}
                onChange={(value) => edit({ talents: { ...draft.talents, [talent.id]: value } })}
              />
            ))}
          </div>
          {/* โหนดที่มีขั้นเดียวคือเปิดหรือไม่เปิด */}
          <div className={styles.nodes}>
            {character.talents.filter((talent) => talentMax(talent) === 1).map((talent) => (
              <label key={talent.id}>
                <input
                  type="checkbox"
                  checked={(draft.talents?.[talent.id] ?? String(talent.level)) !== '0'}
                  onChange={(event) => edit({ talents: { ...draft.talents, [talent.id]: event.target.checked ? '1' : '0' } })}
                />
                {talentName(talent)}
              </label>
            ))}
          </div>
        </details>

        <div className={styles.footer}>
        <div className={styles.result}>
          {advice && <p role="status">{t(advice.text)}</p>}
          {advice && advice.missing.length > 0 && <MissingGear missing={advice.missing} />}
          <CommandResult command={command} />
        </div>
        <div className={styles.actions}>
          <button type="button" onClick={autoGear}>{t('useRecommended')}</button>
          <button type="button" onClick={maxOut}>{t('maxOut')}</button>
          <button type="submit" className={styles.save} disabled={!valid || !count || command.isPending}>
            <strong>{command.isPending ? t('saving') : t('saveName', { name })}</strong>
            <span>{count ? t('editCount', { count, uid }) : t('noEdits')}</span>
          </button>
        </div>
        </div>
      </section>

      {picking === 'motive' && (
        <Picker title={t('changeMotive')} onClose={() => setPicking(null)}>
          {motive && <button type="button" onClick={() => { edit({ motiveId: null }); setPicking(null); }}>{t('takeOff')}</button>}
          <ChoiceList
            type="motive"
            choices={roster.motives.filter(fitsMotive).map((entry) => ({ ...entry, note: motiveNote(entry) }))}
            chosen={motiveId ? [motiveId] : []}
            empty={t('emptyCategory')}
            onPick={(uniqueId) => { edit({ motiveId: uniqueId }); setPicking(null); }}
          />
        </Picker>
      )}
      {picking === 'gear' && (
        <Picker title={t('changeSlot', { slot: t(slotName(slot)) })} onClose={() => setPicking(null)}>
          {selected && <button type="button" onClick={() => pickGear(null)}>{t('takeOff')}</button>}
          <ChoiceList
            type="equipment"
            choices={roster.equipment.filter((item) => item.slot === slot).map((item) => ({ ...item, note: gearNote(item) }))}
            chosen={equipmentIds}
            empty={t('noSlotGear')}
            onPick={pickGear}
          />
        </Picker>
      )}
      {picking === 'loose' && (
        <Picker title={t('otherGear')} onClose={() => setPicking(null)}>
          <ChoiceList
            type="equipment"
            choices={looseGear.map((item) => ({ ...item, note: gearNote(item) }))}
            chosen={equipmentIds}
            empty={t('noEquipment')}
            onPick={(uniqueId) =>
              edit({ equipmentIds: equipmentIds.includes(uniqueId) ? equipmentIds.filter((entry) => entry !== uniqueId) : [...equipmentIds, uniqueId] })}
          />
        </Picker>
      )}
    </form>
  );
}

function BuildLoader({ uid }: { uid: string }) {
  const { t } = useI18n();
  const id = Number(useParams().id);
  const hasTeams = useStatus().data?.features.includes('teams') ?? false;
  const teams = useTeams(uid, hasTeams).data;
  // เก็บไว้ตรงนี้ สลับไปดูเพื่อนร่วมทีมแล้วกลับมา ที่แก้ค้างไว้จะยังอยู่
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const team = [...(teams?.teams ?? [])]
    .sort((a, b) => Number(b.id === teams?.activeTeamId) - Number(a.id === teams?.activeTeamId))
    .find(({ characterIds }) => characterIds.includes(id));
  return (
    <QueryView query={useRoster(uid)}>
      {(roster) => {
        const character = roster.characters.find((entry) => entry.id === id);
        if (!character) return <p className="notice">{t('characterMissing')} <Link to="/characters">{t('backToBoard')}</Link></p>;
        return (
          <Build
            key={id}
            uid={uid}
            roster={roster}
            character={character}
            draft={drafts[id] ?? {}}
            setDraft={(draft) => setDrafts((all) => ({ ...all, [id]: draft }))}
            teammates={(team?.characterIds ?? []).flatMap((mate) => roster.characters.find((entry) => entry.id === mate) ?? [])}
          />
        );
      }}
    </QueryView>
  );
}

export function BuildPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navCharacters')} bare className={styles.page}>{(uid) => <BuildLoader uid={uid} />}</PlayerPage>;
}
