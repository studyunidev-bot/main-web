<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Webb Admin UI conventions

- Use React Icons (`react-icons`) in every edit and delete action button across the Webb Admin UI. Keep a readable Thai label, or add an `aria-label` and `title` when the action is icon-only.
- Reuse existing Webb Admin UI primitives for repeated patterns. Use `WebBAdminTable` for table search, pagination, and shared table framing, and `AdminSelect` for searchable select controls; do not create page-local replacements for the same behavior.
- Before adding another reusable Table, Input, Select, or Form Field, check the existing shared components and document the gap. When a shared Input/Form Field primitive is established, prefer it in Webb screens instead of repeating page-specific markup and styles.
- See [Webb Mockup Structure Audit and Refactor Plan](docs/sdlc/03-development/WEBB_MOCKUP_STRUCTURE_AUDIT.md) for current evidence and the staged plan.

## WebB UI change control (STRICT)

- ทุกงาน WebB ต้องรักษา UX/UI และการทำงานเดิมที่ใช้งานได้ รวมถึง routes, เนื้อหา, defaults, labels, validation, permissions และผลลัพธ์ของ action เว้นแต่ผู้ใช้ระบุหรืออนุมัติให้เปลี่ยน; ตรวจ user flows ที่ได้รับผลกระทบ หากจำเป็นต้องเปลี่ยนนอกขอบเขตที่อนุมัติ ให้ขออนุญาตผู้ใช้ก่อน
- หากงาน WebB จะเปลี่ยนหน้าตาหรือการจัดวาง UI ให้แจ้งผู้ใช้ก่อนแก้ พร้อมระบุหน้าที่ได้รับผลกระทบ; การแจ้งไม่ใช่การขออนุญาตซ้ำสำหรับการเปลี่ยนที่ผู้ใช้ออนุมัติแล้ว
- ทุกฟีเจอร์ Admin/Student ใช้ Live Server API + Prisma + PostgreSQL ตามสิทธิ์ของผู้ใช้ ผลการชำระเงิน Demo เปิดให้ลูกค้าทดลองบน Production ได้ โดยระบุชัดว่าไม่มีการตัดเงินจริง รองรับ `success`, `failed`, `cancelled` และ `timeout` บันทึกผล สิทธิ์สอบ และ audit trail ผ่าน API/Prisma/PostgreSQL แยกยอด Demo ออกจากรายได้จริง ฟีเจอร์อื่นยังคงห้ามใช้ข้อมูลธุรกิจจำลองหรือ fallback ใน production
- ฟีเจอร์ที่ต้องใช้ session ต้องตรวจ Authentication ฝั่ง server; ทุก API write ต้องตรวจ Authorization, role และ permission รวมถึง validate ข้อมูลที่ trust boundary
- คง Data Integrity, ownership และความสัมพันธ์ Student/Admin ด้วยการบันทึกที่ปลอดภัยต่อการ retry/ซ้ำ และตรวจว่าข้อมูลยังถูกต้องหลัง Save/Reload
- **ปุ่ม Preview ข้อสอบ**: ต้องเปิดหน้าสอบทั้งชุดด้วยพาร์ทและเนื้อหาจริงจาก Version ที่ระบบใช้ (PDF จริงสำหรับพาร์ท PDF); ไม่เปิดไฟล์แรกหรือพาร์ทเดียวแยกต่างหาก ไม่ใช้ mock alert และไม่สร้างหรือบันทึก Attempt จริง
- **WebBAdminDemo.tsx** ยังเป็น entry component ของหลายหน้า Admin รวม Dashboard, Orders, Finance และ Audit ตรวจ route ที่ import และเส้นทางข้อมูล live ก่อนแก้หรือประเมินการเลิกใช้ แก้บั๊กในไฟล์นี้ได้ตามขอบเขตงานและทวนหน้าที่เรียกใช้ รักษา UI ข้อความ และพฤติกรรมหน้าบ้านที่ตรวจรับแล้วตามกฎ WebB ข้างต้น

## WebB Exam และ PDF

- หน้าสอบจริง หน้าทดลองสอบฟรี และ Preview หลังบ้านต้องใช้พฤติกรรมเอกสารและกระดาษคำตอบร่วมกัน; รายการและลำดับพาร์ทมาจากข้อมูลชุดสอบ/Version ที่บันทึกจริงแบบ Dynamic ห้ามฟิกชื่อชุด พาร์ท จำนวนข้อ หรือไฟล์ และห้ามแสดงเนื้อหาที่หลังบ้านไม่มี
- แสดงเอกสารของพาร์ท PDF ตามลำดับต่อเนื่องภายในพื้นที่เลื่อนเดียวกัน และแสดงโจทย์ Structured จาก Version ตามชนิดพาร์ท; เมื่อเลื่อนลงเข้าพาร์ท PDF ถัดไป หน้าแรกต้องเริ่มที่ขอบต้นพาร์ทโดยไม่ถูกเลื่อนข้ามส่วนบน กระดาษคำตอบและตัวนับต้องตามพาร์ทที่อยู่ในตำแหน่งอ่านจริง ส่วนปุ่มถัดไป/ย้อนกลับต้องพาไปต้นพาร์ทเป้าหมายโดยไม่ค้างที่หน้าท้ายของพาร์ทก่อน
- การเลื่อนย้อนขึ้นจากหน้าแรกของพาร์ทปัจจุบันต้องผ่านหน้าแรกให้พ้นพื้นที่อ่านก่อนจึงเปลี่ยนกระดาษคำตอบกลับพาร์ทก่อนหน้า; ป้องกันการสลับพาร์ทไปมาจากการเลื่อนเพียงเล็กน้อย และไม่ล็อกการเลื่อนหลังโหลดเสร็จ
- โหลดและ render PDF ตามความจำเป็น: แสดงหน้าแรกได้โดยไม่รออ่านทุกหน้าของไฟล์, เตรียมพาร์ทถัดไปเมื่อใกล้ถึง, จำกัดงาน/หน่วยความจำของหน้าที่อยู่นอกจอ และไม่ fetch ไฟล์เดิมซ้ำโดยไม่จำเป็น; ระหว่างรอให้แสดงสถานะกำลังโหลด เมื่อไฟล์ใช้ไม่ได้ให้แสดงข้อผิดพลาดจริง ไม่แทนด้วย PDF หรือข้อมูลจำลอง
- หน้าสอบต้องรักษาพื้นที่เอกสาร/โจทย์และกระดาษคำตอบที่อ่านและกดได้ทั้ง desktop/mobile; ชื่อชุด จำนวนข้อ เวลา สถานะ และคำตอบที่เลือกต้องตรงกับ Version และ Attempt ปัจจุบันเมื่อเปลี่ยนพาร์ทหรือกลับเข้าหน้าเดิม (Preview ใช้ Version โดยไม่สร้าง Attempt)
- ทดลองสอบต้องเข้าได้โดยไม่บังคับ Login แต่ Attempt ของผู้เข้าทดลองต้องแยกเจ้าของด้วย guest session ฝั่ง server; ข้อสอบจริงยังคงตรวจสิทธิ์ตามเดิม และ Preview หลังบ้านต้องตรวจสิทธิ์ Admin
- ใช้เส้นทางข้อมูลและพฤติกรรมเดียวกันใน Dev/Prod; ตรวจ PDF/Version/สิทธิ์ผ่าน API จริง และตรวจการตั้งค่าที่เก็บไฟล์ให้ใช้งานได้ในสภาพแวดล้อมที่ deploy จริง
- เมื่อแก้หน้าสอบหรือ PDF ให้ตรวจอย่างน้อยการเปิดเอกสารจริง เลื่อนไป/กลับข้ามพาร์ท การตามตำแหน่งของกระดาษคำตอบ สถานะโหลด/ไฟล์ผิดพลาด และจำนวน request/การ render ที่ไม่พุ่งเมื่อเลื่อน; ตรวจทั้งโหมดที่ได้รับผลกระทบและระบุข้อที่ยังทดสอบจริงไม่ได้

## เส้นทางสาธารณะ

- เปิดให้เครื่องมือค้นหาค้นพบหน้าสาธารณะตามปกติ โครงการยุติระบบ SEO/AEO/GEO ตามการตัดสินใจของเจ้าของเมื่อ 16 ธันวาคม 2026
- รักษาหน้าแผนผังสำหรับผู้ใช้ `/webb/sitemap` ภาษาที่รองรับมาจาก `LOCALES` และ URL ที่ไม่มีหน้าจริงต้องตอบ HTTP 404 รักษา robots สำหรับเส้นทางภายในและ noindex เฉพาะหน้าทดสอบ

## การตรวจสอบและเอกสาร

- เลือกตรวจตามความเสี่ยง: ใช้ targeted tests กับส่วนที่แก้, type-check เมื่อเปลี่ยน TypeScript/API/schema และ E2E กับ user journey สำคัญ; การเปลี่ยน Auth/RBAC, payment, persistence หรือ flow ข้าม Student/Admin ต้องมี integration/E2E และตรวจข้อมูลตามขอบเขตที่เหมาะสม ห้ามบังคับ full build/E2E กับงานเล็กที่ไม่เกี่ยวข้อง และห้ามลดการตรวจที่จำเป็นกับงานเสี่ยงสูง
- อ่านเฉพาะ source และเอกสารที่เกี่ยวข้องกับ task; ไม่ต้อง scan ทั้ง repository หรืออ่านเอกสารทั้งหมดเป็นค่าเริ่มต้น

## กฎการประหยัด Token
- ไม่ต้องทำรูปตัวอย่าง (Sample/Mockup images) เด็ดขาด เพื่อประหยัด Token

## รูปแบบการทำงานร่วมกับผู้ใช้
- ทำงานตามขอบเขตที่ผู้ใช้ออนุมัติให้ครบในรอบเดียว; ถามเมื่อขาดข้อมูลสำคัญ ต้องเปลี่ยนนอกขอบเขต หรือมีการกระทำย้อนคืนยากที่ยังไม่ได้รับอนุญาต
- เมื่อ task เกี่ยวกับ WebB ให้อ้างอิง [แผนหลักปิดงาน WebB API + Browser Runtime](docs/superpowers/plans/แผนหลักปิดงาน.md) เฉพาะส่วนที่เกี่ยวข้อง; หากสถานะในเอกสารขัดกัน ให้ตรวจ checkpoint ล่าสุดก่อนดำเนินการ
- รวมการตรวจที่เกี่ยวข้องในรอบเดียวและรายงานความคืบหน้าสั้น ๆ; หากระบบบังคับขออนุญาต ให้แจ้งเหตุผลและทำส่วนที่ไม่ติดเงื่อนไขต่อ

## Graphify Rule

- ใช้ Graphify เมื่อผู้ใช้ร้องขอโดยตรง หรืออนุมัติให้ใช้วิเคราะห์ Dependency Graph ที่จำเป็น; ใช้การค้นหาโค้ดตามปกติก่อน
- ห้ามรัน `graphify update .` อัตโนมัติระหว่างทำงานหรือเมื่อ Closeout; สร้างหรืออัปเดต Graph เฉพาะเมื่อจำเป็นและได้รับอนุญาต
