# ผลตรวจ Dev ก่อนส่งมอบ Study Unith · 16 ธันวาคม 2026

## รอบแก้ lint และถอด SEO/AEO/GEO

ตรวจ working tree บนสาขา `dev-closeout-lint-and-remove-seo` ฐาน commit `1b78fdf` วันที่ 16 ธันวาคม 2026

| รายการ | ผลรอบนี้ |
|---|---|
| ESLint ใน `src` | 0 errors ในทุกไฟล์ จากเดิม 164 errors ใน 60 ไฟล์ เหลือ 127 warnings จากเดิม 250 |
| TypeScript | `tsc --noEmit --incremental false` ผ่าน |
| Unit / integration | 196/196 ผ่าน ข้าม 0 ใช้ PostgreSQL สำเนาและไฟล์ Excel ต้นทาง |
| Prisma | 36 migrations ฐานสำเนาตรงกับประวัติ migration |
| Dev หลัก พอร์ต 3001 | อ่านอย่างเดียว 8/8 รวม desktop/mobile, Catalog, รูป, สิทธิ์ Guest, ภาษาสาธารณะและ HTTP 404 |
| Chromium Dev สำเนา | 154/154 ผ่านในรอบเดียว (8.6 นาที) ตก 0 ข้าม 0 retry 0 |
| Production build บนเครื่อง | สร้าง static pages 127/127 เปิดด้วย `npm start` บน loopback และตรวจซ้ำ 8/8 |

### พฤติกรรมที่แก้และตรวจกลับ

- หน้าทดลองสอบรักษาตำแหน่งอ่าน PDF ระหว่างสลับพาร์ท และจับเวลาสิ้นสุดแยกจากค่าที่แสดงบนจอ เคสกดคำตอบหลังครบเวลาแต่ก่อนตัวจับเวลารอบถัดไปเคยค้าง หลังแก้เข้าสู่หน้าหมดเวลาและตรวจในฐานว่าไม่มีการบันทึกคำตอบที่กดช้า
- การเปิดลิงก์ตรงไปชุด Structured ที่อยู่หลังพาร์ท PDF จะเลื่อนไปยังชุดในลิงก์ก่อนเริ่มตรวจตำแหน่งอ่าน เคสเผยแพร่ Version ใหม่แล้วให้ Attempt เดิมใช้ Version เดิมพบข้อผิดพลาดก่อนแก้และผ่านเมื่อตรวจซ้ำ
- หน้าแอดมินโหลดรายการพาร์ทใหม่เมื่อ Catalog ของชุดเดิมเปลี่ยน การโหลดข้อมูลผูกกับชุดที่เปิดอยู่ ส่วนร่างคำตอบของ Admin ผูกกับการตั้งค่าพาร์ทที่กำลังแก้
- นำเส้นทาง mock ที่เข้าไม่ถึงออกจากหน้าชำระเงิน รายการซื้อ และเลือกซื้อวิชา หน้า Admin 10 route ยังใช้งาน `WebBAdminDemo.tsx` โหมด Live ผล Payment Demo ใช้ API และบันทึกใน PostgreSQL
- ถอด `public/llms.txt` และตัวช่วย JSON-LD ที่ไม่มีผู้เรียก เปิดให้ค้นพบหน้าสาธารณะตามปกติ ทดสอบ HTTP 200 ของ `/th`, `/en`, `/ja`, `/zh` และ `/webb/sitemap` พร้อม HTTP 404 ของเส้นทางภาษาอื่น `/llms.txt` และ `/sitemap.xml`
- สำเนารอบแรกใช้แคช Next.js เดิมและพบ `HMR hash mismatch` ทำให้หน้า Admin รีโหลดวน เมื่อใช้แคช Dev ใหม่ หน้าอนุมัติโหลดตารางได้อีกครั้ง การแก้ไขและการทดสอบที่เขียนข้อมูลทำบนสำเนาเท่านั้น

คำเตือน lint ที่เหลือเกี่ยวกับตัวแปรที่ไม่ได้ใช้ 95, dependency ของ React hooks 21, คอมโพเนนต์รูป 6, การเปลี่ยนหน้าผ่าน location 2, alt ของรูป 2 และ expression ที่ไม่ได้ใช้ 1 รายการ ขอบเขตการตรวจฝั่งเบราว์เซอร์ใช้ Chromium การส่งอีเมลหรือ LINE ไปผู้รับจริง การตัดเงินจริง และการ deploy ให้ลูกค้าอยู่นอกการทดสอบรอบนี้

<details>
<summary>จำนวนเคสที่ผ่านในรอบยืนยัน แยกตามไฟล์ Playwright</summary>

| ไฟล์ | ผ่าน |
|---|---:|
| `admin-cross-feature-contract.spec.ts` | 1 |
| `admin-orders.spec.ts` | 1 |
| `admin-results.spec.ts` | 1 |
| `admin-session.spec.ts` | 1 |
| `admin-write.spec.ts` | 1 |
| `dev-readonly.spec.ts` | 8 |
| `full-interactive-journey.spec.ts` | 4 |
| `gatpat-admin-read.spec.ts` | 1 |
| `gatpat-import-journey.spec.ts` | 1 |
| `home-settings.spec.ts` | 1 |
| `security.spec.ts` | 2 |
| `solutions-pipeline.spec.ts` | 3 |
| `student-attempt-completion-reasons.spec.ts` | 2 |
| `student-auth.spec.ts` | 3 |
| `student-checkout.spec.ts` | 4 |
| `student-exam-plan-privacy.spec.ts` | 2 |
| `student-exam.spec.ts` | 1 |
| `student-live-exam-failure.spec.ts` | 4 |
| `student-paid-attempt-errors.spec.ts` | 1 |
| `student-payment-simulator-matrix.spec.ts` | 9 |
| `student-profile-persistence.spec.ts` | 1 |
| `student-ranking.spec.ts` | 2 |
| `student-results-error-state.spec.ts` | 10 |
| `student-results-visibility.spec.ts` | 4 |
| `student-revoked-entitlement.spec.ts` | 1 |
| `student-solutions-and-admin-feedback.spec.ts` | 5 |
| `student-trial-runtime.spec.ts` | 1 |
| `student-trial.spec.ts` | 1 |
| `tester.spec.ts` | 2 |
| `trial-exam-management.spec.ts` | 2 |
| `trial-exams-verification.spec.ts` | 3 |
| `trial-pdf-navigation.spec.ts` | 11 |
| `trial-save-and-shared-pdf.spec.ts` | 4 |
| `webb-admin-seven-smoke.spec.ts` | 2 |
| `webb-branding-settings.spec.ts` | 1 |
| `webb-catalog-access.spec.ts` | 1 |
| `webb-catalog-route-regressions.spec.ts` | 9 |
| `webb-central-package.spec.ts` | 2 |
| `webb-dashboard-reporting.spec.ts` | 5 |
| `webb-finance-reporting.spec.ts` | 2 |
| `webb-live-api-regressions.spec.ts` | 3 |
| `webb-media-upload-validation.spec.ts` | 4 |
| `webb-paid-duration.spec.ts` | 1 |
| `webb-part-save-status.spec.ts` | 1 |
| `webb-public-pages.spec.ts` | 12 |
| `webb-purchase-details.spec.ts` | 4 |
| `webb-subject-management.spec.ts` | 1 |
| `webb-validation-states.spec.ts` | 6 |
| `webb-version-warning-history.spec.ts` | 1 |
| `webb-weighted-category-scoring.spec.ts` | 1 |
| **รวม** | **154** |

</details>

## หลักฐานก่อนเริ่มรอบแก้ lint


**ชุดตรวจการทำงานบน Dev ผ่านครบ 152/152** · หลังพื้นที่เครื่องเต็ม Dev หลักตอบ 503 และ Docker VM เปลี่ยน filesystem เป็น read-only เจ้าของอนุมัติให้รีสตาร์ต Docker แล้ว PostgreSQL กู้ข้อมูลผ่าน WAL, Catalog กลับมาตอบ 200 และชุดอ่านอย่างเดียวบน Dev หลักผ่าน 7/7 ซ้ำ ยังไม่มีการ deploy

## หลักฐาน

ทดสอบ working tree ที่มีงานระหว่างพัฒนา บนฐาน commit `1b78fdf` ใช้ Next.js 16.4.6, PostgreSQL, Prisma 7 และ Playwright Chromium หนึ่ง worker การตรวจแบบอ่านอย่างเดียวใช้ Dev หลัก การทดสอบที่สร้าง แก้ไข หรือลบรายการใช้สำเนาฐานและพื้นที่เก็บไฟล์แยก ปิด credentials ของบริการส่งข้อความภายนอก

| สิ่งที่ตรวจ | ผล | รายละเอียด |
|---|---|---|
| Dev หลักก่อนเกิดเหตุ | 7/7 | เปิด WebA และ WebB ที่ 1440px และ 402px อ่าน Catalog เปิดรูปหน้าแรกจริง และตรวจการเข้าหลังบ้านของ Guest |
| Unit และ integration | 196/196 | รวม GAT/PAT, WebB, PostgreSQL และไฟล์ Excel ต้นทาง ไม่มีเคสข้าม |
| Schema และ build | ผ่าน | Prisma พบ 36 migrations และ schema ตรงกับฐานสำเนา TypeScript ผ่าน Production build สร้าง static pages 123/123 |
| Production build บนเครื่อง | 7/7 | เปิด build ด้วย `npm start` บนพอร์ตของสำเนา แล้วตรวจทางเข้า WebA/WebB, Catalog, รูป และสิทธิ์ Guest เหมือนบน Dev |
| Browser / API บน Dev สำเนาหลังกู้ระบบ | 152/152 | ผ่านในรอบเดียว ใช้เวลา 6 นาที 58 วินาที เคสตก 0 ข้าม 0 retry 0 เปิดสิทธิ์อ่านอย่างเดียวและชุดตรวจนำเข้าข้อมูลด้วย |
| Lint ทั้ง repo | 164 errors ใน 60 ไฟล์ และ 250 warnings | เจ้าของกำหนดให้เก็บ lint เดิมเป็นงานลำดับถัดไป โดยพบ set-state-in-effect 86 และ explicit any 60 รายการ |

TypeScript และ ESLint เฉพาะ API ตั้งค่ารูป สคริปต์เตรียมข้อมูล และไฟล์ชุดตรวจที่เพิ่มผ่านหลังการแก้สุดท้าย รอบยืนยัน E2E ใช้พื้นที่ว่างต่ำสุด 15.6 GiB และรันซอร์สเดียวกับ Dev สำหรับไฟล์ที่ทดสอบ

## จุดที่แก้และวิธีตรวจกลับ

- **รูปหน้าแรก WebB** ก่อนแก้ API ตอบ 200 เมื่อ Admin บันทึกพาธที่ไม่มีไฟล์ หลังแก้ตรวจตำแหน่งและอ่านรูปก่อนเขียน คืน 400 เมื่อไฟล์ใช้ไม่ได้ และอ่านค่ารูปเดิมกลับได้ เคสอัปโหลดรูปจริงยังผ่าน
- **WebA** เพิ่มการตรวจ Staff เข้าหลังบ้าน กรองรายชื่อนักเรียน และรีโหลด เพิ่มเคสนำเข้า CSV จากนั้นตรวจว่าผู้สมัครค้นข้อมูลและยื่นสละสิทธิ์ได้ เจ้าหน้าที่ปิดคำร้องได้ และการสแกนผู้สมัครอีกคนซ้ำให้ 409 โดยฐานข้อมูลมีการเช็คอินหนึ่งรายการ
- **WebB** ตรวจจับคู่ใบสั่งซื้อ Demo กับสิทธิ์สอบ ตรวจ Version, Attempt, คำตอบและเวลาเมื่อรีโหลด ตรวจ PDF ข้ามพาร์ท ปรับข้อมูลตั้งต้นในสำเนาให้เคสสร้างชุดทดลองคืนสถานะคลังก่อนเริ่มเคสถัดไป
- **เกณฑ์ตรวจรับ** เพิ่ม reporter ที่ทำให้คำสั่งล้มเหลวเมื่อมีเคสตก ข้าม ผ่านหลัง retry หรือไม่มีเคส และเพิ่มคำสั่งอ่านอย่างเดียวบน Dev ที่ทีมใช้ รายละเอียดการตั้งเป้าหมายและรันซ้ำอยู่ใน [คู่มือตรวจ Dev และ E2E](../03-development/WEBB_E2E_LOCAL_RUN.md)

## สถานะหลังทดสอบ

1. Dev หลักตอบ 200 ที่ Catalog ผ่าน `npm run check:dev` หลัง PostgreSQL กลับมาให้บริการ ฐานหลักมี migration สำเร็จ 36 รายการ ค้าง 0
2. E2E รอบแรกที่ทำงานจบผ่าน 151/152 โดยเคสขอสอบใหม่เกิน 30 วินาที เพิ่มเวลารวมเฉพาะเคสที่ต้องผ่านหลายหน้าจอและการอัปโหลดภาพขนาดใหญ่ คงการตรวจผลรายขั้นไว้ รอบถัดมาหยุดเพราะพื้นที่ดิสก์เต็ม หลังรีสตาร์ต Docker และเปิดคอนเทนเนอร์เดิมครบ รอบยืนยันบนฐานสำเนาใหม่ผ่านทุกเคสด้านล่าง
3. ณ เวลาที่จบรอบเดิม งานถัดไปคือ lint ตามที่เจ้าของกำหนด การทดสอบบนเครื่องลูกค้า การส่งอีเมลและ LINE ออกจริง และเบราว์เซอร์อื่นอยู่นอกหลักฐานรอบนี้ เจ้าของบันทึกนโยบายการค้นพบหน้าสาธารณะไว้ใน [สถานะ SEO/AEO/GEO](../../../SEO_AEO_GEO_FULL_AUDIT.md)

<details>
<summary>ผลรายเคส E2E รอบยืนยันหลังการกู้ระบบ</summary>

| ไฟล์ spec | เคส | ผล |
|---|---|---|
| `admin-cross-feature-contract.spec.ts` | Admin request permissions, page-two UI, and API rows match isolated PostgreSQL | ผ่าน |
| `admin-orders.spec.ts` | Admin Orders list, CSV download, and Finance API | ผ่าน |
| `admin-results.spec.ts` | Admin Results, Publication, Approvals, Entitlements, and Attempts APIs | ผ่าน |
| `admin-session.spec.ts` | Step 4 & 5: Fresh Admin login, GET session 200, logout, GET session 401 | ผ่าน |
| `admin-write.spec.ts` | Admin Students, Settings, Roles E2E Flow | ผ่าน |
| `dev-readonly.spec.ts` | public entry points work on a 1440px screen | ผ่าน |
| `dev-readonly.spec.ts` | public entry points work on a 402px screen | ผ่าน |
| `dev-readonly.spec.ts` | live catalog contract /api/webb/catalog | ผ่าน |
| `dev-readonly.spec.ts` | live catalog contract /api/webb/home-catalog?includeTutors=names | ผ่าน |
| `dev-readonly.spec.ts` | live catalog contract /api/webb/exam/trial/catalog | ผ่าน |
| `dev-readonly.spec.ts` | the browser can decode every configured public home image | ผ่าน |
| `dev-readonly.spec.ts` | both Admin entry points require login and preserve the return path | ผ่าน |
| `full-interactive-journey.spec.ts` | Journey 1: หลังบ้านแก้ไขข้อมูล (Settings) -> หน้าบ้าน Public เปลี่ยนแปลงทันที | ผ่าน |
| `full-interactive-journey.spec.ts` | Journey 2: นักเรียนซื้อข้อสอบ -> ทำข้อสอบ -> ส่งตรวจได้คะแนน -> ดูเฉลย (Solutions) | ผ่าน |
| `full-interactive-journey.spec.ts` | Journey 3: นักเรียนแจ้งปัญหา/ขอสอบใหม่ (Requests) -> หน้าหลังบ้านตรวจรายการ | ผ่าน |
| `full-interactive-journey.spec.ts` | Journey 4: รายงานหลังบ้าน (Dashboard, Results & Orders CSV Export) | ผ่าน |
| `gatpat-admin-read.spec.ts` | GAT/PAT staff can open the live dashboard and reload filtered students | ผ่าน |
| `gatpat-import-journey.spec.ts` | staff imports two applications, processes a forfeit and checks in one applicant once | ผ่าน |
| `home-settings.spec.ts` | Public home/social settings, browser render, and Admin HTTPS validation | ผ่าน |
| `security.spec.ts` | Anonymous probe rejection across all sensitive endpoints | ผ่าน |
| `security.spec.ts` | Cross-student IDOR rejection via authenticated session | ผ่าน |
| `solutions-pipeline.spec.ts` | Step 1 -> 4: Admin checks solutions, student views solutions on /webb/solutions | ผ่าน |
| `solutions-pipeline.spec.ts` | Step 5: Admin Exam Catalog family edit, PDF preview gate, and persisted part creation | ผ่าน |
| `solutions-pipeline.spec.ts` | Admin Solution deletion removes a persisted Draft and keeps an audit record | ผ่าน |
| `student-attempt-completion-reasons.spec.ts` | a historical exit permits a retry, explicit submission blocks it, and revoke preserves the paid order | ผ่าน |
| `student-attempt-completion-reasons.spec.ts` | stale heartbeat stays resumable until the deadline and then times out once | ผ่าน |
| `student-auth.spec.ts` | Invalid Student credentials are rejected without creating a session | ผ่าน |
| `student-auth.spec.ts` | Student fresh login, session check, profile read, and logout | ผ่าน |
| `student-auth.spec.ts` | Student feedback shows delivery failure and confirms a successful retry | ผ่าน |
| `student-checkout.spec.ts` | Order creation, idempotency replay, demo payment, and entitlement grant | ผ่าน |
| `student-checkout.spec.ts` | Payment Simulator failed outcome persists without entitlement | ผ่าน |
| `student-checkout.spec.ts` | Payment Simulator cancelled outcome persists without entitlement | ผ่าน |
| `student-checkout.spec.ts` | Payment Simulator timeout outcome persists without entitlement | ผ่าน |
| `student-exam-plan-privacy.spec.ts` | paid PDF exam uses only authorized plan data for set A | ผ่าน |
| `student-exam-plan-privacy.spec.ts` | paid PDF exam uses only authorized plan data for set B | ผ่าน |
| `student-exam.spec.ts` | Paid exam resumes with saved answers and deadline, then publishes one result | ผ่าน |
| `student-live-exam-failure.spec.ts` | Live exam start failure does not create a local mock attempt | ผ่าน |
| `student-live-exam-failure.spec.ts` | Heartbeat failure on entry does not warn about unsaved answers | ผ่าน |
| `student-live-exam-failure.spec.ts` | Exam Room reports entitlement API failure instead of an empty exam list | ผ่าน |
| `student-live-exam-failure.spec.ts` | Student Dashboard keeps history API failure separate from empty history | ผ่าน |
| `student-paid-attempt-errors.spec.ts` | Paid attempt resumes after reload, and retry approval clears the previous round | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | Payment Simulator success/failure/cancel/timeout persist and callback replay is idempotent | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | a new WebB checkout supports full refund authorization before the exam starts | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | failed payment retry creates a new Order from Checkout and duplicate purchase is rejected | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | invalid callback payload, invalid amount, and cross-student payment do not alter Order | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | payment state survives delayed settlement and Student page reload | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | a timed-out server deadline cannot grant access and preserves the order reference | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | catalog disables only the owned selection and reopens the pending server order | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | concurrent payment replay cannot grant duplicate entitlements | ผ่าน |
| `student-payment-simulator-matrix.spec.ts` | concurrent checkout requests keep each student order idempotent | ผ่าน |
| `student-profile-persistence.spec.ts` | Student profile edits persist in PostgreSQL and remain after page reload | ผ่าน |
| `student-ranking.spec.ts` | Ranking checks the selected result and agrees with the student report and Admin | ผ่าน |
| `student-ranking.spec.ts` | Ranking suppression, Student/Admin parity, Solutions entitlement, and Requests API verification | ผ่าน |
| `student-results-error-state.spec.ts` | the exam room opens the requested completed result without reloading the student dashboard | ผ่าน |
| `student-results-error-state.spec.ts` | Student Results reports API failure instead of showing the empty-results state | ผ่าน |
| `student-results-error-state.spec.ts` | Student Results shows Loading before the API confirms Empty | ผ่าน |
| `student-results-error-state.spec.ts` | Student Result Details reports API failure separately from no published result | ผ่าน |
| `student-results-error-state.spec.ts` | Student per-question details does not fall back to fixture reports when the Results API fails | ผ่าน |
| `student-results-error-state.spec.ts` | Student screen and print report show weighted categories and raw question points | ผ่าน |
| `student-results-error-state.spec.ts` | TGAT3 separates full, partial, incorrect and unanswered responses on screen and in the PDF | ผ่าน |
| `student-results-error-state.spec.ts` | legacy result details render structured answers and separate empty selections and partial credit | ผ่าน |
| `student-results-error-state.spec.ts` | part details and print headers match the overview card color | ผ่าน |
| `student-results-error-state.spec.ts` | the exported report keeps pairs of categories together and continues oversized pairs | ผ่าน |
| `student-results-visibility.spec.ts` | Cancelling a paid order hides its submitted result from the Student and preserves the Admin record | ผ่าน |
| `student-results-visibility.spec.ts` | Admin reports follow payment outcomes, refund authorization and retry decisions | ผ่าน |
| `student-results-visibility.spec.ts` | Published result visibility follows Admin state and survives Student reload | ผ่าน |
| `student-results-visibility.spec.ts` | Student ranking response protects privacy, enforces cohort suppression, and reloads from API | ผ่าน |
| `student-revoked-entitlement.spec.ts` | revoked Student cannot access entitlements while paid purchase and request history remain | ผ่าน |
| `student-solutions-and-admin-feedback.spec.ts` | Student Solutions API failure is rendered as Error, not an empty or paused state | ผ่าน |
| `student-solutions-and-admin-feedback.spec.ts` | Student solutions follow the current round and enable only media for their own row | ผ่าน |
| `student-solutions-and-admin-feedback.spec.ts` | Released Admin Solution reaches an entitled Student UI with the same persisted content after reload | ผ่าน |
| `student-solutions-and-admin-feedback.spec.ts` | Admin Solution publish action calls the live API and keeps persisted status on API failure | ผ่าน |
| `student-solutions-and-admin-feedback.spec.ts` | Student feedback requires authentication and rejects an incomplete message | ผ่าน |
| `student-trial-runtime.spec.ts` | persists answers, reconnects, submits once, enforces ownership and expiry | ผ่าน |
| `student-trial.spec.ts` | Step 1 & 2: Anonymous catalog and products browse | ผ่าน |
| `tester.spec.ts` | the tester checklist is public and the linked admin pages still require sign-in | ผ่าน |
| `tester.spec.ts` | a guest can use the checklist on desktop and mobile | ผ่าน |
| `trial-exam-management.spec.ts` | manage trial sets from an empty catalog without losing attempts | ผ่าน |
| `trial-exam-management.spec.ts` | create and open a standalone trial without taxonomy or a template | ผ่าน |
| `trial-exams-verification.spec.ts` | 1. Admin can manage and preview trial exams at /webb/admin/trial-exams | ผ่าน |
| `trial-exams-verification.spec.ts` | 2. Front-end student can take the trial exam 100% end-to-end | ผ่าน |
| `trial-exams-verification.spec.ts` | Admin renames a trial from its details and guests can resume with the new display name | ผ่าน |
| `trial-pdf-navigation.spec.ts` | trial rules show the same question total as the exam room | ผ่าน |
| `trial-pdf-navigation.spec.ts` | the regular trial entry reaches an independently created third PDF trial | ผ่าน |
| `trial-pdf-navigation.spec.ts` | trial PDF navigation loads each set once without missing-attempt errors | ผ่าน |
| `trial-pdf-navigation.spec.ts` | near the end, preload an existing next trial without starting another attempt | ผ่าน |
| `trial-pdf-navigation.spec.ts` | approaching a new trial does not start its timer before navigation | ผ่าน |
| `trial-pdf-navigation.spec.ts` | scrolling between trial PDFs keeps document positions and follows the answer paper | ผ่าน |
| `trial-pdf-navigation.spec.ts` | slow trial switch from a real wheel scroll stays on the next set | ผ่าน |
| `trial-pdf-navigation.spec.ts` | the final unloaded trial is reachable by scrolling in a tall viewport | ผ่าน |
| `trial-pdf-navigation.spec.ts` | scrolling slightly above the next trial keeps its first page and answers active | ผ่าน |
| `trial-pdf-navigation.spec.ts` | an expired next trial waits for an explicit restart and preserves the old answers | ผ่าน |
| `trial-save-and-shared-pdf.spec.ts` | Trial Save All persists edited content and retries only the name if renaming fails | ผ่าน |
| `trial-save-and-shared-pdf.spec.ts` | publishing a new trial Version preserves an active round and applies to the next round | ผ่าน |
| `trial-save-and-shared-pdf.spec.ts` | real exam PDF scrolling, slow load, upward threshold, and zero duplicate fetches | ผ่าน |
| `trial-save-and-shared-pdf.spec.ts` | admin preview PDF scrolling, slow load, upward threshold, and zero duplicate fetches | ผ่าน |
| `webb-admin-seven-smoke.spec.ts` | Webb admin central set settings, staff and audit screens render | ผ่าน |
| `webb-admin-seven-smoke.spec.ts` | WebB Admin Live solutions show the empty backend state without demo fixtures | ผ่าน |
| `webb-branding-settings.spec.ts` | saved WebB company, contact links and uploaded logo reach the public shell | ผ่าน |
| `webb-catalog-access.spec.ts` | catalog access uses one retry action and keeps bill cancellation on Orders | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Admin Catalog shows the four main exam families in order | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Admin Catalog route does not fabricate answer 1 for a persisted PDF part without an answer key | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Admin Catalog offers an availability switch for a protected Part | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Admin Catalog offers Delete for an unreferenced Part | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Admin Catalog aligns controls for Parts with and without Delete | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Admin Catalog displays a disabled Part status over its published status | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Part availability persists and gates the linked public offer | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Student catalog excludes active Draft or unpublished Product bindings from isolated PostgreSQL | ผ่าน |
| `webb-catalog-route-regressions.spec.ts` | Exam Part Settings route leaves published version snapshots and answer slots unchanged | ผ่าน |
| `webb-central-package.spec.ts` | checkout keeps set details and the student's enrollment card groups paid TGAT sets | ผ่าน |
| `webb-central-package.spec.ts` | set settings provision one package without a package editor or sale side effect | ผ่าน |
| `webb-dashboard-reporting.spec.ts` | Dashboard date text stays clear of the reset button on desktop and mobile | ผ่าน |
| `webb-dashboard-reporting.spec.ts` | Dashboard and Results count current submissions and Dashboard counts the live retry queue | ผ่าน |
| `webb-dashboard-reporting.spec.ts` | TGAT set A overview shows full totals and clearing results filters keeps the active package | ผ่าน |
| `webb-dashboard-reporting.spec.ts` | Dashboard counts backdated orders on their stored business day | ผ่าน |
| `webb-dashboard-reporting.spec.ts` | Dashboard applicants finds and exports profiles outside the initial 500 | ผ่าน |
| `webb-finance-reporting.spec.ts` | read-only Admin can browse Finance and Audit and export the filtered ledger | ผ่าน |
| `webb-finance-reporting.spec.ts` | Finance distinguishes cancelled payments without counting them in Dashboard sales | ผ่าน |
| `webb-live-api-regressions.spec.ts` | WebB login starts with empty credentials and opens the email OTP form | ผ่าน |
| `webb-live-api-regressions.spec.ts` | Admin Exam Versions accepts persisted bindings and rejects mismatched persisted IDs without 503 | ผ่าน |
| `webb-live-api-regressions.spec.ts` | Live Admin lists show API errors separately from a real empty response | ผ่าน |
| `webb-media-upload-validation.spec.ts` | Trial content save rejects a corrupt replacement and keeps the prior published PDF | ผ่าน |
| `webb-media-upload-validation.spec.ts` | Solution PDF upload rejects corrupt input and can still save a valid PDF | ผ่าน |
| `webb-media-upload-validation.spec.ts` | Home settings reject corrupt WebP bytes without changing the published image | ผ่าน |
| `webb-media-upload-validation.spec.ts` | Home cover uploads retain the recommended resolution and serve the saved image directly | ผ่าน |
| `webb-paid-duration.spec.ts` | paid timing and subject question counts persist and show in the public catalog | ผ่าน |
| `webb-part-save-status.spec.ts` | part save feedback is separate from the set's publication blockers | ผ่าน |
| `webb-public-pages.spec.ts` | purchase catalog displays the subject hierarchy without offering unavailable exams | ผ่าน |
| `webb-public-pages.spec.ts` | purchase catalog opens nested TPAT arts subjects with Enter | ผ่าน |
| `webb-public-pages.spec.ts` | purchase catalog totals only selectable primary subject sets | ผ่าน |
| `webb-public-pages.spec.ts` | home hero keeps both actions visible before login, after login and after logout | ผ่าน |
| `webb-public-pages.spec.ts` | home registration steps identify payment as a demo | ผ่าน |
| `webb-public-pages.spec.ts` | home conditions stay visible when the card heading is clicked | ผ่าน |
| `webb-public-pages.spec.ts` | public and student help show configured support channels | ผ่าน |
| `webb-public-pages.spec.ts` | home shows the four main catalog cards in order and links to their subject details | ผ่าน |
| `webb-public-pages.spec.ts` | A-Level wraps its grouped sets and displays parts without a tutor | ผ่าน |
| `webb-public-pages.spec.ts` | mobile menu opens across the viewport immediately below the header | ผ่าน |
| `webb-public-pages.spec.ts` | TGAT applies the signed-in student's session to the selected set CTA | ผ่าน |
| `webb-public-pages.spec.ts` | TGAT displays complete tutor profiles in two columns on desktop and one on mobile | ผ่าน |
| `webb-purchase-details.spec.ts` | TGAT uses the family display settings while only the selected prices are added | ผ่าน |
| `webb-purchase-details.spec.ts` | TGAT Set B keeps its price and remains purchasable with its enabled Parts | ผ่าน |
| `webb-purchase-details.spec.ts` | live purchase details keep the original layout at 1440px | ผ่าน |
| `webb-purchase-details.spec.ts` | live purchase details keep the original layout at 402px | ผ่าน |
| `webb-subject-management.spec.ts` | TPAT, A-Level and NETSAT manage subject identity and removal against the live catalog | ผ่าน |
| `webb-validation-states.spec.ts` | account creation shows field errors and clears them on correction | ผ่าน |
| `webb-validation-states.spec.ts` | personal information explains invalid touched fields and still blocks progression | ผ่าน |
| `webb-validation-states.spec.ts` | corrected registration fields still go through live validation and require consent | ผ่าน |
| `webb-validation-states.spec.ts` | registration validation and saving both require the same profile fields | ผ่าน |
| `webb-validation-states.spec.ts` | sign-in shows local errors and a generic invalid credentials response | ผ่าน |
| `webb-validation-states.spec.ts` | subject selection explains a missing selection before showing order review | ผ่าน |
| `webb-version-warning-history.spec.ts` | the answer editor hides past integrity failures and explains a failed current version | ผ่าน |
| `webb-weighted-category-scoring.spec.ts` | A-Level weighted scoring preserves linked answers and matches the live report | ผ่าน |

</details>
