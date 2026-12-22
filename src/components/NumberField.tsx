import { useId } from 'react';
import { useI18n } from '../i18n/i18n';

/** max เป็น null แปลว่า PS ไม่ได้บอกเพดาน เว็บจะไม่เดา */
export function numberProblem(text: string, min: number, max: number | null | undefined) {
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text)) || Number(text) < min) return 'invalid';
  return max != null && Number(text) > max ? 'too-high' : null;
}

export function NumberField({ label, value, min, max, onChange }: {
  label: string;
  value: string;
  min: number;
  max: number | null | undefined;
  onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  const problemId = useId();
  const problem = numberProblem(value, min, max);
  return (
    <div>
      <label className="field">
        <span>{label}{max != null && ` (${t('levelTooHigh', { max })})`}</span>
        <input
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value.trim())}
          aria-invalid={problem !== null}
          aria-describedby={problem ? problemId : undefined}
        />
      </label>
      {problem && (
        <p id={problemId} className="error">
          {problem === 'invalid' ? t('levelInvalid', { min }) : t('levelTooHigh', { max: max ?? '' })}
        </p>
      )}
    </div>
  );
}
