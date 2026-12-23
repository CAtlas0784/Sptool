import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Character, Roster, Teams } from '../../api/schemas';
import { Art } from '../../components/Art';
import { images } from '../../components/images';
import { ItemImage } from '../../components/ItemImage';
import { itemName, useI18n } from '../../i18n/i18n';
import { useFavorites } from '../characters/favorites';
import { elementColor, loadoutOf, useCharacterMeta } from '../characters/loadout';
import { useStatus } from '../connection/session';
import { useRoster, useTeams } from '../players/command';
import { PlayerPage, QueryView } from '../players/PlayerPage';
import styles from './board.module.css';
import type { BoardCard } from './cardTexture';
import type { BoardScene } from './scene';

const query = (text: string) => typeof window.matchMedia === 'function' && window.matchMedia(text).matches;
const can3D = () => typeof WebGL2RenderingContext !== 'undefined' && query('(min-width: 901px)');

function Photo({ character, roster, color, name }: { character: Character; roster: Roster; color: string; name: string }) {
  const { motive, slots, loose } = loadoutOf(character, roster);
  return (
    <span className={styles.photo}>
      <span className={styles.portrait} style={{ backgroundColor: color }}>
        <Art sources={[images.bust(character.id), images.head(character.id)]} />
      </span>
      <span className={styles.caption}><span>{name}</span><span>{character.level}</span></span>
      <span className={styles.gear}>
        {[motive, ...slots, ...loose].map((piece, index) => (
          <span key={index} data-empty={piece === null}>
            {piece && <ItemImage type={index === 0 ? 'motive' : 'equipment'} id={piece.id} />}
          </span>
        ))}
      </span>
    </span>
  );
}

/** ลิงก์จริงหนึ่งอันต่อหนึ่งรูป บนจอกว้างวางทับฉาก 3 มิติ บนจอแคบหรือเครื่องที่เปิด 3 มิติไม่ได้ใช้เป็นหน้าตาเอง */
function Pinboard({ members, roster }: { members: Character[]; roster: Roster }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const meta = useCharacterMeta();
  const host = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const scene = useRef<BoardScene | null>(null);
  const [ready, setReady] = useState(false);

  const cards = useMemo<BoardCard[]>(
    () =>
      members.map((character) => {
        const { motive, slots, loose } = loadoutOf(character, roster);
        return {
          id: character.id,
          name: itemName(character, lang),
          level: character.level,
          color: elementColor(character.element ?? meta[character.id]?.element),
          art: __ITEM_IMAGES__ ? [images.bust(character.id), images.head(character.id)] : [],
          gear: [motive, ...slots, ...loose].map((piece) => piece && images.item(piece.id)),
        };
      }),
    [members, roster, meta, lang],
  );
  // เทียบด้วยเนื้อหา การโหลดซ้ำที่ได้ข้อมูลเดิมจะไม่สร้างฉากใหม่
  const content = JSON.stringify(cards);

  useEffect(() => {
    const element = host.current;
    if (!element || !can3D()) return;
    let cancelled = false;
    import('./scene')
      .then(({ createBoardScene }) =>
        createBoardScene(element, JSON.parse(content) as BoardCard[], {
          still: query('(prefers-reduced-motion: reduce)'),
          onLayout: (rects) => {
            rects.forEach((rect, index) => {
              const item = list.current?.children[index];
              if (!(item instanceof HTMLElement)) return;
              for (const side of ['left', 'top', 'width', 'height'] as const) item.style[side] = `${rect[side]}px`;
            });
          },
        }),
      )
      .then((created) => {
        if (cancelled) return created.dispose();
        scene.current = created;
        setReady(true);
      })
      // เปิด 3 มิติไม่ได้ก็ยังมีกระดานแบบเรียบให้ใช้
      .catch(() => setReady(false));
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
      setReady(false);
    };
  }, [content]);

  const open = (event: MouseEvent, index: number, id: number) => {
    if (!scene.current || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    void scene.current.open(index).then(() => navigate(`/characters/${id}`));
  };

  return (
    <div className={styles.board} data-3d={ready}>
      <div ref={host} className={styles.scene} aria-hidden="true" />
      <ul ref={list} className={styles.photos}>
        {members.map((character, index) => (
          <li key={character.id}>
            <Link
              to={`/characters/${character.id}`}
              aria-label={`${itemName(character, lang)} ${t('level')} ${character.level}`}
              onClick={(event) => open(event, index, character.id)}
              onPointerEnter={() => scene.current?.hover(index)}
              onPointerLeave={() => scene.current?.hover(null)}
              onFocus={() => scene.current?.hover(index)}
              onBlur={() => scene.current?.hover(null)}
            >
              <Photo character={character} roster={roster} color={cards[index]?.color ?? '#5b4a4d'} name={itemName(character, lang)} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Board({ roster, teams }: { roster: Roster; teams: Teams | null }) {
  const { t, lang } = useI18n();
  const { favorites } = useFavorites();
  const [chosen, setChosen] = useState<number | null>(null);
  // ทีมว่างไม่มีอะไรให้ดูบนกระดาน จัดคนเข้าได้ที่หน้าจัดทีม
  const filled = teams?.teams.filter(({ characterIds, id }) => characterIds.length > 0 || id === teams.activeTeamId) ?? [];
  const team = teams?.teams.find(({ id }) => id === (chosen ?? teams.activeTeamId)) ?? teams?.teams[0];
  // PS ที่ยังไม่มีทีม แสดงสี่ตัวแรกแทน
  const ids = team?.characterIds ?? roster.characters.slice(0, 4).map(({ id }) => id);
  const key = ids.join();
  const members = useMemo(
    () => key.split(',').flatMap((id) => roster.characters.find((character) => String(character.id) === id) ?? []),
    [key, roster],
  );
  const others = roster.characters
    .filter(({ id }) => !ids.includes(id))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)));

  return (
    <>
      <h1 className="visually-hidden">{t('navCharacters')}</h1>
      {members.length ? <Pinboard members={members} roster={roster} /> : <p className={`notice ${styles.none}`}>{t(roster.characters.length ? 'teamEmpty' : 'charactersEmpty')}</p>}
      <div className={styles.foot}>
        {filled.length > 0 && (
          <div className={`sheet ${styles.teams}`} role="group" aria-label={t('navTeams')}>
            {filled.map(({ id }) => (
              <button key={id} type="button" aria-pressed={id === team?.id} onClick={() => setChosen(id)} aria-label={t('team', { id })}>
                {id === team?.id ? t('team', { id }) : id}
              </button>
            ))}
          </div>
        )}
        <div className={styles.film}>
          <ul>
            {others.map((character) => (
              <li key={character.id}>
                <Link to={`/characters/${character.id}`} aria-label={`${itemName(character, lang)} ${t('level')} ${character.level}`}>
                  <Art sources={[images.head(character.id), images.bust(character.id)]} />
                  <span>{character.level}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/characters/all" className={styles.all}>{t('allCharacters', { count: roster.characters.length })}</Link>
        </div>
      </div>
    </>
  );
}

function BoardLoader({ uid }: { uid: string }) {
  const hasTeams = useStatus().data?.features.includes('teams') ?? false;
  const teams = useTeams(uid, hasTeams);
  const roster = useRoster(uid);
  // รอทีมด้วย ไม่อย่างนั้นกระดานจะโผล่มาผิดคนก่อนแล้วสลับ
  if (hasTeams && teams.isPending) return <QueryView query={teams}>{() => null}</QueryView>;
  return <QueryView query={roster}>{(data) => <Board roster={data} teams={teams.data ?? null} />}</QueryView>;
}

export function BoardPage() {
  const { t } = useI18n();
  return <PlayerPage title={t('navCharacters')} bare className={styles.page}>{(uid) => <BoardLoader uid={uid} />}</PlayerPage>;
}
