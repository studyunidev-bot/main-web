import type { TesterSection } from "./checklist-types";
import { gatpatSections } from "./gatpat-checklist";
import { webbAdminSections } from "./webb-admin-checklist";
import { webbStudentSections } from "./webb-student-checklist";

export const testerSections: readonly TesterSection[] = [
  {
    id: "platform",
    title: "ระบบกลางและการเข้าถึง",
    cases: [
      {
        id: "SYS-01",
        title: "หน้าเลือกบริการ เส้นทางเดิม และลิงก์ที่หาไม่พบ",
        role: "ผู้เยี่ยมชม / Student ที่เข้าสู่ระบบ",
        pages: ["/", "/[lang]", "/th", "/en", "/ja", "/zh", "/gatpat/student/search", "/gatpat/student/search/[identifier]", "/gatpat/student/applications"],
        steps: [
          "เข้าหน้าหลักจากเบราว์เซอร์สะอาด เปิดทั้งสองบริการและย้อนกลับ ลองเส้นทางภาษา ลิงก์เดิมของ Web A และ path ย่อยที่ไม่มีจริงภายใต้ /webb",
          "เปิดหน้าแรกจาก context ที่มี Student session และตรวจปลายทางตาม session guard จากนั้นตรวจเมนู ลิงก์ตรง และ focus ด้วยคีย์บอร์ดที่จอ 402px และ 1440px",
        ],
        expected: "ปุ่มแต่ละบริการเข้า Web A หรือ Web B ถูกระบบ เส้นทางเดิมพาไป Web A ตาม rewrite เส้นทางภาษาที่รองรับโหลดได้ หน้าไม่พบแสดง 404 และ session ที่ใช้งานอยู่พาไปปลายทางตามกติกา",
      },
      {
        id: "SYS-02",
        title: "เข้าสู่ระบบเจ้าหน้าที่และปลายทางตามสิทธิ์",
        role: "Guest / Web A และ Web B คนละ membership / บัญชีระงับ",
        pages: ["/auth/sign-in", "/auth/access-denied", "/admins", "/tester"],
        api: ["GET /api/auth/[...nextauth]", "POST /api/auth/[...nextauth]"],
        steps: [
          "เปิดโดยตรงจาก Guest ลองข้อมูลเข้าสู่ระบบผิด แล้วใช้บัญชีแต่ละบทบาทเปิดหน้าเดิมและตรวจ session, callback, sign-out และ reload",
          "เปิด /tester จาก Guest แล้วตามลิงก์ไปหลังบ้านทั้งสองระบบ ทวนสิทธิ์ด้วยบัญชีมีสอง membership และบัญชีถูกปิดสิทธิ์",
        ],
        expected: "Guest เปิด /tester ได้ทันที เมื่อเปิดหน้าหลังบ้านระบบตรวจ session และสิทธิ์ของแต่ละ site ผู้ไม่มี session ได้หน้าเข้าสู่ระบบ ส่วนบัญชีไม่มีสิทธิ์ได้หน้าแจ้งปฏิเสธตามกติกาของปลายทาง",
      },
      {
        id: "SYS-03",
        title: "ความสมบูรณ์ของข้อมูล การโหลด และการนำขึ้นระบบ",
        role: "QA / ผู้ดูแลสภาพแวดล้อม",
        steps: [
          "บันทึก revision, build, origin, ชื่อฐาน/สคีมาและที่เก็บไฟล์ ตรวจ migration แบบอ่านอย่างเดียว แล้วทวนสายงานหลักบน Production build ที่ต่อ UAT",
          "แยกทดสอบ loading, response ว่างจริง, API/DB/storage ผิดพลาด และลองใหม่หลังฟื้น ทวน Write ที่สำคัญด้วย ID เดิมและเช็กจากอีก session",
          "ตรวจ response สำหรับ session และไฟล์ส่วนตัว การอ่านข้ามบัญชี และข้อมูลใน export, screenshot และ log ด้วยบัญชีและข้อมูลทดสอบเท่านั้น",
        ],
        expected: "หน้าจอแยก loading/empty/error และไม่แทนด้วยข้อมูลธุรกิจจำลอง ความล้มเหลวระบุได้โดยไม่เปิดข้อมูลลับ การบันทึกตรง Browser → API → PostgreSQL/ไฟล์ → Reload และสภาพแวดล้อม release ผ่านเกณฑ์เฉพาะที่เปิดใช้จริง",
      },
    ],
  },
  ...gatpatSections,
  ...webbStudentSections,
  ...webbAdminSections,
];
