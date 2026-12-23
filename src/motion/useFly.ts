import { useNavigate } from 'react-router-dom';
import { growCover, hideChrome, preload, prepareCover, showChrome } from './flight';

/** บินจากรูปเล็กไปหน้าปั้นบิลด์ รูปขยายเต็มจอก่อนแล้วค่อยสลับหน้า */
export function useFly() {
  const navigate = useNavigate();
  return (from: Element, id: number, color: string) => {
    preload(id);
    hideChrome();
    void prepareCover(id, color).then(async (cover) => {
      if (cover) await growCover(cover, from.getBoundingClientRect());
      else showChrome();
      void navigate(`/characters/${id}`);
    });
  };
}
