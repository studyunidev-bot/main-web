# แผนตรวจ WebB ตามลำดับ Dev → Local Start → Prod

**วันที่** 15 ธันวาคม 2026 (เวลาไทย)  
**เป้าหมาย** ตามเกณฑ์ที่เจ้าของยืนยันล่าสุดวันที่ 16 ธันวาคม 2026 ให้ใช้พฤติกรรมและหน้าจอที่แก้แล้วบน `npm run dev` เทียบกับ `npm run start` ที่ใช้ source เดียวกันและ Prod ตรวจทั้ง Public, Student และ Admin โดยคาดหวัง **การชำระเงิน Demo ทั้งสามสภาพแวดล้อม** ทุกจุดที่แสดงขั้นตอนหรือสถานะชำระต้องสื่อว่าเป็นการจำลองและไม่มีการตัดเงินจริง

ให้เทียบผลการทำงานโดยใช้ข้อมูลจริงของแต่ละสภาพแวดล้อม ตัวอย่างเช่น ราคาและเวลาบนหน้าจอต้องตรงกับ Offer และ Version ที่ระบบนั้นส่งมา ชุดเปิดขายต้องเข้ากระบวนการซื้อได้ ชุดปิดขายต้องซื้อไม่ได้ และผลชำระจำลองต้องออกสิทธิ์ตามสถานะเดียวกัน ราคา จำนวนชุด จำนวนข้อ เวลา และเนื้อหา PDF สามารถต่างกันได้ ให้เปิด defect เมื่อหน้าจอหรือระบบใช้ค่าผิดจากการตั้งค่าของสภาพแวดล้อมนั้น หรือเมื่อการแก้ที่ผ่านบน Dev กลับมาผิดบน Prod ใช้ fixture เดียวกันเฉพาะเมื่อต้องตรวจ logic ด้วย input ที่ควบคุมได้ [ผลตรวจ Prod ตามเกณฑ์ปัจจุบัน](WEBB_PROD_VERIFICATION_2026-12-16.md)

ใช้ [UAT v3](WEBB_ADMIN_STUDENT_E2E_PLAN_V3.md) และ [แผนหลัก WebB](../../superpowers/plans/แผนหลักปิดงาน.md) อ้างเกณฑ์ราย flow เพิ่มเคส Demo และผลเทียบสามสภาพแวดล้อมไว้ในแผนนี้ เก็บ production build เดิมและหลักฐาน Cloudflare Tunnel สำหรับตามรอยว่าลูกค้าเห็นอะไรตอนส่ง Phase 3 [ผลตรวจรอบก่อน](WEBB_PHASE3_PROD_PARITY_2026-12-15.md)

## 1. เตรียมเงื่อนไขเดียวกัน

- บันทึก commit SHA, สถานะ working tree, Node/Next.js, คำสั่ง, URL, พอร์ต, ฐาน/สคีมา, migration, พื้นที่เก็บไฟล์ และค่า Demo ที่ runtime ใช้จริง ตรวจ process เจ้าของพอร์ตก่อนเลือกเป้าหมาย [คู่มือ Local E2E](../03-development/WEBB_E2E_LOCAL_RUN.md)
- ใช้ checkout แยกสำหรับ Dev และ Start ที่ SHA และ lockfile เดียวกัน เตรียม snapshot แล้วกู้เป็น **สองฐานและสองชุด storage จาก snapshot เดียวกัน** เพื่อให้การเขียนใน Dev ไม่เปลี่ยนจุดเริ่มต้นของ Start เตรียม Admin ตาม role, Student สองบัญชี, Guest, TGAT ชุด A, ชุดปิดขาย, Trial หลายพาร์ท, โจทย์ Structured และเฉลย PDF/วิดีโอ
- ใช้ Chromium เวอร์ชันเดียวกันที่ 1440px และ 402px, zoom 100%, เวลา Asia/Bangkok และ session สดแยกแต่ละ role จับคู่ข้อมูลด้วย Family/Subject/Set/Offer code และ Published Version/Part ตามข้อมูลที่อนุมัติ จด ID ของแต่ละระบบประกอบ
- ตั้ง `WEBB_PUBLIC_PAYMENT_DEMO_ENABLED=true` บนสำเนา Dev และ Start ให้ใช้ Public Demo แบบเดียวกับที่คาดบน Prod ยืนยันจาก Settings/API เวลารันจริง สำเนาใช้ PostgreSQL และ storage จริงพร้อมปิด credentials สำหรับส่งอีเมลหรือเรียกผู้ให้บริการชำระเงินจริง [โหมด Demo ในคู่มือ VPS](../05-release/STUDYUNITH_VPS.md#ชำระเงิน-demo-สำหรับนำเสนอ-payso)

## 2. รันตามลำดับ

| รอบ | วิธีรัน | สิ่งที่บันทึก |
| --- | --- | --- |
| **1 · Dev** | เริ่มจาก `npm run dev` ในเครื่อง ตรวจหน้าที่เปิดใช้อยู่เพื่อยืนยัน URL และข้อมูล แล้วรันเคสเขียนบนสำเนา Dev ใช้พอร์ตว่างที่ระบุชัด เช่น `npm run dev -- --hostname 127.0.0.1 --port 3003` | เก็บ expected จาก UAT และ actual จาก Dev แยกกัน หาก Dev ตก ให้เก็บอาการแล้วรันเคสเดียวกันใน Start เพื่อดูว่าตกทั้งคู่หรือเฉพาะ Dev |
| **2 · Local Start** | รัน `npm run build` จาก source revision เดียวกับ Dev แล้วรัน `npm run start -- --hostname 127.0.0.1 --port 3033` บนฐานและ storage สำเนา Start รันเคสตามลำดับเดิม | เก็บ SHA, `BUILD_ID` และผล Dev ↔ Start ต่อ action ถ้าต่างให้ทวน build-time/runtime config, route, cache, static asset และการอ่านไฟล์ |
| **3 · Prod** | เปิด `https://www.studyunith.com/webb` และ Admin ด้วย session ที่ได้รับอนุญาต ตรวจ host/redirect, GitHub Actions Run ID และ `current/REVISION` จาก VPS เมื่อมีสิทธิ์ ใช้ Order, Attempt และ Result ที่มีอยู่ตรวจแบบอ่านอย่างเดียว เปิด Preview ในสำเนาเพราะแอปบันทึกรอบ Admin ตอนเริ่ม | เก็บผล Start ↔ Prod และผล Dev ของเคสเดียวกัน เคสที่ต้องสร้างรายการใหม่บน Prod ให้ลง `BLOCKED` พร้อมหลักฐานที่ขาด |

ตั้ง `WEBB_E2E_BASE_URL` และ `WEBB_E2E_DATABASE_NAME` ของแต่ละสำเนา ใช้ Playwright แบบเจาะจงด้วย `--workers=1 --retries=0` ตรวจ fixture และเป้าหมายก่อนรันเทสต์ที่เขียนข้อมูล เก็บผลรอบแรกก่อน rerun [วิธีรัน E2E](../03-development/WEBB_E2E_LOCAL_RUN.md)

## 3. ลำดับเคสและเกณฑ์ตรวจ

| รหัส | เส้นทาง | เกณฑ์ผ่าน |
| --- | --- | --- |
| WEBB-PAR-01 | Guest · หน้าแรก, Login/Register, เมนูมือถือ | ชื่อ ปุ่ม รูป โลโก้ ฟอนต์ และลิงก์หลักแสดงตามข้อมูลที่อนุมัติ ภาพเปิดได้ เมนูมือถือเปิด/ปิดได้และหน้าไม่ล้น ทวนหน้าแรก ทางเข้า WebB และ canonical redirect |
| WEBB-PAR-02 | Public/Admin · Catalog และราคา | ตรวจ TGAT, TPAT, A-Level, NETSAT ว่า UI ใช้ชื่อ ลำดับ วิชา ชุด/พาร์ท เวลา จำนวนข้อ ราคาและสถานะซื้อตาม Admin → Catalog API ของแต่ละสภาพแวดล้อม ทดสอบทั้งชุดพร้อมซื้อและชุดปิดขายจากข้อมูลที่หาได้ ชุดปิดขายต้องกดซื้อไม่ได้ |
| WEBB-PAR-03 | Student/Admin · Checkout Demo และสิทธิ์ | ทวนป้าย Demo ตั้งแต่ Checkout → ผลรายการ → ประวัติ Student → Admin Orders/Finance ตรวจผลสี่แบบด้านล่างจาก Browser/API, PostgreSQL และ Audit หลัง reload ให้ Finance แสดงยอด Demo แยกจากรายรับจริง |
| WEBB-PAR-04 | Guest/Student/Admin · Trial, ข้อสอบจริง, Preview | Trial เข้าได้โดยไม่ Login และแยกเจ้าของ ตรวจชื่อชุด จำนวนข้อ เวลา PDF และ Structured จาก Published Version เลื่อนข้ามพาร์ทไป/กลับ ทวนกระดาษคำตอบ ตัวนับ การโหลดช้า/ไฟล์เสียและ request ซ้ำ Preview เปิดครบชุดและจำนวน Student Attempt คงเดิม |
| WEBB-PAR-05 | Student · ผลสอบ, Ranking, เฉลย | หลังส่งข้อสอบและเผยแพร่ผล ตรวจคะแนนและสิทธิ์หลัง reload เฉลย PDF ตรง SHA-256 วิดีโอรองรับ Range และ Student คนละเจ้าของเปิดสื่อไม่ได้ |
| WEBB-PAR-06 | Admin · สมาชิก, Catalog Editor, Trial, Settings, Orders, Finance, Results, Audit | ตรวจเมนูตาม role, search/filter/pagination, loading/empty/error บนสำเนารัน Save → Reload → Publish → Public/Student และอ่าน DB/Audit ยืนยันว่า retry และ validation ไม่ทำข้อมูลหายหรือสร้างแถวซ้ำ |

### ผลชำระเงิน Demo

| ผลที่จำลอง | สถานะที่บันทึก | สิทธิ์สอบ |
| --- | --- | --- |
| `success` | `PAID` | ออกสิทธิ์ตาม Order, Version และพาร์ทที่ซื้อหนึ่งครั้ง ป้ายยังระบุ Demo |
| `failed` | `FAILED` | ไม่มีสิทธิ์ใหม่ |
| `cancelled` | `CANCELLED` | ไม่มีสิทธิ์ใหม่ |
| `timeout` | `EXPIRED` | ไม่มีสิทธิ์ใหม่ และการยืนยันซ้ำเมื่อเลยกำหนดคงสถานะหมดอายุ |

รันทั้งสี่ผลบนสำเนา Dev และ Start โดยใช้ Order แยกต่อผล ตรวจ replay, เจ้าของ Order, สถานะหลัง reload, Audit และจำนวนสิทธิ์ ทวนทั้งคำขอ `timeout` และ Order ที่เลย deadline แล้ว บน Prod ตรวจผลจากรายการที่มีอยู่และระบุผลที่ยังไม่มีหลักฐานแยกรายแบบ

## 4. ส่งผลและปิดรอบ

- ทำตารางหนึ่งแถวต่อเคสและ viewport ระบุ expected, Dev, Start, Prod, role, URL/build, fixture, HTTP status, DB/storage readback และหลักฐานหลัง reload เก็บภาพจาก Browser จริงพร้อมปิดข้อมูลส่วนบุคคล, cookie และ token
- ถ้า **Dev ↔ Start ต่าง** เมื่อใช้ snapshot เดียวกัน ให้ไล่ build, config และ runtime ก่อน ถ้า **Dev ↔ Start ตรงแต่พฤติกรรม Prod ต่าง** ให้ไล่ deployed revision, config, API และการจัดการข้อมูลหรือไฟล์ที่ runtime ใช้งาน ระบุค่าที่ระบบควรใช้จากแหล่งข้อมูลในสภาพแวดล้อมเดียวกัน
- ใช้สถานะ `PASS / FAIL / BLOCKED / SKIP` แยกตามสภาพแวดล้อม การเปิด Demo เป็นผลที่คาดหวัง ให้เปิด defect เมื่อแสดงเหมือนเงินจริง ยอด Demo ปนรายรับจริง สิทธิ์ออกผิดคน/ผิด Version หรือการชำระซ้ำสร้างสิทธิ์ซ้ำ
- ปิดรอบเมื่อมีผลเทียบทุกเคสหลักหรือมี blocker ระบุรายเคส พร้อมหลักฐานของความต่างและผลทดสอบซ้ำที่เกี่ยวข้อง การรับรองว่าเทียบเท่า Phase 3 ที่ลูกค้าเห็นต้องจับคู่กับหลักฐานส่งมอบผ่าน Tunnel เดิม
