# แผน UAT E2E WebB v3.0 · Local Dev

**วันที่** 7 ธันวาคม 2026 (Asia/Bangkok)  
**เป้าหมาย** ตรวจว่าข้อมูลและสิทธิ์จากหลังบ้านถึงหน้าบ้านจริงใน `npm run dev` ตั้งแต่บันทึกข้อมูล อัปโหลดและเปิดสื่อ ไปจนถึงทำข้อสอบ ดูผล และจัดการคำร้อง  
**ผลรอบปัจจุบัน** [ผลรัน 7 ธันวาคม](WEBB_DEV_UAT_2026-12-07.md)

ใช้ Case ID ของ [แผน E2E v2](WEBB_ADMIN_STUDENT_E2E_PLAN_V2.md) และผูกผลกับ [acceptance matrix 107 ข้อ](../03-development/WEBB_SCREEN_API_CLOSURE.md) ตามขอบเขตรอบนี้ ดูข้อกำหนดฐานข้อมูลและประวัติรอบส่งมอบใน [แผนหลัก WebB](../../superpowers/plans/แผนหลักปิดงาน.md)

## ขอบเขต

- ตรวจ Public, Guest, Student และ Admin ด้วย Browser, HTTP API, Prisma/PostgreSQL และพื้นที่เก็บไฟล์จริงใน Dev ใช้บัญชีและ browser context แยกตามบทบาท รวม Student คนที่สองกับ Guest คนที่สองในการตรวจ ownership
- ยกเว้นการชำระเงินทุกช่องทาง, Simulator, callback, คืนเงิน/settlement และการออกสิทธิ์จากการชำระ ตรวจ Catalog/หน้าทบทวนก่อนจ่าย ประวัติ Orders/Finance แบบอ่าน และการใช้สิทธิ์สอบกับสิทธิ์ที่จัดไว้ในฐานทดสอบได้ บันทึกที่มาของสิทธิ์ทุกครั้ง สูตรรวมยอดใช้รายการประวัติหรือข้อมูลทดสอบที่ระบุได้
- ใช้สำเนา working tree, PostgreSQL และ storage จาก Dev ที่ผู้ใช้กำลังใช้งานสำหรับเคสที่มี write เก็บผลอ่านจาก instance เดิมแยกตามพอร์ต ตรวจว่า URL ที่ Playwright/SQL อ่านตรงกับ app และ `WEBB_PAYMENT_SIMULATOR_ENABLED=false` ก่อนรัน
- ใช้ fixture ที่ระบุแหล่งที่มาได้และไฟล์ที่เปิดได้จริง ตรวจการส่งอีเมลหรือแจ้งเตือนถึงผู้รับจริงเฉพาะเมื่อมีปลายทาง UAT ที่ได้รับอนุญาต รอบ Local Dev ใช้ Chromium เป็นชุดหลักและทวน layout 1440px กับ 390–402px ตามเคส

## ลำดับรันและเกณฑ์รับงาน

| กลุ่ม | เคส | ขั้นตอนและหลักฐานขั้นต่ำ |
| --- | --- | --- |
| UAT-00 · เป้าหมาย | Preflight | จด HEAD และ fingerprint ของ source/schema/tests บันทึกพอร์ตและ `next dev` ตรวจ health, migration history, โครงสร้างจริงกรณี history ค้าง, storage root, เจ้าของและ fixture ที่มี ตรวจ `/webb` และ public API 200 กับ Admin session anonymous 401 |
| UAT-01 · บัญชีและข้อมูล | OPS-06–07 | สมัคร/เข้าสู่ระบบ/แก้โปรไฟล์ → reload → Admin search และ DB readback ตรวจกรอกผิด/ซ้ำ/เงื่อนไขยินยอม จัดการ Student และ Staff ด้วยบัญชี fixture แยกบทบาท เช็ก session เดิมและใหม่เมื่อปิดบัญชีหรือเพิกถอนสิทธิ์ |
| UAT-02 · Catalog และการตั้งค่า | CAT-01–03, CAT-05–06 | เพิ่ม/แก้/ซ่อน/ลบ family, กลุ่ม, วิชา, ชุด, พาร์ท, Offer และ Bundle ตาม action ที่มี ตรวจชื่อ/code/ลำดับ/เวลา/ราคา/สถานะจาก Admin → DB → Public/Student หลัง reload ตรวจ Draft/ปิดขายและรายการข้างเคียง ทวน TGAT, TPAT, A-Level และ NETSAT ตามกติกาแต่ละกลุ่ม |
| UAT-03 · ภาพและแบรนด์ | CAT-04, CAT-07 | อัปโหลดรูปที่เปิดได้ A → B → ล้างรูปตามที่ UI รองรับ สำหรับ Logo, หน้าแรก, Family และติวเตอร์ ตรวจฟิลด์และค่าจาก DB เทียบกับ public API และภาพบน Browser (`naturalWidth > 0`) ที่ desktop/mobile หลัง reload และ context ใหม่ ตรวจ MIME ผิด, ภาพเสีย, ขนาดเกิน และการคงรูปเดิมหลัง Save ไม่สำเร็จ |
| UAT-04 · เนื้อหาและ Version | EX-01–04 | ทวน Draft/Structured/Import/Answer Slots, PDF A → B, การอนุมัติและเผยแพร่ตาม role ตรวจ `examSetId`, `examVersionId`, `partId`, artifact SHA-256/ขนาด กับ bytes บน storage และ response ตรวจ PDF ว่าง/เสีย/เกิน limit, retry, Version เก่า, การรักษา snapshot เดิม และการปฏิเสธ Draft จากหน้าบ้าน |
| UAT-05 · ห้องสอบ | EX-05–08 | เปิดเอกสารจริงครบ paid, Trial และ Admin Preview ตรวจหน้าแรก, โหลดช้า/ไฟล์หาย, เลื่อนผ่านรอยต่อไปกลับ, ปุ่มเปลี่ยนพาร์ท, กระดาษคำตอบและตัวนับ, preload และ request ซ้ำ ตรวจ Trial A/B isolation และเปรียบ `attemptId`/deadline/คำตอบหลัง reload, submit ซ้ำ และ Version เก่า/ใหม่ ยืนยัน Preview ไม่สร้าง Student Attempt |
| UAT-06 · ผลสอบ เฉลย และสิทธิ์ | OPS-02–05, EX-08 | ใช้สิทธิ์สอบที่มีอยู่หรือเตรียมไว้ในฐานแยก → ทำข้อสอบ → ส่ง → ตรวจคะแนน/สถานะเผยแพร่ Admin ↔ Student → เปิดเฉลย PDF/วิดีโอจริง ตรวจการอ่านสื่อหลัง publish, HTTP Range สำหรับวิดีโอ, ownership A/B, สอบใหม่และถอนสิทธิ์ตาม policy โดยเก็บผลสอบเดิม |
| UAT-07 · งานหลังบ้านและรายงาน | OPS-05, OPS-08 | Student ส่งคำร้องสอบใหม่ → Admin review → Student reload ตรวจ idempotency, audit และสิทธิ์ที่เปลี่ยน ตรวจ Dashboard, Orders/Finance อ่านประวัติ, Results, ตัวกรอง ช่วงวันเวลาไทย pagination และ CSV เทียบ API/DB ภายใต้เงื่อนไขเดียวกัน |
| UAT-08 · ปิดรอบ | ทุกกลุ่ม | แจกแจง PASS/FAIL/SKIP/BLOCKED/OUT OF SCOPE ต่อ action ระบุ UI/API/DB/ไฟล์/Reload ที่ตรวจจริง แยก failure ของผลิตภัณฑ์จาก fixture หรือ assertion เดิม เก็บรอบแรกและ rerun แยกกัน ระบุ open P0/P1, สื่อ/บทบาท/อุปกรณ์ที่ยังขาด และผลการจัดการฐาน/ไฟล์ทดสอบ |

## การรันและการเก็บหลักฐาน

1. ใช้ [คู่มือ Local E2E](../03-development/WEBB_E2E_LOCAL_RUN.md) จัด `WEBB_E2E_DATABASE_NAME`, app URL และ credentials ผ่าน env ของสำเนา เปิด `npm run dev -- --hostname 127.0.0.1 --port 3032` และตรวจ Prisma บนฐานแยกก่อนเริ่ม write
2. ใช้ `playwright test --list` ทำบัญชีเทสต์ตาม revision อ่าน test body เพื่อคัดเคสที่สร้างหรือจำลองการชำระออก รวมเคสที่ใช้ `/pay` เพื่อจัด fixture ให้ใช้สิทธิ์ที่เตรียมไว้และออกรหัสหลักฐานใหม่สำหรับ behavior ที่อยู่ในขอบเขต
3. รันกลุ่มหลักก่อน ได้แก่ `home-settings`, `webb-branding-settings`, `webb-subject-management`, `webb-paid-duration`, `webb-part-save-status`, `student-profile-persistence`, `student-trial-runtime`, และ `trial-save-and-shared-pdf` เฉพาะเคสที่ไม่มี payment setup จากนั้นรัน regression ที่เหลือรวม `trial-pdf-navigation`, `admin-session`, `admin-write`, `security`, `webb-public-pages`, Catalog, Results และ Reporting เก็บ JSON และ log ในโฟลเดอร์ส่วนตัวแยกต่อรอบ
4. ปิดช่องว่างของเทสต์เดิมด้วยเคสเสริมบน live API/DB/storage โดยเฉพาะรูปที่ Browser decode ได้แต่เป็น bytes คนละรูป, PDF ที่มี signature แต่ render เสีย, เอกสาร/เฉลยที่มี reference แต่ไฟล์หาย, Guest/Student คนละคน และไฟล์หลังเปลี่ยน Version ที่มี Attempt ค้างอยู่ หากจำลอง UI error หรือ network delay ให้ระบุจุดจำลองและเก็บหลักฐาน live baseline ประกอบ
5. เก็บเพียง Case ID, role, HTTP status, ตัวระบุ fixture, hash/ขนาดไฟล์, DB assertion และผล Browser ในรายงาน ตรวจ trace/JSON ก่อนนำออกจากเครื่องและตัด credential, cookie, token, ข้อมูลส่วนบุคคล และ URL ที่มี session ออก

**เกณฑ์ปิด UAT รอบนี้** ต้องมีหลักฐานครบตามกลุ่มที่อยู่ในขอบเขต เคสที่ข้ามหรือยังขาดหลักฐานคงสถานะเปิด บั๊กที่ทำให้ข้อมูลหาย ผิดเจ้าของ ผิด Version หรือเปิดไฟล์ที่ต้องใช้สอบไม่ได้ ต้องทดสอบซ้ำและได้ผลตามเกณฑ์ก่อนรับรอง Local Dev
