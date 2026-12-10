# ผล UAT E2E WebB บน Local Dev · 7 ธันวาคม 2026

**สถานะ** UAT ทั้งระบบยังเปิดอยู่ · แก้และทดสอบซ้ำ UAT-DEF-01 ถึง UAT-DEF-03 แล้วในสำเนา  
**ขอบเขต** Public, Student, Guest และ Admin บน `npm run dev` ยกเว้นการชำระเงินและคืนเงิน [แผน UAT v3](WEBB_ADMIN_STUDENT_E2E_PLAN_V3.md)

## สภาพแวดล้อม

| รายการ | หลักฐาน |
| --- | --- |
| Revision | `webb-mockup-refactor` HEAD `8afedd4` รวม working tree ณ ต้นรอบ ลายนิ้วมือ source, Prisma, package และ config `bf34e7acda207a25a68b4d3dce24cba81672600aaf8fbeb5d0d0572f04f5cd12` ชุด E2E เดิม `74825c694f12ac159422b6d6dc6f115b7cfafde8d6f0de2b562f33445883f29c` |
| Dev ของผู้ใช้ | `http://localhost:3001` ใช้ smoke แบบอ่าน `/webb`, Home Settings, Social Settings, Catalog และ Trial Catalog ได้ 200 โดย Catalog มี 9 รายการและ Trial Catalog มี 1 รายการ Admin session ของ anonymous ได้ 401 |
| Dev สำหรับ UAT | `http://localhost:3032`, Next.js 16.4.6 Turbopack, `npm run dev -- --hostname 127.0.0.1 --port 3032` เปิดจากสำเนา working tree ผล smoke 6 จุดตรงกับพอร์ต 3001 ก่อนเพิ่ม fixture |
| PostgreSQL และไฟล์ | `webb_e2e_20261207_dev_myyr8j.public` ใน PostgreSQL เดิมของเครื่อง พร้อมสำเนา Exam PDF, Solution PDF, วิดีโอ และ uploads ปิด Payment Simulator และปิด credentials ของระบบส่งอีเมล/LINE ในสำเนา |
| Migration | ฐานต้นทางมี 33 รายการใน migration history `migrate deploy` บนสำเนาหยุด `P3018 / 42P07` เพราะตารางแก้คะแนนมีอยู่แล้ว ตรวจ SQL กับตาราง คอลัมน์ ดัชนี และ constraints สำหรับ Regrades, Preview Rounds และ Exam Room Entries แล้วใช้ `migrate resolve --applied` เฉพาะสำเนา สำเนาอ่านกลับได้ 36 รายการและ `migrate status` รายงาน up to date ฐานต้นทางยังมี 33 รายการ |
| สิทธิ์สอบที่ใช้ | สร้าง fixture ให้ Student ทดสอบโดยผูก Purchase กับ Order ประวัติและ Version/Part ที่อ่านจาก Catalog จริงในสำเนา ใช้ Auth, Attempt, Results, Solutions และคำร้องผ่าน API จริง ตรวจ access log โดยไม่พบ write ไปยังเส้นทาง `/pay`, `/payments` หรือ `/refunds` |

## ผล Playwright

| รอบ | ผ่าน | ตก | ข้าม | หมายเหตุ |
| --- | ---: | ---: | ---: | --- |
| กลุ่มสำคัญจากชุดเดิม | 8 | 2 | 0 | รูป โปรไฟล์ Trial runtime การเปลี่ยน Version, Preview PDF, วิชาและเวลา |
| Regression จากชุดเดิม | 68 | 11 | 12 | 91 เคสที่เหลือในขอบเขตจากการคัดรายเทสต์ |
| รวมรอบแรกของชุดเดิม | **76** | **13** | **12** | รัน 101 จาก 136 เคส อีก 35 เคสถูกกันออกเพราะตรวจ payment/refund หรือเรียก payment เพื่อจัด fixture |
| รันซ้ำ Trial บนชุดเดิม | 11 | 1 | 1 | เพิ่ม PDF จริง 2 ชุดให้ Trial มี 3 ชุด ครอบคลุมเคส navigation ที่รอบแรกข้าม 9 เคส เคส rename รันแยกต่อจากรอบนี้ |
| ผูกสิทธิ์สอบผ่าน fixture | 5 | 0 | 0 | ข้อสอบและผล, PDF หลายพาร์ท, คำร้องสอบใหม่, ถอนสิทธิ์ และ A-Level weighted scoring ใน `binding-rerun.json` มี Trial rename อีก 1 เคสที่ตกในรอบเดียวกันและผ่านใน `trial-rename-rerun.json` |
| ตรวจบัญชีเพิ่ม | 2 | 0 | 0 | วงจร Student และ Staff ใน `account-lifecycle.json` |
| ห้องสอบที่หน้าจอ 402px | 3 | 0 | 0 | ผลรันล่าสุดแยกเคสระหว่าง `mobile-pdf.json` สำหรับ Preview, `mobile-pdf-rerun.json` สำหรับ paid และ `mobile-trial-canvas.json` สำหรับ Trial สองเคสแรกที่เข้า Rules ผ่านในรอบซ้ำหลังเพิ่มการกดรับทราบคำเตือนที่แสดงบนมือถือ |

ผลรันซ้ำเก็บแยกจากตัวเลขรอบแรก เทสต์ที่จำลอง response ใช้ยืนยันเฉพาะพฤติกรรม UI เทสต์ที่ผ่านเพราะยืนยันอาการบั๊กใช้เป็นหลักฐานการพบปัญหา Acceptance ของฟีเจอร์นั้นยังตก

## ข้อผิดพลาดที่ยืนยันจากระบบจริง

| ID | ระดับ | ผลที่พบและวิธีทำซ้ำบนสำเนา |
| --- | --- | --- |
| UAT-DEF-01 · EX-03/05 | P1 | สร้าง Trial ใหม่ ใส่ answer key ถูกต้อง และอัปโหลดไฟล์ที่มี `%PDF-1.7` แต่ไม่มีโครงสร้างหน้าเอกสาร `content-save` ตอบ 200 พร้อม `state=published` เปิด Trial ได้ จาก Guest ดาวน์โหลด PDF ตอบ 200 และ hash ตรงไฟล์เสียที่อัปโหลด PDF Viewer แสดง **เปิดเอกสารไม่สำเร็จ** ยืนยันไฟล์ที่ระบบให้ผู้สอบอ่านใช้ไม่ได้จริง [เส้นทางบันทึกเนื้อหา](../../../src/app/api/webb/admin/exam-sets/%5Bid%5D/content-save/route.ts) · [การตรวจไฟล์ PDF](../../../src/components/webb/exam-artifact-core.mjs) |
| UAT-DEF-02 · OPS-03 | P1 | API อัปโหลด PDF เฉลยรับไฟล์รูปแบบเดียวกันตอบ 200 และคืน artifact ID ส่วนไฟล์ผิด MIME และไฟล์ว่างตอบ 400 ไฟล์ที่ไม่มี `%PDF-` ตอบ 503 จัดเก็บไฟล์ PDF จริงและส่งถึง Student เจ้าของได้ตามปกติ การทดสอบไฟล์เสียจบที่ upload โดยใช้หลักฐานว่า bytes เดียวกันเปิดอ่านไม่ได้จาก UAT-DEF-01 [การจัดเก็บ PDF เฉลย](../../../src/server/webb/solution-artifact-storage.ts) |
| UAT-DEF-03 · CAT-07 | P2 | Admin อัปโหลดภาพเสียผ่านหน้าจอ ถูกแจ้ง **เปิดไฟล์รูปภาพไม่สำเร็จ** ค่าเดิมยังอยู่ แต่ `PATCH /api/webb/admin/settings` รับ `data:image/webp;base64,...` ที่ bytes ไม่ใช่ภาพ ตอบ 200 ระบบส่งรูป Public เป็น `image/webp` HTTP 200 และ Browser decode ไม่ได้ ทวนคืนค่าเดิมหลังทำซ้ำ [สัญญา Home Settings](../../../src/components/webb/webb-home-settings-contract.ts) |
| UAT-ENV-01 · UAT-00 | เปิดติดตาม | Migration history ของฐาน Dev เดิมขาดรายการ 3 ตัวที่มี schema อยู่แล้ว `migrate deploy` บนสำเนาเดิมจึงหยุดที่ตารางซ้ำ ฐานต้นทางได้รับการอ่านอย่างเดียว ผล 36/36 ใช้กับสำเนา UAT หลังปรับประวัติ |

## หลักฐานตามเส้นทาง

| กลุ่ม | สิ่งที่ยืนยันจากรอบนี้ | สิ่งที่ยังเปิด |
| --- | --- | --- |
| UAT-01 · บัญชี | สมัครและ login/logout โฟลว์โปรไฟล์ Student บันทึกลง PostgreSQL และ reload ได้ Admin สร้างผู้เรียนทดสอบ ปฏิเสธข้อมูลซ้ำ แก้ชื่อ ระงับจนทั้ง session เดิมและ login ใหม่ถูกปฏิเสธ เปิดกลับแล้ว login ได้ และลบบัญชี fixture พร้อม audit ได้ Admin Staff สร้างบทบาทแยก เปลี่ยนบทบาทผ่าน API มีผลกับ session เดิม revoke แล้ว session เดิมเข้าไม่ได้ และ fresh login ใช้สิทธิ์ใหม่ได้ก่อนถอด membership | การส่ง OTP และ Feedback ถึงกล่องจริง บทบาทเฉพาะทั้งหมดและ action จากหน้า Admin ทุกฟอร์ม |
| UAT-02 · Catalog | เพิ่ม/แก้/ลบวิชาย่อยพร้อม ID เดิมและตรวจการลบที่มีข้อมูลอ้างอิง ตั้งเวลาและจำนวนข้อบน Admin → DB → public Catalog ผ่านหลังเลือกตัวระบุที่รองรับทั้งหมวดเปิดและปิดขาย ทวนหน้าทบทวนก่อนจ่ายและการจัดแพ็กเกตกลาง | Disabled-part/TGAT B บางเงื่อนไขขาด fixture การไล่ทุก operation ของ Bundle และทุกสถานะ Offer |
| UAT-03 · รูปภาพ | โลโก้ผ่าน Admin → Public/Student และล้างสถานะแล้วเห็นโลโก้เดิม รูปหน้าแรกสี่ช่องและรูปปก TGAT อัปโหลด A → B ผ่าน Admin, bytes ตรง DB, URL เปลี่ยนและ URL รุ่นเก่าตอบ 404 รูปเปิดได้ใน Public และ Student ตามหน้าที่ใช้ที่ desktop 1440px และ mobile 402px เทสต์เดิมยืนยัน layout ผู้สอน TGAT ทั้งสองขนาด | UAT-DEF-03, การอัปโหลดรูปติวเตอร์ A → B ผ่านหน้าแก้ไขทุกช่อง, ไฟล์ขนาดเกินเพดาน |
| UAT-04 · Version และเนื้อหา | Preview โหลด PDF จริง Save All เขียนเนื้อหาครั้งเดียวหลังจำลองการเปลี่ยนชื่อครั้งแรกล้มเหลว แล้ว retry ชื่อผ่าน Live API Trial เก็บ Version เดิมของ Guest เก่า และเปิด Structured/PDF Version ใหม่กับรอบใหม่ผ่าน Browser และ readback | UAT-DEF-01, การไล่ Import/retire และ approval ครบทุก role/action |
| UAT-05 · ห้องสอบ | Trial ผ่านเริ่ม ตอบ reconnect reload ส่งครั้งเดียว ownership และ expiry การทดสอบเพิ่ม Trial PDF 3 ชุดยืนยันเลื่อนรอยต่อ ปุ่มเปลี่ยนชุด การตามกระดาษคำตอบ preload และจำนวน request เทสต์ paid/Preview เปิด PDF หลายพาร์ทจริง ไปกลับและไม่ขอ artifact URL ซ้ำ Preview ไม่สร้าง Trial Attempt ในเคส Save All ที่หน้าจอ 402px แบบจำลอง touch ทวน paid/Preview หลายพาร์ท และทวน Guest เปิด canvas เลือกคำตอบและเห็นตัวนับเปลี่ยน | UAT-DEF-01 และการทวนบนเครื่องมือถือจริง เคส `trial-pdf-navigation` แบบไม่มี PDF ข้ามเมื่อใช้ fixture 3 ชุด PDF โดยมี Structured browser evidence จากเทสต์เปลี่ยน Version แยก |
| UAT-06 · ผลและสื่อเฉลย | paid Attempt บันทึกคำตอบและ deadline เดิมหลัง reload ส่งซ้ำคืนผลเดิม ผล A-Level แบบถ่วงน้ำหนักและ linked answers ตรง Student, Admin และ DB ทวน Ranking, regrade และ undo เฉลย PDF จริงมี hash ตรงกับ upload วิดีโอ MP4 จริงผ่าน endpoint แบ่งชิ้น ทวนส่งชิ้นซ้ำและ finalize ก่อนครบ โปรแกรม Student ดาวน์โหลด PDF และ Range วิดีโอตอบ 206 ตรง bytes Guest และ Student อีกคนถูกปฏิเสธ ลบการเข้าถึงเมื่อไม่พบไฟล์ชั่วคราวในสำเนา | UAT-DEF-02 ขนาดวิดีโอที่ต้องส่งมากกว่าหนึ่งชิ้นจริง และ Browser playback ทุก codec |
| UAT-07 · คำร้องและรายงาน | Student ส่งคำร้องสอบใหม่ผ่าน UI → Admin อนุมัติ → Student เริ่มรอบใหม่ คะแนน/คำตอบรอบเดิมยังคงอยู่ ถอนสิทธิ์ของ fixture แล้วเข้าห้องสอบไม่ได้โดยประวัติยังเก็บอยู่ Dashboard และ Results อ่านข้อมูลจริงผ่าน รายการสมัครค้นหาและ export เกิน 500 รายการได้ | Finance CSV ที่มีมากกว่าหนึ่งหน้า และการเก็บหลักฐาน Acceptance ราย action ของ Orders/Dashboard/Audit |

## ที่มาของเทสต์เดิมที่ตกหรือข้าม

| เคสเดิม | ข้อสรุปหรือหลักฐานทดแทน |
| --- | --- |
| Trial Save All และ rename | เทสต์คาดว่าหัวข้อใหญ่ต้องเท่าชื่อ Offer ที่แก้ ฐานมีชื่อหัวข้อ Trial กลาง ซึ่งแสดงบนหัวข้อของกติกาและห้องสอบ `title` ของ Offer เปลี่ยนใน Catalog และชื่อชุดใช้ `set` เดิมเป็น route key รันซ้ำโดยตรวจทั้งชื่อหัวข้อกลาง ชื่อ Offer ที่แสดงในกระดาษคำตอบ การเปิดจาก URL เดิม และการ resume ของ Guest ผ่าน |
| Trial Admin Preview, Guest journey และ navigation | รอบแรกมี Trial ชุดเดียว หลังเพิ่ม 2 ชุดผ่าน 11/13 เคสด้วยเทสต์เดิม รายการ rename ผ่านเมื่อปรับ assertion ตามชื่อหัวข้อกลางในรอบแยก ส่วนเคส no-PDF ขาด fixture เฉพาะในชุดรันซ้ำ |
| Paid duration, Catalog hierarchy และรูปปกสี่หมวด | ตัวเลือกตั้งเวลาในเทสต์เดิมยึด selector สำหรับหมวดปิดขาย พอใช้ selector ที่รองรับ UI ปัจจุบัน ทั้ง TPAT และ NETSAT ผ่าน อีกสองเทสต์ยึดชื่อ `รูปปก TGAT` หรือเงื่อนไข TPAT ปิดขายและจำนวนวิชาตายตัว ฐานปัจจุบันมีชุด TPAT ที่ขายและชื่อหมวดต่างจาก fixture เก่า |
| Solutions pipeline และ Ranking จากบัญชีเดิม | บัญชี Student ที่เตรียมไว้ให้สองเทสต์เดิมได้ 401 รัน flow ใช้สิทธิ์, อัปโหลดเฉลย และ weighted Ranking ใหม่ด้วยบัญชีทดสอบ fresh ผ่านตามขอบเขตใน UAT-06 |
| Catalog draft / สถานะ Part / สิทธิ์และคำร้องชุด A / Finance | เทสต์เดิมอ้างพาร์ทไม่มีเฉลย ชื่อพาร์ทลบได้ จำนวนคำร้อง 11 และ Finance มากกว่า 50 รายการ ซึ่ง snapshot รอบนี้ไม่มีเงื่อนไขตรงตามที่เทสต์กำหนด Finance พบ 16 รายการ Toggle Doomdays ถูก runner ข้ามตาม gate เดิม และ TGAT B ขาด Part ปิดการใช้งานตาม fixture ยังไม่สรุป PASS สำหรับ assertion เหล่านี้ |

## การตรวจย้อนกลับและสถานะรอบ

- Playwright ใช้ Chromium, worker เดียวต่อชุด, retries 0 และ JSON report แยกต่อรอบ ผลจากเทสต์เสริมอยู่ในสำเนาแอป การแก้ assertion และการเปลี่ยน setup เป็น fixture สิทธิ์สอบทำในสำเนาเท่านั้น
- หลักฐานเครื่องอยู่ที่ `/tmp/webb-uat-20261207.myyR8J/results/` รวม `priority.json`, `regression.json`, `payment-exclusions.txt`, `trial-navigation-rerun.json`, `trial-probe.json`, `trial-rename-rerun.json`, `binding-rerun.json`, `account-lifecycle.json` และรายงานกลุ่มสื่อ ควรตรวจและปกปิดข้อมูลก่อนส่งไฟล์ดิบออกจากเครื่อง
- เก็บฐานและพื้นที่ไฟล์ของ UAT ไว้สำหรับตรวจซ้ำ ปิด Trial ที่ใช้ทดสอบ PDF เสียแล้ว คืนรูปและ settings ที่เปลี่ยนในเคสตรวจสื่อ และตรวจว่าไฟล์เฉลยที่ย้ายชั่วคราวถูกย้ายกลับครบ Trial PDF ที่อ่านได้สองชุดและ fixture สิทธิ์สำหรับ UAT อยู่ในสำเนา
- หลักฐานชุดนี้ใช้กับ Local Dev ตาม revision และ fixture ข้างต้น สถานะรับรอง 107 ข้อยังเปิดและยังต้องปิดข้อผิดพลาดของไฟล์ก่อนรับ UAT ทั้งระบบ

## วิธีตรวจทีละเคสหลังแก้

ใช้สำเนา PostgreSQL และพื้นที่ไฟล์ของ UAT ตาม [แผน v3](WEBB_ADMIN_STUDENT_E2E_PLAN_V3.md) เปิด `npm run dev` ด้วย config ของสำเนา ปิด Payment Simulator และเข้าระบบใหม่แยก Admin, Student เจ้าของ และ Guest เลือกชุดทดลองและบัญชีที่สร้างสำหรับการตรวจรอบนี้

### UAT-DEF-01 · PDF โจทย์และไฟล์เดิม

1. เข้า Admin → ชุดทดลองสอบ → แก้ไขชุดทดสอบ เลือก PDF ที่เปิดอ่านได้ ตั้งจำนวนข้อและเฉลย แล้วกด **บันทึกทั้งหมด** เปิด Preview จด Version ID, คะแนนเต็ม และ SHA-256 จากไฟล์ที่ส่งจริง
2. ในพาร์ทเดิม เลือกไฟล์ `.pdf` ที่มี `%PDF-1.7` แต่ไม่มีหน้าเอกสาร ลองเปลี่ยนคะแนนเต็มพร้อมกันแล้วกด **บันทึกทั้งหมด** ผลที่ต้องได้คือ `content-save` ตอบ 422 ข้อความระบุว่าเปิด PDF ไม่ได้ และ PostgreSQL ไม่มี Version ใหม่ ทวนการส่งไฟล์เสียผ่าน `POST /api/webb/admin/exam-artifacts` ใน Draft แยกให้ได้ 422 เช่นกัน
3. รีโหลดหน้า Admin และเปิด Preview อีกครั้ง จาก browser context ของ Guest เปิดกติกาของชุดเดิม → **เริ่มทำข้อสอบ** → รับทราบ ตรวจว่าคะแนนเต็มและ SHA-256 ยังตรงกับไฟล์เดิม PDF ต้องแสดงหน้าแรกได้จริง เมื่อแทนด้วย PDF ถูกต้องอีกไฟล์ ให้ทวนว่า Guest รอบใหม่อ่านไฟล์ใหม่ ส่วน Attempt ที่เริ่มก่อนเผยแพร่ยังผูก Version เดิมตามกติกา
4. ทวน PDF หลายพาร์ทใน Admin Preview และห้องสอบจริงที่ใช้สิทธิ์ทดสอบ เปิดพาร์ทแรก กดถัดไปและย้อนกลับ เลื่อนผ่านรอยต่อ ตรวจตำแหน่งเริ่มพาร์ท กระดาษคำตอบ และจำนวน request ของแต่ละ artifact URL ใช้ 1440px และ 402px ตาม [แผน PDF](WEBB_ADMIN_STUDENT_E2E_PLAN_V3.md#ลำดับรันและเกณฑ์รับงาน)

### UAT-DEF-02 · PDF เฉลย

1. เปิดเฉลยของ Version ที่มี Student ทดสอบส่งข้อสอบแล้ว อัปโหลด PDF ถูกต้องและบันทึก จด SHA-256 จาก upload จากนั้นใช้ Student เจ้าของดาวน์โหลดผ่านหน้า **เฉลยข้อสอบ** แล้วเทียบไฟล์กับต้นฉบับ
2. ลองอัปโหลดไฟล์ผิด MIME และไฟล์ว่าง ต้องได้ 400 แล้วทวนด้วยไฟล์ PDF เสียทั้งแบบมีและไม่มี `%PDF-` ต้องได้ 422 และข้อความเปิด PDF ไม่ได้ กรณีส่งตัวอ้างอิงของไฟล์ที่ใช้ไม่ได้ตรงไปยัง API บันทึก ต้องถูกปฏิเสธก่อนเผยแพร่
3. รีโหลด Admin และ Student เจ้าของ เฉลยเดิมยังดาวน์โหลดได้ด้วย SHA-256 เดิม จากคนละ browser context ให้ทวนว่า Student อีกคนและ Guest ใช้ URL เดียวกันเข้าถึงไฟล์ไม่ได้

### UAT-DEF-03 · รูปหน้าแรกและโลโก้

1. เปิด **ตั้งค่าระบบ** → **ภาพหน้าปกและเนื้อหาหน้าแรก** เลือกภาพ WebP/PNG/JPEG ที่เปิดได้ แล้วกด **บันทึกหน้าแรก** ตรวจว่า Admin เห็นภาพหลังรีโหลด และเปิด Public หรือ Student ใน context ใหม่แล้วอ่านภาพได้จริง ทวนรูปในหัวข้อประโยชน์และโลโก้ด้วย โดยโลโก้ใช้ปุ่ม **บันทึกข้อมูลบริษัทและโลโก้**
2. ส่ง `PATCH /api/webb/admin/settings` ผ่าน authenticated UAT request โดยใช้ค่าหน้าแรกเดิมและแทน `confidenceCover` ด้วย `data:image/webp;base64,dGhpcyBpcyBub3QgYW4gaW1hZ2U=` ทวนด้วย `benefits[0].image` และ `branding.logo` ผลที่ต้องได้คือ 400 ระบุช่องที่เปิดไม่ได้ การบันทึกถูกปฏิเสธก่อนเขียน settings และ audit
3. เรียก `/api/webb/home-settings?imageUrls=1` เทียบ URL กับค่าก่อนส่งรูปเสีย แล้วรีโหลดหน้า Public ตรวจว่า bytes ยังตรงกับไฟล์เดิม เมื่ออัปโหลดภาพใหม่ที่เปิดได้ URL รุ่นใหม่ต้องส่ง bytes ของภาพใหม่และ Browser decode ได้

### ตรวจด้วย Playwright บนสำเนาที่ตั้งค่าแล้ว

```bash
node --env-file=.env.local --env-file=.env.e2e.local \
  ./node_modules/@playwright/test/cli.js test tests/e2e/webb-media-upload-validation.spec.ts \
  --workers=1 --retries=0 --reporter=list
```

ใช้ `--grep 'Trial content save'`, `--grep 'Solution PDF upload'` หรือ `--grep 'Home settings'` เพื่อรันทีละเคส ตั้ง `WEBB_E2E_DATABASE_NAME` และ `WEBB_E2E_BASE_URL` ให้ตรงกับสำเนา ดูข้อกำหนด env เพิ่มใน [คู่มือ Local E2E](../03-development/WEBB_E2E_LOCAL_RUN.md)

### UAT-ENV-01 และการปิด regression ที่ค้าง

- ใช้ `prisma migrate status` ยืนยันชื่อฐานและ migration ที่ยังค้างก่อนดำเนินการ เทียบ schema ของ `webb_result_regrades`, `webb_result_score_revisions`, `webb_preview_rounds` และ `webb_trial_attempts` กับ SQL ทั้งสามรายการ รวม constraints และ indexes รอบนี้อ่านพบ schema ของตารางเหล่านี้ตรงกับสำเนา และฐานต้นทางยังบันทึก 33 รายการ การกระทบยอดบนฐานร่วมต้องใช้ Exact SQL/Target ที่ได้รับอนุมัติตาม [แผนหลัก](../../superpowers/plans/แผนหลักปิดงาน.md) หลังจากนั้นให้ทวน `prisma migrate status` และ `prisma migrate deploy` บน target ที่ระบุ และยืนยัน 36 รายการพร้อมอ่านข้อมูลเดิมได้
- สำหรับ Trial ชื่อชุดเฉพาะต้องเปลี่ยนใน Catalog และในส่วนชื่อชุดของกระดาษคำตอบ ชื่อหัวข้อใหญ่ใช้ค่าหัวข้อกลางเมื่อกำหนดไว้ ตรวจ URL เดิมและ Attempt ID หลัง resume ในเคส `trial-save-and-shared-pdf.spec.ts` และ `trial-exams-verification.spec.ts`
- สำหรับเวลาและจำนวนข้อ ให้เปิด UI ทั้งหมวดที่เปิดและปิดขาย แล้วเทียบหน้าซื้อกับ Catalog API และ PostgreSQL หลังรีโหลดด้วย `webb-paid-duration.spec.ts` สำหรับเคสที่ยังขาด fixture ให้เพิ่มข้อมูลบนสำเนาแล้วรันเทสต์เดิม และบันทึกผลล่าสุดแยกจากผลรอบแรก

### ผลยืนยันหลังแก้ 7 ธันวาคม 2026

| รอบตรวจ | ผล |
| --- | --- |
| ถอดปัญหาเดิมก่อนแก้ | เทสต์ใหม่ 3 เคสตกตรงจุดที่ API ตอบ 200 ให้ไฟล์เสีย เก็บใน `media-validation-red.log` |
| `npm run dev` พอร์ต 3032 | Playwright กลุ่ม media, Home Settings, Branding, Paid Duration, Trial rename, Save All, Version rollout และ Preview ผ่าน 12/12 ตรวจจุดอัปโหลด PDF ของ Draft และ Content Save ได้ 422 และยืนยัน PostgreSQL ยังมี Version เดิมโดย Guest เปิดไฟล์เดิมได้ |
| Browser และ Student เพิ่มเติม | 6/6 จากสำเนา ครอบคลุม paid PDF desktop/mobile, Trial และ Preview mobile, อัปโหลดรูป A → B และ PDF/วิดีโอเฉลยที่ Student เจ้าของเปิดได้ ผู้ใช้อื่นถูกปฏิเสธ |
| TypeScript และสัญญาข้อมูล | `tsc --noEmit --incremental false` ผ่าน และ unit/contract tests ของ Home Settings, Exam Save, Snapshot และ Rollover ผ่าน 26/26 |
| Production build บนเครื่อง | `npm run build` ผ่าน สร้าง static pages 123/123 จากนั้น `npm run start` พอร์ต 3034 ต่อสำเนา UAT และทดสอบ media 3/3 ผ่าน |

ตัวตรวจ PDF ใช้ PDF.js อ่านโครงสร้างเอกสารและคำสั่งแสดงผลหน้าแรกตอนอัปโหลดและก่อนนำไฟล์เดิมไปเผยแพร่ ตรวจการเปิด PDF และข้ามพาร์ทเพิ่มเติมผ่าน Browser ตัวตรวจรูปถอดรหัส WebP ที่ส่งเป็นข้อมูลอัปโหลดก่อนเขียนฐาน การซ่อมหรือแทนไฟล์เสียที่เคยเผยแพร่ไปก่อนแก้ให้ทำผ่าน workflow ปกติของ Admin หลังตรวจรายการและเจ้าของข้อมูล

ผล JSON อยู่ที่ `media-fresh-dev.json`, `media-fixed-student.json` และ `media-fixed-production.json` ในโฟลเดอร์หลักฐานเดิม ฐานร่วมตรวจแบบอ่านและยังมี migration history 33 รายการ งาน UAT-ENV-01 และเคสที่ยังขาด fixture/ปลายทางในตารางด้านบนคงสถานะเปิด รอบแก้นี้ไม่มีการทดสอบการชำระเงิน

### ตรวจซ้ำชุดทดลอง TGAT2 บนพอร์ต 3032

หลังบ้านบันทึก `TGAT2 การคิดอย่างมีเหตุผล` เลขข้อ 6–10 พร้อม PDF ของ Version `b70157b3-e8d3-475d-bed4-31a991c02dad` เรียบร้อย แต่สำเนา UAT มี fixture ที่สร้างในรอบก่อนเปิดด้วย `product=tgat1` และ `set=ชุดทดลอง 2` ซ้ำกัน การเริ่มสอบเดิมเลือก Version `ffede781-6a6c-455b-85d1-c0e85205cd86` ซึ่งมีข้อ 1

ปิดเฉพาะ fixture ที่ซ้ำผ่าน Admin API แล้วเริ่มจากหน้ากติกาใน Guest context ใหม่ ยืนยันว่าห้องสอบอ่าน Version `b70157b3-e8d3-475d-bed4-31a991c02dad` แสดงชื่อพาร์ท `TGAT2 การคิดอย่างมีเหตุผล` และข้อ 6–10 พร้อม PDF ตอบ 200, SHA-256 ตรงกับไฟล์ในลิงก์และแสดง canvas ได้ ตัวนับ `0/12` รวมข้อของชุดทดลองทุกชุดที่แสดงต่อเนื่องในห้อง ส่วนหัวห้องยังใช้ชื่อทดลองสอบกลางที่ตั้งไว้

สำหรับเคสทดสอบครั้งต่อไป ให้ใช้ชื่อชุด fixture ที่ระบุรอบได้ ตรวจว่าคู่ product/set ชี้ถึง Offer ที่ต้องการเพียงรายการเดียวก่อนเปิด Guest และปิด fixture หลังจบรอบ ตรวจ Version ID, เลขข้อ และ SHA-256 จาก request ของห้องสอบเพื่อยืนยันผลการเปลี่ยนแปลงจาก Admin

ตรวจ `npm run start` ซ้ำที่พอร์ต 3034 โดยใช้ build `W0KPPTsph2Wgds8vruTCh` ซึ่งชี้ PostgreSQL และพื้นที่ PDF ชุดเดียวกับ Dev UAT พอร์ต 3032 Guest เริ่ม TGAT2 ได้ข้อ 6–10 และ PDF ของ Version ข้างต้นตอบ 200 มี SHA-256 ตรงและ render ได้ ส่วนโปรเจกต์หลักพอร์ต 3000 (`start`) และ 3001 (`dev`) ใช้ `studyunith_webb_closeout_20261104` ร่วมกัน จากการตรวจแบบอ่าน ฐานหลักไม่มี Version และไฟล์ TGAT2 ที่บันทึกในสำเนา UAT ตรวจ hash ของ PDF ที่ Offer เปิดใช้งานในฐานหลักได้ครบ 12 รายการ
