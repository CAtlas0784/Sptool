import { useLayoutEffect } from 'react';
import { useLocation, useNavigate, type NavigateOptions } from 'react-router-dom';

/** กล้อง: ออกตัวนุ่ม วิ่งเร็วกลางทาง แล้วค่อยๆ หยุด */
export const EASE_CAMERA = 'cubic-bezier(0.55, 0, 0.12, 1)';
export const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.3, 1)';

/** ผู้ใช้ขอให้ลดการเคลื่อนไหว หรือเครื่องที่เล่นไม่ได้ ทุกอย่างต้องยังใช้งานได้ทันที */
export const still = () =>
  typeof Element.prototype.animate !== 'function' ||
  (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

let committed: (() => void) | null = null;

/** วางไว้ที่โครงเว็บ บอกว่าหน้าใหม่วาดลง DOM แล้ว */
export function useCommitSignal() {
  const { key } = useLocation();
  useLayoutEffect(() => {
    committed?.();
    committed = null;
  }, [key]);
}

/** ลำดับของหน้าบนผนัง กล้องแพนไปทางขวาเมื่อไปหน้าที่อยู่ถัดไป */
const ORDER = ['/characters', '/teams', '/items', '/inventory', '/sync', '/account', '/profile', '/console', '/connect', '/backup'];
const placeOf = (path: string) => {
  const at = ORDER.findIndex((entry) => path.startsWith(entry));
  return at < 0 ? 0 : at;
};
/** pan: คนละหมวด แพนกล้อง, turn: ตัวละครอีกตัวหรือหน้าในหมวดเดียวกัน เลื่อนสั้นๆ */
function moveKind(from: string, to: string) {
  const step = placeOf(to) - placeOf(from);
  if (/^\/characters\/\d/.test(from) && /^\/characters\/\d/.test(to)) return 'turn';
  if (step === 0) return 'swap';
  return step > 0 ? 'forward' : 'back';
}

/** เปลี่ยนหน้าแบบค่อยๆ สลับภาพ เบราว์เซอร์ที่ไม่รองรับจะเปลี่ยนทันทีเหมือนเดิม */
export function useSmoothNavigate() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (to: string, options?: NavigateOptions) => {
    if (typeof document.startViewTransition !== 'function' || still()) return void navigate(to, options);
    document.documentElement.dataset.move = moveKind(pathname, to);
    const transition = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          committed = resolve;
          // กดลิงก์หน้าเดิม location อาจไม่เปลี่ยน อย่าให้หน้าจอค้าง
          window.setTimeout(resolve, 400);
          void navigate(to, options);
        }),
    );
    const finish = () => delete document.documentElement.dataset.move;
    transition.finished.then(finish, finish);
  };
}
