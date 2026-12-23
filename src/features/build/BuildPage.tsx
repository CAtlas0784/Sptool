import { useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Stat } from '../../api/schemas';
import { Art } from '../../components/Art';
import { elementColor } from '../../components/elementColor';
import { images } from '../../components/images';
import { ItemImage } from '../../components/ItemImage';
import { LiveNumber, useLiveNumber } from '../../components/LiveNumber';
import { Picker } from '../../components/Picker';
import { itemName, useI18n } from '../../i18n/i18n';
import type { MessageKey } from '../../i18n/messages';
import { breakFor } from '../../workspace/breakLevel';
import { choicesFor, recommended, refineSlots, SLOTS, statsOf } from '../../workspace/game';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { buildOf, LIMITS, withBuild, type Build, type Piece } from '../../workspace/workspace';
import styles from './build.module.css';

const slotName = (slot: number) => `slot_${slot}` as MessageKey;

function StatList({ stats }: { stats: Stat[] }) {
  const { lang } = useI18n();
  return stats.map((stat) => (
    <span key={stat.id} className={styles.stat}>
      <span>{stat.name?.[lang] ?? stat.name?.en ?? stat.id}</span>
      <strong>{stat.value.toLocaleString()}{stat.percent && '%'}</strong>
    </span>
  ));
}

function ChoiceList({ type, choices, chosen, onPick }: {
  type: 'motive' | 'equipment';
  choices: { id: number; note: string }[];
  chosen: number | undefined;
  onPick: (id: number) => void;
}) {
  const { t, lang } = useI18n();
  const { game } = useWorkspace();
  if (!choices.length) return <p className="notice">{t('noGameData')}</p>;
  return (
    <ul className={type === 'motive' ? styles.motives : 'tray'}>
      {choices.map(({ id, note }) => (
        <li key={id}>
          <button type="button" className={styles.choice} aria-pressed={id === chosen} onClick={() => onPick(id)}>
            {type === 'motive' ? <Art sources={[images.motive(id), images.item(id)]} /> : <span><ItemImage type={type} id={id} /></span>}
            <strong>{itemName(game.named(id), lang)}</strong>
            {note && <small>{note}</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function LevelControl({ level, onChange }: { level: number; onChange: (level: number) => void }) {
  const { t } = useI18n();
  const live = useLiveNumber(level, 1, LIMITS.level, onChange);
  return (
    <>
      <label>
        <span>{t('level')}</span>
        <input
          inputMode="numeric"
          value={live.text}
          aria-invalid={live.problem !== null}
          aria-describedby={live.problem ? 'level-problem' : undefined}
          onChange={(event) => live.change(event.target.value.trim())}
          onBlur={live.settle}
        />
      </label>
      {live.problem && (
        <p id="level-problem" className={styles.problem}>
          {live.problem === 'too-high' ? t('levelTooHigh', { max: LIMITS.level }) : t('levelInvalid', { min: 1 })}
        </p>
      )}
      <input
        type="range"
        min={1}
        max={LIMITS.level}
        value={level}
        aria-label={t('level')}
        style={{ '--at': (level - 1) / (LIMITS.level - 1) } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className={styles.marks} aria-hidden="true"><span>1</span><span>{LIMITS.level}</span></span>
    </>
  );
}

function MotiveLevel({ level, onChange }: { level: number; onChange: (level: number) => void }) {
  const { t } = useI18n();
  const live = useLiveNumber(level, 1, LIMITS.motiveLevel, onChange);
  return (
    <label>
      <span>{t('motiveLevel')}</span>
      <input inputMode="numeric" value={live.text} aria-invalid={live.problem !== null} onChange={(event) => live.change(event.target.value.trim())} onBlur={live.settle} />
    </label>
  );
}

function Editor({ build }: { build: Build }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { game, workspace, update } = useWorkspace();
  const { gear } = game;
  const meta = game.metas[build.id];
  const [slot, setSlot] = useState<number>(1);
  const [picking, setPicking] = useState<'motive' | 'gear' | null>(null);
  const [advice, setAdvice] = useState<MessageKey | null>(null);

  const edit = (change: Partial<Build>) => {
    setAdvice(null);
    update((all) => withBuild(all, { ...buildOf(all, build.id), ...change }));
  };
  const slotOf = (piece: Piece) => gear.items[piece.id]?.slot;
  const editPiece = (id: number, change: Partial<Piece>) =>
    edit({ equipment: build.equipment.map((piece) => (piece.id === id ? { ...piece, ...change } : piece)) });
  const refineOf = (piece: Piece) => Array.from({ length: refineSlots(gear, piece.id) }, (_, index) => piece.refineLevels?.[index] ?? 0);

  const name = itemName(game.named(build.id, 'character'), lang);
  const { motive } = build;
  const slots = SLOTS.map((entry) => build.equipment.find((piece) => slotOf(piece) === entry) ?? null);
  const selected = slots[slot - 1] ?? null;
  const talents = Object.entries(meta?.talents ?? {}).map(([node, max]) => ({ node: Number(node), max }));
  const nodeLevel = (node: number) => build.talents[node] ?? 0;
  const setNode = (node: number, level: number) => edit({ talents: { ...build.talents, [node]: level } });
  const setLabel = (id: number) => {
    const item = gear.items[id];
    const set = item && item.slot !== 5 ? gear.sets[item.setId] : null;
    return set?.[lang] ?? '';
  };

  // เซ็ตที่ใส่อยู่มากที่สุดเป็นหัวข้อของแถวอุปกรณ์
  const counts = new Map<string, number>();
  for (const piece of slots.slice(0, 4)) if (piece && setLabel(piece.id)) counts.set(setLabel(piece.id), (counts.get(setLabel(piece.id)) ?? 0) + 1);
  const [mainSet] = [...counts].sort((a, b) => b[1] - a[1]);
  const motiveIds = Object.keys(gear.motives).map(Number).filter((id) => meta?.identity == null || gear.motives[id] === meta.identity)
    // หลักที่สี่ของ ID คือความหายาก ใช้แค่เรียงให้ใบหายากขึ้นก่อน
    .sort((a, b) => Math.trunc(b / 10_000) - Math.trunc(a / 10_000) || a - b);
  const team = [...workspace.teams]
    .sort((a, b) => Number(b.id === workspace.activeTeamId) - Number(a.id === workspace.activeTeamId))
    .find(({ characterIds }) => characterIds.includes(build.id));

  const wear = (ids: number[]) =>
    // ชิ้นเดิมที่ตรงกันเก็บขั้นขัดเกลาไว้
    [...build.equipment.filter((piece) => slotOf(piece) === undefined), ...ids.map((id): Piece => build.equipment.find((piece) => piece.id === id) ?? { id })];
  const autoGear = () => {
    const ids = recommended(gear, meta);
    if (!ids) return setAdvice('recommendNone');
    const same = ids.every((id) => build.equipment.some((piece) => piece.id === id));
    if (!same) edit({ equipment: wear(ids) });
    setAdvice(same ? 'recommendSame' : 'recommendDone');
  };
  const maxOut = () =>
    edit({
      level: LIMITS.level,
      breakLevel: LIMITS.breakLevel,
      talents: { ...build.talents, ...Object.fromEntries(talents.map(({ node, max }) => [node, max])) },
      motive: motive && { ...motive, level: LIMITS.motiveLevel, breakLevel: LIMITS.motiveBreakLevel, refine: LIMITS.motiveRefine },
      equipment: build.equipment.map((piece) => ({ ...piece, refineLevels: refineOf(piece).map(() => LIMITS.equipmentRefine) })),
    });
  const pickPiece = (id: number | null) => {
    const others = slots.flatMap((piece, index) => (piece && index !== slot - 1 ? [piece.id] : []));
    edit({ equipment: wear(id === null ? others : [...others, id]) });
    setPicking(null);
  };

  return (
    <div className={styles.build} style={{ '--c': elementColor(meta?.element) } as CSSProperties}>
      <section className={styles.stage}>
        <Link to="/characters" className={styles.back}>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M8 1 3 6l5 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          {t('backToBoard')}
        </Link>
        <h1 style={{ '--n': Math.max(5, name.length) } as CSSProperties}>{name}</h1>
        <Art className={styles.hero} sources={[images.full(build.id), images.bust(build.id), images.head(build.id)]} />
        <div className={styles.level}>
          {meta?.element && <img className={styles.element} src={images.element(meta.element)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
          {/* PS ไม่รับเลเวลนอกช่วงของขั้นทะลุ จึงเลื่อนขั้นตามให้ */}
          <LevelControl level={build.level} onChange={(level) => edit({ level, breakLevel: breakFor(level, build.breakLevel, LIMITS.breakLevel) ?? build.breakLevel })} />
        </div>
        {team && team.characterIds.length > 1 && (
          <nav className={styles.mates} aria-label={t('teamMembers')}>
            {team.characterIds.map((id) => (
              <button key={id} type="button" aria-pressed={id === build.id} aria-label={itemName(game.named(id, 'character'), lang)} onClick={() => navigate(`/characters/${id}`, { replace: true })}>
                <Art sources={[images.head(id), images.bust(id)]} />
              </button>
            ))}
          </nav>
        )}
      </section>

      <section className={styles.pane}>
        <div className={styles.motive}>
          {motive && <Art key={motive.id} sources={[images.motive(motive.id), images.item(motive.id)]} />}
          <div className={styles.motiveText}>
            <h2>{motive ? itemName(game.named(motive.id), lang) : t('noMotive')}</h2>
            {motive && (
              <div className={styles.motiveFields}>
                <MotiveLevel
                  key={motive.id}
                  level={motive.level}
                  onChange={(level) => edit({ motive: { ...motive, level, breakLevel: breakFor(level, motive.breakLevel, LIMITS.motiveBreakLevel) ?? motive.breakLevel } })}
                />
                <div role="group" aria-label={t('refine')} className={styles.pips}>
                  <span>{t('refine')}</span>
                  {Array.from({ length: LIMITS.motiveRefine }, (_, index) => index + 1).map((step) => (
                    <button key={step} type="button" aria-label={`${t('refine')} ${step}`} aria-pressed={step === motive.refine} data-on={step <= motive.refine} onClick={() => edit({ motive: { ...motive, refine: step } })} />
                  ))}
                </div>
              </div>
            )}
          </div>
          <button type="button" className={styles.paper} onClick={() => setPicking('motive')}>{t(motive ? 'changeMotive' : 'chooseMotive')}</button>
        </div>

        <div className={styles.set}>
          <h2>{mainSet?.[0] ?? t('equipment')}</h2>
          {mainSet && <span>{t('setPieces', { count: mainSet[1] })}</span>}
        </div>
        <div className={styles.slots} role="group" aria-label={t('equipment')}>
          {slots.map((piece, index) => (
            <button key={index} type="button" aria-pressed={slot === index + 1} data-empty={piece === null} onClick={() => setSlot(index + 1)}>
              <span>{t(slotName(index + 1))}</span>
              <span className={styles.gearArt}>{piece && <ItemImage key={piece.id} type="equipment" id={piece.id} />}</span>
              {piece && <StatList stats={statsOf(gear, piece).main.slice(0, 1)} />}
            </button>
          ))}
        </div>
        <div className={`sheet ${styles.detail}`}>
          <div className={styles.piece}>
            <strong>{selected ? itemName(game.named(selected.id), lang) : t('emptyGear')}</strong>
            <span>{[t(slotName(slot)), selected && gear.items[selected.id] && `${t('level')} ${gear.items[selected.id]?.level}`].filter(Boolean).join(', ')}</span>
          </div>
          {selected && <StatList stats={statsOf(gear, selected).sub} />}
          {selected && refineOf(selected).map((value, index) => (
            <LiveNumber
              key={`${selected.id}-${index}`}
              label={t('refineSlot', { slot: index + 1 })}
              value={value}
              min={0}
              max={LIMITS.equipmentRefine}
              onCommit={(next) => editPiece(selected.id, { refineLevels: refineOf(selected).map((old, at) => (at === index ? next : old)) })}
            />
          ))}
          {selected?.enchants?.map((enchant, index) => (
            <LiveNumber
              key={`${selected.id}-e${index}`}
              label={t('enchant', { id: enchant.id })}
              value={enchant.level}
              min={1}
              max={LIMITS.enchant}
              onCommit={(level) => editPiece(selected.id, { enchants: selected.enchants?.map((old, at) => (at === index ? { ...old, level } : old)) })}
            />
          ))}
          <button type="button" onClick={() => setPicking('gear')}>{t(selected ? 'changeSlot' : 'chooseSlot', { slot: t(slotName(slot)) })}</button>
        </div>

        <details className={styles.growth} open>
          <summary>{t('growth')}</summary>
          <div className="fields">
            <LiveNumber label={t('breakLevel')} value={build.breakLevel} min={0} max={LIMITS.breakLevel} onCommit={(breakLevel) => edit({ breakLevel })} />
            {talents.filter(({ max }) => max > 1).map(({ node, max }) => (
              <LiveNumber key={node} label={t('talentNode', { id: node })} value={nodeLevel(node)} min={0} max={max} onCommit={(level) => setNode(node, level)} />
            ))}
          </div>
          {/* โหนดที่มีขั้นเดียวคือเปิดหรือไม่เปิด */}
          <div className={styles.nodes}>
            {talents.filter(({ max }) => max === 1).map(({ node }) => (
              <label key={node}>
                <input type="checkbox" checked={nodeLevel(node) > 0} onChange={(event) => setNode(node, event.target.checked ? 1 : 0)} />
                {t('talentNode', { id: node })}
              </label>
            ))}
          </div>
        </details>

        <div className={styles.footer}>
          <p role="status" className={styles.result}>{advice && t(advice)}</p>
          <div className={styles.actions}>
            <button type="button" onClick={autoGear}>{t('useRecommended')}</button>
            <button type="button" onClick={maxOut}>{t('maxOut')}</button>
            <Link to="/sync" className={styles.save}>
              <strong>{t('syncButton')}</strong>
              <span>{t('savedHere')}</span>
            </Link>
          </div>
        </div>
      </section>

      {picking === 'motive' && (
        <Picker title={t(motive ? 'changeMotive' : 'chooseMotive')} onClose={() => setPicking(null)}>
          {motive && <button type="button" onClick={() => { edit({ motive: null }); setPicking(null); }}>{t('takeOff')}</button>}
          <ChoiceList
            type="motive"
            choices={motiveIds.map((id) => ({ id, note: '' }))}
            chosen={motive?.id}
            onPick={(id) => { if (id !== motive?.id) edit({ motive: { id, level: 1, breakLevel: 0, refine: 1 } }); setPicking(null); }}
          />
        </Picker>
      )}
      {picking === 'gear' && (
        <Picker title={t(selected ? 'changeSlot' : 'chooseSlot', { slot: t(slotName(slot)) })} onClose={() => setPicking(null)}>
          {selected && <button type="button" onClick={() => pickPiece(null)}>{t('takeOff')}</button>}
          <ChoiceList
            type="equipment"
            choices={choicesFor(gear, slot, meta).map((id) => ({ id, note: [setLabel(id), recommended(gear, meta)?.includes(id) && t('gamePick')].filter(Boolean).join(', ') }))}
            chosen={selected?.id}
            onPick={pickPiece}
          />
        </Picker>
      )}
    </div>
  );
}

export function BuildPage() {
  const { t } = useI18n();
  const id = Number(useParams().id);
  const { game, workspace } = useWorkspace();
  if (!game.characterIds.includes(id) && !workspace.characters[id]) {
    return <main className="page"><p className="notice">{t('characterMissing')} <Link to="/characters">{t('backToBoard')}</Link></p></main>;
  }
  return <main className={styles.page}><Editor key={id} build={buildOf(workspace, id)} /></main>;
}
