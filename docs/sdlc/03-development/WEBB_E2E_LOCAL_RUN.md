# วิธีตรวจ Dev และรัน E2E ของ Study Unith ในเครื่อง

สำหรับ UAT บน `npm run dev` ให้เริ่มจาก [แผน WebB Admin ↔ Student E2E v3](../04-testing/WEBB_ADMIN_STUDENT_E2E_PLAN_V3.md) ใช้ [รายการเคส E2E v2](../04-testing/WEBB_ADMIN_STUDENT_E2E_PLAN_V2.md) เพื่ออ้างอิง Case ID และเกณฑ์ราย action

## ตรวจ dev ที่ทีมกำลังใช้งาน

`npm run check:dev` เปิด Chromium ที่ความกว้าง 1440px และ 402px ตรวจเส้นทางเข้าทั้งสองระบบ สัญญาข้อมูลของ Catalog การเปิดรูปหน้าแรก และการพา Guest กลับเข้า Login เมื่อเปิดหน้า Admin ค่าเริ่มต้นคือ `http://localhost:3001` หาก dev ใช้พอร์ตอื่น ให้ระบุ `WEBB_E2E_BASE_URL` คำสั่งนี้ใช้ได้ระหว่างที่ทีมกำลังทำงานกับฐานเดียวกัน

## ตรวจรับก่อนส่งลูกค้าบนสำเนา

ตรวจพื้นที่ว่างบน volume ที่เก็บ working tree, cache ของ Next และดิสก์ Docker ก่อนและระหว่างรัน ถ้าพื้นที่ไม่พอ ให้หยุด runner และปิดสำเนาทดสอบก่อนฐานที่ทีมใช้ได้รับผลกระทบ

ใช้ working tree ที่จะส่งจริงกับสำเนา PostgreSQL และที่เก็บไฟล์แยก เปิด dev ของสำเนาตามวิธีด้านล่าง ตั้ง URL ของแอปและฐานใน `.env.local` กับ `.env.e2e.local` ให้ตรงกับสำเนา ปิดการส่งอีเมลและ LINE ออกภายนอก เตรียม WebB Admin และบัญชี GAT/PAT Staff สำหรับทดสอบโดยเฉพาะผ่าน `GATPATA_E2E_ADMIN_EMAIL` และ `GATPATA_E2E_ADMIN_PASSWORD` เคส GAT/PAT นำเข้า CSV สองใบสมัคร เปิด session สแกนใหม่ของบัญชีนี้ และเก็บรายการจากการรันไว้ในสำเนาเพื่อตรวจผล ต้องมีสนามสอบรหัสตัวเลขที่เปิดอยู่และเปิดพอร์ทัลผู้สมัครกับการเช็คอิน

```bash
npx --no-install tsc --noEmit --incremental false
npm run lint
npx --no-install prisma migrate status
node scripts/prepare-dev-uat.mjs
WEBB_RUN_LOCAL_DB_TESTS=1 node --env-file=.env.local --import tsx --conditions=react-server \
  --test tests/gatpat/*.test.mjs tests/webb/*.test.ts tests/webb/*.test.mjs
GATPATA_E2E_IMPORT_JOURNEY=1 WEBB_E2E_TRIAL_CRUD=1 WEBB_E2E_DOOMDAYS_TOGGLE=1 \
  PLAYWRIGHT_JSON_OUTPUT_NAME=uat-results.json \
  node --env-file=.env.local --env-file=.env.e2e.local ./node_modules/@playwright/test/cli.js test \
  --workers=1 --retries=0 --forbid-only --reporter=list,json,./tests/e2e/support/all-cases-required.ts
```

รัน `npm run build` ในสำเนาที่ใช้ซอร์สและ config สำหรับ build ของรุ่นเดียวกัน ตรวจผลแต่ละคำสั่งแยกกัน ชุด Node แสดงยอด `pass/fail/skipped` ในตอนท้าย เคสตรวจไฟล์ Excel ต้นทางต้องระบุ `GATPAT_IMPORT_WORKBOOK_DIR` ให้ชี้โฟลเดอร์ชุดนำเข้า ส่วนการตรวจสิทธิ์อ่านอย่างเดียวตอนลบชุด Trial ให้ตั้ง `WEBB_E2E_TRIAL_READER` เป็นอีเมลบัญชีสิทธิ์อ่านในสำเนาที่ใช้รหัสผ่านทดสอบเดียวกับ `WEBB_E2E_ADMIN_PASSWORD` ส่วน Playwright reporter ให้ exit code ที่ไม่ผ่านหากมีเคสตก ข้าม หรือผ่านหลัง retry ตรวจชื่อเคสและเก็บหลักฐานตาม role ก่อนให้สถานะผ่าน รอบตรวจรับต้องรันทั้งชุดโดยไม่กรองชื่อ สคริปต์เตรียมเปิดขายเฉพาะสองชุดที่มี Published Version อยู่แล้วในสำเนาฐานชื่อ `webb_e2e_*` ส่วนเคสคลัง Trial ว่างจะแยกรายการเดิมระหว่างเคสและคืนค่าก่อนรันเคสที่ใช้ชุดเผยแพร่ จึงต้องใช้สำเนาแยกสำหรับแต่ละรอบและรันหนึ่ง worker

## แยก Dev ที่ทีมใช้งานกับสำเนาสำหรับทดสอบ

รอบ 16 ธันวาคม 2026 ตรวจ Dev ของ repo นี้ที่พอร์ต 3001 พอร์ต 3000 บนเครื่องนี้เป็นของอีกโปรเจกต์ ให้ตรวจ working directory ของ process และฐานข้อมูลก่อนเลือกเป้าหมายทุกครั้ง หากต้องการตรวจ release build ให้เปิด `npm run start` ด้วยพอร์ตว่างและ config ของสำเนา UAT

ในสำเนาให้ตั้ง `WEBB_DEVELOPMENT_ARTIFACTS_DIR`, `WEBB_UAT_ARTIFACTS_DIR` สำหรับ PDF ข้อสอบ ตั้ง `WEBB_DEVELOPMENT_SOLUTION_ARTIFACTS_DIR`, `WEBB_UAT_SOLUTION_ARTIFACTS_DIR` สำหรับ PDF เฉลย และ `WEBB_SOLUTION_VIDEO_DIR` สำหรับวิดีโอ ให้ทุกค่าชี้ไปที่ไฟล์ของสำเนา ตั้งพื้นที่ upload และ import ของ WebA แยกด้วย

## ตั้งค่าเป้าหมาย

- `playwright.config.ts` ตรวจ `tests/e2e` ด้วยโปรเจกต์ `chromium` หนึ่ง worker และใช้ `WEBB_E2E_BASE_URL` ก่อน `PLAYWRIGHT_TEST_BASE_URL` โดยมีค่าเริ่มต้น `http://localhost:3003` ให้ใช้ origin เดียวกันกับ base URL และการตั้งค่า session ของแอป เพราะบาง spec อ่าน `WEBB_E2E_BASE_URL` โดยตรง
- ใช้ app, PostgreSQL และ storage ของ Development/UAT ที่ได้รับอนุมัติ ตรวจ database/schema ของแอปและ readback client ก่อนรัน spec ที่เขียน บาง spec อ่าน `DATABASE_URL` จาก `.env.e2e.local` และ `.env.local` โดยตรงและเทียบว่าตรงกัน บาง spec ใช้ชื่อฐานหรือ URL เพิ่มเติม เช่น `WEBB_E2E_DATABASE_NAME` และ `WEBB_E2E_PAYMENT_DATABASE_URL` ตรวจ precondition ของ spec ที่เลือกแล้วใช้ค่าของฐานทดสอบจริง
- ตั้ง `WEBB_E2E_ADMIN_USERNAME` และ/หรือ `WEBB_E2E_ADMIN_EMAIL` ตามที่ spec อ่าน พร้อม `WEBB_E2E_ADMIN_PASSWORD` และ `WEBB_E2E_STUDENT_USERNAME`/`WEBB_E2E_STUDENT_PASSWORD` เมื่อต้องใช้บัญชีที่เตรียมไว้ ใช้ `.env.e2e.local` ที่ ignored หรือ environment ของ runner ใช้เฉพาะบัญชีทดสอบที่ได้รับอนุญาต บาง spec มีค่า fallback อยู่ในโค้ด จึงต้องกำหนดค่าบัญชีทดสอบเองก่อนรัน Config ปัจจุบันใช้การ login ตามแต่ละ spec ให้เริ่ม browser context ใหม่ทุกครั้งที่ตรวจ role หรือ ownership
- สำหรับเคสไฟล์ ให้ใช้ storage ของ test run โดยตรวจ `WEBB_DEVELOPMENT_ARTIFACTS_DIR`/`WEBB_DEVELOPMENT_SOLUTION_ARTIFACTS_DIR` บน Dev และ `WEBB_UAT_ARTIFACTS_DIR`/`WEBB_UAT_SOLUTION_ARTIFACTS_DIR` บน Production build ที่ใช้ UAT รวมถึง `WEBB_SOLUTION_VIDEO_DIR` ทั้งสองโหมดเมื่อทดสอบวิดีโอ
- `WEBB_RUN_LOCAL_DB_TESTS=1` ใช้กับชุด DB contract ที่อ่าน flag นี้และต้องใช้ฐานทดสอบแยก ตรวจ gate ของ Playwright แต่ละไฟล์ด้วย เพราะการเขียนจาก Browser, API และการจัด fixture ใช้เงื่อนไขของแต่ละ spec
- สำหรับ full regression ให้ใช้สำเนา working tree พร้อม `.env.local` และ `.env.e2e.local` ที่ชี้ URL เดียวกันบน PostgreSQL loopback ตั้ง `WEBB_E2E_DATABASE_NAME` ให้ตรงชื่อฐาน เช่น `webb_e2e_release_20261216_dev` ระบุ origin และพื้นที่เก็บไฟล์แยกของรอบนั้นก่อนเริ่มรัน

## คำสั่ง

รันชุดอัตโนมัติบนสำเนาที่เตรียมเสร็จ

```bash
WEBB_RUN_LOCAL_DB_TESTS=1 node --env-file=.env.local --conditions=react-server \
  --import tsx --test tests/webb/*.test.ts tests/webb/*.test.mjs
node --env-file=.env.local --env-file=.env.e2e.local \
  ./node_modules/@playwright/test/cli.js test --workers=1 --retries=0 --reporter=list
```

ดูรายการเทสต์ที่ค้นพบจาก root ของ repo โดยยังไม่รัน test body

```bash
npx playwright test --list --reporter=list
```

เปิดแอป Dev ด้วยค่าฐาน/ที่เก็บไฟล์ที่ยืนยันแล้วใน terminal แยก

```bash
npm run dev -- --port 3003
```

ตัวอย่างเคสที่เขียนข้อมูลเรื่องวิชาและเวลา หลังตรวจ target, บัญชี และขอบเขต fixture แล้ว

```bash
WEBB_E2E_BASE_URL=http://localhost:3003 npx playwright test \
  tests/e2e/webb-subject-management.spec.ts tests/e2e/webb-paid-duration.spec.ts \
  --project=chromium --workers=1 --retries=0 --reporter=list,html
```

ใช้ `--headed` เมื่อต้องดู interaction และ `--trace on` เฉพาะเคสที่ต้องเก็บ trace ตรวจและตัดข้อมูลลับก่อนส่งหลักฐาน สำหรับรอบ Production build บน UAT ให้ใช้ `npm run build` แล้ว `npm run start -- --port 3033` ด้วย config UAT ที่ตรวจแล้ว จากนั้นชี้ `WEBB_E2E_BASE_URL` ไป origin ของ build นั้นและแยกผลกับ Dev สเปกที่อ้าง fixture เฉพาะ ต้องเตรียม fixture ให้ตรงและรายงานเมื่อรันไม่ได้

ถ้าบัญชี, target หรือ storage ยังไม่ตรง ให้บันทึกเงื่อนไขที่ขาดและรันเฉพาะเคสที่พร้อมในขอบเขตเดิม ใช้ผล discovery เพื่อยืนยันว่า runner พบเทสต์ ผล runtime ให้บันทึก `PASS / FAIL / BLOCKED / SKIP` ตามเคสและ environment


### การตรวจเส้นทางสาธารณะและแคช Dev

`npm run check:dev` ครอบคลุมการค้นพบหน้าภาษาที่รองรับและแผนผังสำหรับผู้อ่าน รวมถึง HTTP 404 สำหรับ URL ที่ไม่มีหน้า เมื่อเปลี่ยนฐานข้อมูลหรือ environment ของสำเนา ให้เริ่ม Dev ด้วย build cache ใหม่ของสำเนานั้น หากหน้า Dev รีโหลดวน ให้ตรวจข้อความ `HMR hash mismatch` ใน WebSocket ของ Next.js ก่อนแก้โค้ดหน้าเว็บ
