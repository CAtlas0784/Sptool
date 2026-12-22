# ข้อเสนอ API เฟส 2 และ 3 จากฝั่งเว็บ

ฝั่ง PS เป็นเจ้าของสัญญา ไฟล์นี้คือรูปแบบที่หน้าเว็บใช้กับ mock อยู่ตอนนี้ **PS ยังไม่ได้ทำ**
ออกแบบจาก `RoleState`, `CharacterState`, `MotiveState` และ `EquipmentState` ใน repo PS
schema จริงอยู่ที่ `src/api/schemas.ts` ตัวอย่างการทำงานอยู่ที่ `src/mocks/profileHandlers.ts`

ใส่ชื่อใน `status.features` เมื่อพร้อม เว็บจะเปิดเมนูให้เอง: `characters`, `profile`, `unlock`

## Catalog

`GET /catalog/{type}?q=&page=` ตามสัญญาเดิม เพิ่ม `type` = `character` สำหรับหน้าเพิ่มตัวละคร
ระหว่างที่ตอบ 404 `NOT_FOUND` เว็บจะให้ใส่ ID เอง

ข้อมูลที่ใช้สร้างได้จากไฟล์เกม 1.0.67.8: `c_itemuitable` (ชื่อ, ไอคอน), `p_itemtable` (`HoldLimit`), `c_characterclienttable`

## ตัวละคร

`GET /players/{uid}/characters` (สัญญาเดิมไม่มี route นี้ แต่หน้าแก้ไขต้องรู้ค่าปัจจุบัน)

```json
{
  "characters": [{ "id": 1001, "level": 1, "breakLevel": 0, "motiveId": "12", "equipmentIds": ["15"] }],
  "motives": [{ "uniqueId": "12", "id": 220001, "level": 1, "breakLevel": 0, "refine": 1 }],
  "equipment": [{ "uniqueId": "15", "id": 13051001 }],
  "limits": { "level": null, "breakLevel": null }
}
```

- `uniqueId` เป็น string เพราะฝั่ง PS เป็น `ulong`
- `name` ใส่เพิ่มได้ทุกจุด รูปแบบเดียวกับ catalog
- `limits` เป็น `null` ได้ถ้าไม่รู้ เว็บจะไม่เดาเพดาน

`POST /players/{uid}/characters` body `{ "id": 1001 }` มีแล้วตอบ 409 `CHARACTER_OWNED`

`PATCH /players/{uid}/characters/{id}` ส่งเฉพาะ field ที่เปลี่ยน: `level`, `breakLevel`, `motiveId` (`null` คือถอด), `equipmentIds` (ทั้งชุด)
ของที่ตัวอื่นใส่อยู่ให้ย้ายมา

ทั้งสองคำสั่งตอบ `{ "saved": true, "delivery": "notified" }`

## Profile

`GET /players/{uid}/profile` ตอบไฟล์ตามสัญญาเดิม โดยตัวละครฝัง Motive และอุปกรณ์ไว้ในตัว

```json
{ "id": 1001, "level": 1, "breakLevel": 0, "motive": { "uniqueId": "12", "id": 220001 }, "equipment": [] }
```

- field อื่นใส่เพิ่มได้ เว็บเก็บไว้และส่งกลับครบ
- Motive และอุปกรณ์ที่ไม่มีใครใส่ให้อยู่ใน `inventory` พร้อม `uniqueId`
- ทีม: `{ "id": 1, "characterIds": [1001] }`

`POST /players/{uid}/profile/validate` body `{ "profile": {...} }` ตอบ `{ "valid": false, "problems": [{ "path": "inventory[0].id", "message": "..." }] }`

`PUT /players/{uid}/profile` body `{ "mode": "merge" | "replace", "profile": {...} }`

- เว็บส่ง `revision` ของข้อมูลที่ผู้ใช้เพิ่งเห็นในผลเทียบ ไม่ใช่ของไฟล์ ไม่ตรงให้ตอบ 409 `PROFILE_CONFLICT`
- `revision` ต้องเพิ่มทุกครั้งที่ข้อมูลเปลี่ยน รวมถึงจากการเสกและจากในเกม
- PS ต้องสำรองของเดิมก่อนบันทึก

`POST /players/{uid}/unlock` body `{}`
