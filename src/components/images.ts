/** ทุกรูปอยู่ใต้ path เดียว ใช้ได้ทั้งที่รากโดเมนและใต้ /ชื่อ-repo/ ของ GitHub Pages */
const file = (path: string) => `${import.meta.env.BASE_URL}item-images/${path}`;

export const images = {
  bust: (id: number) => file(`bust/${id}.webp`),
  head: (id: number) => file(`character/${id}.webp`),
  full: (id: number) => file(`full/${id}.webp`),
  motive: (id: number) => file(`motive/${id}.webp`),
  item: (id: number) => file(`item/${id}.webp`),
  monster: (id: number) => file(`monster/${id}.webp`),
  element: (name: string) => file(`element/${name}.webp`),
  board: (name: string) => file(`board/${name}.webp`),
  /** hash มาจาก manifest ไฟล์เปลี่ยนเมื่อไรเบราว์เซอร์จึงโหลดใหม่เมื่อนั้น */
  data: (name: 'manifest' | 'art' | 'catalog' | 'characters' | 'gear', hash?: string) => file(`${name}.json${hash ? `?v=${hash}` : ''}`),
};
