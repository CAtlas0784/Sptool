import { CanvasTexture, SRGBColorSpace } from 'three';
import { artInPhoto, CARD } from '../../motion/closeUp';

export type BoardCard = {
  id: number;
  name: string;
  level: number;
  color: string;
  /** รูปครึ่งตัวก่อน แล้วค่อยรูปหัว ใช้อันแรกที่โหลดได้ */
  art: string[];
  /** Motive ตามด้วยอุปกรณ์แต่ละช่อง null คือยังไม่ใส่ */
  gear: (string | null)[];
};

const { width: W, height: H, pad: PAD, photo: PHOTO } = CARD;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

async function firstImage(sources: string[]) {
  for (const src of sources) {
    const image = await loadImage(src);
    if (image) return image;
  }
  return null;
}

/** วาดรูปถ่ายหนึ่งใบลง canvas เพื่อใช้เป็นผิวกระดาษในฉาก */
export async function cardTexture(card: BoardCard) {
  const [art, ...gear] = await Promise.all([
    firstImage(card.art),
    ...card.gear.map((src) => (src ? loadImage(src) : null)),
    document.fonts.load("74px 'Chonburi'", card.name),
  ]).then((all) => all.slice(0, -1) as (HTMLImageElement | null)[]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas is not available');

  g.fillStyle = '#efe7dc';
  g.fillRect(0, 0, W, H);
  g.save();
  g.beginPath();
  g.rect(PAD, PAD, W - PAD * 2, PHOTO);
  g.clip();
  g.fillStyle = card.color;
  g.fillRect(PAD, PAD, W - PAD * 2, PHOTO);
  const light = g.createRadialGradient(W / 2, 360, 60, W / 2, 440, 760);
  light.addColorStop(0, 'rgb(255 255 255 / 0.24)');
  light.addColorStop(0.55, 'rgb(0 0 0 / 0)');
  light.addColorStop(1, 'rgb(0 0 0 / 0.45)');
  g.fillStyle = light;
  g.fillRect(PAD, PAD, W - PAD * 2, PHOTO);
  if (art) {
    const box = artInPhoto(art.width / art.height);
    g.drawImage(art, PAD + box.left, PAD + box.top, box.width, box.height);
  }
  g.restore();

  g.fillStyle = '#1f1210';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'right';
  g.font = "74px 'Chonburi'";
  g.fillText(String(card.level), W - PAD - 4, 1050);
  const room = W - PAD * 2 - g.measureText(String(card.level)).width - 40;
  g.textAlign = 'left';
  const size = Math.min(74, (74 * room) / g.measureText(card.name).width);
  g.font = `${size}px 'Chonburi'`;
  g.fillText(card.name, PAD + 4, 1050);

  const gap = 14;
  const cell = (W - PAD * 2 - gap * (gear.length - 1)) / gear.length;
  card.gear.forEach((src, index) => {
    const x = PAD + index * (cell + gap);
    const y = 1092;
    if (!src) {
      g.strokeStyle = '#a08d80';
      g.lineWidth = 4;
      g.setLineDash([12, 8]);
      g.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
      return;
    }
    g.fillStyle = '#d9cdbf';
    g.fillRect(x, y, cell, cell);
    const image = gear[index];
    if (image) g.drawImage(image, x + 5, y + 5, cell - 10, cell - 10);
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: art ? art.width / art.height : (W - PAD * 2) / PHOTO };
}
