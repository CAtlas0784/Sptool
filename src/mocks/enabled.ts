/** mock ใช้ได้เฉพาะ dev server ตอน build ค่านี้เป็น false เสมอ */
export const mockEnabled = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK === 'true';
export const mockToken = mockEnabled ? 'MOCK-TOKEN' : null;
