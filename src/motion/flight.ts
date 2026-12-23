import { images } from '../components/images';
import { alignHero, closeUp, type Box, type Crop } from './closeUp';
import { EASE_CAMERA, EASE_IN_OUT, still } from './motion';

/**
 * การบินระหว่างกระดานกับหน้าปั้นบิลด์
 * ฉากบังคือภาพโคลสอัปใบหน้าเต็มจอ วางทับระหว่างที่หน้าเว็บด้านหลังสลับ แล้วจางออกเมื่อหน้าถัดไปพร้อมที่กรอบเดียวกัน
 */
type Flight = { id: number; cover: HTMLElement; art: Box; expires: number; landing?: true };
let flight: Flight | null = null;

/** ระหว่างบิน หัวเว็บและแถบล่างเลื่อนออกนอกจอ แล้วเลื่อนกลับเมื่อถึง */
export const hideChrome = () => { document.documentElement.dataset.flight = ''; };
export const showChrome = () => { delete document.documentElement.dataset.flight; };

const screenSize = () => ({ width: document.documentElement.clientWidth, height: window.innerHeight });

async function decoded(src: string) {
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

/** โหลดรูปของหน้าปลายทางไว้ก่อน ระหว่างที่กล้องกำลังซูม */
export const preload = (id: number) => void Promise.all([decoded(images.full(id)), decoded(images.bust(id))]);

/** สร้างฉากบังแบบโปร่งใส null คือไม่มีรูป ให้เปลี่ยนหน้าแบบธรรมดา */
export async function prepareCover(id: number, color: string): Promise<Flight | null> {
  if (still() || !__ITEM_IMAGES__) return null;
  const image = await decoded(images.bust(id));
  if (!image) return null;
  clearCover();
  const { art } = closeUp(screenSize(), image.naturalWidth / image.naturalHeight);
  const cover = document.createElement('div');
  cover.setAttribute('aria-hidden', 'true');
  cover.style.cssText = `position:fixed;inset:0;z-index:40;overflow:hidden;opacity:0;pointer-events:none;background:radial-gradient(70% 90% at 50% 40%, color-mix(in oklab, ${color}, white 22%), ${color} 62%, color-mix(in oklab, ${color}, black 30%))`;
  image.alt = '';
  image.style.cssText = `position:absolute;max-width:none;left:${art.left}px;top:${art.top}px;width:${art.width}px;height:${art.height}px`;
  cover.append(image);
  document.body.append(cover);
  // เผื่อหน้าปลายทางไม่มารับ ฉากบังต้องไม่ค้างอยู่บนจอ
  flight = { id, cover, art, expires: window.setTimeout(clearCover, 4000) };
  return flight;
}

export const showCover = (target: Flight, duration: number, delay: number) =>
  target.cover.animate([{ opacity: 0 }, { opacity: 1 }], { duration, delay, fill: 'forwards', easing: 'linear' }).finished.catch(() => undefined);

/** ขยายจากรูปเล็กที่กดจนเต็มจอ */
export function growCover(target: Flight, from: Box) {
  const { width, height } = screenSize();
  const scale = from.height / height;
  const side = Math.max(0, (width - (from.width / scale)) / 2);
  const x = from.left + from.width / 2 - (width / 2) * scale;
  const y = from.top + from.height / 2 - (height / 2) * scale;
  target.cover.style.transformOrigin = '0 0';
  return target.cover
    .animate(
      [
        { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${scale})`, clipPath: `inset(0 ${side}px)` },
        { opacity: 1, offset: 0.25 },
        { opacity: 1, transform: 'none', clipPath: 'inset(0)' },
      ],
      { duration: 480, fill: 'forwards', easing: EASE_IN_OUT },
    )
    .finished.catch(() => undefined);
}

function clearCover() {
  if (!flight) return;
  window.clearTimeout(flight.expires);
  flight.cover.remove();
  flight = null;
  showChrome();
}

/** ตัวละครที่กำลังบินมา หน้าปลายทางถามเพื่อเตรียมรับ */
export const arrivingId = () => flight?.id ?? null;

/** หน้าปลายทางพร้อมแล้ว ค่อยๆ เอาฉากบังออก */
export function releaseCover(duration = 200) {
  const current = flight;
  showChrome();
  if (!current) return;
  flight = null;
  window.clearTimeout(current.expires);
  const done = () => current.cover.remove();
  current.cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards', easing: 'linear' }).finished.then(done, done);
}

const pose = ({ x, y, scale }: ReturnType<typeof alignHero>) => `translate(${x}px, ${y}px) scale(${scale})`;

/** ซูมออกจากใบหน้าไปที่ท่ายืนของหน้าปั้นบิลด์ คืน true ถ้ามีการบินมาจริง */
export function land(hero: HTMLElement, id: number, crop: Crop | undefined): boolean {
  const arriving = flight;
  if (!arriving || arriving.id !== id) return false;
  if (arriving.landing) return true;
  arriving.landing = true;
  if (!crop) {
    releaseCover(320);
    return true;
  }
  // เงาของภาพที่ขยายหลายเท่ากินแรงเครื่องมาก ใส่กลับเมื่อหยุดแล้ว
  hero.dataset.flying = '';
  const start = () => {
    // วัดหลังรูปโหลดเสร็จ ก่อนหน้านั้นกล่องยังไม่มีขนาด ฉากบังทับอยู่ผู้ใช้จึงไม่เห็น
    const rest = hero.getBoundingClientRect();
    const finish = () => delete hero.dataset.flying;
    if (flight === arriving && rest.width > 0) {
      hero
        .animate([{ transform: pose(alignHero(rest, crop, arriving.art)) }, { transform: 'none' }], { duration: 1250, easing: EASE_CAMERA })
        .finished.then(finish, finish);
    } else finish();
    if (flight === arriving) releaseCover();
  };
  void (hero.querySelector('img')?.decode() ?? Promise.resolve()).then(start, start);
  return true;
}

/** ซูมเข้าหาใบหน้าก่อนกลับไปกระดาน */
export async function takeOff(hero: HTMLElement, id: number, color: string, crop: Crop | undefined) {
  const target = crop && (await prepareCover(id, color));
  if (!target) return;
  hideChrome();
  const to = pose(alignHero(hero.getBoundingClientRect(), crop, target.art));
  hero.dataset.flying = '';
  const motion = hero.animate([{ transform: 'none' }, { transform: to }], { duration: 520, easing: EASE_IN_OUT, fill: 'forwards' });
  target.cover.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: 520, fill: 'forwards' });
  await motion.finished.catch(() => undefined);
}
