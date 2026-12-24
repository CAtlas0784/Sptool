# SPtool Web

> ตั้งแต่ 2026-12-24 PS ไม่ใช้ token แล้ว ส่วนที่พูดถึง token และหน้า `/connect` ด้านล่างเป็นแผนเดิม ดูของปัจจุบันใน [PROGRESS.md](PROGRESS.md)

ไฟล์เดียวสำหรับ repo `sptool-web` รวมแผนหน้าเว็บและสัญญา API ที่ต้องใช้
เป็นหน้าเว็บสำหรับเสกของและแต่งตัวละครใน Silver Palace PS ของเราเอง

---

## 1. ข้อตกลงหลัก

- Repo ใหม่ชื่อ `sptool-web` ไม่รวมกับโค้ด PS
- เว็บคุยกับ PS ผ่าน API เท่านั้น ห้ามต่อฐานข้อมูลตรง
- ใช้กับ PS ของเราเท่านั้น ไม่มีช่องทางต่อเซิร์ฟเวอร์ทางการ
- เว็บไม่ตัดสินว่าเสกได้หรือไม่ เซิร์ฟเวอร์ตรวจซ้ำเสมอ
- ห้ามแสดงว่าสำเร็จก่อนได้รับ `ok: true`
- ไม่เดา ID, ชื่อ หรือค่าสูงสุด ให้ใช้ข้อมูลจาก catalog

**เรื่อง GaC-srtool:** ให้ตรวจโค้ดและ license ก่อน แล้วหยิบเฉพาะ layout หรือ component ที่ใช้ได้ ไม่ fork มาทั้งก้อน เพราะข้อมูลและ logic เดิมเป็นของ Star Rail

---

## 2. Stack

| ส่วน | ใช้ |
|---|---|
| Build | Vite |
| UI | React + TypeScript (strict) |
| Style | CSS Modules + CSS variables |
| ดึงข้อมูล | TanStack Query |
| ตรวจ response | Zod |
| API จำลอง | MSW |
| Test | Vitest + Testing Library, Playwright |

ตะกร้าและ session ใช้ React Context ก่อน ยังไม่ต้องเพิ่ม state library

---

## 3. โครงโฟลเดอร์

SPTOOL_WEB.md วางไว้ใน docs/

```text
sptool-web/
├─ docs/
│  └─ PROGRESS.md
├─ src/
│  ├─ api/            client, schemas, errors
│  ├─ mocks/          MSW handlers และข้อมูลสมมติ
│  ├─ features/
│  │  ├─ connection/
│  │  ├─ players/
│  │  ├─ catalog/
│  │  ├─ grants/
│  │  ├─ characters/  เฟส 2
│  │  └─ profile/     เฟส 3
│  ├─ components/     ปุ่ม, input, dialog, toast
│  ├─ i18n/           th, en
│  └─ styles/
├─ tests/e2e/
├─ .env.example
└─ README.md
```

---

## 4. หน้าเว็บ

| Route | หน้า | เฟส |
|---|---|---|
| `/connect` | ใส่ URL และ token, ทดสอบการเชื่อมต่อ | 1 |
| `/items` | เลือกผู้เล่น ค้นหา ใส่ตะกร้า และเสก | 1 |
| `/inventory` | ดูของปัจจุบัน | 1 |
| `/characters` | เพิ่มและแต่งตัวละคร | 2 |
| `/profile` | Import, export, เปรียบเทียบ และ sync | 3 |

### หน้าเสกของ

```text
┌──────────────────────────────────────────────────┐
│ SPtool   [ผู้เล่น: 10001 ● ออนไลน์]   เชื่อมต่อแล้ว │
├──────────────────────────────┬───────────────────┤
│ ค้นหา ID หรือชื่อ  [หมวด v]   │ ตะกร้า (2)        │
│                              │ เงิน     100,000  │
│ [ไอเทม] [ไอเทม] [ไอเทม]       │ วัสดุ         50  │
│ [ไอเทม] [ไอเทม] [ไอเทม]       │                   │
│                              │ [เสก 2 รายการ]    │
└──────────────────────────────┴───────────────────┘
```

- มือถือ: ตะกร้าเป็นแถบล่าง กดแล้วเปิดเต็มจอ
- แสดง UID ผู้เล่นใกล้ปุ่มเสกเสมอ กันเสกผิดคน
- เปลี่ยนผู้เล่นแล้วเก็บตะกร้าไว้ แต่ต้องแสดงผู้รับคนใหม่ชัดเจน
- ไม่มีรูปให้ใช้ไอคอนกลางตามหมวด และแสดง ID

---

## 5. สัญญา API

ส่วนนี้คัดมาจาก `SILVER_PALACE_PS.md` ฝั่ง PS เป็นเจ้าของสัญญา ถ้าแก้ API ต้องอัปเดตทั้งสองไฟล์

Base: `http://127.0.0.1:<port>/sptool/v1`

| Method | Route | หน้าที่ | เฟส |
|---|---|---|---|
| GET | `/status` | เวอร์ชัน API, เวอร์ชันเกม, ฟีเจอร์ที่รองรับ | 1 |
| GET | `/players` | รายชื่อผู้เล่นและสถานะออนไลน์ | 1 |
| GET | `/catalog/{type}?q=&page=` | ค้นหาไอเทมหรือตัวละครจาก ID/ชื่อ | 1 |
| POST | `/players/{uid}/grants` | เสกของหนึ่งหรือหลายรายการ | 1 |
| GET | `/players/{uid}/inventory` | ดูของปัจจุบัน | 1 |
| POST | `/players/{uid}/characters` | เพิ่มตัวละคร | 2 |
| PATCH | `/players/{uid}/characters/{id}` | แก้เลเวลหรืออุปกรณ์ | 2 |
| GET | `/players/{uid}/profile` | Export JSON | 3 |
| POST | `/players/{uid}/profile/validate` | ตรวจไฟล์โดยไม่บันทึก | 3 |
| PUT | `/players/{uid}/profile` | Import/Sync ทั้งชุด | 3 |
| POST | `/players/{uid}/unlock` | ปลดล็อกฟีเจอร์ผ่าน `UnlockService` | 3 |

### ตัวอย่างเสกของ

```http
POST /sptool/v1/players/10001/grants
Authorization: Bearer <token>
Idempotency-Key: 6f1c2d8e-0001
Content-Type: application/json
```

```json
{
  "items": [
    { "type": "currency", "id": 1, "amount": 100000 },
    { "type": "material", "id": 2001, "amount": 50 }
  ]
}
```

ID ในตัวอย่างเป็นค่าสมมติ

```json
{
  "ok": true,
  "requestId": "req_01",
  "data": {
    "granted": [
      { "type": "currency", "id": 1, "before": 500, "after": 100500 },
      { "type": "material", "id": 2001, "before": 0, "after": 50 }
    ],
    "saved": true,
    "delivery": "notified"
  }
}
```

`delivery` มีสามค่า:

- `notified`: ส่ง notify แล้ว
- `relog_required`: บันทึกแล้ว แต่ต้องเข้าเกมใหม่
- `offline`: ผู้เล่นออฟไลน์ จะเห็นตอนล็อกอิน

`notified` แปลว่าส่งแล้วเท่านั้น ไม่ได้ยืนยันว่า client แสดงผลถูก

### Error

```json
{
  "ok": false,
  "requestId": "req_02",
  "error": {
    "code": "ITEM_NOT_FOUND",
    "message": "ไม่พบไอเทมนี้ในเวอร์ชันปัจจุบัน",
    "path": "items[1].id"
  }
}
```

| HTTP | Code | กรณี |
|---|---|---|
| 400 | `INVALID_INPUT` | รูปแบบหรือจำนวนผิด |
| 401 | `UNAUTHORIZED` | ไม่มี token หรือ token ผิด |
| 404 | `PLAYER_NOT_FOUND` / `ITEM_NOT_FOUND` | ไม่มีผู้เล่นหรือไอเทม |
| 409 | `VERSION_MISMATCH` / `PROFILE_CONFLICT` | เวอร์ชันไม่ตรงหรือข้อมูลถูกแก้ก่อนแล้ว |
| 422 | `LIMIT_EXCEEDED` | เกินจำนวนสูงสุด |
| 500 | `INTERNAL_ERROR` | ข้อผิดพลาดในเซิร์ฟเวอร์ |

### สถานะที่ PS ทำแล้ว (2026-12-23, API-1A)

ใช้ได้: `GET /status`, `GET /players`, `GET /players/{uid}/inventory`, `POST /players/{uid}/grants` ส่วน route อื่นตอบ 404 `NOT_FOUND`

- Base: พอร์ต SDK ของ PS ใน `config/server.sp67.json` คือ `http://127.0.0.1:31004/sptool/v1`
- ทุก route รวม `/status` ต้องใช้ token อ่านได้จาก `<stateDirectory>/sptool.token` (สร้างตอนเปิดครั้งแรก)
- `status.features` ตอนนี้: `["players", "inventory", "grants"]`
- `GET /players`: `data` เป็น `Player[]` · `uid` เป็น number เพราะ PS สร้างไม่เกิน 2^48
- `GET /players/{uid}/inventory`: `data` เป็น `{ items: { type: string; id: number; amount: number }[] }` · ไอเทมที่ยังไม่รู้หมวดได้ `type: "UNKNOWN"`
- `grants` เสกได้ชนิดเดียว: `{ "type": "material", "id": 11201002 }` · ต้องมี `Idempotency-Key` · สูงสุด 50 รายการต่อคำขอ
- ใช้ key เดิมกับรายการอื่นได้ 400 `INVALID_INPUT` ที่ path `Idempotency-Key`
- ไม่เปิด CORS ให้เรียกผ่าน Vite proxy หรือ origin เดียวกัน
- `gameVersion` คือเวอร์ชัน protocol ของ PS (`1.0.1.11`) ไม่ใช่ของ client

### รูปแบบ response ของ GET

เป็นข้อเสนอ ให้ยืนยันกับโค้ดจริงใน API-1B

```ts
type Ok<T> = { ok: true; requestId: string; data: T };
type Fail = {
  ok: false;
  requestId: string;
  error: { code: string; message: string; path?: string };
};

type Status = { apiVersion: string; gameVersion: string; features: string[] };
type Player = { uid: number; name: string | null; online: boolean };
type Page<T> = { items: T[]; page: number; pageSize: number; total: number };
```

ถ้า UID ยาวเกิน `Number.MAX_SAFE_INTEGER` ให้ทั้งสองฝั่งใช้ string

### กฎที่เว็บต้องรู้

- หลายรายการในคำขอเดียว: **สำเร็จทั้งหมดหรือไม่ทำเลย**
- `amount` เป็นจำนวนเต็มมากกว่า 0 และไม่เกินเพดาน
- ของที่ซ้อนได้ให้เพิ่มจำนวน ของที่ซ้อนไม่ได้ให้สร้าง unique ID แยกทุกชิ้น
- ตัวละครไม่ใช่ไอเทมทั่วไป ให้ใช้ `CharacterService`
- ส่ง `Idempotency-Key` เดิมซ้ำ ต้องได้ผลเดิม ไม่เสกซ้ำ
- เก็บประวัติ: เวลา, UID, รายการ, ก่อน/หลัง และ request ID

### Catalog

สร้างจากข้อมูลเกมเวอร์ชันเดียวกับที่ PS รองรับ

```json
{
  "gameVersion": "UNKNOWN",
  "items": [
    {
      "id": 2001,
      "type": "material",
      "name": { "th": "UNKNOWN", "en": "UNKNOWN" },
      "stackable": true,
      "maxStack": null,
      "enabled": true
    }
  ]
}
```

- ไม่เจอชื่อให้แสดง ID ห้ามแต่งชื่อเอง
- ID ที่ทำให้ client crash ให้ตั้ง `enabled: false`
- ไม่ใส่ไฟล์ภาพหรือข้อมูลดิบของเกมลง repo สาธารณะ

### Profile

```json
{
  "schemaVersion": 1,
  "gameVersion": "UNKNOWN",
  "revision": 12,
  "inventory": [],
  "characters": [],
  "teams": []
}
```

- ตรวจทั้งไฟล์และสำรองของเดิมก่อนบันทึก
- ถ้า `revision` ไม่ตรง ให้ตอบ `PROFILE_CONFLICT`
- ไม่ลบของที่ไม่อยู่ในไฟล์ ยกเว้นเลือกโหมด `replace` และหน้าเว็บถามยืนยันแล้ว
- ส่งตัวละครพร้อมอุปกรณ์ในคำขอเดียว เพื่อไม่ให้ sync ข้อมูลครึ่งเดียว

---

## 6. การเชื่อมต่อ API

**เฟส 1 ใช้:**

```text
GET  /sptool/v1/status
GET  /sptool/v1/players
GET  /sptool/v1/catalog/{type}?q=&page=
GET  /sptool/v1/players/{uid}/inventory
POST /sptool/v1/players/{uid}/grants
```

รูปแบบ request, response และ error อยู่ในหัวข้อ "สัญญา API"

### พฤติกรรมที่ต้องมี

- ซ่อนเมนูที่ไม่อยู่ใน `status.features`
- หน่วงการค้นหา 250 ms และยกเลิกคำขอเก่า
- ห้าม retry คำสั่ง POST อัตโนมัติ
- สร้าง `Idempotency-Key` หนึ่งค่าต่อการกดเสกหนึ่งครั้ง
- ถ้าเน็ตหลุดก่อนรู้ผล ให้ล็อกตะกร้าและลองใหม่ด้วย **key และข้อมูลเดิม**
- สำเร็จแล้วล้างตะกร้าและโหลด inventory ใหม่

### ข้อความหลังเสก

| `delivery` | ข้อความ |
|---|---|
| `notified` | บันทึกแล้วและส่งเข้าเกมแล้ว |
| `relog_required` | บันทึกแล้ว ต้องเข้าเกมใหม่จึงจะเห็น |
| `offline` | บันทึกแล้ว ผู้เล่นจะเห็นเมื่อล็อกอิน |

### การแสดง Error

| กรณี | หน้าเว็บทำอะไร |
|---|---|
| ต่อ PS ไม่ได้ | บอกให้เช็กว่า PS เปิดอยู่, URL และ CORS |
| 401 | ล้าง token แล้วกลับไป `/connect` |
| `ITEM_NOT_FOUND` / `LIMIT_EXCEEDED` | ชี้รายการที่ผิดในตะกร้าจาก `path` |
| `PROFILE_CONFLICT` | โหลดของล่าสุดและให้เปรียบเทียบ ห้ามเขียนทับเอง |
| Response ผิดรูปแบบ | แจ้งว่า API ไม่ตรงเวอร์ชัน พร้อม request ID |

---

## 7. Token และการรัน

- เก็บ token ใน `sessionStorage` ปิดแท็บแล้วหาย
- เก็บ URL และภาษาใน `localStorage` ได้
- ห้ามใส่ token ใน URL, log, ไฟล์ export หรือตัวแปร `VITE_*` เพราะค่า `VITE_*` ถูกฝังในไฟล์เว็บ

**ตอนพัฒนา:** Vite เปิดที่ `127.0.0.1` และ proxy `/sptool` ไปที่ PS
**ตอนใช้จริง:** build เป็น static แล้วให้ PS หรือ local server เสิร์ฟจาก origin เดียวกับ API จะไม่ต้องตั้ง CORS

ยังไม่ต้อง deploy ขึ้น Vercel เพราะเว็บสาธารณะที่เรียก `127.0.0.1` ติดข้อจำกัดของเบราว์เซอร์ได้ และเปิดจากมือถือจะหมายถึงตัวมือถือ ไม่ใช่ PC ที่รัน PS

```dotenv
# .env.example
VITE_USE_MOCK=true
PS_PROXY_TARGET=http://127.0.0.1:PORT
```

---

## 8. หน้าตา

- ภาษาไทยเป็นค่าเริ่มต้น สลับอังกฤษได้
- โทนเข้มแบบเครื่องมือ อ่านง่าย มีสีเน้นสีเดียว
- ออกแบบโลโก้และไอคอนเอง ไม่ใช้โลโก้หรือภาพของเกม
- ใช้คีย์บอร์ดได้ทุกจุด และไม่ใช้สีอย่างเดียวบอกสถานะ
- ทุกหน้ามีสถานะ: กำลังโหลด, ว่าง, error และใช้งานได้
- เขียนใน footer ว่าเป็นเครื่องมือไม่เป็นทางการ

---

## 9. เฟสงาน

เว็บเริ่มด้วย API จำลองได้เลย ไม่ต้องรอ PS เสร็จ

| เฟส | งาน | ผ่านเมื่อ | Model / Effort |
|---|---|---|---|
| W0 | ตรวจ GaC-srtool, สร้างโปรเจกต์, schema, mock | Build, lint, test ผ่าน | Sonnet 5.6 / Medium |
| W1 | Connect, เลือกผู้เล่น, ค้นหา, ตะกร้า, เสก | ใช้ครบขั้นตอนกับ mock | Sonnet 5.6 / Medium |
| W2 | ต่อ API จริง | เสกจากเว็บแล้วเห็นในเกมและเข้าใหม่ยังอยู่ | Opus 5.6 / Medium |
| W3 | ตัวละครและอุปกรณ์ | บันทึกแล้วใช้ในเกมได้ | Sonnet 5.6 / Medium |
| W4 | Import/export และ sync | Export แล้ว import ได้ข้อมูลเดิม | Sonnet 5.6 / Medium |

- W2 เริ่มได้เมื่อ API-1A และ API-1B ใน repo PS ผ่าน
- W3 รอ API เฟส 2 และ W4 รอ API เฟส 3
- ปิด Ultracode ไว้

---

## 10. Test

- [ ] ต่อสำเร็จ, PS ปิดอยู่, token ผิด
- [ ] ค้นหาด้วย ID, ชื่อไทย, ชื่ออังกฤษ และไม่พบผล
- [ ] จำนวน 0, ติดลบ, ทศนิยม และเกินเพดาน
- [ ] กดเสกรัวๆ แล้วส่งคำขอครั้งเดียว
- [ ] เน็ตหลุดแล้วลองใหม่ด้วย key เดิม
- [ ] ข้อความถูกครบทั้งสามค่าของ `delivery`
- [ ] หนึ่งรายการผิด: ตะกร้ายังอยู่และชี้รายการถูก
- [ ] ใช้ได้ที่ความกว้าง 360 px และใช้คีย์บอร์ดได้
- [ ] ไม่มี token ใน URL, log และไฟล์ build
- [ ] ทดสอบกับ client จริงก่อนใส่ `VERIFIED`

---

## 11. Prompt เริ่มงาน

### Prompt 1: W0

```text
อ่าน SPTOOL_WEB.md แล้วทำเฉพาะ W0
ตรวจ https://github.com/CAtlas0784/GaC-srtool ว่ามี layout หรือ component ใดใช้ต่อได้ และเช็ก license
ถ้าเปิด repo ไม่ได้ให้บอก ห้ามเดา แล้วทำส่วนอื่นต่อ
สร้างโปรเจกต์ตาม stack และโครงโฟลเดอร์ในแผน พร้อม Zod schema และ MSW mock
ข้อมูล mock ต้องมีคำว่า MOCK ชัดเจน ห้ามแอบอ้างเป็น ID จริงของเกม
รัน build, lint, test แล้วสรุปผลและอัปเดต docs/PROGRESS.md
```

### Prompt 2: W1

```text
อ่าน SPTOOL_WEB.md และ docs/PROGRESS.md แล้วทำเฉพาะ W1 โดยใช้ mock
ทำหน้า connect, items และ inventory ให้ครบ รวมสถานะโหลด ว่าง และ error
ทำ Idempotency-Key และข้อความ delivery ตามแผน
เขียน test ของการเสกและกรณีเน็ตหลุด แล้วเปิดดูจริงที่ 360 px และ desktop
รัน build, lint, test, e2e แล้วบอกวิธีเปิดให้ฉันลอง
```

### Prompt 3: W2

```text
อ่าน SPTOOL_WEB.md และ docs/PROGRESS.md แล้วต่อ SPtool Web กับ API จริงที่ [URL]
เทียบ response จริงกับ schema ก่อน ถ้าไม่ตรงให้แสดงความต่าง ห้ามแก้แบบเดา
ทดสอบเสกไอเทมที่ API รองรับหนึ่งชนิด แล้วให้ขั้นตอนตรวจใน client
ห้ามใส่ VERIFIED จนกว่าฉันจะยืนยันว่าเห็นของในเกมและเข้าใหม่แล้วยังอยู่
```
