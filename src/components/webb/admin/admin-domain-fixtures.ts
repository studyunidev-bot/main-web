import { WEBB_PRODUCTS } from "../data";
import { getExamPlan, getExamResponseDetails } from "../exam-documents";
import type { DemoProduct, DemoExamSectionSetting, DemoAnswerScoringRule, DemoExamSet, DemoTicket, DemoAttempt, DemoAdmin, DemoLog, DemoSolution, DemoWebhookEvent } from "./admin-domain-types";

export const initialProducts: DemoProduct[] = WEBB_PRODUCTS.map((p, i) => ({
  id: p.id,
  name: p.name,
  parts: p.parts,
  price: p.id === "tgat-full" ? 179 : p.price,
  payPrice: ({ tgat1: 110, tgat2: 110, tgat3: 110, tgat23: 198, "tgat-full": 197 } as Record<string, number>)[p.id] ?? p.price,
  status: p.id === "tgat-full" ? "เปิดขาย" : "ปิดขาย",
  version: `TGAT-2026.${i + 1}`,
  trial: i === 0,
  contentStatus: p.id === "tgat-full" ? "เผยแพร่" : "Draft",
  sectionIds: getExamPlan(p.id, "A").sections.map((section) => section.id),
}));
export const initialExamSectionSettings: DemoExamSectionSetting[] = getExamPlan(
  "tgat-full",
  "A",
).sections.map((section) => ({
  id: section.id,
  title: section.title,
  questionCount: section.questionCount,
  durationMinutes: section.durationMinutes,
  choiceCount: section.choiceCount,
  scoreMaximum: 100,
  responseMode:
    section.id === "tgat3"
      ? "คำตอบหลายรูปแบบ · มีคะแนนบางส่วน"
      : `ปรนัยคำตอบเดียว · ${section.choiceCount} ตัวเลือก`,
}));
export function defaultAnswerScoringRules(
  productId: string,
  questionCount: number,
  sections: {
    id: string;
    answerIndexStart: number;
    questionCount: number;
    questionStart?: number;
    durationMinutes?: number;
    choiceCount?: number;
  }[] = [],
): DemoAnswerScoringRule[] {
  const plan = {
    sections: sections as ReturnType<typeof getExamPlan>["sections"],
    questionCount,
    durationMinutes: sections.reduce(
      (sum, section) => sum + (section.durationMinutes || 0),
      0,
    ),
    hasSuppliedExam: true,
    sourceSet: "04" as const,
  };
  return Array.from({ length: questionCount }, (_, index) => {
    const responseType =
      productId === "tgat3"
        ? getExamResponseDetails(getExamPlan("tgat3", "A"), index).responseType
        : getExamResponseDetails(plan, index).responseType;
    const maxScore = 1;
    return {
      responseType,
      maxScore,
      partialScore: responseType === "multiple" ? 0.25 : 0,
    };
  });
}
export const initialExamSets: DemoExamSet[] = initialProducts.map((product) => ({
  id: product.id + ":A",
  productId: product.id,
  name: "A",
  version: product.version,
  contentStatus: product.contentStatus || "Draft",
  questionCount: getExamPlan(product.id, "A").questionCount,
}));
export const initialTickets: DemoTicket[] = [{
  id: "TKT-2570-0001",
  student: "วริศรา รุ่งเรือง",
  username: "varisara",
  product: "Full TGAT · ชุด A",
  productId: "tgat-full",
  purchaseRef: "DO-2570-0007",
  examSet: "A",
  reason: "อินเทอร์เน็ตขัดข้องระหว่างทำ TGAT3 ระบบส่งคำตอบไม่ครบ ขอเปิดสอบใหม่ตามสิทธิ์รายการซื้อ",
  date: "2026-10-06 11:42",
  status: "รอตรวจสอบ",
}];
export const initialAttempts: DemoAttempt[] = [
  {
    id: "ATT-001",
    student: "สมชาย ศิริกุล",
    product: "Full TGAT · ชุด A",
    started: "2026-07-15 09:10",
    status: "ส่งแล้ว",
    score: "60.7 / 100",
  },
  {
    id: "ATT-002",
    student: "ณิชา วัฒนกุล",
    product: "Full TGAT · ชุด A",
    started: "2026-10-04 13:00",
    status: "ส่งแล้ว",
    score: "71.2 / 100",
  },
  {
    id: "ATT-003",
    student: "ธนกร พิพัฒน์กุล",
    product: "Full TGAT · ชุด A",
    started: "2026-10-03 10:00",
    status: "ส่งแล้ว",
    score: "58.3 / 100",
  },
  {
    id: "ATT-004",
    student: "พิมพ์ชนก สุขใจ",
    product: "Full TGAT · ชุด A",
    started: "2026-10-02 15:00",
    status: "ส่งแล้ว",
    score: "66.5 / 100",
  },
  {
    id: "ATT-005",
    student: "วริศรา รุ่งเรือง",
    username: "varisara",
    product: "Full TGAT · ชุด A",
    started: "2026-10-06 11:05",
    status: "ผิดปกติ",
    score: "—",
    events: [
      { time: "2026-10-06 11:05", action: "เริ่มสอบ", detail: "TGAT ชุด A · TGAT3" },
      { time: "2026-10-06 11:38", action: "การเชื่อมต่อขาดหาย", detail: "ส่งคำตอบไม่ครบ · บันทึกสถานะผิดปกติ" },
    ],
  },
];
export const initialAdmins: DemoAdmin[] = [
  {
    id: "ADM-001",
    name: "ผู้ดูแลระบบ",
    email: "admin@example.test",
    role: "Super Admin",
    status: "ใช้งาน",
  },
  {
    id: "ADM-002",
    name: "ทีมเนื้อหา",
    email: "content@example.test",
    role: "Content",
    status: "ใช้งาน",
  },
  {
    id: "ADM-003",
    name: "ทีมช่วยเหลือ",
    email: "support@example.test",
    role: "Support",
    status: "ใช้งาน",
  },
  {
    id: "ADM-004",
    name: "ทีมการเงิน",
    email: "finance@example.test",
    role: "Finance",
    status: "ใช้งาน",
  },
];
export const initialLogs: DemoLog[] = [
  {
    time: "2026-10-05 09:20",
    actor: "ผู้ดูแลระบบ",
    action: "เข้าสู่ระบบ",
    target: "Web B Admin",
  },
  {
    time: "2026-10-04 15:13",
    actor: "ทีมช่วยเหลือ",
    action: "ตรวจสอบสิทธิ์หลังชำระเงิน",
    target: "DO-2570-0002",
  },
  {
    time: "2026-10-04 13:05",
    actor: "ทีมการเงิน",
    action: "ตรวจสอบ Webhook",
    target: "DO-2570-0002",
  },
];
export const initialWebhookEvents: DemoWebhookEvent[] = [
  {
    id: "EVT-001",
    order: "DO-2570-0001",
    type: "payment.succeeded",
    status: "ประมวลผลแล้ว",
    received: "2026-10-05 09:02",
  },
  {
    id: "EVT-002",
    order: "DO-2570-0002",
    type: "payment.succeeded",
    status: "ประมวลผลแล้ว",
    received: "2026-10-04 12:57",
  },
  {
    id: "EVT-003",
    order: "DO-2570-0004",
    type: "payment.succeeded",
    status: "ประมวลผลแล้ว",
    received: "2026-10-02 11:20",
  },
  {
    id: "EVT-004",
    order: "DO-2570-0006",
    type: "payment.pending",
    status: "รอดำเนินการ",
    received: "2026-10-05 10:20",
  },
];
export const initialSolutions: DemoSolution[] = [
  {
    id: "SOL-001",
    name: "tgat1-set-04.pdf",
    product: "Full TGAT · ชุด A",
    productId: "tgat-full",
    examSet: "A",
    kind: "PDF",
    access: "หลังส่งข้อสอบ",
    active: true,
  },
  {
    id: "SOL-002",
    name: "tgat2-set-04.pdf",
    product: "TGAT2 · ชุด A",
    productId: "tgat2",
    examSet: "A",
    kind: "PDF",
    access: "หลังส่งข้อสอบ",
    active: true,
  },
  {
    id: "SOL-003",
    name: "tgat3-set-04.pdf",
    product: "Full TGAT · ชุด A",
    productId: "tgat-full",
    examSet: "A",
    kind: "PDF",
    access: "หลังส่งข้อสอบ",
    active: true,
  },
  {
    id: "SOL-004",
    name: "วิดีโอเฉลย · 32:10 นาที",
    product: "Full TGAT · ชุด A",
    productId: "tgat-full",
    examSet: "A",
    kind: "Video",
    access: "หลังส่งข้อสอบ",
    active: true,
    questionNumber: 1,
    duration: "32:10",
    summary:
      "สรุปประเด็นเฉลย · วิดีโอนี้อธิบายแนวคิดและวิธีวิเคราะห์โจทย์ของหัวข้อนี้ พร้อมเทคนิคการตัดตัวเลือก",
    tutor: "ติวเตอร์แมว",
    tutorCredential: "ครุศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย · ประสบการณ์สอน 5 ปี",
    tutorBio: "ติวเตรียมสอบ TGAT และแนะนำเทคนิควิเคราะห์โจทย์",
    pdfName: "ดาวน์โหลดเอกสารเฉลย (PDF)",
    social: "ช่องทางติดตาม",
  },
  {
    id: "SOL-005",
    name: "วิดีโอเฉลย TGAT2 · 28:45 นาที",
    product: "TGAT2 · ชุด A",
    productId: "tgat2",
    examSet: "A",
    kind: "Video",
    access: "หลังส่งข้อสอบ",
    active: true,
  },
  {
    id: "SOL-006",
    name: "วิดีโอเฉลย TGAT3 · 25:30 นาที",
    product: "Full TGAT · ชุด A",
    productId: "tgat-full",
    examSet: "A",
    kind: "Video",
    access: "หลังส่งข้อสอบ",
    active: true,
  },
];

