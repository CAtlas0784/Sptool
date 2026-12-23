import { useState } from 'react';
import { NumberField, numberProblem } from './NumberField';

/** ค่าที่พิมพ์ผิดยังแสดงให้แก้ แต่จะบันทึกเฉพาะค่าที่ใช้ได้ ออกจากช่องแล้วกลับเป็นค่าล่าสุดที่ถูก */
export function useLiveNumber(value: number, min: number, max: number, onCommit: (value: number) => void) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? String(value);
  return {
    text: shown,
    problem: numberProblem(shown, min, max),
    change: (next: string) => {
      const valid = numberProblem(next, min, max) === null;
      setText(valid ? null : next);
      if (valid && Number(next) !== value) onCommit(Number(next));
    },
    settle: () => setText(null),
  };
}

export function LiveNumber({ label, value, min, max, onCommit }: {
  label: string; value: number; min: number; max: number; onCommit: (value: number) => void;
}) {
  const live = useLiveNumber(value, min, max, onCommit);
  return <div onBlur={live.settle}><NumberField label={label} value={live.text} min={min} max={max} onChange={live.change} /></div>;
}
