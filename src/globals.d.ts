/** true เมื่อตั้ง ITEM_IMAGE_DIR ไว้ตอนเปิด dev server หรือตอน build */
declare const __ITEM_IMAGES__: boolean;

interface ImportMetaEnv {
  readonly VITE_USE_MOCK?: string;
  /** ที่อยู่ PS เริ่มต้น ห้ามใส่ token */
  readonly VITE_PS_URL?: string;
}
