import { useState } from 'react';

/** ลองรูปตามลำดับ ไม่มีสักรูปก็ใช้เงาคนที่วาดเอง */
export function Art({ sources, className }: { sources: string[]; className?: string | undefined }) {
  const [failed, setFailed] = useState(0);
  const src = __ITEM_IMAGES__ ? sources[failed] : undefined;
  if (src) return <img className={className} src={src} alt="" onError={() => setFailed(failed + 1)} />;
  return (
    <svg className={className} viewBox="0 0 100 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path fill="currentColor" opacity="0.35" d="M50 18c-7 0-12 5-13 12l-13 3c-2 1-2 3 0 3h9c0 14 7 24 17 24s17-10 17-24h9c2 0 2-2 0-3l-13-3c-1-7-6-12-13-12ZM14 120c0-34 14-50 36-50s36 16 36 50Z" />
    </svg>
  );
}
