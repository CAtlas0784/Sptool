export type Box = { left: number; top: number; width: number; height: number };

/** สัดส่วนของรูปถ่ายบนกระดาน หน่วยเดียวกับ canvas ใน cardTexture */
export const CARD = { width: 792, height: 1256, pad: 30, photo: 924 };
const PHOTO_WIDTH = CARD.width - CARD.pad * 2;
const ART_TOP = 6;
/** ระดับสายตาของภาพครึ่งตัว วัดจากขอบบนของภาพ */
const FACE = 0.41;

/** ตำแหน่งภาพครึ่งตัวในพื้นที่สีของรูปถ่าย */
export function artInPhoto(aspect: number): Box {
  const height = Math.max(CARD.photo + 30, PHOTO_WIDTH / aspect);
  const width = height * aspect;
  return { left: (PHOTO_WIDTH - width) / 2, top: ART_TOP, width, height };
}

/**
 * กรอบโคลสอัปที่ใบหน้าเต็มจอ เป็นจุดนัดพบของการเปลี่ยนหน้า
 * กล้องของกระดานจบที่กรอบนี้ และหน้าปั้นบิลด์เริ่มจากกรอบเดียวกัน ใบหน้าจึงไม่ขยับตอนสลับหน้า
 * center และ scale บอกว่ากลางจอตรงกับจุดไหนของรูปถ่าย และหนึ่งหน่วยของรูปถ่ายเป็นกี่พิกเซล
 */
export function closeUp(screen: { width: number; height: number }, aspect: number) {
  const scale = Math.max(screen.width / PHOTO_WIDTH, screen.height / CARD.photo) / 0.92;
  const art = artInPhoto(aspect);
  const half = screen.height / scale / 2;
  const center = { x: PHOTO_WIDTH / 2, y: Math.min(CARD.photo - half, Math.max(half, art.top + art.height * FACE)) };
  return {
    scale,
    center,
    art: {
      left: screen.width / 2 + (art.left - center.x) * scale,
      top: screen.height / 2 + (art.top - center.y) * scale,
      width: art.width * scale,
      height: art.height * scale,
    } satisfies Box,
  };
}

/** ภาพครึ่งตัวอยู่ตรงไหนของภาพเต็มตัว x กับ w เทียบกับความกว้าง y เทียบกับความสูง */
export type Crop = { x: number; y: number; w: number };

/** ย้ายและย่อขยายภาพเต็มตัว (จุดหมุนมุมซ้ายบน) ให้ส่วนครึ่งตัวทับกรอบที่กำหนดพอดี */
export function alignHero(rest: Box, crop: Crop, art: Box) {
  const scale = art.width / (crop.w * rest.width);
  return { scale, x: art.left - crop.x * rest.width * scale - rest.left, y: art.top - crop.y * rest.height * scale - rest.top };
}
