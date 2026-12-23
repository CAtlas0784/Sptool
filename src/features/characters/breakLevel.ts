/** ช่วงเลเวลของแต่ละขั้นทะลุ จาก P_MotiveLevelTemplateTable ตัวละครใช้ช่วงเดียวกัน (PS ยืนยันแล้ว) */
const RANGES = [[1, 20], [20, 30], [30, 40], [40, 50], [50, 60], [60, 70], [70, 80], [80, 80]] as const;

/**
 * ขั้นทะลุที่รองรับเลเวลนี้ PS ไม่รับเลเวลที่อยู่นอกช่วงของขั้น
 * ขั้นปัจจุบันยังรองรับก็ไม่เปลี่ยน เลเวลที่ไม่รู้จักคืน null เพราะไม่เดา
 */
export function breakFor(level: number, current: number, max: number | null | undefined): number | null {
  const fits = (step: number) => {
    const range = RANGES[step];
    return range !== undefined && level >= range[0] && level <= range[1] && (max == null || step <= max);
  };
  if (fits(current)) return current;
  const found = RANGES.findIndex((_, step) => fits(step));
  return found < 0 ? null : found;
}
