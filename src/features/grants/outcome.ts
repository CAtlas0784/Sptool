import { ApiError } from '../../api/errors';

/**
 * rejected: มั่นใจว่าไม่มีของเข้า ปลดล็อกตะกร้าให้แก้ แล้วครั้งถัดไปใช้ key ใหม่
 * unknown:  ของอาจเข้าแล้ว ล็อกตะกร้าและลองใหม่ได้ด้วย key เดิมเท่านั้น
 */
export type GrantOutcome = 'rejected' | 'unknown';

export function grantOutcome(error: unknown): GrantOutcome {
  if (error instanceof ApiError && error.status < 500) return 'rejected';
  // TODO(human): ตัดสินกรณี ApiError 5xx และ ContractError ตอนนี้ทุกอย่างที่เหลือถือว่า unknown
  return 'unknown';
}
