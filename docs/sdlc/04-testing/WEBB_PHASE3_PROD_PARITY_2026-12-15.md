# ผลตรวจ WebB Phase 3 เทียบกับ Production · 15 ธันวาคม 2026

**สถานะตรวจรับ · เปิดอยู่** พบความต่างที่ทำซ้ำได้ในข้อมูล TGAT, Trial และ Catalog ทั้ง desktop และ mobile ตัวอ้างอิงฝั่ง Local คือ production build ที่เก็บอยู่ในเครื่อง ยังยืนยันไม่ได้ว่าเป็นตัวเดียวกับที่ลูกค้าเห็นผ่าน Cloudflare Tunnel

**เกณฑ์การชำระเงินที่ยืนยันล่าสุด** ทุกสภาพแวดล้อมใช้ Demo การเปิด Demo บน Prod จึงเป็นผลที่คาดหวังและปรับรายการที่เคยระบุ P0 เป็น `DEMO-01` รายงานนี้เก็บวิธีและผลการรันเดิม รวมถึง Local UAT ที่ใช้ Simulator เฉพาะฐานทดสอบ รอบถัดไปใช้ [แผนตรวจ Dev → Local Start → Prod](WEBB_DEV_START_PROD_PARITY_PLAN_2026-12-15.md)

## สถานะรุ่นที่เตรียมส่ง

รุ่น `83894ec` ใน Draft PR #5 ปรับข้อความขั้นตอนชำระเงินบน `/webb` ให้ระบุ Demo และให้ workflow หยุดก่อนส่ง artifact ไป Production หากตั้งผู้ตรวจไม่ครบหรือไม่มีผลอนุมัติรายการนั้น ปรับเคสทดสอบเวลาสอบ A-Level ให้ตรวจจากหน้า A-Level ที่ Dev แสดงจริง [Draft PR #5](https://github.com/studyunidev-bot/main-web/pull/5)

- **Dev ผ่าน 3 เคส และ Local Start ผ่าน 28 เคสหลังทวนซ้ำ** ครอบคลุม Demo สี่ผล, Trial ทั้งสามชุด, ข้อสอบจริงและ Preview, ข้ามพาร์ท PDF, การแยกเฉลยสองชุด, Branding และ Finance สูตรนับแยกผลรอบแรกไว้ และนับเคสเวลาสอบจากรอบที่แก้ตัวตรวจแล้ว
- **ซ้อมการเปลี่ยนข้อมูลบน PostgreSQL สำเนาและ Admin API จริงแล้ว** เปลี่ยนจากราคาจำลอง 200 บาท / 60 นาทีเป็น 240 บาท / 180 นาที ตรวจว่าคำสั่งซื้อเก่าคง 200 บาท ผู้สอบเดิมคง deadline เดิม และคำสั่งซื้อใหม่ได้ราคาและเวลาตาม Dev ซ่อนชุดจากหน้าสาธารณะในสำเนาแล้วผู้มีสิทธิ์เดิมยังเข้าทำข้อสอบได้ Guest Trial ที่เริ่มก่อนซ่อนชุดยังทำต่อด้วยเวลาเดิม
- **เตรียมข้อมูลเทียบรายระเบียนไว้แล้ว** TGAT ชุด A บน Prod ใช้ราคาฐาน 100 บาทและราคาชำระ 200 บาท ส่วน Dev ใช้ราคาฐาน 200 บาทและราคาชำระ 240 บาท เก็บรหัส Offer/Set/Version ทั้งสองฝั่ง ข้อมูลก่อน–หลังของวิชา ชุด และ Trial พร้อมรายการที่ต้องยืนยันการจับคู่ก่อนเปลี่ยน ระเบียนที่จับคู่จากชื่อใช้เป็นข้อเสนอในการเทียบกับ Admin readback เก็บ hash และขนาด PDF ฝั่ง Dev ที่ตรวจตรง **6 ไฟล์จาก 4 Version** ใน `test-results/webb-parity-2026-12-15/release/`
- **CI ของ `83894ec` ผ่านทั้ง branch และ Draft PR** ตรวจ TypeScript, WebA/WebB, migration, Linux production build และ smoke test ของ artifact แล้ว [CI ของรุ่น](https://github.com/studyunidev-bot/main-web/actions/runs/49504706388)
- **Staging บน VPS และ Prod ยังรอ** บัญชี GitHub ที่เชื่อมต่อมีสิทธิ์ push branch แต่ไม่มีสิทธิ์ Admin ของ repository และ `vps-production` ยังไม่มี Required reviewers ทั้งสองงาน deploy ถูกข้ามใน CI ของ Draft PR การซ้อมข้างต้นใช้ Local Start บนฐานแยก ส่วนการกระทบยอดระเบียนจริงและการตรวจ Browser/API หลัง deploy ยังเปิดอยู่ [ตั้งค่า GitHub Environments](https://github.com/studyunidev-bot/main-web/settings/environments)

## ผลทวนล่าสุดโดยใช้ Dev เป็นเกณฑ์

เจ้าของระบบยืนยันให้ใช้ `npm run dev` เป็นตัวอ้างอิง ตรวจ `localhost:3001` → `npm run start` พอร์ต 3048 จาก `71d9c00` และ build `MMyxmpXulgRF1J6ECxheu` → `https://www.studyunith.com` ตามลำดับ Local ทั้งสองอ่านฐานและไฟล์ชุดเดียวกันในรอบอ่านอย่างเดียว ยืนยันจาก Chromium ที่ 1440px และ 402px และเทียบข้อมูลจาก Home Catalog, Trial Catalog และ Catalog ขาย

| จุดที่ตรวจ | Dev และ Local Start | Prod |
| --- | --- | --- |
| TGAT ชุด A | รหัสชุด `tgat-browser-set-a`, Offer `paid-closeout-tgat1`, ราคาชำระ **240 บาท**, เวลา **180 นาที**, Published Revision **52** | รหัสชุด `tgat-set-a`, Offer `package-884125ec-1d36-4d45-9f98-d226e3e24254`, **200 บาท**, **60 นาที**, Published Revision **2** |
| TGAT ชุด B ทดสอบ | ไม่มีในหน้าสาธารณะ | ยังแสดงเพราะอยู่ในรายการชุดที่เปิดใช้งาน แพ็กเกจปิดขาย |
| กติกา Trial | **11 ข้อ / 10 นาที** จาก A, ชุดทดลอง 5 และ test-01 ในฐาน Dev ที่ใช้อยู่ | **15 ข้อ / 15 นาที** จากทดสอบ, TGAT2 และ TGAT3 |
| หน้าแรกและ Catalog | ชื่อหมวดพร้อมคำขยาย TPAT **5 วิชา / 10 ชุด**, A-Level **9 วิชา / 17 ชุด** | ชื่อหมวดสั้นกว่า TPAT **8 วิชา / 12 ชุด**, A-Level **16 วิชา / 32 ชุด** |

PostgreSQL ฝั่ง Dev แสดง `payPrice=240` สำหรับ Offer ที่ขาย ค่า `catalog.tgat.display` ระบุ 180 นาที และ Published Version มีเวลา snapshot 180 นาที ส่วน `webb:trial-exam-duration-minutes:v1` มีค่า 10 นาที ผลจาก Dev และ Start ตรงกันในทั้งสาม API ที่เทียบ ความต่างที่รายงานข้างต้นจึงเกิดจากชุดข้อมูลที่ Prod ส่งมายัง Browser รายงานนี้ยังไม่มี readback ของค่าตั้งต้นใน PostgreSQL Prod และเลข Revision ใช้ชี้ระเบียนในแต่ละระบบ การยืนยันเนื้อหาข้อสอบต้องเทียบ Part และ hash ของไฟล์จริง

การตรวจหน้าแรก, TGAT, หน้าซื้อ, Login และกติกา Trial ผ่าน 6/6 ชุดตรวจการเปิดหน้าและการแสดงผล การตรวจความตรงกันของข้อมูล Prod ยังตกตามตาราง Guest อ่าน Orders API ได้ 401 ทั้งสามสภาพแวดล้อม เก็บหลักฐานใน `test-results/webb-parity-2026-12-15/dev-baseline/`

จุดที่จะตรวจทวนก่อนปรับ Prod คือราคาชำระของ Offer ชุด A, การตั้งเวลาและ Version ของชุด A, สถานะเผยแพร่ชุด B ทดสอบ, ชุดและเวลาทดลองสอบ และระเบียนวิชาหรือชุดที่มีเฉพาะ Prod การปรับชุดที่เคยมีคนซื้อหรือเริ่มสอบต้องรักษาราคาในคำสั่งซื้อเดิม, Version ที่ผูกไว้ และประวัติการสอบ ผลรอบนี้มาจากการอ่านและเก็บหลักฐาน

## ผลที่ต้องจัดการก่อน

| ID | หลักฐาน | ผลกระทบและสิ่งที่ยังต้องยืนยัน |
| --- | --- | --- |
| DEMO-01 · Payment Demo บน Prod | Admin `/webb/admin/settings` แสดง **ชำระเงินจำลอง (Demo)** และระบุว่าไม่มีการตัดเงินจริง Admin `/webb/admin/orders` แสดงพร้อมกัน 4 แถวที่มีวิธีชำระ `Payment Simulator (Demo)` และสถานะ **สำเร็จ** ภายใต้ตัวกรองที่เปิดอยู่ TGAT ชุด A บนหน้าบ้านมีราคา 200 บาทและ Catalog API ระบุว่าพร้อมขาย | ตรงตามเกณฑ์ Demo ที่ยืนยันล่าสุด จำนวน 4 แถวครอบคลุมตัวกรองที่เปิดอยู่ การตรวจป้าย Checkout, รายงาน Finance และความถูกต้องของสิทธิ์ต้องใช้หลักฐานเพิ่มเติม รอบนี้อ่านเฉพาะรายการที่มีอยู่ |
| GAP-01 · TGAT ชุด A | Local เห็นหัวข้อ **TGAT ความถนัดทั่วไป**, **240 บาท**, API ระบุ **180 นาที** และ code `tgat-browser-set-a` ส่วน Prod เห็น **TGAT**, **200 บาท**, API ระบุ **60 นาที** และ code `tgat-set-a` Prod ยังแสดง **ข้อสอบชุด B ทดสอบ** ที่กดซื้อไม่ได้ | ผู้ใช้เห็นรายละเอียดและราคาต่างกัน ทำซ้ำได้ทั้ง 1440px และ 402px ตรวจบน Local สองฐานและ production build จาก `71d9c00` แล้ว ราคาและเวลาใน API ยังเป็น 240 บาท / 180 นาที จึงต้องเทียบระเบียน Set, Offer และค่าเวลาก่อนพิจารณาการเปลี่ยน UI |
| GAP-02 · หน้ากติกา Trial | Local build บนฐาน closeout แสดง **9 ข้อ / 10 นาที** ส่วน Prod แสดง **15 ข้อ / 15 นาที** Catalog ฝั่ง Prod มี 3 ชุด ชุดละ 5 ข้อ โดยชุดแรกชื่อ **ทดสอบ** ตามด้วย TGAT2 และ TGAT3 ฐาน Local ที่ `.env.local` ชี้ปัจจุบันมีชุดทดสอบเพิ่มจากฐาน closeout | ความต่างเกิดตั้งแต่ข้อมูลที่ API ส่ง แสดงผลซ้ำได้ทั้งสองขนาดหน้าจอ ยังต้องยืนยันชุดทดลองที่อนุมัติให้ลูกค้าเห็นและแมป Published Version/PDF ของชุดเหล่านั้นบน Prod |
| GAP-03 · หน้าบ้านและ Catalog | หน้าบ้าน Local แสดงชื่อหมวดพร้อมคำขยาย ส่วน Prod แสดงชื่อสั้น เช่น TGAT และ A-Level รูปปก TGAT และภาพ Hero ที่สุ่มตรวจมี SHA-256 ตรงกัน ภาพส่วนทดลองสอบตอบ 200 ทั้งสองฝั่งและเป็นคนละไฟล์ | TPAT ใน API มี Local 5 วิชา/10 ชุด เทียบกับ Prod 8 วิชา/12 ชุด A-Level มี 9 วิชา/17 ชุด เทียบกับ 16 วิชา/32 ชุด NETSAT มี 7 วิชา/14 ชุดทั้งคู่ ต้องทวนรายการและสถานะที่อนุมัติรายชุดก่อนปรับข้อมูล |
| GAP-04 · ชื่อโดเมนและการเสิร์ฟ build | Apex ตอบ 308 ไป `www` สำหรับหน้าแรก, WebB และ Admin ส่วน URL ค้นหาเดิมตอบ 302 ไป `/gatpat/student/search` พร้อม query เดิม หน้าแรก WebB ตอบ 200 จาก `www` | ระบบ routing หลักทำงานในการตรวจรอบนี้ รายการ static assets ของ Local เดิมและ Prod ตรงกัน 10 จาก 16 ไฟล์บน `/webb` และ PDF worker มี hash ตรงกัน ยังต้องยืนยัน runtime revision จาก VPS เพื่อปิดข้อสงสัยเรื่อง build |

## รุ่นที่ใช้เทียบและน้ำหนักของหลักฐาน

- ลูกค้าเปิด Local ที่รัน `npm run start` ผ่าน Cloudflare Tunnel เก็บ production build เดิมก่อนเริ่มตรวจ `BUILD_ID` คือ `SaPZTUP8YdX4tPmBUZpBn` เวลาไฟล์ 11 ธ.ค. 2026 10:26 น. เปิดสำเนาแบบอ่านอย่างเดียวบน loopback พอร์ต 3046 และ 3047 ด้วยฐาน Local สองชุด พอร์ต 3001 เป็น Dev ใช้ตรวจประกอบ ส่วน URL Tunnel เดิมและรายการหน้าที่ลูกค้าร้องเรียนรายหน้ารอยืนยัน
- ฐาน `studyunith_webb_closeout_20261104` มี migration ที่บันทึกว่าสำเร็จ 33 รายการ ฐาน `webb_uat_test_weba_combined_20261210` มี 36 รายการ อ่านได้ 43 ตาราง WebB ทั้งคู่ จำนวน migration ต่างกันเป็นหลักฐานฝั่ง Local และยังไม่มี PostgreSQL readback จาก Prod [ผล Local UAT ก่อนหน้า](WEBB_DEV_UAT_2026-12-07.md)
- GitHub Actions บันทึกว่า deploy environment `vps-production` สำหรับ commit `71d9c00fb6f7` สำเร็จเมื่อ 14 ธ.ค. 2026 เวลา 19:52:53 น. ยังไม่ได้อ่าน `current/REVISION`, `BUILD_ID` หรือ `MIGRATIONS_SHA256` บน VPS จึงใช้ข้อมูลนี้ยืนยันประวัติ deploy ส่วนสิ่งที่ผู้ใช้เห็นยืนยันจาก Browser/API ที่โดเมนจริง [งาน deploy ใน GitHub Actions](https://github.com/studyunidev-bot/main-web/actions/runs/49289809226/job/151656236850) · [คู่มือ VPS](../05-release/STUDYUNITH_VPS.md)
- เทียบเพิ่มเติมด้วย production build จาก `71d9c00` บนฐานสำเนา Local ที่ปิด Public Demo และเปิด Simulator เฉพาะ UAT การตรวจ Browser ผ่านเพิ่ม 2/2 ชุดที่ 1440px และ 402px ชื่อหมวดและราคา TGAT ยังตรงกับ Local เดิม ส่วนกติกา Trial แสดง 11 ข้อ / 10 นาทีตามจำนวนชุดที่เพิ่มในฐานสำเนา ข้อมูลต้นทางจึงอธิบายความต่างของรายละเอียดเหล่านี้ การรับรองหน้าตาทั้งหมดต้องใช้หลักฐานส่งมอบที่จับคู่กับ Tunnel

## ผลทดสอบตามเส้นทาง

| เส้นทาง | ผลที่ยืนยัน | สิ่งที่ยังเปิด |
| --- | --- | --- |
| Public Guest | Browser Local เดิมและ Prod ผ่าน 4/4 ชุดตรวจที่ 1440px และ 402px ครอบคลุมหน้าแรก, TGAT, เลือกซื้อ, Login และกติกา Trial ไม่มีการล้นความกว้างที่ตรวจ และเปิด/ปิดเมนูมือถือได้ การตรวจ route และ layout ผ่าน ส่วนความตรงกันของข้อมูลตกตาม GAP-01 ถึง GAP-03 | เกณฑ์หน้า Login และหน้าแรกที่ลูกค้าอนุมัติ พร้อมหลักฐานจาก Tunnel เดิม |
| Session และ Admin | Prod Guest เข้า Admin ถูก redirect และ Admin/Student session API ตอบ 401 Admin ที่ลงชื่ออยู่เปิด Members, Catalog, Settings และ Orders ได้ บน Local UAT ผ่าน Admin settings/staff/audit และ Dashboard/Results กับ session สด | ความตรงกันรายหน้าและราย role ของ Prod, query และ readback บน PostgreSQL Prod |
| การสอบและไฟล์ | Local UAT ผ่าน Trial navigate, โหลด PDF ตามพาร์ท, Exam/Preview เลื่อนข้ามพาร์ทและไม่ fetch ซ้ำ, Guest บันทึก/กลับเข้า/ส่ง/แยกเจ้าของ/หมดเวลา, และการปฏิเสธ PDF/ภาพเสีย ตรวจเพิ่มว่า Preview เปิด round ของ Admin โดยจำนวน Student Attempt ไม่เพิ่ม | Prod Trial Catalog และ PDF worker ตอบ 200 การเรียก Trial PDF จาก context ที่ไม่มี Attempt ตอบ 401 ตามสิทธิ์ จึงยังไม่ยืนยันว่า PDF ของแต่ละ Version บน Prod render ได้ |
| การซื้อ ผลสอบ และเฉลย | Local UAT ผ่าน Simulator 4 ผลพร้อมตรวจสถานะ, สิทธิ์, idempotency และ audit ผลสอบที่ Admin เผยแพร่เห็นหลัง Student reload และ Ranking ผ่านเกณฑ์ privacy ตรวจเฉลย PDF ตรง SHA-256, วิดีโอ Range ตอบ 206 และคืน bytes ตรง, Guest ตอบ 401 และ Student คนละเจ้าของตอบ 404 | Prod ยังต้องตรวจป้าย Demo ตลอด flow การแยกยอดใน Finance และสิทธิ์จาก Order Demo ที่มีอยู่ รอบนี้ใช้การตรวจแบบอ่านอย่างเดียว |
| รายงานและสื่อหน้าแรก | Local UAT ผ่าน Branding บันทึกแล้วเห็นผลที่ Public และ Finance pagination/search/CSV หลังเติม Finance fixture บนฐานสำเนา ผล Finance เทียบ Dashboard ผ่าน | ทดสอบ Finance รอบแรกมี 22 แถว ต่ำกว่าเกณฑ์ fixture 50 แถว และ Branding ข้ามเพราะชื่อฐานไม่ตรง gate รอบแก้ใช้ฐานสำเนาชื่อ `webb_e2e_…` และเพิ่ม 38 แถวทดสอบ |
| เฉลยข้ามชุด | เทสต์เฉพาะเผยแพร่ PDF/วิดีโอและแยก owner ผ่าน ทดสอบ Released Solution → Student → Reload จากชุดเดิมผ่าน | เทสต์ที่กำหนดให้ซื้อข้อสอบได้สองชุดหยุดที่ precondition เพราะข้อมูลสำเนามีชุดพร้อมซื้อหนึ่งชุด เกณฑ์แยกเฉลยของสองชุดใน session เดียวยังเปิด |

รอบแรกของ Browser comparison รอหัวข้อ TGAT แบบชื่อสั้นบน Local จึงตก 2 เคส แก้ตัวตรวจให้รอส่วน Catalog เดียวกันโดยไม่บังคับชื่อ แล้วผ่านซ้ำทั้ง 4 เคส ชุด E2E แรกบน production build `71d9c00` ผ่าน 11/11 รอบเพิ่มผ่าน 5 ตก 1 ข้าม 1 ผล Finance และ Branding ผ่านหลังแก้ fixture ตามตาราง ผลข้ามชุดที่ยังเปิดคงแยกจากเคสเฉลยที่ตรวจได้ [แผนทดสอบและเกณฑ์ราย flow](WEBB_ADMIN_STUDENT_E2E_PLAN_V3.md)

## เกณฑ์ตรวจรับและลำดับปิดงาน

1. ทวนการชำระเงิน Demo โดยใช้ Dev เป็นจุดตั้งต้น เทียบ Local Start และ Prod ตรวจป้าย Demo ใน Checkout และ Orders การแยกยอดใน Finance และสิทธิ์ที่ออกตาม Version ตรวจผลสี่แบบบนฐานสำเนาแล้วใช้รายการที่มีอยู่ยืนยัน Prod [แผนตรวจ Dev → Local Start → Prod](WEBB_DEV_START_PROD_PARITY_PLAN_2026-12-15.md)
2. ดึงข้อมูลส่งมอบจาก Tunnel หรือภาพ/วิดีโอเดิมแล้วจับคู่ **Family → Set → Offer → Published Version → Part → PDF** รวมราคา เวลา สถานะขายและเจ้าของข้อมูล ระบุเฉพาะข้อมูลอ้างอิงที่อนุมัติให้ขึ้น Prod เก็บ Orders, Attempts, Results และ Audit เดิมไว้สำหรับกระทบยอด
3. ยืนยัน release และ schema จาก VPS เทียบกับหลักฐาน deploy จากนั้นตรวจซ้ำจุดต่างในรายงานหลังแก้ เปิดรอบตรวจรับเมื่อยืนยัน baseline ได้และ P0/P1 ปิดด้วยหลักฐานจริง ปิดงาน UI/route ตามหน้าที่ลูกค้าระบุและทวน Admin/Student หลัง reload

หลักฐาน Browser คู่แยกตามขนาดจอ, สรุป API และผลทดสอบที่ตัดข้อมูลผู้ใช้อยู่ใน `test-results/webb-parity-2026-12-15/` มีเฉพาะภาพหน้าสาธารณะในชุดไฟล์หลักฐาน งานนี้ใช้สิทธิ์อ่านรายการที่มีอยู่บน Prod และเขียนเฉพาะฐานกับ storage สำเนาของ Local UAT
