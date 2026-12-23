import { useState, type SubmitEvent } from 'react';
import { api } from '../../api/client';
import type { Equipment, GearPatch, Motive, Roster } from '../../api/schemas';
import { NumberField, numberProblem } from '../../components/NumberField';
import { itemName, useI18n } from '../../i18n/i18n';
import { CatalogCard } from '../catalog/CatalogCard';
import styles from '../characters/characters.module.css';
import { CommandResult, usePlayerCommand, useRoster } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';

type Kind = 'motive' | 'equipment';
type Field = { key: string; label: string; min: number; max: number | null | undefined; value: number };

/** ฟอร์มตัวเลขที่ใช้ร่วมกันของ Motive และอุปกรณ์ toPatch แปลงเฉพาะค่าที่เปลี่ยนเป็นคำสั่ง */
function GearForm({ uid, title, uniqueId, fields, toPatch }: {
  uid: string;
  title: string;
  uniqueId: string;
  fields: Field[];
  toPatch: (values: Record<string, number>, changed: Set<string>) => GearPatch;
}) {
  const { t } = useI18n();
  const [values, setValues] = useState<Record<string, string>>({});
  const command = usePlayerCommand(uid, (session, patch: GearPatch) => api.editGear(session, uid, uniqueId, patch));
  const text = (field: Field) => values[field.key] ?? String(field.value);
  const changed = new Set(fields.filter((field) => Number(text(field)) !== field.value).map((field) => field.key));
  const valid = fields.every((field) => numberProblem(text(field), field.min, field.max) === null);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!valid || !changed.size || command.isPending) return;
    const numbers = Object.fromEntries(fields.map((field) => [field.key, Number(text(field))]));
    command.mutate(toPatch(numbers, changed), { onSuccess: () => setValues({}) });
  };

  return (
    <form className={styles.editor} onSubmit={submit} noValidate>
      <h2>{title}</h2>
      <div className="fields">
        {fields.map((field) => (
          <NumberField
            key={field.key}
            label={field.label}
            value={text(field)}
            min={field.min}
            max={field.max}
            onChange={(value) => setValues({ ...values, [field.key]: value })}
          />
        ))}
      </div>
      <CommandResult command={command} />
      <button type="submit" className="primary" disabled={!valid || !changed.size || command.isPending}>
        {command.isPending ? t('saving') : t('saveFor', { uid })}
      </button>
    </form>
  );
}

function MotiveForm({ uid, motive, limits }: { uid: string; motive: Motive; limits: Roster['limits'] }) {
  const { t, lang } = useI18n();
  return (
    <GearForm
      uid={uid}
      title={itemName(motive, lang)}
      uniqueId={motive.uniqueId}
      fields={[
        { key: 'level', label: t('level'), min: 1, max: limits.motiveLevel, value: motive.level },
        { key: 'breakLevel', label: t('breakLevel'), min: 0, max: limits.motiveBreakLevel, value: motive.breakLevel },
        { key: 'refine', label: t('refine'), min: 1, max: limits.motiveRefine, value: motive.refine },
      ]}
      toPatch={(values, changed) => Object.fromEntries([...changed].map((key) => [key, values[key]]))}
    />
  );
}

function EquipmentForm({ uid, item, limits }: { uid: string; item: Equipment; limits: Roster['limits'] }) {
  const { t, lang } = useI18n();
  return (
    <GearForm
      uid={uid}
      title={itemName(item, lang)}
      uniqueId={item.uniqueId}
      fields={[
        ...item.refineLevels.map((value, index) => ({
          key: `refine${index}`, label: t('refineSlot', { slot: index + 1 }), min: 0, max: limits.equipmentRefine, value,
        })),
        ...item.enchants.map((enchant, index) => ({
          key: `enchant${index}`, label: t('enchant', { id: enchant.id }), min: 1, max: limits.enchant, value: enchant.level,
        })),
      ]}
      // สองค่านี้เป็นชุดเดียวกันในเกม จึงส่งทั้งชุดเมื่อมีช่องใดเปลี่ยน
      toPatch={(values, changed) => ({
        ...([...changed].some((key) => key.startsWith('refine')) && {
          refineLevels: item.refineLevels.map((value, index) => values[`refine${index}`] ?? value),
        }),
        ...([...changed].some((key) => key.startsWith('enchant')) && {
          enchants: item.enchants.map((enchant, index) => ({ id: enchant.id, level: values[`enchant${index}`] ?? enchant.level })),
        }),
      })}
    />
  );
}

function AddGear({ uid, kind }: { uid: string; kind: Kind }) {
  const { t } = useI18n();
  const [id, setId] = useState('');
  const command = usePlayerCommand(uid, (session, value: number) => api.addGear(session, uid, kind, value));
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (numberProblem(id, 1, null) === null && !command.isPending) command.mutate(Number(id), { onSuccess: () => setId('') });
  };
  return (
    <form onSubmit={submit} className={styles.add} noValidate>
      <input inputMode="numeric" value={id} onChange={(event) => setId(event.target.value.trim())} placeholder={t('gearId')} aria-label={t('gearId')} />
      <button type="submit" disabled={numberProblem(id, 1, null) !== null || command.isPending}>{t('addGear')}</button>
      <CommandResult command={command} />
    </form>
  );
}

function GearView({ uid, roster }: { uid: string; roster: Roster }) {
  const { t, lang } = useI18n();
  const [kind, setKind] = useState<Kind>('motive');
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState('');
  const q = text.trim().toLowerCase();
  const list: (Motive | Equipment)[] = kind === 'motive' ? roster.motives : roster.equipment;
  const shown = list.filter(({ id, name }) => [String(id), name?.th, name?.en].some((value) => value?.toLowerCase().includes(q)));
  const motive = kind === 'motive' ? roster.motives.find((entry) => entry.uniqueId === open) : undefined;
  const item = kind === 'equipment' ? roster.equipment.find((entry) => entry.uniqueId === open) : undefined;

  return (
    <div className={styles.layout} data-open={motive ?? item ? 'one' : 'none'}>
      <section className={styles.list}>
        <h1>{t('navGear')}</h1>
        <div className={styles.tools}>
        <select value={kind} aria-label={t('category')} onChange={(event) => { setKind(event.target.value as Kind); setOpen(null); }}>
          <option value="motive">{t('motive')} ({roster.motives.length})</option>
          <option value="equipment">{t('equipment')} ({roster.equipment.length})</option>
        </select>
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={t('search')} aria-label={t('search')} />
        <AddGear key={kind} uid={uid} kind={kind} />
        </div>
        {shown.length === 0 && <p className="notice">{q ? t('noResults', { q: text.trim() }) : t('emptyCategory')}</p>}
        {shown.length > 0 && <ul className="tray">
          {shown.map((entry) => {
            const wearer = roster.characters.find(
              (character) => character.motiveId === entry.uniqueId || character.equipmentIds.includes(entry.uniqueId),
            );
            return (
              <li key={entry.uniqueId}>
                <CatalogCard
                  item={{ ...entry, type: kind }}
                  label={`${itemName(entry, lang)} ID ${entry.id} #${entry.uniqueId}`}
                  note={wearer ? t('wornBy', { name: itemName(wearer, lang) }) : t('notWorn')}
                  selected={open === entry.uniqueId}
                  onClick={() => setOpen(entry.uniqueId)}
                />
              </li>
            );
          })}
        </ul>}
      </section>
      <div className={`sheet ${styles.detail}`}>
        {(motive ?? item) && <button type="button" className={styles.back} onClick={() => setOpen(null)}>{t('backToList')}</button>}
        {motive && <MotiveForm key={motive.uniqueId} uid={uid} motive={motive} limits={roster.limits} />}
        {item && <EquipmentForm key={item.uniqueId} uid={uid} item={item} limits={roster.limits} />}
        {!motive && !item && <p className={styles.idle}>{t('gearPick')}</p>}
      </div>
    </div>
  );
}

function Gear({ uid }: { uid: string }) {
  return <QueryView query={useRoster(uid)}>{(roster) => <GearView uid={uid} roster={roster} />}</QueryView>;
}

export function GearPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navGear')} bare>{(uid) => <Gear uid={uid} />}</PlayerPage>;
}
