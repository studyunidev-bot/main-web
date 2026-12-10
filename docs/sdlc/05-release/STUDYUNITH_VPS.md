# เตรียมสลับระบบ StudyUnith บน VPS

ใช้กับการย้าย WebA เดิมบน `studyunith.com` ไปยัง Next.js ที่ให้บริการ WebA และ WebB ร่วมกัน โดยใช้ PostgreSQL และเริ่มข้อมูลธุรกิจ WebB จากฐานเปล่า

## ตรวจโค้ดบน GitHub ก่อนเตรียม release

- `StudyUnith CI` รันเมื่อเปิด Pull Request เข้า `main` หรือ push เข้า `main` และ `release/**` ให้กำหนดผล `Verify WebA and WebB` เป็น status check ของ `main` หลัง workflow รันครั้งแรก
- CI ใช้ PostgreSQL 16 ชั่วคราวบน GitHub runner เพื่อติดตั้ง migrations จากฐานว่าง ตรวจ TypeScript และชุดทดสอบที่ใช้ข้อมูลสังเคราะห์ แล้วเปิด production build เพื่อตรวจหน้าสาธารณะและการกันผู้ใช้ที่ยังไม่เข้าสู่ระบบของทั้งสองเว็บ
- ผล CI เป็นเงื่อนไขก่อนปล่อย release ให้ทดสอบข้อมูลเดิม ไฟล์ PDF และเส้นทางที่ต้องใช้บัญชีจริงบนฐานทดสอบแยกตามขั้นตอนด้านล่าง

## เตรียม release และที่เก็บไฟล์

1. ระบุ Git commit ของ release ที่ทดสอบแล้ว และเก็บ commit, โฟลเดอร์แอป, การตั้งค่า reverse proxy และวิธีเริ่มโปรเซสของระบบเดิมไว้สำหรับสลับกลับ
2. ใช้ Node.js 22.13 ขึ้นไปในสาย 22 โดย Local ทดสอบกับ 22.14.0 รัน `npm ci --include=dev` และ `npm run build` ในโฟลเดอร์ release ใหม่ Prisma CLI ที่ใช้สร้าง Client และ deploy migrations อยู่ใน devDependencies
3. ให้ service โหลด environment ของ VPS จากไฟล์ตั้งค่าส่วนตัว ระบุ `DATABASE_URL` ของฐานรวม, `NEXTAUTH_URL` และ `NEXT_PUBLIC_SITE_URL` เป็น HTTPS ของโดเมนจริง กำหนด `GATPATA_LEGACY_HOSTS` ให้ครอบคลุม `studyunith.com` และ `www.studyunith.com` ตาม host ที่ reverse proxy รับ ตั้ง `NEXTAUTH_SECRET`, `PORTAL_SESSION_SECRET` และ `WEBB_STUDENT_SESSION_SECRET` จากแหล่งจัดเก็บ secrets ของ VPS
4. ให้ `GATPATA_UPLOAD_DIR` และ `GATPATA_IMPORT_DIR` ชี้ไปยังที่เก็บถาวรนอกโฟลเดอร์ release คัดลอกแบนเนอร์เดิมด้วย `GATPATA_LEGACY_BANNERS_DIR` และ `npm run migrate:gatpat-banners` ซึ่งตรวจความตรงกันเมื่อไฟล์มีอยู่แล้ว สำรองคลังไฟล์นำเข้าควบคู่กับ dump ของ PostgreSQL
5. ตั้ง `WEBB_GLOBAL_SALES_OPEN=false`, `WEBB_PAYMENT_SIMULATOR_ENABLED=false`, `WEBB_UAT_MODE=false` และ `NEXT_PUBLIC_WEBB_UAT_MODE=false` สำหรับ production ไฟล์ PDF และวิดีโอที่จะเพิ่มใน WebB ใช้ที่เก็บถาวรตาม `WEBB_UAT_ARTIFACTS_DIR`, `WEBB_UAT_SOLUTION_ARTIFACTS_DIR` และ `WEBB_SOLUTION_VIDEO_DIR` ชื่อสองตัวแรกเป็นชื่อที่ runtime ใช้อ่านที่เก็บ PDF แม้ปิด UAT

## ย้ายข้อมูล WebA ครั้งแรก

1. เตรียมหน้าต่างหยุดรับการแก้ข้อมูลจาก WebA เดิมช่วงสลับระบบ เก็บ PostgreSQL dump ล่าสุดและไฟล์แนบ แล้วทดสอบกู้ลงฐานแยกก่อนใช้ snapshot นั้น
2. ตั้ง `GATPATA_LEGACY_DATABASE_URL` ให้ชี้ฐานที่กู้จาก dump และ `GATPATA_TARGET_DATABASE_URL` ให้ชี้ชื่อฐานรวมใหม่ที่ยังไม่มีบน PostgreSQL โดยบัญชีสำหรับขั้นเตรียมต้องสร้างฐานได้
3. รัน `npm run migrate:gatpat-snapshot` ใน release ใหม่ สคริปต์อ่านจาก transaction แบบ read-only สร้างฐานใหม่ ย้ายข้อมูล WebA และรัน Prisma migrations ที่เหลือ โหมดกำหนด target ชัดเจนจะใช้ environment ของผู้ปฏิบัติงานสำหรับตั้งค่าการเชื่อมต่อเพื่อสลับแอปภายหลัง
4. ตรวจ `prisma migrate status` และจำนวนต่อ table เทียบ snapshot ตรวจเว็บจากพอร์ตทดสอบด้วย WebA Admin เดิม ยืนยันการค้นหา ใบสมัคร แบนเนอร์ ประวัตินำเข้า และเช็กอิน ตรวจว่าฐานธุรกิจ WebB เริ่มว่าง
5. เริ่ม Next.js ด้วยพอร์ต loopback ที่ระบุชัด เช่น `npm start -- --hostname 127.0.0.1 --port 3100` หลัง build ผ่าน ใช้พอร์ตที่ว่างและให้ reverse proxy ส่ง `Host` และ `X-Forwarded-Proto` ของคำขอจริง ทดสอบ URL เดิม เช่น `/admin/manage-students?q=…`, `/login?from=/admin/upload-students` และ `/student/exam/:id` ก่อนสลับ traffic

ฐาน WebA เดิมใช้ migration history คนละชุดกับ repo การย้ายครั้งแรกจึงใช้คำสั่ง snapshot ด้านบนกับฐานใหม่ ส่วน `npm run db:migrate` เป็นคำสั่งสำหรับอัปเกรด release ถัดไปเมื่อฐานรวมผ่านการตั้งต้นแล้ว

## สลับ traffic และตรวจรับ

- ให้ WebA เดิมหยุดรับการแก้ข้อมูลระหว่าง dump ครั้งสุดท้ายกับการสลับ traffic เปิดรับการแก้ข้อมูลบนระบบรวมหลังยืนยันผลตรวจรับ เพื่อลดความเสี่ยงข้อมูลใหม่อยู่คนละฐาน
- WebA ตรวจทั้งโดเมนเดิมและ URL ใหม่ ยืนยันเข้าสู่ระบบด้วยบัญชีเดิม อ่านข้อมูลจริง แบนเนอร์ และรายการย้อนหลัง ก่อนเปิดงานเขียน
- WebB ใช้ WebA Super Admin ที่ได้รับมอบหมายกด **เริ่มต้น WebB Admin** เพียงครั้งเดียวจากหน้า `/webb/admin/dashboard` แล้วสร้างบัญชีเจ้าหน้าที่ WebB แยกตามบทบาทในหน้าจัดการสิทธิ์ ตรวจสอบการเข้าใช้ข้ามเว็บตามสิทธิ์ที่มอบหมาย
- ก่อนเปิดสอบจริง ตั้ง exam sweep worker ให้ supervisor เริ่มอัตโนมัติ โดยแอปและ worker ใช้ `WEBB_EXAM_SWEEP_TOKEN` เดียวกัน และ `WEBB_APP_URL` ของ worker ชี้พอร์ต loopback ที่ระบุไว้ ทดสอบ Feedback และลืมรหัสผ่านกับผู้ส่ง Resend และอีเมลฝ่ายสนับสนุนที่เจ้าของอนุมัติ
- เปิดขาย WebB หลังติดตั้งและตรวจช่องทางชำระเงินจริง เส้นทางชำระเงินปัจจุบันใช้ตัวจำลองในสภาพแวดล้อมทดสอบ

## สลับกลับและ release ถัดไป

- ถ้าพบปัญหาก่อนเปิดรับการแก้ข้อมูล ให้สลับ reverse proxy กลับไปยังโปรเซส WebA เดิมและการเชื่อมต่อฐานเดิมที่เก็บไว้ หากระบบรวมรับข้อมูลใหม่แล้ว ให้เก็บ snapshot ของทั้งสองฐานและกระทบยอดก่อนเลือกวิธีกู้ข้อมูล
- สำหรับ auto-deploy หลังสลับครั้งแรก ให้ pipeline ใช้ commit ที่ระบุได้ สร้าง release ใหม่จาก lockfile สำรองฐานรวม และให้ job เดียวรัน `npm run db:migrate` ตรวจผ่านก่อนสลับโปรเซสและทำ smoke test การติดตั้ง pipeline ต้องใช้ข้อมูล runner, supervisor และสิทธิ์เข้าถึง VPS ของเจ้าของระบบ
