import { useState } from 'react';

const KEY = 'sptool.favorites';

function read(): number[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is number => typeof id === 'number') : [];
  } catch {
    return [];
  }
}

/** ตัวละครที่ปักหมุด เก็บในเบราว์เซอร์เท่านั้น ไม่ส่งไป PS */
export function useFavorites() {
  const [favorites, setFavorites] = useState(read);
  const toggle = (id: number) => {
    const next = favorites.includes(id) ? favorites.filter((entry) => entry !== id) : [...favorites, id];
    localStorage.setItem(KEY, JSON.stringify(next));
    setFavorites(next);
  };
  return { favorites, toggle };
}
