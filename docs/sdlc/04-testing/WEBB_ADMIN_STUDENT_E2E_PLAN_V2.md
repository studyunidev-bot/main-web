# แผน E2E WebB หลังบ้าน ↔ หน้าบ้าน · v2.0

**อัปเดต 30 พ.ย. 2026** · สำหรับ Tester ที่ได้รับงานตรวจความเข้ากันของ WebB หรือรับการเปลี่ยนแปลงจาก Admin ที่ส่งผลต่อ Public, Student หรือ Guest

ตรวจจาก working tree ณ วันที่จัดทำ โดยอ้างอิง commit `8afedd4` และการเปลี่ยนแปลงในเครื่องเรื่องจัดการวิชา เวลาสอบจริง และผลสอบ แผนนี้เป็นเกณฑ์และขั้นตอนการรัน ผลการรันจริงต้องบันทึกพร้อม revision และ environment ของแต่ละรอบ

[แผนหลักปิดงาน WebB](../../superpowers/plans/แผนหลักปิดงาน.md) · [Acceptance matrix WebB](../03-development/WEBB_SCREEN_API_CLOSURE.md) · [ผล UAT รอบ 20 พ.ย.](WEBB_PRODUCTION_UAT_2026-11-20.md) · [วิธีรัน Playwright](../03-development/WEBB_E2E_LOCAL_RUN.md)

> **ข้อความสั่งงาน Tester** ตรวจ WebB หลังบ้าน ↔ หน้าบ้านตาม E2E v2 ไล่ทุก action และฟิลด์ที่เปลี่ยนในงานนี้ รวมไฟล์ที่เพิ่มหรือแทนที่ ใช้บัญชีแยกตามบทบาทและเก็บหลักฐาน Admin → API → DB/ไฟล์ → Public/Student หลัง reload ส่งผลรายเคสพร้อมสิ่งที่ยังตรวจไม่ได้

## ขั้นตอนที่ Tester ใช้ทุกครั้ง

1. ใช้ `git diff` และรายการเปลี่ยนแปลงของงานไล่จาก Admin screen → action → ฟิลด์หรือไฟล์ → API → Prisma model/storage → ทุกหน้าที่อ่านข้อมูลนั้น แยกรายการ **เพิ่ม / แก้ไข / อัปโหลดหรือแทนไฟล์ / เผยแพร่ / ซ่อน / ลบ** ตามที่รองรับ หนึ่งแถวในแผนอาจแตกเป็นหลายเคส หากมีฟิลด์ ผู้รับข้อมูล หรือกติกาต่างกัน การกด Save สำเร็จครั้งเดียวจึงครอบคลุมได้เฉพาะรายการที่มี assertion ครบ
2. ระบุค่าก่อน/หลังและผลที่ควรเห็นสำหรับแต่ละฟิลด์ ใช้ข้อมูลเฉพาะรอบ เช่น `[E2E:<runId>:<caseId>]` พร้อม ID จาก API จริง เก็บข้อมูลเปรียบเทียบอย่างน้อยหนึ่งชุดที่ไม่ได้แก้ และตรวจจากคนละ browser context สำหรับ Admin, Student เจ้าของ, Student อีกคน และ Guest ตามขอบเขตเคส
3. เริ่มจากหน้า Admin จริงเมื่อมี UI รอ response ของ method/path และ ID เป้าหมาย ตรวจ status และค่าที่เซิร์ฟเวอร์รับ จากนั้นอ่าน PostgreSQL แบบ read-only ผ่าน ID เดียวกัน เปิด Admin ใหม่ และตรวจจาก Public/Student ผ่านหน้าจอกับ API จริง เทียบทั้งหน้าเดิมหลัง reload และ session ใหม่เพื่อจับค่า stale หลังบันทึกหรือเปลี่ยนสถานะ ถ้า action มีเฉพาะ API ให้ระบุจุดเริ่มที่ API แล้วตรวจ downstream ผ่าน Browser เมื่อมี UI
4. ทดสอบเงื่อนไขที่เกี่ยวข้องต่อ action ได้แก่ ฟิลด์ผิด/ว่าง/ชนกัน อ้าง family/set/part ผิด สิทธิ์ไม่พอ บันทึกล้มเหลว กดซ้ำ และแก้พร้อมกัน ตรวจทั้งข้อความที่ผู้ใช้เห็น สถานะเดิมที่ควรอยู่ครบ และการไม่มีข้อมูลซ้ำ การบันทึกบางส่วน หรือการเผยแพร่โดยไม่ตั้งใจ เลือกผลคาดหมายของ retry ตามสัญญาของ action เช่น คืนรายการเดิม ปฏิเสธ conflict หรือสร้างประวัติใหม่ตามที่ระบบรองรับ
5. ทำตารางผลตามแบบท้ายเอกสารครบทุก action และทุกฟิลด์ที่เปลี่ยน ใช้แถวที่เกี่ยวข้องเป็น regression ของแต่ละงาน และรันสายงานที่เสี่ยงต่อกันตั้งแต่ต้นจนจบก่อนรับงาน Auth/RBAC, payment, persistence หรือข้าม Admin/Student สำหรับรอบ full regression ให้ไล่ทุกแถวและทุก API write ในบัญชีท้ายแผน

## สภาพแวดล้อมและข้อมูลก่อนรัน

- บันทึก revision, working-tree changes, app URL/port, app mode/build ID, ชื่อ PostgreSQL DB/schema และ storage root/ชนิดที่อนุมัติ ตรวจแบบ read-only ว่า app และตัวอ่าน PostgreSQL ใช้ฐานเดียวกัน รวมถึง migration status และค่าที่มีผลต่อ sales, session, sweep และ simulator ปฏิบัติตามขอบเขต write และการอนุมัติฐาน/SQL ในแผนหลักสำหรับ fixture, migration และ cleanup
- ใช้ฐาน Development/UAT แยกที่ได้รับอนุมัติสำหรับการเขียน ใช้บัญชีทดสอบใหม่หรือที่จัดไว้เฉพาะรอบและเริ่ม session ใหม่ แยก Super Admin, Admin สิทธิ์จำกัด, Author/Reviewer/Publisher เมื่อทดสอบ separation of duties, Student A/B และ Guest A/B สอง context อิสระ
- เตรียม fixture ที่กำหนด expected ได้เอง ได้แก่ ชุดขายหลายพาร์ท PDF + Structured, ชุดทดลองอย่างน้อยสองชุด, พาร์ทที่ปิดและเปิด, Draft และ Published V1/V2, ผลสอบเก่าและสิทธิ์ใหม่, PDF A/B ที่มีข้อความต่างกันบนหน้าแรกและหน้าท้าย, รูป A/B, วิดีโอ MP4/WebM และชุดคำตอบที่คำนวณคะแนนคาดหมายได้ ใช้ TGAT, TPAT, A-Level, NETSAT ในเคสที่กติกาต่างกัน ใช้ไฟล์ทดสอบที่เปิดและเล่นได้จริง
- รันบน Dev สำหรับรอบเปลี่ยนงาน และทวนเส้นทางวิกฤตบน Production build ที่ต่อฐาน UAT สำหรับ release โดยเฉพาะการอ่านไฟล์จริง ขนาด request/range, cache, session, ตัวตั้งเวลาสอบ และ checkout ทวน storage ของสภาพแวดล้อมที่จะ deploy ตามขอบเขตที่อนุมัติ ใช้ Simulator เฉพาะ Development/Test รวม UAT ที่แยกและกำหนดเป็น test ตาม policy และตรวจ release config ว่าปิด Simulator
- จด ID ที่สร้างและค่าเดิมของ settings ที่อนุมัติให้แก้ เมื่อจบรอบคืนค่าและจัดการเฉพาะ fixture/ไฟล์ที่อยู่ในขอบเขต cleanup ตรวจ readback หลัง cleanup และเก็บ audit ตามขอบเขตที่อนุมัติ เคสที่ใช้ transaction rollback ตรวจตรรกะ DB ได้ ให้ปิดเคส Save/Reload ด้วยข้อมูลที่ commit แล้วและอ่านจากอีก session ด้วย

## เส้นทางที่ต้องรันต่อเนื่องเมื่อกระทบหลายระบบ

1. **ชุดขาย** Admin สร้างชุด คนละพาร์ทใช้ PDF และ Structured → ตั้งราคาและเวลา → Preview → Publish/เปิดขายตาม flow → Student A ซื้อด้วย Simulator → สอบและส่ง → Admin ตรวจ/เผยแพร่ผล → Student เห็นผลและเปิดเฉลยที่เผยแพร่ ระหว่างทาง Student B ที่ไม่มีสิทธิ์เปิดข้อสอบหรือไฟล์เฉลยชุดเดียวกันไม่ได้
2. **แก้หลังมีผู้ซื้อ** ทำ V2 ด้วย PDF และค่าใหม่จาก Admin ระหว่างที่มี V1 และผู้ซื้อเดิม → เช็ก Public/ผู้ซื้อใหม่และผู้ซื้อเดิมเทียบกัน → Admin ให้สอบใหม่กับ fixture ที่ส่งแล้ว → ตรวจว่าเฉลยล็อกและกลับมาเมื่อรอบใหม่ปิด มีประวัติทั้งสองรอบตาม binding
3. **ชุดทดลอง** Admin สร้างและเปิด Trial → Guest A เริ่มและตอบหนึ่งพาร์ท → Admin แทนไฟล์/แก้เวลา → Guest A reload และจบรอบเดิม → Guest B เริ่มใหม่และได้ค่าปัจจุบัน ตรวจ ownership และไฟล์ของแต่ละรอบ

## เคส Catalog, การขาย และรูปภาพ

| ID | สิ่งที่ Tester ทำ | ผลที่ต้องตรวจหลัง Save และเปิดใหม่ |
| --- | --- | --- |
| CAT-01 | เพิ่ม/แก้ family, กลุ่มวิชา, วิชา และเพิ่มโครงสร้างทางการซ้ำจาก Admin ตรวจชื่อไทย, code, คำอธิบาย, ลำดับ, visibility และความสัมพันธ์ TPAT กลุ่ม/วิชาหลัก | Taxonomy และ `WebbExamFamily/SubjectGroup/Subject` ตรงกัน หน้าแรกและตัวเลือกซื้อแสดงเฉพาะรายการที่ policy อนุญาต ชื่อ/ลำดับตรง ฟิกซ์เจอร์อื่นอยู่ครบ การเพิ่มโครงสร้างซ้ำไม่สร้างรายการซ้ำ |
| CAT-02 | เพิ่ม/เปลี่ยนชื่อและ code วิชาย่อย TPAT, A-Level, NETSAT ทดสอบ code ซ้ำต่างตัวพิมพ์ ซ่อน/คืนสถานะ และลบวิชาที่ว่างเทียบกับวิชาที่มีชุดผูก | `subjectId` เดิมอยู่เมื่อ rename, ตัวเลือกและลิงก์ตรงกลุ่มจริง, วิชาที่ซ่อนหายจากช่องทางตาม policy, ลบเฉพาะวิชาที่ไม่มีชุดผูก, วิชาที่มีชุดได้ 409 และประวัติยังเปิดได้ ทวน public catalog, checkout และรายการ Trial ที่ใช้วิชานั้นเมื่อเกี่ยวข้อง |
| CAT-03 | เพิ่ม/แก้/ลบชุดและพาร์ท เปลี่ยนชื่อ ลำดับ ชนิด จำนวนข้อและสถานะพาร์ท เปิด UI จัดการจากทั้งลิงก์รายการและลิงก์ตรง | `WebbExamSet/Part/VersionPart` และ Catalog ตรง ID/ลำดับ ซ่อนหรือปิดพาร์ทจากการซื้อใหม่ตาม policy ลบเฉพาะรายการที่ลบได้ วันที่/ชื่อพาร์ท/ขอบเขตที่ Order, Purchase, Attempt และ Result อ้างไว้ยังตรง snapshot |
| CAT-04 | เพิ่ม/แก้ข้อมูลแสดงผล family รูปปกและโปรไฟล์ติวเตอร์รายพาร์ท อัป A → B ล้างรูปเมื่อหน้ารองรับ ทวน title, subtitle, เงื่อนไข, ประวัติและลิงก์ที่แก้จริง | Home, หน้าประเภทสอบ, modal รายละเอียดและ Checkout ใช้ข้อมูลจาก family/part เดียวกัน รูปใหม่โหลดได้จริง หน้าเดิมและ session ใหม่เห็นข้อมูลตาม policy cache รูป/ติวเตอร์ของพาร์ทอื่นไม่เปลี่ยน Admin และ Public API ตรงกับ settings/part ที่บันทึก |
| CAT-05 | สร้างหรือบันทึกการตั้งค่าชุดให้จัด Product/Offer กลาง แก้ราคา/รายละเอียด/สถานะ ชนิดและขอบเขตพาร์ท เปิด/ปิดขายและเปลี่ยนสมาชิก Bundle ตามช่องทางที่รองรับ | `WebbProduct/Offer/OfferSet` มี binding ตรง Version และพาร์ท การ Save/ซ้ำไม่เพิ่มแพ็กเกตหรือเปิดขายเอง Public, Checkout, My Purchases และ Student แสดงยอด/ชื่อและพาร์ทตรงกับ Order/Purchase ที่ถูกสร้าง Bundle ที่ policy ปิดยังซื้อจาก Public ไม่ได้ ประวัติขายและสิทธิ์เดิมยังอยู่เมื่อปิดหรือพยายามลบรายการที่มีประวัติ |
| CAT-06 | เปลี่ยนเวลาสอบและเวลาเตือนตามจุดที่รองรับ ตรวจ TGAT, A-Level ระดับ family และ TPAT/NETSAT ระดับวิชา โดยมี fixture เวลา TPAT ระดับกลุ่มเดิมและค่ารายวิชาที่ตั้งใหม่ ทดสอบเวลา paid `0`, `1`, `1440`, `1441` และสิทธิ์แก้เวลา | เวลาตรงกันใน Admin, Public, หน้ากฎ/แผนสอบ, Preview ของชุดที่ใช้ค่าเดียวกัน และ paid Attempt ใหม่ ตรวจ `durationSeconds` และ `deadlineAt` กับเวลาฝั่ง server ค่าเฉพาะวิชามีผลกับวิชานั้น ค่าเดิมระดับกลุ่มยังอ่านได้ตาม fallback รอบที่เริ่มแล้วรักษาค่าใน Attempt ค่าไม่ถูกต้องหรือสิทธิ์ขาดถูกปฏิเสธโดยไม่เปลี่ยนค่าเดิม |
| CAT-07 | แก้ Home/social/branding และสวิตช์ขาย ทวนภาพปกทั้งสี่ช่อง เพิ่ม/แก้/จัดลำดับ/ลบการ์ดตามที่ UI รองรับ เปลี่ยนโลโก้ ชื่อบริษัท ลิงก์และข้อมูลติดต่อ | `WebbSystemSetting` และ `/api/webb/home-settings`, `/api/webb/social-settings` หรือ public image response ตรงกับข้อมูลที่ตั้ง Home, Header/Footer, หน้านโยบายหรือช่องทางช่วยเหลือที่ใช้ค่านั้นแสดงถูกบน desktop/mobile ลิงก์ HTTPS/โดเมนตามกติกา กดไปปลายทางที่กำหนดและเปิด/ปิดซื้อได้ตามสวิตช์ |

## เคสเนื้อหา Version, อัปโหลด และห้องสอบ

| ID | สิ่งที่ Tester ทำ | ผลที่ต้องตรวจหลัง Save และเปิดใหม่ |
| --- | --- | --- |
| EX-01 | เพิ่ม/แก้/ลบข้อ Structured, ตัวเลือก, เฉลยและ answer slot เปลี่ยนลำดับ แยกชนิดคำตอบ หมวด น้ำหนักและคะแนน ตรวจ Preview และการบันทึกร่างเทียบกับบันทึกพร้อมเปิดใช้งาน | question/slot/scoring revision และ manifest อยู่กับ Version/Part ตรง หน้าสอบแสดงโจทย์และกระดาษคำตอบตามจริง ใช้คำตอบที่คำนวณไว้ยืนยันคะแนนรวมและรายหมวดใน EX-08 สิ่งที่ยังเป็น Draft เปิดได้เฉพาะช่องทาง Admin ที่รองรับ |
| EX-02 | Import Structured ผ่าน preview และ commit ทดลอง schema ผิด, ข้อซ้ำ, พาร์ทผิด, hash เก่า และ commit ซ้ำ | Preview ไม่เปลี่ยนแถวข้อสอบ Commit hash ไม่ตรงได้ 409 ไฟล์ไม่ valid ถูกปฏิเสธ Commit สำเร็จได้จำนวน/ลำดับ/Part ตรงข้อมูลและไม่เพิ่มข้อซ้ำ ทวน Preview และหลัง Publish ด้วยข้อมูลชุดเดียวกัน |
| EX-03 | อัป PDF พาร์ท A → B ผ่าน editor ที่ใช้งานจริง ทวนทั้ง `content-save` และ Draft artifact endpoint ตาม action ที่เกี่ยวข้อง เปลี่ยนชนิดพาร์ทตามที่ระบบอนุญาต ลองอัปซ้ำและ retire artifact ตามขอบเขตที่รองรับ | DB/manifest จับคู่ `examVersionId`, `partId`, artifact ID, SHA-256, ขนาดและ object version ตรงไฟล์ที่เปิด Draft ที่ยังไม่ได้ผูกกับ flow ผู้สอบเปิดได้ตามสิทธิ์ Admin หลังเปิดใช้งาน Version ใหม่ รอบที่ผูก V2 เห็น B รอบที่ผูก V1 ยังอ่าน A เมื่อได้รับอนุญาต ประวัติและข้อจำกัด retirement ยังครบ ใช้เกณฑ์ไฟล์ด้านล่างด้วย |
| EX-04 | สร้าง Draft → Review → Publish โดยแยก Author/Reviewer/Publisher ตรวจ self-review, ตรวจข้อไม่ครบ, publish ไม่พร้อม, Version/conflict เก่า และ Save เนื้อหาซ้ำ ทวนทั้ง Publish กับ Save & Activate | Draft ที่ยังไม่พร้อมไม่เปลี่ยน binding ที่ใช้จริง Publish สำเร็จผูก Offer/Version ที่ถูกต้องและมี audit เปิดใช้งานตามกติกาโดยไม่เปลี่ยนสถานะขายเอง ทวนการซื้อใหม่ใช้ V2, paid purchase เดิมก่อนเริ่มหรือกำลังสอบอ้าง binding เดิม และผลที่ส่งแล้วคง V1 ตรวจ Retry ที่ระบบเลือก Version ใหม่แยกจากการเผยแพร่ |
| EX-05 | สร้าง/แก้ Trial ตั้งชื่อแสดง เวลาและเวลาเตือน เพิ่ม/สลับชุด พาร์ทและไฟล์ แล้วซ่อนหรือเปิดกลับ ทดสอบ Save All สำเร็จและกรณีบันทึกเนื้อหาได้แต่เปลี่ยนชื่อไม่สำเร็จ | Admin และ Trial catalog ใช้ Offer/Version ตรงกัน รวม Trial ที่ offer ผูก Version สถานะ `DRAFT` ตาม flow นี้ Trial ที่ active อยู่คง V1 รอบใหม่ใช้ V2 เช็ก default 15 นาทีเมื่อเข้าเงื่อนไข การ retry ชื่อไม่เขียนเนื้อหาซ้ำ Trial ที่ปิดเริ่มใหม่ไม่ได้ตาม policy Guest เริ่ม/ตอบ/โหลดกลับ/ส่งได้ตามกติกา และ Guest อีก session เข้าถึง Attempt หรือไฟล์ของคนแรกไม่ได้ |
| EX-06 | เปิด Preview ทั้งชุดใน Admin ทั้ง paid/trial ที่รองรับ ทวน Version, เวลา, save/submit/expiry/restart และ conflict จากอีกแท็บตาม flow | ลำดับ/ชื่อ/ข้อ/ไฟล์มาจาก Version จริง ตรวจ `WebbPreviewRound` และ revision/owner ที่ถูกต้อง จำนวน `WebbAttempt`, `WebbTrialAttempt`, `WebbPurchase` และผล Student ที่เกี่ยวข้องไม่เพิ่ม บัญชีขาดสิทธิ์เปิดไม่ได้ วิ่งเกณฑ์การอ่าน PDF ด้านล่างซ้ำใน Preview |
| EX-07 | ใช้สิทธิ์ซื้อทดสอบเริ่ม paid, ตอบ, ส่ง, ออกจากห้อง, refresh/เปิดจากแท็บที่สอง และหมดเวลาฝั่ง server ใช้ Guest Trial ตรวจ save/reopen ข้ามพาร์ทและส่งซ้ำ | Paid ใช้สิทธิ์ครั้งเดียวและกลับเข้า active Attempt เดิมไม่ได้ตามกติกา ส่ง/หมดเวลาบันทึกเหตุผลและใช้คำตอบที่ server รับทัน ตรวจ replay ไม่เพิ่ม Result, Trial คืนสถานะคำตอบของเจ้าของ, Version/Part/เวลาใน DB ตรงจอ และวิ่งเกณฑ์ PDF ใน paid กับ Trial |
| EX-08 | ส่งคำตอบที่ทราบคะแนนจาก EX-01/03 ตรวจผลรวม รายพาร์ท รายหมวด และคะแนนถ่วงน้ำหนัก ทวนพาร์ทที่ไม่ซื้อและ revision การให้คะแนน | เทียบค่าคาดจาก fixture กับ `WebbExamResult`, revision ที่ใช้, Admin Results, `/webb/results` และ report PDF ที่ UI มีให้เปิด ผลกับ Attempt/Version/Part ถูกชุด ไม่มีคะแนนของพาร์ทที่ไม่ได้ซื้อ |

### เกณฑ์ไฟล์ที่ใช้กับทุกเคสอัปโหลด

- จดชนิดไฟล์, ขนาด, SHA-256 ของ fixture และไฟล์ปลายทางที่เปิดจริง สำหรับรูปที่แปลงเป็น WebP ให้เทียบ hash ของ WebP ที่ระบบบันทึกหรือส่งออกและตรวจเนื้อภาพ A/B ด้วย จด ID/path ที่เปิดจริงโดยตัดข้อมูล session ออกจากหลักฐาน จาก Admin ให้กด Save/Publish ตาม flow แล้วเปิดจากจอผู้ใช้จริงหลัง reload และจากอีก session ตรวจ HTTP status, MIME, ขนาดหรือ hash ที่ตรวจได้ และเนื้อหาที่เปิดได้ว่าเป็น A/B ตรง Version/Part หรือคีย์ภาพ
- ใช้ไฟล์ผิดประเภท ไฟล์ว่าง/เสีย ขนาดเกิน limit ของเส้นทาง และ retry หลังการส่งขาดช่วง ตรวจค่าขอบเขตจาก source/deploy config ล่าสุด PDF โจทย์และเฉลยจำกัด 50 MiB วิดีโอแบบแบ่งชิ้นจำกัด 2 GB และ legacy multipart จำกัด 100 MiB ตรวจว่าความล้มเหลวไม่เปลี่ยนไฟล์ที่เผยแพร่ไว้และไม่เหลือ reference ที่เปิดไม่ได้ ถ้าจำลองให้ระบบไฟล์ล้ม ให้ทำกับ storage ของ fixture ที่แยกและระบุวิธีในหลักฐาน
- สำหรับ PDF ข้อสอบ ให้เริ่มโดยเปิดหน้าแรกของพาร์ทแรก ระบุหน้าที่อ่านได้ขณะที่ไฟล์/พาร์ทถัดไปยังโหลด เลื่อนลงข้ามพาร์ททีละพาร์ทและตรวจว่าพาร์ทใหม่เริ่มตรงขอบบน ทดสอบเลื่อนกลับทีละน้อยที่รอยต่อ โดยกระดาษคำตอบสลับกลับเมื่อหน้าแรกของพาร์ทปัจจุบันพ้นพื้นที่อ่าน ตรวจปุ่มถัดไป/ย้อนกลับเริ่มที่ต้นพาร์ท จำนวนข้อและคำตอบที่เลือกตามพาร์ทจริง และการเลื่อนยังทำงานหลังโหลดช้า
- ทดสอบ desktop และ mobile ของ paid, Trial และ Admin Preview ตามที่ได้รับผลกระทบ ใช้ Network/trace เทียบจำนวน request ต่อ file ID ระหว่างเปิดครั้งแรก ข้ามพาร์ท และย้อนกลับ แยก range request ที่จำเป็นจากการดาวน์โหลดไฟล์เต็มซ้ำ ตรวจจำนวน canvas/render ของหน้าที่อยู่นอกจอและบันทึกตัวเลขที่วัดได้ ให้แสดง loading/error ที่จอเมื่อหน่วงไฟล์หรือใช้ fixture ที่อ่านไม่ได้
- PDF โจทย์และไฟล์เฉลยต้องตรวจ URL ตรงจาก context ของเจ้าของและ context ที่ไม่มีสิทธิ์ตาม Stage/Version ตรวจการเปิดลิงก์เดิมซ้ำหลังถอนสิทธิ์หรือเปลี่ยนสถานะ รูปสาธารณะให้ตรวจ cache/version URL ตาม endpoint และการเปลี่ยน A → B โดยไม่ hard clear cache เป็นค่าเริ่มต้น

## เคส Commerce, ผลสอบ, เฉลย และบัญชี

| ID | สิ่งที่ Tester ทำ | ผลที่ต้องตรวจหลัง Save และเปิดใหม่ |
| --- | --- | --- |
| OPS-01 | Student ซื้อจาก Catalog → Checkout → Simulator ทั้งสี่ผล `success`, `failed`, `cancelled`, `timeout` ทำซ้ำและพร้อมกันด้วยบัญชีทดสอบ | ราคาที่ quote, คำสั่งซื้อ, ฐานสกุลเงิน/ยอด, สิทธิ์และพาร์ทที่ซื้อ ตรง Student และ Admin Orders/Payments/Finance ผล success ให้สิทธิ์ครั้งเดียว อีกสามผลไม่ให้สิทธิ์ การ replay ไม่เพิ่ม Order/Purchase ซ้ำตามสัญญา มี audit และจอระบุการชำระจำลอง |
| OPS-02 | Admin เผยแพร่/ซ่อนผล แก้ผลหรือ regrade ตามช่องทางรองรับ ตรวจ Ranking และรายงานผลกลับจาก Admin หลัง Student ส่งสอบ | Student Results/History/Ranking และ API สะท้อนสถานะกับ revision จริงตาม policy คะแนนเดิมและเหตุการณ์ regrade ตรวจย้อนหลังได้ ตรวจ cohort ต่ำและข้อมูลส่วนตัวใน Ranking พร้อม DB readback |
| OPS-03 | เพิ่ม/แก้ Solution ตรวจชื่อ สรุป เลขข้อ ข้อมูลติวเตอร์/ลิงก์ที่ UI รองรับ อัป PDF และ MP4/WebM สลับโหมดวิดีโอไฟล์/ลิงก์ภายนอก ทดลอง Draft, Release, Retire, ลบร่าง, อัปแทนและเหลือ PDF หรือวิดีโอช่องเดียว | Admin และ Student ตรง Version/Part และ `WebbExamSolution`/content hash แยกสถานะแต่ละสื่อ PDF เปิดได้ วิดีโอเล่น/seek ได้และตอบ Range `206` เมื่อเหมาะสม ทดสอบ retry ชิ้นที่หลุด, finalize ไม่ครบ, finalize ซ้ำและไฟล์หาย ทวนการแสดงและปลายทางของลิงก์ตามสิทธิ์เว็บ การเปิดจากผู้ให้บริการภายนอกให้บันทึกตามสัญญาของบริการนั้น |
| OPS-04 | Student ส่งสอบแล้วเปิดเฉลย → Admin อนุมัติสอบใหม่ → นักเรียนกลับเข้าเดิม → ส่งหรือหมดเวลารอบใหม่ ทวนบิลยกเลิกและการถอน/คืนสิทธิ์ตาม policy | Current Attempt และ purchase state กำหนดการเห็นเฉลย รอบเก่าที่เก็บ `submittedAt` ยังอยู่ในประวัติ เฉลยล็อกช่วงก่อนปิดรอบใหม่ และเปิดตามสิทธิ์เมื่อรอบใหม่ปิด ตรวจ list, batch, PDF/video URL ตรง และอีกสิทธิ์ในบัญชีเดียวกันที่ยังใช้ได้ |
| OPS-05 | Student ส่งคำขอสอบใหม่หรือคืนเงิน → Admin review/approve/reject ตาม flow ตรวจ Admin Orders/Entitlements/Attempts เมื่อให้เพิ่ม ถอนหรือปรับสิทธิ์ตามช่องทางที่รองรับ | คำขอและประวัติแสดงทั้งสองฝั่ง ผูก Student/Order/Purchase เดียวกัน อนุมัติซ้ำไม่ให้สิทธิ์หรือสร้าง decision ซ้ำ หลังอนุมัติคืนเงินตามกติกาให้ตรวจยอดเต็มและสกุลเงิน รวม `AUTHORIZED_PENDING_SETTLEMENT` และสิทธิ์ตามสถานะจริง ทวนเคสเริ่มสอบแล้วและบิลเดิมไม่มีสกุลเงิน |
| OPS-06 | Admin เพิ่ม/แก้/ปิด/ลบ Student ตาม action ที่มี ทวนสมัคร/แก้โปรไฟล์ฝั่ง Student, login/logout และ reset/feedback เมื่ออยู่ใน scope | บัญชีทดสอบอ่านโปรไฟล์ใหม่ได้หลัง login และแก้จาก Student แล้ว Admin อ่านค่าตรง ตรวจสถานะระงับกับ session เดิม/ใหม่ การมีประวัติและปฏิเสธการอ่านข้ามเจ้าของ ตรวจข้อมูลส่วนบุคคลและรหัสผ่านโดยไม่เก็บค่าลับ สำหรับการส่ง OTP/feedback ให้ตรวจการส่งถึงกล่องทดสอบเมื่อมี provider และปลายทางที่อนุมัติ |
| OPS-07 | Super Admin เพิ่ม/แก้/ลบ Staff ที่สร้างเฉพาะการทดสอบ เปลี่ยน role และ revoke session แล้วให้ Staff เปิดหน้าและเรียก action ที่เกี่ยวข้องอีกครั้ง | Membership/role และ audit ตรงกัน เมนูและ API บังคับสิทธิ์จริง ตรวจ session เดิมและ fresh login, บัญชี protected และสิทธิ์ของ Student ไม่เปลี่ยนจากการแก้ Staff |
| OPS-08 | เทียบ Dashboard, Orders, Finance, Results และ Audit หลังเคสที่มี write เปิด filter/ช่วงวัน/ค้นหา/pagination และดาวน์โหลด CSV ตาม action ที่มี | เทียบยอดและจำนวนกับ PostgreSQL ภายใต้กรองเดียวกัน ใช้ timezone กรุงเทพฯ เมื่อรายงานกำหนด ตรวจ actor/action/target ของ write ที่คาดว่าต้อง audit รวมถึง retry ว่าสอดคล้องกับสัญญา Student/Guest ไม่เห็นรายงาน Admin |

## บัญชี Admin write API ที่ต้องไล่เมื่อรันเต็มรอบ

เส้นทางด้านล่างต่อท้าย `/api/webb/admin/` วิธีใช้งานให้เทียบกับ source ของ revision ที่รัน ระบุ method, action/payload variant และจอปลายทางจริงในผลรายเคส ถ้าเพิ่ม endpoint หรือ action ให้เพิ่ม mapping ในรอบนั้นด้วย

| เคส | เส้นทาง Admin write |
| --- | --- |
| CAT-01, CAT-02, CAT-04, CAT-06 | `taxonomy` |
| CAT-03, CAT-05, CAT-06 | `exam-sets`, `exam-sets/[id]`, `exam-sets/[id]/parts`, `catalog`, `exam-duration`, `bundles/[offerId]/members`, `offers/[id]/status` |
| CAT-04, CAT-07 | `exam-part-tutors`, `settings` |
| EX-01 ถึง EX-04 | `exam-sets/[id]/content-save`, `exam-part-settings`, `exam-answer-slots`, `exam-artifacts`, `exam-artifacts/retire`, `exam-versions`, `exam-versions/[id]`, `exam-versions/[id]/questions`, `exam-versions/[id]/imports`, `exam-versions/[id]/review`, `exam-versions/[id]/publish` |
| EX-05, EX-06 | `trial-exams`, `trial-exams/[offerId]`, `trial-exams/[offerId]/status`, `trial-exams/display-title`, `trial-exams/duration`, `preview-rounds` |
| OPS-02 ถึง OPS-05 | `results`, `results/regrade`, `solutions`, `solutions/[id]`, `solutions/[id]/pdf`, `solutions/[id]/video`, `orders`, `access`, `attempts`, `entitlements/revoke`, `approvals`, `approvals/cases`, `requests`, `refunds` |
| OPS-06, OPS-07 | `students`, `staff`, `session`, `sessions/revoke` |

## เลือกเทสต์เดิมและช่องว่างที่ต้องเติมหลักฐาน

ชื่อ spec ด้านล่างอยู่ใน `tests/e2e` และเป็นจุดเริ่มที่ตรวจพบจาก source อ่านรายเคสก่อนรันเพราะไฟล์เดียวกันอาจมี API จริง, stub สำหรับ error states และ fixture ที่ข้ามตาม environment

| เคส | จุดเริ่มจาก Playwright | สิ่งที่ต้องยืนยันเพิ่มในรอบรับงาน |
| --- | --- | --- |
| CAT-01 ถึง CAT-06 | `webb-subject-management.spec.ts`, `webb-paid-duration.spec.ts`, `webb-central-package.spec.ts`, `webb-catalog-access.spec.ts`, `webb-public-pages.spec.ts`, `webb-purchase-details.spec.ts` | ทวนทุกฟิลด์ที่แก้และทุก consumer ที่ได้รับผล เทียบเวลาไปถึง Preview/Attempt และตาราง snapshot เพราะเคส duration ที่มีตรวจถึง public catalog |
| CAT-07 | `home-settings.spec.ts`, `webb-branding-settings.spec.ts`, `full-interactive-journey.spec.ts` | ทำ A → B สำหรับทุกช่องรูปที่เปลี่ยนและทวน cache กับ Product/Offer ที่ใช้สวิตช์ขาย |
| EX-01 ถึง EX-08 | `webb-part-save-status.spec.ts`, `trial-save-and-shared-pdf.spec.ts`, `trial-pdf-navigation.spec.ts`, `student-trial-runtime.spec.ts`, `student-attempt-completion-reasons.spec.ts`, `webb-weighted-category-scoring.spec.ts` | ทวน upload/import/review/publish จริงจาก revision เดียวกัน ตรวจว่า Preview round ผูกกับ Admin เจ้าของและไม่มี Student record เพิ่ม ตรวจรอบเก่ากับรอบใหม่และเก็บตัวเลข request/render |
| OPS-01 ถึง OPS-05 | `student-payment-simulator-matrix.spec.ts`, `student-results-visibility.spec.ts`, `student-solutions-and-admin-feedback.spec.ts`, `solutions-pipeline.spec.ts`, `student-revoked-entitlement.spec.ts` | ทวนสื่อจริงทั้ง PDF และวิดีโอแบบแบ่งชิ้นบน storage UAT และลำดับเปิด → ล็อก → เปิดเฉลยตามรอบสอบ สิทธิ์ และคำขอ |
| OPS-06 ถึง OPS-08 | `student-auth.spec.ts`, `student-profile-persistence.spec.ts`, `admin-session.spec.ts`, `admin-cross-feature-contract.spec.ts`, `webb-dashboard-reporting.spec.ts`, `webb-finance-reporting.spec.ts`, `security.spec.ts` | ทวน role จริงแต่ละแบบ, changed permission ใน session เดิม/ใหม่, การอ่านข้าม Student และผลรวม/CSV ที่ตรง DB |

ใช้ Browser manual กับ Live API/DB ได้เมื่อ suite ยังขาดเคส เก็บหลักฐานชุดเดียวกับ automation เคสที่ stub/abort response ใช้พิสูจน์ UI error หรือ loading เฉพาะจุดที่จำลอง ส่วน persistence, ownership, Publish และการอ่านไฟล์ให้ใช้ Live API/DB/storage จริง

## เกณฑ์ปิดรอบและส่งผล

### ตรวจรอบก่อนส่งให้ลูกค้า · 30 พ.ย. 2026

- [x] ระบุ revision และ snapshot ของ working tree ตรวจ PostgreSQL และ migrations แบบ read-only แยกฐานและที่เก็บไฟล์สำหรับ Dev กับ Production build บน Local UAT
- [x] รัน unit/contract, TypeScript, lint และ production build เก็บจำนวนผ่าน ตก และข้ามของแต่ละชุด
- [x] รัน Playwright ครบทั้ง suite บนฐานทดสอบ รวม Admin, Public, Student และ Guest ผลรอบเต็ม 114 ผ่าน, 17 ตก และ 2 ข้าม จาก 133 เคส ดูผลรันซ้ำและรายการค้างในแผนหลัก
- [x] ตรวจซ้ำ TPAT กสพท. ชุด A ที่เปิดขายกับชุดปิด B–D และจำนวนข้อทุกวิชา TPAT/NETSAT ไล่จากค่าหลังบ้านไปถึง API และหน้าซื้อหลัง reload ตรวจ mobile และ desktop รวมถึงสถานะชุดที่เปิดขายแต่ยังขาด Version ที่เผยแพร่
- [ ] ทวนเส้นทางที่จำเป็นบน Production build และตรวจความพร้อมของข้อมูลจริงกับ storage, การชำระเงิน และ config ของสภาพแวดล้อมที่ลูกค้าจะได้รับ
- [ ] จับคู่หลักฐานกับ acceptance matrix ทั้ง 107 ข้อ ให้สถานะพร้อมส่งเมื่อเคสที่จำเป็นมีหลักฐานครบและข้อผิดพลาดที่ตรวจพบได้รับการแก้และทดสอบซ้ำแล้ว

การทดสอบที่เขียนข้อมูลรันบนสำเนา PostgreSQL สำหรับรอบนี้ ใช้ไฟล์ทดสอบและบัญชีของระบบทดสอบ การทดสอบฐานข้อมูลเดิมและฐานส่งมอบใช้การอ่านในรอบนี้ ผลการทดสอบแบบ Simulator ใช้ยืนยันเส้นทางธุรกรรมทดสอบ โดยเก็บผลยืนยันการตั้งค่าและการชำระเงินของสภาพแวดล้อมส่งมอบในแถวแยก

- `PASS` เมื่อ assertion ที่เกี่ยวข้องครบจาก Browser, API, PostgreSQL/ไฟล์ และ reload ตามเคส `FAIL` เมื่อผลผิดเกณฑ์ `BLOCKED` เมื่อเงื่อนไขอย่างบัญชี/DB/storage/fixture ทำให้ตรวจไม่ได้ `SKIP` เมื่อ runner ข้าม บันทึกเหตุผลและรายการที่ยังขาดทั้งสามสถานะท้าย
- การเปิดข้อมูลผิดสิทธิ์ ข้อมูลหาย ข้อสอบหรือ Version/คะแนนผิด สิทธิ์/ยอดเงินผิด เปิดไฟล์จริงไม่ได้ หรือการเพิ่ม/แก้ที่ควรมีผลกลับไม่ถึงหน้าบ้าน เป็น P0/P1 ตามผลกระทบ เคสสำคัญที่ยัง FAIL/BLOCKED/SKIP ค้างผลรับรองของขอบเขตนั้น เก็บผลรันเต็มและผล rerun แยกตาม build และ environment
- ปกปิดข้อมูลส่วนตัวและค่าลับใน screenshot/trace, response และ readback ก่อนส่งรายงาน เช่น cookie, JWT, credential, storage state, เลขประจำตัวและ URL ที่มี token

| Case ID / Action / ฟิลด์ | Revision / environment / role | ค่าก่อน → ค่าคาดไว้ → ค่าจริง | Browser / HTTP / DB หรือไฟล์ / Reload | สถานะ / Severity / หลักฐานหรือ blocker |
| --- | --- | --- | --- | --- |
| `EX-03` / แทน PDF / Part ID ของ fixture | build ID, ฐาน UAT, Admin และ Student A/B | V1/A → V2/B สำหรับรอบใหม่ และ V1/A ตาม binding เดิม | Admin save status, Version/part/artifact IDs, SHA-256, Student PDF และหลักฐาน refresh | ระบุหลังรันจริง |

ท้ายรายงานให้สรุป `PASS / FAIL / BLOCKED / SKIP` ตาม environment, ผลของเคสย้อนตรวจ, P0/P1 ที่ยังค้าง และผลตรวจ cleanup เก็บเลขเคสเดียวกันเมื่อส่งบั๊กเพื่อให้ Tester รันซ้ำได้จาก action และ fixture เดิม
