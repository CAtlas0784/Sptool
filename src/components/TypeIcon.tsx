/** ไอคอนกลางตามหมวด วาดเอง ไม่ใช้ภาพจากเกม */
const paths: Record<string, string> = {
  currency: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm0 4.5 4 4-4 4-4-4 4-4Z',
  material: 'M12 3.5 19.5 8v8L12 20.5 4.5 16V8L12 3.5Zm0 8.5v8.5M12 12l7.5-4M12 12 4.5 8',
};

export function TypeIcon({ type }: { type: string }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[type] ?? 'M5 5h14v14H5z'} />
    </svg>
  );
}
