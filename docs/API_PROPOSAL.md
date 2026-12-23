# API ที่เว็บต้องการจาก PS

ฝั่ง PS เป็นเจ้าของสัญญา ไฟล์นี้คือรูปแบบที่หน้าเว็บใช้กับ mock อยู่ตอนนี้ **PS ทำครบทุก route แล้ว (2026-12-23)** กติกาที่เพิ่มจากไฟล์นี้อยู่ใน `SILVER_PALACE_PS.md` ของ repo PS
ออกแบบจาก `RoleState`, `CharacterState`, `MotiveState` และ `EquipmentState` ใน repo PS

**สำหรับคนที่ทำตัวเชื่อม API:** ไฟล์นี้พอสำหรับทำทุก route ยกเว้นรูปแบบกลาง (envelope, รหัส error, การเสกของ) ซึ่งอยู่ใน [SPTOOL_WEB.md](SPTOOL_WEB.md) หัวข้อ 5
ถ้าทำได้ทีละส่วน ขอหน้าตัวละครก่อน (ลำดับ 2 ถึง 4) เพราะเป็นหน้าแรกของเว็บ

schema จริงอยู่ที่ `src/api/schemas.ts` ตัวอย่างการทำงานอยู่ที่ `src/mocks/profileHandlers.ts`

เป้าหมายคือให้ SPtool ทำได้เท่า GaC-srtool ในส่วนที่ Silver Palace มี หน้าเว็บของทุกข้อในตารางนี้เสร็จแล้ว
ใส่ชื่อใน `status.features` เมื่อพร้อม เว็บจะเปิดเมนูหรือปุ่มให้เอง

| ลำดับแนะนำ | ความสามารถ | ชื่อใน `features` | Route | โค้ดใน PS ที่ใช้ต่อได้ |
|---|---|---|---|---|
| 1 (เสร็จ) | ค้นไอเทมและตัวละคร | `catalog` | `GET /catalog/{type}` | `Gameplay.FindItem` |
| 2 | ตัวละคร | `characters` | `GET POST PATCH /players/{uid}/characters` | `GrantCharacterAsync`, คำสั่ง `level` |
| 3 | Motive และอุปกรณ์ | `gear` | `POST /players/{uid}/gear`, `PATCH .../gear/{uniqueId}` | `GrantMotiveAsync`, `GrantEquipmentAsync` |
| 4 | ทีม | `teams` | `GET /players/{uid}/teams`, `PATCH .../teams/{id}` | `TeamState`, `ActiveTeamId` |
| 5 | คำสั่ง GM | `commands` | `GET /commands`, `POST /players/{uid}/commands` | `ReqGmAsync` |
| 6 | ตั้งจำนวนของ | `inventory-edit` | `PATCH /players/{uid}/inventory` | `AddItem`, `NotifyItemsAsync` |
| 7 | อัปทุกตัวให้สุด | `characters-max` | `POST /players/{uid}/characters/max` | |
| 8 | บัญชีผู้เล่น | `account` | `GET PATCH /players/{uid}/account` | `RoleState`, คำสั่ง `worldlevel` |
| 9 | Import, export, แก้ JSON | `profile` | `GET PUT /players/{uid}/profile`, `POST .../validate` | |
| 10 | ปลดล็อกฟีเจอร์ | `unlock` | `POST /players/{uid}/unlock` | `UnlockService` |

หน้าตัวละคร, คลังอุปกรณ์ และทีมใช้ `GET /players/{uid}/characters` ร่วมกัน ถ้าจะเปิด `gear` หรือ `teams` ต้องมี route นี้ก่อน

**กติกาเดิมที่ใช้กับทุก route:** ต้องมี token, บันทึกสำเร็จก่อนค่อย notify, แก้ผู้เล่นหนึ่งคนทีละคำสั่ง
คำสั่งที่แก้ข้อมูลตอบ `{ "saved": true, "delivery": "notified" | "relog_required" | "offline" }` ยกเว้นคำสั่ง GM
`POST` ที่เพิ่มของมี `Idempotency-Key` ทุกครั้ง ส่วน `PATCH` ตั้งค่าตรงๆ ส่งซ้ำได้ผลเดิม

## Catalog

`GET /catalog/{type}?q=&page=` ตามสัญญาเดิม เพิ่ม `type` = `character` สำหรับหน้าเพิ่มตัวละคร
ระหว่างที่ตอบ 404 `NOT_FOUND` เว็บจะให้ใส่ ID เอง

ข้อมูลที่ใช้สร้างได้จากไฟล์เกม 1.0.67.8: `c_itemuitable` (ชื่อ, ไอคอน), `p_itemtable` (`HoldLimit`), `c_characterclienttable`

`GET /catalog` ตอบ `{ "gameVersion": "...", "types": [{ "type": "material", "count": 787 }] }` เว็บใช้เป็นตัวเลือกหมวด
`type` = `item` คือทุกไอเทม ใช้ค้นได้แต่ไม่อยู่ในรายชื่อ หมวดใหม่ที่เว็บยังไม่มีคำแปลจะแสดงตามชื่อ `type`

**ยังเหลือ:** `GrantService.SupportedItems` มีชิ้นเดียวคือ `11201002` ขยายได้หลังยืนยันใน client ชิ้นที่ยังเสกไม่ได้ให้ `enabled: false` เหมือนตอนนี้

## ตัวละคร

`GET /players/{uid}/characters` (สัญญาเดิมไม่มี route นี้ แต่หน้าแก้ไขต้องรู้ค่าปัจจุบัน)

```json
{
  "characters": [{ "id": 1001, "element": "gravity", "level": 1, "breakLevel": 0, "motiveId": "12", "equipmentIds": ["15"], "talents": [{ "id": 1, "level": 1 }] }],
  "motives": [{ "uniqueId": "12", "id": 220001, "level": 1, "breakLevel": 0, "refine": 1 }],
  "equipment": [{
    "uniqueId": "15", "id": 71705021, "slot": 1, "level": 70,
    "set": { "id": 2, "name": { "th": "บริการและปกป้อง", "en": "To Serve and Protect" } },
    "mainStats": [{ "id": "MAXHP", "name": { "th": "พลังชีวิต", "en": "HP" }, "value": 2280, "percent": false }],
    "subStats": [{ "id": "ATK_CriticalChance", "name": null, "value": 10, "percent": true }],
    "refineLevels": [0, 0, 0], "enchants": [{ "id": 1, "level": 1 }]
  }],
  "limits": {
    "level": null, "breakLevel": null, "talent": null,
    "motiveLevel": null, "motiveBreakLevel": null, "motiveRefine": null,
    "equipmentRefine": null, "enchant": null
  }
}
```

- `uniqueId` เป็น string เพราะฝั่ง PS เป็น `ulong`
- `name` ใส่เพิ่มได้ทุกจุด รูปแบบเดียวกับ catalog
- `limits` เป็น `null` ได้ถ้าไม่รู้ เว็บจะไม่เดาเพดาน

field ที่หน้าปั้นบิลด์ใช้ ทุกตัวไม่ใส่ก็ได้ เว็บจะซ่อนส่วนนั้น ตัวเลขในตัวอย่างเป็นค่าสมมติ

| field | ความหมาย | ถ้าไม่ส่ง |
|---|---|---|
| `characters[].element` | `fire` `ice` `thunder` `gravity` `radiation` `burst` `corrosion` จาก `P_CharacterTable.Element_Type` 1 ถึง 7 | สีพื้นหลังเป็นสีกลาง |
| `equipment[].slot` | 1 ส่วนหัว, 2 สร้อยคอ, 3 อาวุธรอง, 4 เครื่องประดับ, 5 บันทึกคดี | ของไปรวมในปุ่ม "อุปกรณ์ที่ PS ไม่ได้บอกช่อง" และปุ่มใส่ชุดแนะนำใช้ไม่ได้ |
| `equipment[].set.id` | ช่อง 1 ถึง 4 คือ `SuitID` ช่อง 5 คือเลขเล่ม 1 ถึง 30 ที่ตรงกับท้าย ID ใน `C_EquipmentAutoWearTable` (`72500019` คือ 19) | ปุ่มใส่ชุดแนะนำใช้ไม่ได้ |
| `equipment[].level` | เลเวลของชิ้น | ไม่แสดง |
| `characters[].talents[].max` | เพดานของโหนดนั้น บางโหนดมีขั้นเดียว **PS ยังไม่ส่ง** | ใช้ไฟล์เกมในเครื่อง ถ้าไม่มีใช้ `limits.talent` ซึ่งเกินเพดานจริงของบางโหนด |
| `mainStats`, `subStats` | `percent: true` แล้ว `value: 10` แปลว่า 10% (ตารางเกมเก็บเป็นหมื่นส่วน ให้ PS หาร 100 มาก่อน) | ไม่แสดง |

**ชุดที่เกมแนะนำ** เว็บคิดเองจาก `C_EquipmentAutoWearTable` ของเกม แล้วส่ง `equipmentIds` มาทาง `PATCH` ปกติ PS ไม่ต้องทำ route เพิ่ม
ปุ่มนี้พาไปเสกชิ้นที่ขาดได้เมื่อ `GET /catalog/item?q=<id>` ตอบชิ้นนั้นเป็น `enabled: true` และหลังเสกแล้วชิ้นนั้นต้องโผล่ใน `equipment`

`POST /players/{uid}/characters` body `{ "id": 1001 }` มีแล้วตอบ 409 `CHARACTER_OWNED`

`PATCH /players/{uid}/characters/{id}` ส่งเฉพาะ field ที่เปลี่ยน: `level`, `breakLevel`, `motiveId` (`null` คือถอด), `equipmentIds` (ทั้งชุด), `talents` (เฉพาะโหนดที่เปลี่ยน)
ของที่ตัวอื่นใส่อยู่ให้ย้ายมา

ทั้งสองคำสั่งตอบ `{ "saved": true, "delivery": "notified" }`

`POST /players/{uid}/characters/max` body `{}` ตั้งเลเวล, ขั้นทะลุ และทาเลนต์ของทุกตัวให้สุดตามตารางเกม

## คลังอุปกรณ์

- `POST /players/{uid}/gear` body `{ "kind": "motive" | "equipment", "id": 220001 }` สร้าง `uniqueId` ใหม่ทุกครั้ง
- `PATCH /players/{uid}/gear/{uniqueId}`
  - Motive: `level`, `breakLevel`, `refine` เฉพาะค่าที่เปลี่ยน
  - อุปกรณ์: `refineLevels` และ `enchants` ส่งทั้งชุดเมื่อมีช่องใดเปลี่ยน

## ทีม

`GET /players/{uid}/teams`

```json
{ "teams": [{ "id": 1, "name": "", "characterIds": [1001] }], "activeTeamId": 1, "maxMembers": 4 }
```

`maxMembers` ใช้ค่าจาก `EnmSizeLimit.MaxCharacterTeamMembers` เลข 4 เป็นตัวอย่าง
`PATCH /players/{uid}/teams/{id}` body: `name`, `characterIds` (ทั้งทีม) หรือ `{ "active": true }`

## บัญชีผู้เล่น

`GET /players/{uid}/account`

```json
{ "name": "...", "gender": "male", "teamLevel": 1, "worldLevel": 1, "limits": { "teamLevel": null, "worldLevel": 7 } }
```

`PATCH` ส่งเฉพาะค่าที่เปลี่ยน `worldLevel` 7 มาจากเพดานของคำสั่ง GM `worldlevel`

## ตั้งจำนวนของ

`PATCH /players/{uid}/inventory` body `{ "items": [{ "type": "material", "id": 11201002, "amount": 42 }] }`

ตั้งเป็นค่านี้เลย ต่างจาก grant ที่บวกเพิ่ม `amount` เป็น 0 คือเอาออก สำเร็จทั้งหมดหรือไม่ทำเลยเหมือน grant

## คำสั่ง GM

`GET /commands` ตอบ `[{ "name": "clearbag", "usage": "clearbag", "destructive": true }]`
ใส่ `destructive` ให้คำสั่งที่ลบข้อมูล เว็บจะถามยืนยันก่อนส่ง

`POST /players/{uid}/commands` body `{ "command": "worldlevel 7" }` ตอบ `{ "reply": "Set world level to 7." }`

- ใช้ตัวประมวลผลเดียวกับในเกม ไม่เขียนซ้ำ
- ผู้เล่นออฟไลน์: ทำกับ state ที่บันทึกไว้ หรือตอบ 409 พร้อมข้อความ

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

## ยังออกแบบไม่ได้ ต้องมีหลักฐานจากฝั่ง PS ก่อน

GaC-srtool มีสิ่งเหล่านี้ แต่ใน Silver Palace ยังไม่รู้ว่า protocol ส่งอะไร จึงยังไม่ทำหน้าเว็บ

| ความสามารถ | สิ่งที่ต้องรู้ |
|---|---|
| สรุปดาเมจหลังต่อสู้ | `UNKNOWN` client ส่งผลการต่อสู้แยกตามตัวละครหรือไม่ |
| ตั้งค่ามอนสเตอร์และห้องท้าทาย | `UNKNOWN` server กำหนดมอนสเตอร์ใน Abyss หรือ Challenge Stage ได้หรือไม่ |
| แก้ UI ค้าง (Unstuck) | `UNKNOWN` client ค้างรอคำตอบไหน และมี notify ใดปลดได้ |
| Constellation | มี handler แต่ยังไม่บันทึกค่า (`CsConstellationActiveReqAsync`) ต้องเก็บ state ก่อน |

ไม่ทำเพราะเป็นของ Star Rail หรือของเซิร์ฟเวอร์อื่น: Ex-Rank, นำเข้าจาก Enka, FaceCam, extra_data ของ FireflyGo, คำสั่ง CW และการเลือก server mode
