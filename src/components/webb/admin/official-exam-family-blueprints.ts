/** Official names and hierarchy only. Counts, timing, prices, questions and answers are intentionally omitted. */
export const OFFICIAL_EXAM_FAMILY_BLUEPRINTS = [
  {
    code: "TPAT",
    name: "TPAT",
    description: "เลือกดูรายวิชาและชุดข้อสอบ TPAT ที่เปิดรับสมัคร",
    legacyDescription: "โครงสร้างรายวิชาอ้างอิง MyTCAS: https://www.mytcas.com/blueprint/ และ https://www.mytcas.com/faq/2/; สร้างชุดสอบและ Parts ตามข้อมูลที่ผู้ดูแลตรวจสอบแล้ว",
    groups: [{
      code: "TPAT2",
      name: "TPAT2 ความถนัดศิลปกรรมศาสตร์",
      description: "แบ่งเป็น TPAT21 ทัศนศิลป์, TPAT22 ดนตรี และ TPAT23 นาฏศิลป์",
      subjects: [
        { code: "TPAT21", name: "TPAT21 ทัศนศิลป์", description: "MyTCAS ระบุเป็นส่วนหนึ่งของ TPAT2" },
        { code: "TPAT22", name: "TPAT22 ดนตรี", description: "MyTCAS ระบุเป็นส่วนหนึ่งของ TPAT2" },
        { code: "TPAT23", name: "TPAT23 นาฏศิลป์", description: "MyTCAS ระบุเป็นส่วนหนึ่งของ TPAT2" },
      ],
    }],
    subjects: [
      { code: "TPAT1", name: "TPAT1 ความถนัดแพทย์", description: "MyTCAS ระบุการสมัคร TPAT1 แยกจาก TPAT2–5; ยังไม่ระบุโครงสร้างข้อสอบในข้อมูลตั้งต้นนี้" },
      { code: "TPAT3", name: "TPAT3 ความถนัดด้านวิทยาศาสตร์ เทคโนโลยี และวิศวกรรมศาสตร์", description: "อ้างอิงโครงสร้าง MyTCAS; กำหนด Parts และชนิดคำตอบใน Draft ตามต้นฉบับที่ตรวจสอบ" },
      { code: "TPAT4", name: "TPAT4 ความถนัดทางสถาปัตยกรรม", description: "อ้างอิงโครงสร้าง MyTCAS; กำหนด Parts และชนิดคำตอบใน Draft ตามต้นฉบับที่ตรวจสอบ" },
      { code: "TPAT5", name: "TPAT5 ความถนัดครุศาสตร์-ศึกษาศาสตร์", description: "อ้างอิงโครงสร้าง MyTCAS; กำหนด Parts และชนิดคำตอบใน Draft ตามต้นฉบับที่ตรวจสอบ" },
    ],
  },
  {
    code: "ALEVEL",
    name: "A-Level",
    description: "เลือกดูรายวิชาและชุดข้อสอบ A-Level ที่เปิดรับสมัคร",
    legacyDescription: "รายวิชาและรหัสอ้างอิง MyTCAS: https://www.mytcas.com/blueprint/; รูปแบบคำตอบและ Parts ต้องตั้งแยกตาม Blueprint ของแต่ละวิชา",
    groups: [{
      code: "ALEVEL_SUBJECTS",
      name: "รายวิชา A-Level",
      description: "รายชื่อรายวิชาตามหน้า Blueprint ของ MyTCAS",
      subjects: [
        { code: "61", name: "A-Level 61 Math1 วิชาคณิตศาสตร์ประยุกต์ 1", description: "MyTCAS ระบุทั้งปรนัย 5 ตัวเลือกและระบายคำตอบตัวเลข" },
        { code: "62", name: "A-Level 62 Math2 วิชาคณิตศาสตร์ประยุกต์ 2", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "63", name: "A-Level 63 Sci วิทยาศาสตร์ประยุกต์", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "64", name: "A-Level 64 Phy วิชาฟิสิกส์", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "65", name: "A-Level 65 Chem วิชาเคมี", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "66", name: "A-Level 66 Bio วิชาชีววิทยา", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "70", name: "A-Level 70 Soc สังคมศึกษา", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "81", name: "A-Level 81 Thai ภาษาไทย", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "82", name: "A-Level 82 Eng ภาษาอังกฤษ", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "83", name: "A-Level 83 Fra ภาษาฝรั่งเศส", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "84", name: "A-Level 84 Deu ภาษาเยอรมัน", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "85", name: "A-Level 85 Jpn ภาษาญี่ปุ่น", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "86", name: "A-Level 86 Kor ภาษาเกาหลี", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "87", name: "A-Level 87 Chn ภาษาจีน", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "88", name: "A-Level 88 Bal ภาษาบาลี", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
        { code: "89", name: "A-Level 89 Esp ภาษาสเปน", description: "รูปแบบเนื้อหาและคำตอบให้ตั้งตาม Blueprint ที่ตรวจสอบก่อนสร้างข้อสอบ" },
      ],
    }],
    subjects: [],
  },
  {
    code: "NETSAT",
    name: "NETSAT",
    description: "เลือกดูรายวิชาและชุดข้อสอบ NETSAT ที่เปิดรับสมัคร",
    legacyDescription: "รายวิชาและกลุ่มอ้างอิง Blueprint มหาวิทยาลัยขอนแก่น: https://netsat.kku.ac.th/home/blueprint/; ไม่เติมจำนวนข้อและรูปแบบคำตอบที่หน้าแหล่งข้อมูลไม่ได้ยืนยัน",
    groups: [
      {
        code: "GENERAL_LITERACY",
        name: "ความฉลาดรู้ทั่วไป",
        description: "ตาม Blueprint NETSAT มหาวิทยาลัยขอนแก่น",
        subjects: [
          { code: "THAI", name: "ภาษาไทย", description: "วิชาความฉลาดรู้ทั่วไปด้านภาษา" },
          { code: "ENGLISH", name: "ภาษาอังกฤษ", description: "วิชาความฉลาดรู้ทั่วไปด้านภาษา" },
          { code: "MATH", name: "คณิตศาสตร์", description: "วิชาความฉลาดรู้ทั่วไปด้านคณิตศาสตร์" },
        ],
      },
      {
        code: "SPECIFIC_LITERACY",
        name: "ความฉลาดรู้เฉพาะด้าน",
        description: "ตาม Blueprint NETSAT มหาวิทยาลัยขอนแก่น",
        subjects: [
          { code: "SCI_TECH", name: "วิทยาศาสตร์ และเทคโนโลยี", description: "วิชาความฉลาดรู้เฉพาะด้าน" },
          { code: "PHYSICS", name: "ฟิสิกส์", description: "วิชาความฉลาดรู้เฉพาะด้าน" },
          { code: "CHEMISTRY", name: "เคมี", description: "วิชาความฉลาดรู้เฉพาะด้าน" },
          { code: "BIOLOGY", name: "ชีววิทยา", description: "วิชาความฉลาดรู้เฉพาะด้าน" },
        ],
      },
    ],
    subjects: [],
  },
] as const;

export function resolveExamFamilyDescription(code: string, description: string | null) {
  const familyCode = code.toUpperCase().replaceAll("-", "");
  const blueprint = OFFICIAL_EXAM_FAMILY_BLUEPRINTS.find((entry) => entry.code === familyCode);
  if (blueprint && description === blueprint.legacyDescription) return blueprint.description;
  return description;
}

