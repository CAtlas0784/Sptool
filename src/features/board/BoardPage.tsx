import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Art } from '../../components/Art';
import { elementColor } from '../../components/elementColor';
import { images } from '../../components/images';
import { ItemImage } from '../../components/ItemImage';
import { itemName, useI18n } from '../../i18n/i18n';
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

/** ลิงก์จริงหนึ่งอันต่อหนึ่งรูป บนจอกว้างวางทับฉาก 3 มิติ บนจอแคบหรือเครื่องที่เปิด 3 มิติไม่ได้ใช้เป็นหน้าตาเอง */
function Pinboard({ members }: { members: Member[] }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const host = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const scene = useRef<BoardScene | null>(null);
  const [ready, setReady] = useState(false);
  // เทียบด้วยเนื้อหา วาดซ้ำด้วยข้อมูลเดิมจะไม่สร้างฉากใหม่
  const content = JSON.stringify(
    members.map((member): BoardCard => ({
      ...member,
      art: __ITEM_IMAGES__ ? [images.bust(member.id), images.head(member.id)] : [],
      gear: member.gear.map((id) => (id === null ? null : images.item(id))),
    })),
  );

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
        {members.map((member, index) => (
          <li key={member.id}>
            <Link
              to={`/characters/${member.id}`}
              aria-label={`${member.name} ${t('level')} ${member.level}`}
              onClick={(event) => open(event, index, member.id)}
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

export function BoardPage() {
  const { t, lang } = useI18n();
  const { game, workspace } = useWorkspace();
  const { favorites } = useFavorites();
  const [chosen, setChosen] = useState(workspace.activeTeamId);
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
        <p className={`notice ${styles.none}`}>{t('teamEmpty')} <Link to="/teams">{t('navTeams')}</Link></p>
      )}
      <div className={styles.foot}>
        <div className={`sheet ${styles.teams}`} role="group" aria-label={t('navTeams')}>
          {filled.map(({ id }) => (
            <button key={id} type="button" aria-pressed={id === team?.id} onClick={() => setChosen(id)} aria-label={t('team', { id })}>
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
                  <Link to={`/characters/${id}`} aria-label={`${itemName(game.named(id, 'character'), lang)} ${t('level')} ${level}`}>
                    <Art sources={[images.head(id), images.bust(id)]} />
                    <span>{level}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link to="/characters/all" className={styles.all}>{t('allCharacters', { count: game.characterIds.length })}</Link>
        </div>
      </div>
    </main>
  );
}
