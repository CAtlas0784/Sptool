import { ApiError } from '../../api/errors';

/**
 * rejected: มั่นใจว่าไม่มีของเข้า ปลดล็อกตะกร้าให้แก้ แล้วครั้งถัดไปใช้ key ใหม่
 * unknown:  ของอาจเข้าแล้ว ล็อกตะกร้าและลองใหม่ได้ด้วย key เดิมเท่านั้น
 */
export type GrantOutcome = 'rejected' | 'unknown';

export function grantOutcome(error: unknown): GrantOutcome {
  if (error instanceof ApiError && error.status < 500) return 'rejected';
  // 5xx อาจพังหลังเขียนไฟล์แล้ว และคำตอบผิดรูปแบบไม่ได้บอกว่าไม่ได้เสก
  // การลองใหม่ด้วย key เดิมปลอดภัยเสมอ จึงเลือกล็อกไว้ดีกว่าเสี่ยงเสกซ้ำ
  return 'unknown';
}
