import type { TesterSection } from "./checklist-types";

export const gatpatSections: readonly TesterSection[] = [
  {
    id: "gatpat-portal",
    title: "Web A · ผู้สมัคร GAT/PAT",
    cases: [
      {
        id: "A-01",
        title: "ค้นหา เปิดรายการสมัคร และตรวจสิทธิ์ของเจ้าของ",
        role: "ผู้สมัคร A/B แยก context",
        pages: ["/gatpat", "/gatpat/student/search", "/gatpat/student/search/[identifier]", "/gatpat/student/applications", "/gatpat/student/applications/[id]"],
        api: ["POST /api/gatpat/portal/search", "GET /api/gatpat/portal/search", "GET /api/gatpat/portal/applications/[id]"],
        steps: [
          "ค้นด้วยเลขหรือรหัสทดสอบที่มีหลายใบสมัคร ลองรูปแบบผิด รหัสหาไม่พบและสถานะค้นหาถี่ตามขีดจำกัดของระบบ",
          "เปิดหน้ารายการสมัครอีกครั้งในเบราว์เซอร์เดิมระหว่างที่ session ยังใช้งานได้ แล้วตรวจว่าระบบแสดงใบสมัครชุดเดิม",
          "ทวนวัน เวลา รอบ สนาม ที่อยู่ สถานะ ข้อมูลการสอบ/คะแนนที่ระบบมีและบาร์โค้ดเทียบกับใบสมัครจริง เปิดจาก context ใหม่และหลัง portal session หมดอายุ 15 นาที",
        ],
        expected: "แสดงเฉพาะใบสมัครของผู้ค้นหาและปกปิดเลขประจำตัวในผลค้นหา ผู้สมัครอีกคนเปิดรายละเอียดแทนไม่ได้ ประวัติเรียงตามปีและรอบ และข้อมูลที่ขาดแสดงสถานะตรงข้อมูลจริง",
      },
      {
        id: "A-02",
        title: "ส่งคำขอสละสิทธิ์รายใบสมัคร",
        role: "ผู้สมัคร / Staff",
        api: ["PATCH /api/gatpat/portal/applications/[id]/forfeit"],
        steps: [
          "เลือกใบสมัครที่สละสิทธิ์ได้ กรอกผู้ติดต่อ ที่อยู่ และเหตุผล ลองกรอกไม่ครบ ส่งซ้ำ จาก session อื่น และในช่วงปิด portal",
          "ตรวจคำขอจากหลังบ้าน แล้วเปลี่ยนสถานะตาม A-07 กลับมา reload ทั้งรายการสมัครและรายละเอียด",
        ],
        expected: "คำขอผูกเฉพาะใบสมัครที่เลือกและเกิดครั้งเดียว UI แสดงสถานะตาม Admin การปิดงานสำเร็จยกเลิกใบสมัครนั้นโดยใบอื่นยังคงเดิม",
      },
      {
        id: "A-03",
        title: "เปิด–ปิด portal และข้อมูลหน้าแรก",
        role: "ผู้เยี่ยมชม / Super Admin",
        api: ["GET /api/gatpat/portal/settings", "GET /api/gatpat/assets/[name]", "GET /uploads/settings-banners/[name]"],
        steps: [
          "เปิดหน้าค้นหาและรายละเอียดก่อนเปิด ตรงขอบเวลา ระหว่างเปิด และเมื่อปิดตาม Asia/Bangkok รวมกรณีไม่ตั้งเวลาและปิดด้วยสวิตช์",
          "เปลี่ยนประกาศ แบนเนอร์ทั้งสองตำแหน่งและลิงก์ติดต่อจาก A-08 แล้วเปิดใหม่ ตรวจรูปเดิมที่ยังอ้าง legacy URL ถ้ามี",
        ],
        expected: "การค้นหา อ่านใบสมัครและสละสิทธิ์ถูกจำกัดตามเวลาและสวิตช์ แบนเนอร์กับลิงก์ถูกจุด รูปที่ไม่มีอยู่แสดงสถานะตามเส้นทางไฟล์",
      },
    ],
  },
  {
    id: "gatpat-admin",
    title: "Web A · หลังบ้าน GAT/PAT",
    cases: [
      {
        id: "A-04",
        title: "Dashboard และรายชื่อ/ใบสมัครนักเรียน",
        role: "Viewer / Staff / Admin",
        pages: ["/gatpat/admin/dashboard", "/gatpat/admin/students", "/gatpat/admin/enrollments"],
        api: [
          "GET /api/gatpat/admin/dashboard", "GET /api/gatpat/admin/students",
          "DELETE /api/gatpat/admin/students/[id]", "GET /api/gatpat/admin/enrollments", "PATCH /api/gatpat/admin/enrollments/[id]/status",
        ],
        steps: [
          "กรองวันที่ ปี รอบ สนาม session และสถานะตามแต่ละหน้ารองรับ เทียบยอดใบสมัคร/เช็กอิน/ผล TGAT รายชั่วโมงและคำร้องกับข้อมูลจริง",
          "ค้นด้วยชื่อ เลขประจำตัว โรงเรียน อีเมลหรือโทรศัพท์ กรองแหล่งนำเข้าและรายการรอจับคู่สนาม เปิดหน้าถัดไปและรายละเอียด",
          "เปลี่ยนสถานะใบสมัครและซ่อนผู้สมัครทดสอบด้วย role ที่อนุญาต ทวนหน้า portal และประวัติหลัง reload",
        ],
        expected: "สถิติและรายการใช้ตัวกรองชุดเดียวกัน ใบสมัครเปลี่ยนสถานะเฉพาะรายการที่เลือก การซ่อนเป็น soft-delete และเก็บประวัติ เจ้าหน้าที่เห็นเฉพาะสิทธิ์ของ Web A",
      },
      {
        id: "A-05",
        title: "นำเข้าไฟล์ Preview, Apply และ Rollback",
        role: "Staff ผู้สร้าง Preview / Staff อีกคน / Admin",
        pages: ["/gatpat/admin/imports"],
        api: [
          "GET /api/gatpat/admin/imports", "POST /api/gatpat/admin/imports/preview",
          "GET /api/gatpat/admin/imports/previews/[id]/changes", "POST /api/gatpat/admin/imports/apply",
          "POST /api/gatpat/admin/imports/[id]/rollback",
        ],
        steps: [
          "นำเข้า XLSX/CSV ของสนาม Onsite และสอบจำลองทั้งแบบแยกและรวม ตรวจปี พ.ศ. 2500–2800 รอบ วันสอบ ค่า default และยอดเพิ่ม/แก้/ผิดพลาด ตรวจไฟล์เสีย ว่าง ผิดชนิดและเกินขนาด",
          "เทียบ Preview/รายการเปลี่ยนแปลงกับข้อมูลก่อน Apply ลองใช้ Preview จากคนละบัญชี หมดอายุ 24 ชม. และยืนยันซ้ำ หลัง Apply ตรวจประวัติ สนาม นักเรียนและใบสมัคร",
          "Rollback รอบที่ไม่มีการแก้ไขตามหลังด้วย Admin เทียบ before/after จาก journal ทวนรอบที่ถูกแก้ภายหลัง ไม่มี journal และ rollback ซ้ำ",
        ],
        expected: "Preview ไม่เปลี่ยนข้อมูลธุรกิจจริง Apply ใช้ Preview ที่ถูกเจ้าของและพร้อมใช้เพียงครั้งเดียว Import และ Rollback บันทึกประวัติครบและไม่ทับการแก้ไขภายหลัง",
      },
      {
        id: "A-06",
        title: "เปิด session และสแกน Check-in",
        role: "Check-in / Staff / Admin / Viewer",
        pages: ["/gatpat/admin/checkin"],
        api: ["GET /api/gatpat/admin/checkin/bootstrap", "POST /api/gatpat/admin/checkin/sessions", "POST /api/gatpat/admin/checkin/scan"],
        steps: [
          "Staff เปิด session สำหรับสนามเปิดใช้งานและรอบปัจจุบัน เปิดใหม่แล้วตรวจการปิด session เดิมของบัญชีนี้ ลองสแกนจาก role ที่รองรับ",
          "สแกนบาร์โค้ด 8 หลักของ fixture ที่ถูกต้อง สแกนซ้ำจากอีก station และลองรหัสผิด สนาม/รอบ/ปีผิด ใบสมัครยกเลิก และช่วงปิด Check-in",
        ],
        expected: "บันทึกครั้งเดียวต่อใบสมัครข้าม session ข้อมูลชื่อ สนาม เวลาและยอด Dashboard ตรงกัน Staff เปิด session ได้ Check-in สแกนได้ตามสิทธิ์ Viewer ใช้ action สแกนไม่ได้",
      },
      {
        id: "A-07",
        title: "จัดการคำขอสละสิทธิ์และส่งออก",
        role: "Staff/Admin / ผู้สมัคร",
        pages: ["/gatpat/admin/forfeit-requests"],
        api: ["GET /api/gatpat/admin/forfeit-requests", "PATCH /api/gatpat/admin/forfeit-requests/[id]"],
        steps: [
          "ค้นตามผู้สมัคร รหัส เหตุผลและสนาม กรองสถานะ/หมวด เปิดรายละเอียดและส่งออก Excel เทียบรายการหลังกรอง",
          "เปลี่ยนเป็นกำลังดำเนินการแล้วเป็นสำเร็จ ตรวจผู้ดำเนินการ เวลา และเจ้าของใบสมัครจาก portal หลังเปิดใหม่",
        ],
        expected: "Excel ตรงตัวกรอง เมื่อสำเร็จสถานะใบสมัครที่ผูกเปลี่ยนเป็น CANCELLED ในธุรกรรมเดียว ใบสมัครอื่นคงสถานะเดิม",
      },
      {
        id: "A-08",
        title: "ตั้งค่าเวลา สวิตช์ และแบนเนอร์",
        role: "Staff / Admin / Super Admin",
        pages: ["/gatpat/admin/settings"],
        api: ["GET /api/gatpat/admin/settings", "PATCH /api/gatpat/admin/settings", "POST /api/gatpat/admin/settings/banner"],
        steps: [
          "แก้สวิตช์ portal/Check-in ข้อความ ลิงก์ Google Drive, Facebook, LINE OA และเวลาเปิดปิด ทวนเวลาสลับกันและ role ที่เปลี่ยนเวลาไม่ได้",
          "อัป JPEG/PNG/WebP ภายใน 5 MB เปลี่ยนทั้งหน้าค้นหาและหน้ารายละเอียด ลองรูปผิดชนิด/ใหญ่เกินแล้วเปิดหน้าผู้สมัครใหม่",
        ],
        expected: "เฉพาะ Super Admin เปลี่ยนช่วงเวลาได้ เวลาเปิดต้องก่อนปิด รูปใหม่อยู่ตำแหน่งที่เลือกและค่าก่อนหน้าคงอยู่เมื่อคำขอถูกปฏิเสธ",
      },
      {
        id: "A-09",
        title: "บัญชีเจ้าหน้าที่และคู่มือ",
        role: "Admin / Super Admin / Staff / Check-in / Viewer",
        pages: ["/gatpat/admin/users", "/gatpat/admin/manual"],
        api: ["GET /api/gatpat/admin/users", "POST /api/gatpat/admin/users", "PATCH /api/gatpat/admin/users/[id]"],
        steps: [
          "เพิ่มบัญชีทดสอบ แก้ชื่อ อีเมล รหัสผ่าน role และเปิดปิด membership ลองอีเมลซ้ำ แก้ role ตัวเองและปิด Super Admin คนสุดท้าย",
          "เทียบเมนูและ API แต่ละ role เปิดจาก session เดิมและ session ใหม่ ตรวจคู่มือและการออกจากระบบ",
        ],
        expected: "บัญชีซ้ำถูกปฏิเสธ Admin จัดการ Super Admin ไม่ได้ ต้องมี Super Admin ที่ใช้งานได้อย่างน้อยหนึ่งคน การปิด Web A ไม่ให้สิทธิ์ Web B เพิ่ม และคู่มืออ้าง flow ที่เปิดได้",
      },
    ],
  },
];
