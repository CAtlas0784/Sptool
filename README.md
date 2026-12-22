# SPtool Web

หน้าเว็บเสกของสำหรับ Silver Palace PS ของเราเอง เป็นเครื่องมือไม่เป็นทางการ
แผนและสัญญา API อยู่ใน [SPTOOL_WEB.md](SPTOOL_WEB.md) ความคืบหน้าอยู่ใน [docs/PROGRESS.md](docs/PROGRESS.md)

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

## รูปไอเทม

ใส่ที่อยู่โฟลเดอร์รูปใน `ITEM_IMAGE_DIR` จัดไฟล์เป็น `item/<id>.png`, `character/<id>.png` และ `monster/<id>.png` ไม่มีรูปก็ใช้ไอคอนกลางให้เอง

ถ้ามี `catalog.json` ในโฟลเดอร์เดียวกัน เว็บจะใช้ค้นชื่อไอเทม ตัวละคร และมอนสเตอร์ ระหว่างที่ PS ยังไม่มี `/catalog`
อยากลองไอเทม MOCK กรณีพิเศษด้านบน ให้ปล่อย `ITEM_IMAGE_DIR` ว่างไว้
รูปเป็นของเกม ห้ามเอาขึ้น repo

## ตรวจงาน

```powershell
npm run lint
npm test
npm run build
npm run e2e
```

e2e ใช้ Google Chrome ที่ติดตั้งในเครื่อง
