import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Art } from '../../components/Art';
import { elementColor } from '../../components/elementColor';
import { images } from '../../components/images';
import { ItemImage } from '../../components/ItemImage';
import { itemName, useI18n } from '../../i18n/i18n';
import { arrivingId, hideChrome, preload, prepareCover, releaseCover, showChrome, showCover } from '../../motion/flight';
import { still } from '../../motion/motion';
import { SmoothLink } from '../../motion/SmoothLink';
import { useFly } from '../../motion/useFly';
import { SLOTS } from '../../workspace/game';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { buildOf } from '../../workspace/workspace';
import { useFavorites } from '../characters/favorites';
import styles from './board.module.css';
import type { BoardCard } from './cardTexture';
import type { BoardScene } from './scene';

const query = (text: string) => typeof window.matchMedia === 'function' && window.matchMedia(text).matches;
const can3D = () => typeof WebGL2RenderingContext !== 'undefined' && query('(min-width: 901px)');

type Member = { id: number; name: string; level: number; color: string; /** Motive แล้วตามด้วยห้าช่อง */ gear: (number | null)[] };

function Photo({ member }: { member: Member }) {
  return (
    <span className={styles.photo}>
      <span className={styles.portrait} style={{ backgroundColor: member.color }}>
        <Art sources={[images.bust(member.id), images.head(member.id)]} />
      </span>
      <span className={styles.caption}><span>{member.name}</span><span>{member.level}</span></span>
      <span className={styles.gear}>
        {member.gear.map((id, index) => (
          <span key={index} data-empty={id === null}>{id !== null && <ItemImage type="equipment" id={id} />}</span>
        ))}
      </span>
    </span>
  );
}

/** สร้างฉากครั้งเดียวแล้วเก็บไว้ กลับมาหน้านี้จะได้ไม่ต้องสร้างผนังใหม่ */
let sharedScene: Promise<BoardScene> | null = null;
const openScene = () =>
  (sharedScene ??= import('./scene').then(({ createBoardScene }) => createBoardScene({ still: still() })));

/** loading: รอฉาก, ready: ใช้ฉาก 3 มิติ, flat: จอแคบหรือเปิด 3 มิติไม่ได้ ใช้รูปแบบเรียบ */
type Stage = 'loading' | 'ready' | 'flat';

/** ลิงก์จริงหนึ่งอันต่อหนึ่งรูป บนจอกว้างวางทับฉาก 3 มิติ บนจอแคบหรือเครื่องที่เปิด 3 มิติไม่ได้ใช้เป็นหน้าตาเอง */
function Pinboard({ members }: { members: Member[] }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const fly = useFly();
  const host = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const scene = useRef<BoardScene | null>(null);
  const [stage, setStage] = useState<Stage>(() => (can3D() ? 'loading' : 'flat'));
  // เทียบด้วยเนื้อหา วาดซ้ำด้วยข้อมูลเดิมจะไม่แตะฉาก
  const content = JSON.stringify(
    members.map((member): BoardCard => ({
      ...member,
      art: __ITEM_IMAGES__ ? [images.bust(member.id), images.head(member.id)] : [],
      gear: member.gear.map((id) => (id === null ? null : images.item(id))),
    })),
  );
  const latest = useRef(content);

  useEffect(() => {
    const element = host.current;
    if (!element || !can3D()) {
      releaseCover();
      return;
    }
    let left = false;
    const cards = () => JSON.parse(latest.current) as BoardCard[];
    const arriving = arrivingId();
    openScene()
      .then(async (shared) => {
        if (left) return;
        shared.attach(element, (rects) => {
          rects.forEach((rect, index) => {
            const item = list.current?.children[index];
            if (!(item instanceof HTMLElement)) return;
            for (const side of ['left', 'top', 'width', 'height'] as const) item.style[side] = `${rect[side]}px`;
          });
        });
        scene.current = shared;
        const index = cards().findIndex(({ id }) => id === arriving);
        const shown = shared.show(cards());
        // กลับมาจากหน้าปั้นบิลด์: รอรูปใหม่วาดเสร็จ เริ่มที่ใบหน้าเดียวกัน แล้วถอยกล้องออก
        if (arriving !== null) await shown;
        if (left) return;
        if (index >= 0) shared.zoomOut(index);
        setStage('ready');
        releaseCover(150);
      })
      // เปิด 3 มิติไม่ได้ก็ยังมีกระดานแบบเรียบให้ใช้
      .catch(() => {
        if (left) return;
        sharedScene = null;
        setStage('flat');
        releaseCover();
      });
    return () => {
      left = true;
      scene.current?.detach();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (latest.current === content) return;
    latest.current = content;
    void scene.current?.show(JSON.parse(content) as BoardCard[]);
  }, [content]);

  const open = async (event: MouseEvent<HTMLAnchorElement>, index: number, member: Member) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || still()) return;
    event.preventDefault();
    const active = scene.current;
    if (!active) return fly(event.currentTarget.querySelector(`.${styles.portrait}`) ?? event.currentTarget, member.id, member.color);
    hideChrome();
    preload(member.id);
    const zoomed = active.zoomIn(index);
    const cover = await prepareCover(member.id, member.color);
    // ฉากบังเริ่มขึ้นช่วงท้ายที่กล้องเกือบหยุด ใบหน้าตรงกันแล้ว
    if (cover) await showCover(cover, 120, 520);
    else showChrome();
    await zoomed;
    void navigate(`/characters/${member.id}`);
  };

  return (
    <div className={styles.board} data-stage={stage}>
      <div ref={host} className={styles.scene} aria-hidden="true" />
      <ul ref={list} className={styles.photos}>
        {members.map((member, index) => (
          <li key={member.id} style={{ '--i': index } as CSSProperties}>
            <Link
              to={`/characters/${member.id}`}
              aria-label={`${member.name} ${t('level')} ${member.level}`}
              onClick={(event) => void open(event, index, member)}
              onPointerEnter={() => scene.current?.hover(index)}
              onPointerLeave={() => scene.current?.hover(null)}
              onFocus={() => scene.current?.hover(index)}
              onBlur={() => scene.current?.hover(null)}
            >
              <Photo member={member} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** กลับมาแล้วเห็นทีมที่ดูค้างไว้ */
const LAST_TEAM = 'sptool.boardTeam';

export function BoardPage() {
  const { t, lang } = useI18n();
  const { game, workspace } = useWorkspace();
  const { favorites } = useFavorites();
  const fly = useFly();
  const [chosen, setChosen] = useState(() => {
    const arriving = arrivingId();
    const seen = [Number(sessionStorage.getItem(LAST_TEAM)), workspace.activeTeamId].find((id) => workspace.teams.some((entry) => entry.id === id && (arriving === null || entry.characterIds.includes(arriving))));
    return seen ?? workspace.teams.find(({ characterIds }) => arriving !== null && characterIds.includes(arriving))?.id ?? workspace.activeTeamId;
  });
  const choose = (id: number) => {
    sessionStorage.setItem(LAST_TEAM, String(id));
    setChosen(id);
  };
  // ทีมว่างไม่มีอะไรให้ดูบนกระดาน จัดคนเข้าได้ที่หน้าจัดทีม
  const filled = workspace.teams.filter(({ characterIds, id }) => characterIds.length > 0 || id === workspace.activeTeamId);
  const team = filled.find(({ id }) => id === chosen) ?? filled[0];
  const members = (team?.characterIds ?? []).map((id): Member => {
    const build = buildOf(workspace, id);
    return {
      id,
      name: itemName(game.named(id, 'character'), lang),
      level: build.level,
      color: elementColor(game.metas[id]?.element),
      gear: [build.motive?.id ?? null, ...SLOTS.map((slot) => build.equipment.find((piece) => game.gear.items[piece.id]?.slot === slot)?.id ?? null)],
    };
  });
  const others = game.characterIds
    .filter((id) => !team?.characterIds.includes(id))
    .sort((a, b) => Number(favorites.includes(b)) - Number(favorites.includes(a)));

  return (
    <main className={styles.page}>
      <h1 className="visually-hidden">{t('navCharacters')}</h1>
      {members.length ? <Pinboard members={members} /> : (
        <p className={`notice ${styles.none}`}>{t('teamEmpty')} <SmoothLink to="/teams">{t('navTeams')}</SmoothLink></p>
      )}
      <div className={styles.foot}>
        <div className={`sheet ${styles.teams}`} role="group" aria-label={t('navTeams')}>
          {filled.map(({ id }) => (
            <button key={id} type="button" aria-pressed={id === team?.id} onClick={() => choose(id)} aria-label={t('team', { id })}>
              {id === team?.id ? t('team', { id }) : id}
            </button>
          ))}
        </div>
        <div className={styles.film}>
          <ul>
            {others.map((id) => {
              const { level } = buildOf(workspace, id);
              return (
                <li key={id}>
                  <Link
                    to={`/characters/${id}`}
                    aria-label={`${itemName(game.named(id, 'character'), lang)} ${t('level')} ${level}`}
                    onClick={(event) => {
                      if (event.ctrlKey || event.metaKey || event.shiftKey || still()) return;
                      event.preventDefault();
                      fly(event.currentTarget, id, elementColor(game.metas[id]?.element));
                    }}
                  >
                    <Art sources={[images.head(id), images.bust(id)]} />
                    <span>{level}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <SmoothLink to="/characters/all" className={styles.all}>{t('allCharacters', { count: game.characterIds.length })}</SmoothLink>
        </div>
      </div>
    </main>
  );
}
