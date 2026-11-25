export type FutureDemoRecord = {
  subjectId: string;
  student: string;
  studentCode: string;
  grade: string;
  province: string;
  packageName: string;
  purchaseRef: string;
  requestId: string;
  requestReason: string;
  attemptId: string;
  submittedAt: string;
  duration: string;
  total: number;
  rank: string;
  partScores: { name: string; score: number; maximum: number }[];
  solutionTitle: string;
  solutionDuration: string;
  tutor: string;
  solutionFile: string;
};

export const futureDemoRecords: Record<string, FutureDemoRecord> = {
  tpat: {
    subjectId: "tpat1",
    student: "ณิชา วัฒนกุล",
    studentCode: "WB-690184",
    grade: "ม.6",
    province: "กรุงเทพมหานคร",
    packageName: "TPAT1 · แพ็กเกตครบทุกพาร์ท",
    purchaseRef: "MOCK-TPAT1-A-001",
    requestId: "REQ-MOCK-TPAT1-001",
    requestReason: "ขอสอบใหม่หลังอินเทอร์เน็ตขัดข้องระหว่างทำข้อสอบ",
    attemptId: "ATT-MOCK-TPAT1-A-001",
    submittedAt: "12 ส.ค. 2569 10:42",
    duration: "1 ชั่วโมง 36 นาที",
    total: 72.5,
    rank: "18/264",
    partScores: [
      { name: "วิเคราะห์ข้อมูลและเงื่อนไข", score: 24, maximum: 35 },
      { name: "เชื่อมโยงเหตุผล", score: 26, maximum: 35 },
      { name: "ประยุกต์ใช้ความรู้", score: 22.5, maximum: 30 },
    ],
    solutionTitle: "แนวคิดวิเคราะห์โจทย์ TPAT1 ชุด A",
    solutionDuration: "24:18 นาที",
    tutor: "ครูเมย์ · ติวเตรียมสอบความถนัดแพทย์",
    solutionFile: "TPAT1-set-A-answer-guide.pdf",
  },
  alevel: {
    subjectId: "alevel-1",
    student: "ปัณณวิชญ์ ศรีวัฒน์",
    studentCode: "WB-690237",
    grade: "ม.6",
    province: "เชียงใหม่",
    packageName: "A-Level คณิตศาสตร์ประยุกต์ 1 · แพ็กเกตครบทุกพาร์ท",
    purchaseRef: "MOCK-ALEVEL-MATH1-A-001",
    requestId: "REQ-MOCK-ALEVEL-MATH1-001",
    requestReason: "ขอสอบใหม่เนื่องจากอุปกรณ์หยุดทำงานระหว่างสอบ",
    attemptId: "ATT-MOCK-ALEVEL-MATH1-A-001",
    submittedAt: "14 ส.ค. 2569 13:18",
    duration: "2 ชั่วโมง 12 นาที",
    total: 68,
    rank: "42/318",
    partScores: [
      { name: "จำนวนและพีชคณิต", score: 18, maximum: 25 },
      { name: "การวัดและเรขาคณิต", score: 20, maximum: 30 },
      { name: "สถิติและความน่าจะเป็น", score: 30, maximum: 45 },
    ],
    solutionTitle: "เฉลย A-Level คณิตศาสตร์ประยุกต์ 1 ชุด A",
    solutionDuration: "31:05 นาที",
    tutor: "ครูต้น · ติวคณิตศาสตร์ระดับมัธยมปลาย",
    solutionFile: "alevel-math1-set-A-solution.pdf",
  },
  netsat: {
    subjectId: "netsat-1",
    student: "พิมพ์ชนก อินทร์คำ",
    studentCode: "WB-690291",
    grade: "ม.6",
    province: "ขอนแก่น",
    packageName: "NETSAT ภาษาไทย · แพ็กเกตครบทุกพาร์ท",
    purchaseRef: "MOCK-NETSAT-TH-A-001",
    requestId: "REQ-MOCK-NETSAT-TH-001",
    requestReason: "ขอให้ตรวจสอบเวลาสอบที่ระบบบันทึกไว้",
    attemptId: "ATT-MOCK-NETSAT-TH-A-001",
    submittedAt: "16 ส.ค. 2569 09:56",
    duration: "1 ชั่วโมง 18 นาที",
    total: 76.5,
    rank: "11/207",
    partScores: [
      { name: "การอ่านจับใจความ", score: 28, maximum: 35 },
      { name: "การใช้ภาษา", score: 24, maximum: 30 },
      { name: "การคิดวิเคราะห์", score: 24.5, maximum: 35 },
    ],
    solutionTitle: "เฉลย NETSAT ภาษาไทย ชุด A",
    solutionDuration: "19:42 นาที",
    tutor: "ครูอิง · ติวภาษาไทยและการอ่านวิเคราะห์",
    solutionFile: "netsat-thai-set-A-guide.pdf",
  },
};

export const managementImageGroups = [
  {
    id: "tgat",
    title: "ประเภทสอบ → ชุด → พาร์ท/แพ็กเกต · TGAT ชุด A",
    examples: [
      [
        "overview",
        "ภาพรวมชุด A",
        "ดูความพร้อมของชุดและงานที่ต้องทำต่อ",
        "Client ซื้อและสอบได้เมื่อชุดพร้อม · Full TGAT รวม TGAT1–3",
      ],
      [
        "content",
        "1 · ข้อสอบและเฉลย",
        "จัดการพาร์ท ไฟล์ข้อสอบ เฉลย และการตรวจคำตอบ",
        "ผูกไฟล์กับ TGAT1–3 · กำหนดจำนวนข้อและเวลาตามชุด",
      ],
      [
        "offers",
        "2 · รูปแบบการเปิดใช้",
        "กำหนดแพ็กเกต ราคา และสถานะที่ผู้เรียนเลือกซื้อ",
        "แพ็กเกต Full TGAT · 179 บาท · รวม TGAT1–3",
      ],
      [
        "access",
        "3 · สิทธิ์และคำร้อง",
        "ตรวจสิทธิ์จากรายการซื้อ และคำร้องสอบใหม่",
        "ตัวอย่างคำร้องของณิชา · ขอสอบใหม่หลังอินเทอร์เน็ตขัดข้องระหว่าง TGAT3",
      ],
      [
        "activity",
        "4 · การเข้าสอบ",
        "ติดตามการเริ่มสอบ การส่งข้อสอบ และสถานะการทำ",
        "ณิชาเริ่ม TGAT ชุด A แล้วขาดการเชื่อมต่อก่อนส่งคำตอบ",
      ],
      [
        "results",
        "5 · ผลสอบและ Ranking",
        "ตรวจคะแนนและจัดการการเผยแพร่ผลสอบ",
        "คะแนนและ Ranking จากข้อมูลที่บันทึกใน Browser นี้",
      ],
      [
        "solutions",
        "6 · สื่อเฉลย",
        "จัดการวิดีโอ เอกสาร และสิทธิ์เข้าถึงเฉลย",
        "ตัวอย่างวิดีโอ TGAT1 พร้อมข้อมูลติวเตอร์และ PDF",
      ],
    ],
  },
  {
    id: "tpat",
    title: "ประเภทสอบ → วิชาย่อย → ชุด → แพ็กเกต · TPAT1 ชุด A",
    examples: [
      [
        "overview",
        "ภาพรวมชุด A",
        "ดูความพร้อมของชุดและงานที่ต้องทำต่อ",
        "TPAT1–5 เป็นโครงสร้างอนาคต · Client ยังปิดบริการ",
      ],
      [
        "content",
        "1 · ข้อสอบและเฉลย",
        "จัดการเอกสารข้อสอบและเฉลยของวิชาย่อยและชุดนี้",
        "ไฟล์ข้อสอบรอเตรียม · กำหนดรายละเอียดก่อนเปิด",
      ],
      [
        "offers",
        "2 · รูปแบบการเปิดใช้",
        "กำหนดแพ็กเกต ราคา และสถานะของชุด A",
        "ยังไม่มีแพ็กเกตเปิดขาย · Client ยังเลือกไม่ได้",
      ],
      [
        "access",
        "3 · สิทธิ์และคำร้อง",
        "ตรวจสิทธิ์แพ็กเกตของผู้เรียนและรายการขอความช่วยเหลือ",
        "ยังไม่มีสิทธิ์ซื้อ TPAT1 จาก Client",
      ],
      [
        "activity",
        "4 · การเข้าสอบ",
        "ดูว่าใครเริ่มสอบ ส่งแล้ว หรือยังทำอยู่",
        "ยังไม่มีการสอบ TPAT1 จาก Client",
      ],
      [
        "results",
        "5 · ผลสอบและ Ranking",
        "ทบทวนผลก่อนเผยแพร่และดูอันดับผู้สอบ",
        "ยังไม่มีผลสอบ/Ranking TPAT1 จาก Client",
      ],
      [
        "solutions",
        "6 · สื่อเฉลย",
        "จัดการสื่อและเอกสารเฉลยของชุดสอบ",
        "ตัวอย่างสื่อเฉลย TPAT1 สำหรับโครงสร้างอนาคต",
      ],
    ],
  },
];

