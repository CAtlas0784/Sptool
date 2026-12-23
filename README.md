# SPtool Web

หน้าเว็บจัดตัวละคร จัดทีม และเสกของสำหรับ Silver Palace PS ของเราเอง เป็นเครื่องมือไม่เป็นทางการ
เปิดมาเป็นภาษาอังกฤษ สลับเป็นไทยได้ที่มุมขวาบน

| อยากรู้ | อ่าน |
|---|---|
| API ที่ฝั่ง PS ต้องทำ | [docs/API_PROPOSAL.md](docs/API_PROPOSAL.md) |
| แผน และรูปแบบกลางของ API | [docs/SPTOOL_WEB.md](docs/SPTOOL_WEB.md) |
| ความคืบหน้า | [docs/PROGRESS.md](docs/PROGRESS.md) |

## เปิดลองด้วยข้อมูลจำลอง

ใช้ Node.js 22 ขึ้นไป คัดลอก `.env.example` เป็น `.env.local` แล้วรัน

```powershell
npm install
npm run dev
```

เปิด http://127.0.0.1:5180 แล้วใช้ได้เลย ไม่ต้องกรอก token

ไอเทมจำลองที่ใช้ลองกรณีพิเศษ:

| ID | ผล |
|---|---|
| 900101 | บันทึกแล้วแต่คำตอบหาย ใช้ลองปุ่มลองใหม่ |
| 900102 | เซิร์ฟเวอร์ไม่รับ |
| 900103 | ปิดใช้งาน |
| 900104 | ซ้อนไม่ได้ แยกเป็นชิ้นใน inventory |

ผู้เล่น 10001, 10002, 10003 ให้ค่า `delivery` เป็น `notified`, `relog_required`, `offline` ตามลำดับ

## ต่อ PS จริง

ใน `.env.local` ตั้ง `VITE_USE_MOCK=false` และใส่พอร์ตจริงใน `PS_PROXY_TARGET` แล้วเปิด dev server ใหม่

ถ้าใส่ที่อยู่ไฟล์ `sptool.token` ของ PS ใน `PS_TOKEN_FILE` ด้วย dev server จะแนบ token ให้เอง ไม่ต้องกรอกในเว็บ
ถ้าไม่ใส่ ยังเปิดดูหน้าเว็บได้ แต่ต้องกรอก token ที่ป้ายสถานะมุมขวาบนก่อนโหลดข้อมูลหรือเสก

## รูปเกม

รูปทั้งหมดอยู่ใน repo private [Argent-evidence/evidence](https://github.com/Argent-evidence/evidence) ไม่อยู่ใน repo นี้ ถ้ามีสิทธิ์อ่าน ให้รัน

```powershell
npm run images
```

จะได้โฟลเดอร์ `.images` แล้วเว็บใช้ให้เอง รันซ้ำเพื่ออัปเดต ไม่มีรูปก็ใช้งานได้ โดยใช้ไอคอนกลางแทน
ถ้าเก็บไว้ที่อื่น ใส่ที่อยู่ใน `ITEM_IMAGE_DIR` ถ้าไม่อยากใช้รูป ให้ตั้งเป็นค่าว่าง (จะได้ไอเทม MOCK กรณีพิเศษด้านบนด้วย)

## Deploy

[deploy.yml](.github/workflows/deploy.yml) ตรวจ lint และ test แล้วขึ้น GitHub Pages กับ Vercel ทุกครั้งที่ `main` เปลี่ยน

| Secret ใน GitHub | ใช้ทำอะไร | ถ้าไม่ตั้ง |
|---|---|---|
| `IMAGES_DEPLOY_KEY` | deploy key แบบอ่านอย่างเดียวของ repo รูป **ตั้งแล้วใครเปิดเว็บก็เห็นรูปเกมได้** | เว็บใช้ไอคอนกลาง |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | ขึ้น Vercel | ข้าม Vercel |

GitHub Pages ต้องตั้ง Settings > Pages > Source เป็น **GitHub Actions**
เว็บที่ deploy ต่อ PS ที่ `http://127.0.0.1:31004` ในเครื่องของคนที่เปิดเว็บ จะใช้ได้เมื่อ PS เปิด CORS ให้ที่อยู่ของเว็บนั้น

## ตรวจงาน

```powershell
npm run lint
npm test
npm run build
npm run e2e
```

e2e ใช้ Google Chrome ที่ติดตั้งในเครื่อง
