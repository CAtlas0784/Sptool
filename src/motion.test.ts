import { expect, test } from 'vitest';
import { alignHero, artInPhoto, CARD, closeUp } from './motion/closeUp';

const SCREENS = [{ width: 1920, height: 1080 }, { width: 2560, height: 1080 }, { width: 390, height: 844 }];

test.each(SCREENS)('โคลสอัปอยู่ในพื้นที่สีของรูปเสมอ ไม่เห็นขอบกระดาษ $width x $height', (screen) => {
  const { scale, center } = closeUp(screen, 0.78);
  const [halfWidth, halfHeight] = [screen.width / scale / 2, screen.height / scale / 2];
  expect(center.x - halfWidth).toBeGreaterThanOrEqual(0);
  expect(center.x + halfWidth).toBeLessThanOrEqual(CARD.width - CARD.pad * 2);
  expect(center.y - halfHeight).toBeGreaterThanOrEqual(0);
  expect(center.y + halfHeight).toBeLessThanOrEqual(CARD.photo);
});

test('ภาพเต็มตัวถูกย้ายไปซ้อนภาพครึ่งตัวพอดี ใบหน้าจึงไม่ขยับตอนสลับหน้า', () => {
  const crop = { x: 0.27, y: 0.05, w: 0.5 };
  const rest = { left: 120, top: 90, width: 700, height: 1180 };
  const { art } = closeUp({ width: 1920, height: 1080 }, 0.78);
  const { x, y, scale } = alignHero(rest, crop, art);
  expect(rest.left + x + crop.x * rest.width * scale).toBeCloseTo(art.left);
  expect(rest.top + y + crop.y * rest.height * scale).toBeCloseTo(art.top);
  expect(crop.w * rest.width * scale).toBeCloseTo(art.width);
});

test('ภาพครึ่งตัวเต็มพื้นที่สีเสมอ ไม่ว่าสัดส่วนไหน', () => {
  for (const aspect of [0.5, 0.79, 1.2]) {
    const box = artInPhoto(aspect);
    expect(box.left).toBeLessThanOrEqual(0);
    expect(box.top + box.height).toBeGreaterThanOrEqual(CARD.photo);
  }
});
