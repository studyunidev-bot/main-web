import type { TesterSection } from "./checklist-types";

export const webbStudentSections: readonly TesterSection[] = [
  {
    id: "webb-public",
    title: "Web B · หน้าสาธารณะและบัญชีผู้เรียน",
    cases: [
      {
        id: "B-01",
        title: "หน้าแรก กติกา นโยบายและช่องทางติดต่อ",
        role: "Guest / Student / Admin ตั้งค่า",
        pages: ["/webb", "/webb/rules", "/webb/sitemap", "/webb/policies/[policy]", "/webb/policies/cookies", "/webb/policies/privacy", "/webb/policies/terms", "/webb/policies/refund"],
        api: ["GET /api/webb/home-catalog", "GET /api/webb/home-settings", "GET /api/webb/social-settings", "GET /api/webb/public-images/[kind]/[id]/[version]"],
        steps: [
          "เปิด Home, กติกาซื้อ/สอบ, sitemap และนโยบายทั้งสี่ฉบับ ตรวจเมนู Header/Footer, CTA ทดลอง/ซื้อ, ข้อมูลบริษัทและปลายทางติดต่อ",
          "หลัง Admin เปลี่ยนโลโก้ รูปปก การ์ด ข่าว/ลิงก์ หรือสวิตช์ ให้โหลดหน้าเดิมและเปิดจาก Guest ใหม่ที่จอเล็กและใหญ่",
        ],
        expected: "ข้อมูลและรูปโหลดจากค่าเผยแพร่จริง ลิงก์ภายในและช่องทางติดต่อไปถึงปลายทางที่ตั้งไว้ หน้าและปุ่มอ่าน/กดได้โดยไม่ตัดข้อความ การแสดงผลและการซื้อสะท้อนสถานะล่าสุด",
      },
      {
        id: "B-02",
        title: "Catalog และตัวเลือกซื้อของแต่ละประเภท",
        role: "Guest / Student ที่มีและไม่มีสิทธิ์",
        pages: ["/webb/products", "/webb/tgat", "/webb/a-level"],
        api: ["GET /api/webb/catalog", "GET /api/webb/catalog/family-display/[id]", "GET /api/webb/catalog/tgat-display"],
        steps: [
          "เลือก TGAT, TPAT, A-Level และ NETSAT ตามที่เปิดขาย เทียบชื่อหมวด วิชา/ชุด พาร์ท เวลา จำนวนข้อ ราคา รายละเอียดและปกกับ Admin/Version",
          "ทวนรายการพร้อมซื้อ กำลังจะเปิด ซ่อน ปิดขาย ขาด Version ที่พร้อม และพาร์ทปิด ตรวจการจำกัดเฉพาะตัวเลือกที่ถือสิทธิ์และการเปิด Order ที่ค้าง",
          "ลองเลือกชุดเดียว หลายชุด เลือกออก และกดต่อโดยไม่เลือก ตรวจข้อความ แถบยอดรวมและหน้าสรุปที่จอ 402px และ 1440px",
        ],
        expected: "ขายเฉพาะข้อเสนอที่ policy อนุญาต ราคาและ scope คิดเฉพาะตัวเลือกที่เลือก/พาร์ทที่ขายได้ รายละเอียดไม่รวมข้อมูลข้อสอบที่ยังไม่อนุญาต",
      },
      {
        id: "B-03",
        title: "สมัครสมาชิกและตรวจความถูกต้อง",
        role: "Guest / Student ใหม่",
        pages: ["/webb/register"],
        api: ["POST /api/webb/auth/student/register/validate-username", "POST /api/webb/auth/student/register/validate", "POST /api/webb/auth/student/register"],
        steps: [
          "กรอก username 3–40 ตัวอักษรตามชุดที่อนุญาต รหัสผ่าน 8–128 ตัว เลขประจำตัว 13 หลัก โทรศัพท์ 10 หลัก อีเมล ชื่อ จังหวัด โรงเรียนและระดับการศึกษา",
          "ทดลองค่าว่าง รูปแบบผิด username/ข้อมูลบัญชีชนกัน การแก้ error รายฟิลด์ ไม่ยอมรับเงื่อนไข และบันทึกซ้ำ จากนั้นสมัครและเข้าสู่ระบบใหม่",
        ],
        expected: "หน้าตรวจล่วงหน้าและ API บันทึกใช้ข้อกำหนดเดียวกัน กรอกผิดแล้วบอกตำแหน่ง กรอกถูกและยอมรับเงื่อนไขจึงสร้างบัญชีจริงครั้งเดียว",
      },
      {
        id: "B-04",
        title: "เข้าสู่ระบบ โปรไฟล์ และเปลี่ยนรหัสผ่าน",
        role: "Student เจ้าของ / Student อีกคน / บัญชีระงับ",
        pages: ["/webb/login", "/webb/profile"],
        api: [
          "POST /api/webb/auth/student/login", "GET /api/webb/auth/student/session",
          "POST /api/webb/auth/student/logout", "GET /api/webb/student/profile", "PATCH /api/webb/student/profile",
          "PATCH /api/webb/auth/student/password",
        ],
        steps: [
          "เปิดฟอร์มใหม่ ทดสอบรหัสผ่านผิดและการจำกัดความถี่ตาม policy จากนั้นเข้าด้วยบัญชีที่ใช้งานได้ เปิด URL ที่ต้องมี session แล้ว logout",
          "แก้ชื่อแสดง รูป/ค่าที่ UI รองรับและข้อมูลโปรไฟล์ตามฟิลด์ที่แก้ได้ ทวน Admin หลัง reload ลองข้อมูลผิดและ session อีกคน",
          "เปลี่ยนรหัสผ่านด้วยรหัสเดิมถูก/ผิด ทวนรหัสเดิม รหัสใหม่ session เก่า และบัญชีที่ถูกระงับ",
        ],
        expected: "ข้อความข้อมูลเข้าสู่ระบบผิดเป็นแบบรวม โปรไฟล์บันทึกเฉพาะเจ้าของและคงหลังเปิดใหม่ รหัสและ session ใช้ได้ตามสถานะบัญชีและ policy ปัจจุบัน",
      },
      {
        id: "B-05",
        title: "ขอ OTP และตั้งรหัสผ่านใหม่",
        role: "Student / กล่องจดหมายทดสอบ",
        api: [
          "POST /api/webb/auth/student/password-reset/request", "POST /api/webb/auth/student/password-reset/verify",
          "POST /api/webb/auth/student/password-reset/complete",
        ],
        steps: [
          "เปิดลืมรหัสผ่าน ขอ OTP กับอีเมล fixture ที่มี/ไม่มีและขอซ้ำ ตรวจรูปแบบคำตอบรวมและขีดจำกัดการขอ",
          "ใช้รหัสผิด หมดอายุ ใช้ซ้ำ และรหัสจากคนละคำขอ แล้วจบรอบด้วย token ที่ถูกต้องในกล่องทดสอบ ตรวจ login และ session เก่า",
        ],
        expected: "ไม่เปิดเผยว่าอีเมลใดมีบัญชี OTP ผูกคำขอ มีอายุและใช้ได้ตาม policy การตั้งรหัสใหม่สำเร็จเพียงครั้งเดียวและรหัสเดิมใช้ต่อไม่ได้",
      },
      {
        id: "B-06",
        title: "ส่งความคิดเห็นและตรวจอีเมลปลายทาง",
        role: "Student / ผู้ดูแลกล่องจดหมายทดสอบ",
        api: ["POST /api/webb/student/feedback"],
        steps: [
          "ส่งแต่ละหมวดจากหน้าที่มีปุ่ม feedback ทดสอบผู้ใช้ไม่ login ข้อความว่าง/เกิน 4,000 ตัว และค่าปลายทางไม่พร้อม",
          "ตรวจอีเมลทดสอบ หัวเรื่อง ข้อความและหน้าที่ส่ง เทียบ support email จากการตั้งค่า ตรวจกรณี provider ไม่พร้อม",
        ],
        expected: "รับเฉพาะ payload และ session ถูกต้อง ส่งถึงกล่องที่ตั้งไว้ ความผิดพลาดแสดงเหตุผลที่แก้ได้ และไม่แสดงความสำเร็จเมื่อ provider ยังไม่รับ",
      },
    ],
  },
  {
    id: "webb-commerce",
    title: "Web B · การซื้อและสิทธิ์สอบ",
    cases: [
      {
        id: "B-07",
        title: "Checkout, quote และการสร้าง Order",
        role: "Guest / Student A/B",
        pages: ["/webb/checkout", "/webb/my-purchases"],
        api: ["POST /api/webb/orders", "GET /api/webb/orders"],
        steps: [
          "เริ่มจาก Catalog เลือกชุดและพาร์ทที่อนุญาต ตรวจ quote ยอด/ส่วนลดและสกุลเงินผ่านหน้า review แล้วลองสถานะราคาเปลี่ยน, Version เปลี่ยน, quote ไม่พร้อม และช่วงปิดขาย",
          "กดสร้างซ้ำและเปิดพร้อมกันด้วย fixture ตรวจ pending Order เดิม ประวัติจาก My Purchases และการอ่านรายการของผู้ซื้ออีกคน",
        ],
        expected: "Order เก็บ quote ที่เซิร์ฟเวอร์รับรองและ snapshot ขอบเขตพาร์ท ไม่เกิด Order ซ้ำตามสัญญา รายการต่างบัญชีแยกกัน UI ใช้ข้อมูล order เดิมจาก API หลัง reload",
      },
      {
        id: "B-08",
        title: "Payment Simulator และเกณฑ์ชำระเงินจริง",
        role: "Student ที่อยู่ในเงื่อนไข Simulator / ผู้ดูแล UAT",
        api: ["POST /api/webb/orders/[id]/pay"],
        steps: [
          "บนฐานทดสอบที่อนุญาต รัน success, failed, cancelled และ timeout ทีละรายการ รวมจ่ายหลัง deadline หนึ่งชั่วโมง การยืนยันซ้ำ/พร้อมกัน และข้อมูลไม่ตรง Order",
          "เทียบ Order, Payment/Audit, Purchase และ My Purchases หลัง reload ตรวจทางลองชำระใหม่ที่เริ่มจาก Checkout",
          "บน Production build ที่ปิด Simulator ตรวจว่าจะไม่ให้สถานะ Paid จากผลจำลอง ถ้ารอบส่งมอบต้องขายจริงให้เก็บหลักฐานจากช่องทางชำระจริงที่ตั้งค่าไว้",
        ],
        expected: "เฉพาะ success ภายในเวลาให้สิทธิ์ครั้งเดียว อีกสามผลไม่ให้สิทธิ์และต้องแยกสถานะในรายงาน UI ระบุว่าจำลอง เมื่อไม่มีช่องทางเงินจริง Order ที่สร้างยังคงรอชำระและให้ลง BLOCKED แยกในเคสจ่ายเงินจริง",
      },
      {
        id: "B-09",
        title: "Bundle, สิทธิ์รายชุด และหน้าห้องสอบ",
        role: "Student เจ้าของ / Student ไม่มีสิทธิ์ / Admin",
        pages: ["/webb/student", "/webb/student?view=exam", "/webb/status"],
        api: ["POST /api/webb/student/bundles/checkout", "GET /api/webb/exam/entitlements", "GET /api/webb/exam/plan"],
        steps: [
          "ทวน Bundle ที่ Admin กำหนดสมาชิก เปิด/ปิดและเงื่อนไขช่องทางขาย ตรวจว่า public checkout ปฏิเสธข้อเสนอหลาย Set ที่ policy ปิด",
          "เปิดหน้าเรียนและห้องสอบหลังซื้อ ตรวจรูปแบบการจัดกลุ่ม TGAT ชุดที่ซื้อ เวลาตาม Version สิทธิ์พร้อมสอบ/ใช้แล้ว/ถูกถอน และสิทธิ์ที่ยังใช้ได้ในบัญชีเดียวกัน",
          "เปิดหน้ากติกาหรือ plan ด้วย Student อีกคนและผลที่ binding ไม่ครบ ตรวจว่าไม่ส่งโจทย์/เฉลยหรือพาร์ทที่ไม่ได้ซื้อ",
        ],
        expected: "ขอบเขต Bundle และสิทธิ์ราย Set ตามสัญญาของแต่ละช่องทาง แผนสอบอ้างเฉพาะ Purchase ที่มีสิทธิ์ รายการเก่าหรือถูกถอนคงประวัติตาม policy และเข้าห้องไม่ได้เมื่อสิทธิ์หมด",
      },
    ],
  },
  {
    id: "webb-exams",
    title: "Web B · ห้องสอบจริง ทดลองสอบ และ PDF",
    cases: [
      {
        id: "B-10",
        title: "เริ่มและกลับเข้ารอบสอบจริงที่กำลังทำ",
        role: "Student เจ้าของ / Student คนอื่น",
        pages: ["/webb/exam"],
        api: ["POST /api/webb/exam/attempts", "GET /api/webb/exam/attempts/[id]", "PATCH /api/webb/exam/attempts/[id]", "POST /api/webb/exam/attempts/[id]/heartbeat"],
        steps: [
          "เริ่มจากสิทธิ์ที่ซื้อ เลือกคำตอบเดี่ยวและหลายตัวเลือกตาม Part บันทึกแล้ว reload/กลับเข้าและเปิดอีกแท็บ เปรียบเทียบ attempt ID, revision, คำตอบและ deadline",
          "ทดลองส่งการบันทึกซ้ำหรือ revision เก่า ขาด heartbeat ชั่วคราว และ Student อีกคนเรียก Attempt เดียวกัน",
          "เมื่อ Admin เปิด Version ใหม่ ให้เทียบสิทธิ์ของผู้ซื้อเดิมที่ยังไม่เริ่ม กำลังทำ และส่งแล้ว กับผู้ซื้อใหม่ ตรวจ Purchase/Attempt และ manifest ของทั้งสองฝั่ง",
        ],
        expected: "รอบ active ที่ยังมีสิทธิ์และ binding ใช้ได้กลับเข้าด้วย Attempt เดิมและคำตอบที่เซิร์ฟเวอร์รับแล้ว การขาด heartbeat อย่างเดียวไม่จบรอบก่อน deadline การเริ่มหรือบันทึกซ้ำไม่ใช้สิทธิ์เพิ่ม การเผยแพร่เปลี่ยน Version สำหรับการซื้อใหม่และคง binding ของ Purchase/Attempt เดิม",
      },
      {
        id: "B-11",
        title: "ส่งข้อสอบ ออกจากห้อง และหมดเวลาฝั่ง server",
        role: "Student / ผู้ดูแล sweep worker",
        pages: ["/webb/success", "/webb/error"],
        api: ["POST /api/webb/exam/attempts/[id]/submit", "POST /api/webb/internal/exam-sweep"],
        steps: [
          "ทวนกดส่งพร้อมยืนยันและกดยกเลิกการส่ง หมดเวลาระหว่างเปิดอยู่และปิดแท็บ กดออกโดยยืนยัน และเปิดผลจากหน้าปลายทาง",
          "เทียบคำตอบที่บันทึกก่อนเวลา เวลาเตือน/หมดเวลาและเหตุจบรอบ ตรวจ submit ซ้ำ การบันทึกหลังหมดเวลา และ sweep ด้วยค่าตั้งของเครื่องทดสอบ",
          "เทียบกติกาคำร้องของ SUBMIT/TIMEOUT กับข้อมูลประวัติ EXIT/DISCONNECT และกรณี Admin อนุญาตสอบใหม่",
        ],
        expected: "SUBMIT/TIMEOUT สรุปผลครั้งเดียว เวลาเซิร์ฟเวอร์เป็นเกณฑ์ หน้าปลายทางและสิทธิ์อ้างรอบเดียวกัน ส่วน EXIT สำหรับรอบที่ยัง active ให้ทวนการกลับเข้าสอบใน B-10 ข้อมูล EXIT/DISCONNECT ที่ปิดจากระบบเดิมประเมินตามกติกาคำร้องปัจจุบัน",
      },
      {
        id: "B-12",
        title: "ทดลองสอบฟรีและแยก Guest session",
        role: "Guest A/B / Student ที่เปิดทดลอง",
        pages: ["/webb/rules?type=trial", "/webb/exam?type=trial"],
        api: [
          "GET /api/webb/exam/trial", "POST /api/webb/exam/trial", "GET /api/webb/exam/trial/catalog",
          "POST /api/webb/exam/trial/attempts", "GET /api/webb/exam/trial/attempts/[id]", "PATCH /api/webb/exam/trial/attempts/[id]",
          "POST /api/webb/exam/trial/attempts/[id]/submit",
        ],
        steps: [
          "เปิด Trial โดยไม่ login เลือกชุด PDF และ Structured ที่เปิดอยู่ กดเริ่มซ้ำ บันทึกข้ามพาร์ท reload ส่งซ้ำ หมดเวลา และเริ่มรอบใหม่",
          "ใช้ Guest B เปิด Trial Attempt และไฟล์ของ A ตรวจหลัง cookie หมดอายุหรือเปลี่ยน browser ขณะเดียวกันให้ Admin เปลี่ยนชื่อ เวลาและ Version ตาม ADM-09",
        ],
        expected: "ไม่สร้าง Order/Purchase และไม่ต้องมี Student session แต่ Trial Attempt มีเจ้าของจริง รอบที่เริ่มแล้วใช้ snapshot ของตัวเอง Guest อื่นอ่านไม่ได้ รอบใหม่ใช้ค่าล่าสุด เวลาทดลอง default 15 นาทีและเตือน 5 นาทีเมื่อเข้าเงื่อนไขค่าเริ่มต้น",
      },
      {
        id: "B-13",
        title: "เอกสารจริง กระดาษคำตอบ และการเลื่อนข้ามพาร์ท",
        role: "Paid Student / Guest Trial / Admin Preview",
        api: [
          "GET /api/webb/pdf-worker", "GET /api/webb/exam/artifacts",
          "GET /api/webb/exam/trial/artifacts", "GET /api/webb/student/exam-artifacts/[artifactId]",
        ],
        steps: [
          "ใช้ชุดจริงหลายพาร์ทที่มี PDF และ Structured เปิดในทั้งสามโหมดบน desktop/mobile ตรวจ Version, ไฟล์ หน้าแรก ชื่อ ลำดับ ข้อ ตัวนับและคำตอบเดิม",
          "เลื่อนลงต่อเนื่องเข้าพาร์ทถัดไปแล้วเลื่อนขึ้นทีละน้อยที่รอยต่อ ตรวจเงื่อนไขสลับกลับหลังพ้นหน้าแรก ทวนปุ่มถัดไป/ย้อนกลับและ scroll หลังโหลดช้า",
          "ชะลอ network และใช้ไฟล์ทดสอบที่อ่านไม่ได้ ตรวจ loading/error, จำนวน request ตาม file ID, range ที่จำเป็น, การโหลดซ้ำและ canvas ที่อยู่นอกจอ จากนั้นตรวจ URL ไฟล์ด้วยอีกบัญชีและหลังถอนสิทธิ์",
        ],
        expected: "PDF หน้าแรกอ่านได้ก่อนทุกหน้าพร้อม พาร์ทใหม่เริ่มตรงขอบและไม่กระโดดเมื่อเลื่อนเล็กน้อย กระดาษคำตอบตามตำแหน่งอ่าน มี preload เท่าที่จำเป็น ไม่ดาวน์โหลดไฟล์เต็มซ้ำโดยไม่จำเป็น และไม่แสดงข้อสอบหรือไฟล์สำรองจำลอง",
      },
    ],
  },
  {
    id: "webb-results",
    title: "Web B · ผลสอบ เฉลย อันดับ และคำร้อง",
    cases: [
      {
        id: "B-14",
        title: "ผลสอบ ประวัติ รายพาร์ทและ PDF รายงาน",
        role: "Student เจ้าของ / Student อีกคน / Admin",
        pages: ["/webb/results", "/webb/results/[part]"],
        api: ["GET /api/webb/student/history", "GET /api/webb/student/results"],
        steps: [
          "ส่ง fixture ที่รู้คะแนนรายข้อ เทียบประวัติ หน้าผล รายพาร์ท หมวด คะแนนดิบ/ถ่วงน้ำหนัก รายงาน PDF และ Admin Results รวมกรณีได้บางส่วนและเว้นข้อ",
          "ตรวจผลที่เผยแพร่/ซ่อน ยกเลิกบิล regrade และผลเก่าที่ไม่มีข้อมูลใหม่ เปิดจากอีกบัญชีและจำลองการโหลดล้มเหลวบน fixture",
        ],
        expected: "ผลและรายงานตรงคะแนนกับ Version/Part ที่ได้รับสิทธิ์ สถานะเผยแพร่และสิทธิ์บังคับหลัง reload และไม่ใช้รายงานตัวอย่างแทนเมื่อ API ขัดข้อง",
      },
      {
        id: "B-15",
        title: "Ranking และความเป็นส่วนตัว",
        role: "Student / Admin อ่านผล",
        pages: ["/webb/ranking"],
        api: ["GET /api/webb/student/ranking"],
        steps: [
          "ใช้ผลเผยแพร่จาก Version เดียวกันที่มี 9 และ 10 คนขึ้นไป มีข้อสอบหลาย Version คะแนนเท่ากันและผู้สอบซ้ำ ตรวจช่วงสัปดาห์/เดือนตาม Bangkok",
          "เทียบอันดับของเจ้าของกับ projection ฝั่ง Admin และตรวจข้อมูลที่ส่งออกใน Student response",
        ],
        expected: "กลุ่มต่ำกว่า 10 คนไม่แสดงอันดับ ใช้คะแนนที่เข้าเกณฑ์สูงสุดต่อคนและคงอันดับร่วมเมื่อคะแนนเท่ากัน ไม่ส่งข้อมูลระบุตัวผู้สอบคนอื่น",
      },
      {
        id: "B-16",
        title: "เปิดเฉลยและสื่อด้วยสิทธิ์ของรอบปัจจุบัน",
        role: "Student เจ้าของ / Student อีกคน / Admin",
        pages: ["/webb/solutions"],
        api: ["GET /api/webb/student/solutions", "GET /api/webb/student/solutions/[id]/pdf", "GET /api/webb/student/solutions/[id]/video"],
        steps: [
          "ก่อน/หลังส่งรอบปัจจุบัน เปิดเฉลยที่ปล่อย PDF วิดีโอและลิงก์เทียบ Version/Part เปิดตรงจากคนละบัญชีและตรวจ Range สำหรับวิดีโอ",
          "อนุมัติสอบใหม่ ยกเลิกบิล ถอนสิทธิ์ หรือ Retire เฉลยตาม fixture แล้วตรวจ list และ URL ที่เปิดซ้ำ จากนั้นปิดรอบสอบใหม่และทวนการเปิดเฉลย",
        ],
        expected: "เห็นเฉลยที่ปล่อยแล้วเมื่อ Purchase ที่ชำระและรอบปัจจุบันเข้าเงื่อนไขเท่านั้น ช่วงเปิดสิทธิ์สอบใหม่เฉลยล็อก ประวัติรอบเก่าอยู่และสื่อของสิทธิ์อื่นยังใช้ได้ตาม policy",
      },
      {
        id: "B-17",
        title: "ขอสอบใหม่และขอคืนเงิน",
        role: "Student เจ้าของ / ผู้พิจารณา Admin",
        api: [
          "GET /api/webb/student/requests", "POST /api/webb/student/requests",
          "GET /api/webb/student/approvals", "POST /api/webb/student/approvals",
        ],
        steps: [
          "ยื่นคำขอที่ตรงกับ Purchase/Order ที่มีสิทธิ์ ทวนเหตุผลว่าง เปลี่ยนเหตุผล ส่งซ้ำ การขอข้ามบัญชี และสถานะรอบที่ไม่เข้าเงื่อนไข",
          "ให้ Admin อนุมัติหรือปฏิเสธ แล้วกลับมาดูสถานะ การเปิดสอบใหม่และผลจากใบสั่งซื้อหลังเปิด session ใหม่",
        ],
        expected: "คำร้องผูกข้อมูลเดียวทั้งสองฝั่ง ส่งซ้ำตามสัญญาโดยไม่เพิ่มคำร้อง/สิทธิ์ เริ่มรอบใหม่ได้เมื่ออนุมัติภายใต้ policy การอนุมัติคืนเงินแสดงสถานะตามธุรกรรมจริง",
      },
    ],
  },
];
