/** สีธาตุจากตาราง C_CharacterElementTable ของเกม */
const ELEMENT_COLORS: Record<string, string> = {
  fire: '#aa1809',
  ice: '#20929a',
  thunder: '#b57a08',
  gravity: '#51239a',
  radiation: '#0b7d2b',
  burst: '#434aa4',
  corrosion: '#770625',
};
export const elementColor = (element: string | null | undefined) => ELEMENT_COLORS[element ?? ''] ?? '#5b4a4d';
