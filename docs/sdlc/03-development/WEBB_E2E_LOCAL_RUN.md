# วิธีรัน WebB E2E ในเครื่อง

สำหรับ UAT บน `npm run dev` ให้เริ่มจาก [แผน WebB Admin ↔ Student E2E v3](../04-testing/WEBB_ADMIN_STUDENT_E2E_PLAN_V3.md) ใช้ [รายการเคส E2E v2](../04-testing/WEBB_ADMIN_STUDENT_E2E_PLAN_V2.md) เพื่ออ้างอิง Case ID และเกณฑ์ราย action

## โปรเจกต์หลักที่เปิดให้ลูกค้าตรวจ

`npm run start` พอร์ต 3000 เป็นแหล่งข้อมูลหลักของรอบลูกค้า `npm run dev` พอร์ต 3001 ใช้ `DATABASE_URL` จาก `.env.local` ของโปรเจกต์เดียวกัน ตั้ง `WEBB_DEVELOPMENT_ARTIFACTS_DIR` และ `WEBB_DEVELOPMENT_SOLUTION_ARTIFACTS_DIR` ให้ตรงกับ `WEBB_UAT_ARTIFACTS_DIR` และ `WEBB_UAT_SOLUTION_ARTIFACTS_DIR` ของ Start ตามลำดับ วิดีโอเฉลยใช้ `WEBB_SOLUTION_VIDEO_DIR` ร่วมกัน ตรวจฐานและโฟลเดอร์จริงหากมี environment override ตอนเปิดโปรเซส

พอร์ต UAT 3032/3034 ของรอบ 7 ธันวาคมปิดแล้ว โดยยังเก็บข้อมูลและไฟล์ของฐานสำเนาไว้ ใช้พอร์ต 3001 เมื่อต้องการทำงานกับข้อมูลชุดเดียวกับ 3000 หากต้องทดสอบอัตโนมัติที่มีการเขียน ให้เปิดสำเนาแยกตามขั้นตอนด้านล่าง `npm run start` จะแสดงการแก้ซอร์สหลังสลับไปใช้ build ใหม่ตามขั้นตอนส่งมอบ

## ตั้งค่าเป้าหมาย

- `playwright.config.ts` ตรวจ `tests/e2e` ด้วยโปรเจกต์ `chromium` หนึ่ง worker และใช้ `WEBB_E2E_BASE_URL` ก่อน `PLAYWRIGHT_TEST_BASE_URL` โดยมีค่าเริ่มต้น `http://localhost:3003` ให้ใช้ origin เดียวกันกับ base URL และการตั้งค่า session ของแอป เพราะบาง spec อ่าน `WEBB_E2E_BASE_URL` โดยตรง
- ใช้ app, PostgreSQL และ storage ของ Development/UAT ที่ได้รับอนุมัติ ตรวจ database/schema ของแอปและ readback client ก่อนรัน spec ที่เขียน บาง spec อ่าน `DATABASE_URL` จาก `.env.e2e.local` และ `.env.local` โดยตรงและเทียบว่าตรงกัน บาง spec ใช้ชื่อฐานหรือ URL เพิ่มเติม เช่น `WEBB_E2E_DATABASE_NAME` และ `WEBB_E2E_PAYMENT_DATABASE_URL` ตรวจ precondition ของ spec ที่เลือกแล้วใช้ค่าของฐานทดสอบจริง
- ตั้ง `WEBB_E2E_ADMIN_USERNAME` และ/หรือ `WEBB_E2E_ADMIN_EMAIL` ตามที่ spec อ่าน พร้อม `WEBB_E2E_ADMIN_PASSWORD` และ `WEBB_E2E_STUDENT_USERNAME`/`WEBB_E2E_STUDENT_PASSWORD` เมื่อต้องใช้บัญชีที่เตรียมไว้ ใช้ `.env.e2e.local` ที่ ignored หรือ environment ของ runner ใช้เฉพาะบัญชีทดสอบที่ได้รับอนุญาต บาง spec มีค่า fallback อยู่ในโค้ด จึงต้องกำหนดค่าบัญชีทดสอบเองก่อนรัน Config ปัจจุบันใช้การ login ตามแต่ละ spec ให้เริ่ม browser context ใหม่ทุกครั้งที่ตรวจ role หรือ ownership
- สำหรับเคสไฟล์ ให้ใช้ storage ของ test run โดยตรวจ `WEBB_DEVELOPMENT_ARTIFACTS_DIR`/`WEBB_DEVELOPMENT_SOLUTION_ARTIFACTS_DIR` บน Dev และ `WEBB_UAT_ARTIFACTS_DIR`/`WEBB_UAT_SOLUTION_ARTIFACTS_DIR` บน Production build ที่ใช้ UAT รวมถึง `WEBB_SOLUTION_VIDEO_DIR` ทั้งสองโหมดเมื่อทดสอบวิดีโอ
- `WEBB_RUN_LOCAL_DB_TESTS=1` ใช้กับชุด DB contract ที่อ่าน flag นี้และต้องใช้ฐานทดสอบแยก ตรวจ gate ของ Playwright แต่ละไฟล์ด้วย เพราะการเขียนจาก Browser, API และการจัด fixture ใช้เงื่อนไขของแต่ละ spec
- สำหรับ full regression ให้ใช้สำเนา working tree พร้อม `.env.local` และ `.env.e2e.local` ที่ชี้ URL เดียวกันบน PostgreSQL loopback ตั้ง `WEBB_E2E_DATABASE_NAME` ให้ตรงชื่อฐาน เช่น `webb_e2e_release_20261130_dev` หรือ `webb_uat_test_release_20261130` ระบุ origin และพื้นที่เก็บไฟล์แยกของรอบนั้นก่อนเริ่มรัน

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
