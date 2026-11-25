import { withMockBusinessLock } from "./mock-business-lock";
import { authorizeCanonicalRetry } from "./student/retry-command";
import { attachOrderIdentity, purchaseIdentity, newMockId } from "./student/canonical-identity";
import { projectPaymentEvent } from "./admin/payment-projection";
import { WEBB_PRODUCTS, formatThaiDateTime } from "./data";
import { readMockValue, writeMockValue } from "./mock-storage";
import { isWebbLiveMode } from "./webb-runtime-mode.ts";
import { readPublication } from "./mock-publication";
import { createExamVersionSnapshot, isExamVersionSnapshot, type ExamVersionSnapshot } from "./student/exam-version-snapshot";
import { evaluateCatalogOffer } from "./student/catalog-readiness";
import { getExamPlan } from "./exam-documents";
import { readCatalog } from "./webb-exam-catalog-data";
import { isValidTgat3ScoringRule } from "./tgat3-scoring";

export type DemoStudentProfile = {
  id?: string;
  username: string;
  password?: string;
  citizenId: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  province: string;
  school: string;
  education: string;
};

export type DemoPurchase = {
  studentId?: string;
  id?: string;
  orderId?: string;
  ref: string;
  productId: string;
  subjectTitle?: string;
  offerId?: string;
  examSet?: string;
  examSetId?: string;
  catalogSetId?: string;
  version?: string;
  examSnapshot?: ExamVersionSnapshot;
  amount: number;
  baseAmount: number;
  payment: string;
  purchasedAt: string;
  purchasedAtIso?: string;
  receipt: string;
  profileSnapshot: Omit<DemoStudentProfile, "password">;
  examStatus: "available" | "in-progress" | "submitted" | "interrupted";
  attempts: number;
  orderRef?: string;
  paymentStatus?: "paid" | "refunded";
  revoked?: boolean;
  latestAttempt?: {
    id: string;
    attemptRef: string;
    status: string;
    startedAt: string;
    submittedAt?: string | null;
  };
};

export type DemoOrderStatus = "รอชำระ" | "สำเร็จ" | "หมดอายุ" | "ยกเลิก" | "ไม่สำเร็จ" | "คืนเงินแล้ว";
export type DemoOrderItem = { productId: string; offerId?: string; examSet?: string; examSetId?: string; catalogSetId?: string; version?: string; examSnapshot?: ExamVersionSnapshot; baseAmount: number; amount: number };
/** Browser checkout record; Admin table rows are a separate projection. */
export type ClientOrder = {
  studentId?: string;
  id?: string;
  ref: string;
  profileSnapshot: Omit<DemoStudentProfile, "password">;
  items: DemoOrderItem[];
  amount: number;
  method: string;
  status: DemoOrderStatus;
  createdAt: string;
  expiresAt: number;
  paidAt?: string;
};
export type DemoOrder = ClientOrder;

export type DemoProductSettings = {
  id: string;
  price: number;
  payPrice: number;
  status: "เปิดขาย" | "ปิดขาย";
  version: string;
  trial: boolean;
};

export type DemoEmail = {
  id: string;
  to: string;
  subject: string;
  preview: string;
  sentAt: string;
};

export type DemoRankingResult = {
  id?: string;
  studentId?: string;
  attemptId?: string;
  username: string;
  email: string;
  student: string;
  grade: string;
  province: string;
  productId: string;
  version: string;
  score: number;
  submittedAt: number;
  examSet?: string;
};

export type SocialSettings = {
  lineId: string;
  lineUrl: string;
  facebookUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
  shopeeUrl: string;
  supportEmail: string;
};

import type { WebBHomeSettings } from "./webb-home-settings-contract";
export type { WebBHomeBenefit, WebBHomeSettings } from "./webb-home-settings-contract";

export const DEMO_ACCOUNT_KEY = "webb-demo-account";
export const DEMO_STUDENTS_KEY = "webb-demo-students";
export const DEMO_PURCHASES_KEY = "webb-demo-purchases";
export const DEMO_EMAILS_KEY = "webb-demo-emails";
export const DEMO_SOCIALS_KEY = "webb-demo-socials";
export const DEMO_PROFILE_KEY = "webb-demo-profile";
export const DEMO_AUTH_KEY = "webb-demo-student-auth";
export const DEMO_RANKINGS_KEY = "webb-demo-ranking-results";
export const DEMO_ORDERS_KEY = "webb-demo-orders";
export const DEMO_SALES_OPEN_KEY = "webb-demo-sales-open";
export const DEMO_LAST_ORDER_KEY = "webb-demo-order";
export const DEMO_AVATAR_KEY = "webb-demo-avatar";
export const WEBB_HOME_SETTINGS_KEY = "webb-admin-mock:home-page-settings";
const ADMIN_MOCK_PREFIX = "webb-admin-mock:";
const LEGACY_ADMIN_DEMO_PREFIX = "webb-admin-demo:";

function adminMockStorageKey(key: string) {
  return `${ADMIN_MOCK_PREFIX}${key}`;
}

function legacyAdminDemoKey(key: string) {
  return `${LEGACY_ADMIN_DEMO_PREFIX}${key}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isDemoStudentProfile(value: unknown): value is DemoStudentProfile {
  return (
    isRecord(value) &&
    typeof value.username === "string" &&
    typeof value.citizenId === "string" &&
    typeof value.firstName === "string" &&
    typeof value.lastName === "string" &&
    typeof value.phone === "string" &&
    typeof value.email === "string" &&
    typeof value.province === "string" &&
    typeof value.school === "string" &&
    typeof value.education === "string"
  );
}

export function isDemoPurchase(value: unknown): value is DemoPurchase {
  return (
    isRecord(value) &&
    (value.id === undefined || typeof value.id === "string") &&
    (value.orderId === undefined || typeof value.orderId === "string") &&
    (value.examSnapshot === undefined || isExamVersionSnapshot(value.examSnapshot)) &&
    typeof value.ref === "string" &&
    typeof value.productId === "string" &&
    (value.examSnapshot === undefined || isExamVersionSnapshot(value.examSnapshot)) &&
    typeof value.amount === "number" &&
    Number.isFinite(value.amount) &&
    typeof value.baseAmount === "number" &&
    Number.isFinite(value.baseAmount) &&
    typeof value.payment === "string" &&
    typeof value.purchasedAt === "string" &&
    typeof value.receipt === "string" &&
    isRecord(value.profileSnapshot) &&
    typeof value.profileSnapshot.username === "string" &&
    typeof value.profileSnapshot.firstName === "string" &&
    typeof value.profileSnapshot.lastName === "string" &&
    typeof value.profileSnapshot.email === "string" &&
    ["available", "in-progress", "submitted", "interrupted"].includes(
      String(value.examStatus),
    ) &&
    typeof value.attempts === "number"
  );
}

export function isDemoOrderItem(value: unknown): value is DemoOrderItem {
  return (
    isRecord(value) &&
    typeof value.productId === "string" &&
    typeof value.baseAmount === "number" &&
    Number.isFinite(value.baseAmount) &&
    typeof value.amount === "number" &&
    Number.isFinite(value.amount)
  );
}

export function isClientOrder(value: unknown): value is ClientOrder {
  return (
    isRecord(value) &&
    (value.id === undefined || typeof value.id === "string") &&
    typeof value.ref === "string" &&
    isRecord(value.profileSnapshot) &&
    typeof value.profileSnapshot.username === "string" &&
    Array.isArray(value.items) &&
    value.items.every(isDemoOrderItem) &&
    typeof value.amount === "number" &&
    Number.isFinite(value.amount) &&
    typeof value.method === "string" &&
    ["รอชำระ", "สำเร็จ", "หมดอายุ", "ยกเลิก", "ไม่สำเร็จ", "คืนเงินแล้ว"].includes(
      String(value.status),
    ) &&
    typeof value.createdAt === "string" &&
    typeof value.expiresAt === "number" &&
    Number.isFinite(value.expiresAt)
  );
}

export function isDemoRankingResult(value: unknown): value is DemoRankingResult {
  return (
    isRecord(value) &&
    typeof value.username === "string" &&
    typeof value.email === "string" &&
    typeof value.student === "string" &&
    typeof value.grade === "string" &&
    typeof value.province === "string" &&
    typeof value.productId === "string" &&
    typeof value.version === "string" &&
    typeof value.score === "number" &&
    Number.isFinite(value.score) &&
    typeof value.submittedAt === "number" &&
    Number.isFinite(value.submittedAt)
  );
}

export function isDemoEmail(value: unknown): value is DemoEmail {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.to === "string" &&
    typeof value.subject === "string" &&
    typeof value.preview === "string" &&
    typeof value.sentAt === "string"
  );
}

export type SavedExamAttemptRecord = {
  attemptId?: string;
  retryRequestId?: string;
  version?: string;
  examSnapshot?: ExamVersionSnapshot;
  status?: "available" | "authorized" | "in-progress" | "submitted" | "timeout" | "interrupted";
  startedAt?: number;
  deadlineAt?: number;
  score?: number;
  answeredCount?: number;
  answers?: Record<string, string | string[]>;
};

export function isSavedExamAttemptRecord(value: unknown): value is SavedExamAttemptRecord {
  return (
    isRecord(value) &&
    (value.status === undefined ||
      ["available", "authorized", "in-progress", "submitted", "timeout", "interrupted"].includes(
        String(value.status),
      )) &&
    (value.examSnapshot === undefined || isExamVersionSnapshot(value.examSnapshot)) &&
    (value.startedAt === undefined ||
      (typeof value.startedAt === "number" && Number.isFinite(value.startedAt))) &&
    (value.deadlineAt === undefined ||
      (typeof value.deadlineAt === "number" && Number.isFinite(value.deadlineAt))) &&
    (value.score === undefined ||
      (typeof value.score === "number" && Number.isFinite(value.score)))
  );
}

export function readSavedExamAttempt(key: string): SavedExamAttemptRecord | null {
  const saved = safeRead<unknown>(key, null);
  return isSavedExamAttemptRecord(saved) ? saved : null;
}

export function readSavedExamAnswers(
  key: string,
): Record<string, string | string[]> | null {
  const saved = safeRead<unknown>(key, null);
  if (!isRecord(saved)) return null;
  const entries = Object.entries(saved).filter(
    ([, val]) =>
      typeof val === "string" ||
      (Array.isArray(val) && val.every((item) => typeof item === "string")),
  ) as [string, string | string[]][];
  return Object.fromEntries(entries);
}

export type DemoLastOrderSummary = {
  ref: string;
  product: string;
  amount: number;
  payment: string;
  date?: string;
  status: string;
};

export function readDemoLastOrder(): DemoLastOrderSummary | null {
  const saved = safeRead<unknown>(DEMO_LAST_ORDER_KEY, null);
  if (
    !isRecord(saved) ||
    typeof saved.ref !== "string" ||
    typeof saved.product !== "string"
  ) {
    return null;
  }
  return {
    ref: saved.ref,
    product: saved.product,
    amount: typeof saved.amount === "number" ? saved.amount : 0,
    payment: typeof saved.payment === "string" ? saved.payment : "",
    date: typeof saved.date === "string" ? saved.date : undefined,
    status: typeof saved.status === "string" ? saved.status : "",
  };
}

export function readDemoProfileDraft(): Partial<DemoStudentProfile> & {
  name?: string;
  grade?: string;
  avatarUrl?: string;
} {
  const saved = safeRead<unknown>(DEMO_PROFILE_KEY, {});
  return isRecord(saved)
    ? (saved as Partial<DemoStudentProfile> & {
        name?: string;
        grade?: string;
        avatarUrl?: string;
      })
    : {};
}

export const defaultWebBHomeSettings: WebBHomeSettings = {
  studentCover: "/images/webb/student-hero.png",
  confidenceCover: "/images/webb/students-demo.png",
  freeTrialCover: "/images/webb/students-demo.png",
  tcasMockCover: "/images/webb/students-demo.png",
  benefits: [
    { id: "benefit-1", title: "จำลองบรรยากาศสอบจริง", detail: "ฝึกทำข้อสอบเสมือนจริง คุ้นเคยกับบรรยากาศการสอบ ลดความตื่นเต้น และเพิ่มความมั่นใจก่อนลงสนามจริง", image: "/images/webb/students-demo.png" },
    { id: "benefit-2", title: "แนวข้อสอบอัปเดตล่าสุด", detail: "ฝึกฝนข้อสอบคุณภาพที่อัปเดตตามโครงสร้างปีล่าสุด คัดสรรโดยทีมติวเตอร์ผู้เชี่ยวชาญ เพื่อให้พร้อมกับข้อสอบจริง", image: "/images/webb/students-demo.png" },
    { id: "benefit-3", title: "สอบ ONLINE ทุกที่เวลา", detail: "สอบออนไลน์ได้ทุกที่ ทุกเวลา สะดวกและยืดหยุ่น พร้อมเลือกเวลาที่สอบได้ทันที ไม่ต้องเสียเวลาเดินทาง", image: "/images/webb/students-demo.png" },
    { id: "benefit-4", title: "วิเคราะห์ผลและ Ranking", detail: "วิเคราะห์ผลสอบอย่างละเอียด พร้อมดู Ranking เทียบกับผู้สอบทั่วประเทศ เพื่อรู้จุดที่ต้องพัฒนาและวางแผนเพิ่มคะแนน", image: "/images/webb/students-demo.png" },
  ],
};

export function readWebBHomeSettings(): WebBHomeSettings {
  if (isWebbLiveMode()) return defaultWebBHomeSettings;
  const saved = safeRead<Partial<WebBHomeSettings>>(WEBB_HOME_SETTINGS_KEY, {});
  return {
    ...defaultWebBHomeSettings,
    ...saved,
    benefits: Array.isArray(saved.benefits) ? saved.benefits : defaultWebBHomeSettings.benefits,
  };
}

export function writeWebBHomeSettings(settings: WebBHomeSettings) {
  safeWrite(WEBB_HOME_SETTINGS_KEY, settings);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-home-settings-updated"));
}

export const defaultSocialSettings: SocialSettings = {
  lineId: "@เรียนต่อมหาลัย",
  lineUrl: "https://line.me/",
  facebookUrl: "",
  instagramUrl: "",
  tiktokUrl: "",
  youtubeUrl: "",
  shopeeUrl: "",
  supportEmail: "support@studyunith.com",
};

const productParts: Record<string, string[]> = {
  tgat1: ["tgat1"],
  tgat2: ["tgat2"],
  tgat3: ["tgat3"],
  tgat23: ["tgat2", "tgat3"],
  "tgat-full": ["tgat1", "tgat2", "tgat3"],
  tpat1: ["tpat1"],
  tpat2: ["tpat2"],
  tpat3: ["tpat3"],
  tpat4: ["tpat4"],
};

export function safeRead<T>(key: string, fallback: T): T {
  return readMockValue(key, fallback);
}

export function safeWrite<T>(key: string, value: T) {
  writeMockValue(key, value);
}

export function readDemoStudents(): DemoStudentProfile[] {
  const saved = safeRead<unknown>(DEMO_STUDENTS_KEY, []);
  return Array.isArray(saved) ? saved.filter((item): item is DemoStudentProfile => isDemoStudentProfile(item) && typeof item.id === "string") : [];
}

export async function saveDemoStudent(profile: DemoStudentProfile) {
  if (!profile.id) return;
  await withMockBusinessLock(() => {
    safeWrite(DEMO_STUDENTS_KEY, [...readDemoStudents().filter((row) => row.id !== profile.id), profile]);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-students-updated"));
  });
}

export async function removeDemoStudent(id: string) {
  if (!id) return;
  await withMockBusinessLock(() => {
    safeWrite(DEMO_STUDENTS_KEY, readDemoStudents().filter((row) => row.id !== id));
    if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-students-updated"));
  });
}

export function readDemoAccount(): DemoStudentProfile | null {
  const saved = safeRead<unknown>(DEMO_ACCOUNT_KEY, null);
  if (isDemoStudentProfile(saved)) return saved;
  const legacy = readDemoProfileDraft();
  if (!legacy?.email) {
    // The seeded sss/sss login has no separately saved profile. Resolve it to
    // the same demo identity used by the student area and purchase flow.
    if (safeRead<boolean>(DEMO_AUTH_KEY, false)) {
      return {
        username: "sss",
        password: "sss",
        citizenId: "1-6799-12345-34-1",
        firstName: "สมชาย",
        lastName: "ศิริกุล",
        phone: "082-2193-291",
        email: "somchai@example.com",
        province: "ขอนแก่น",
        school: "โรงเรียนตัวอย่างวิทยา",
        education: "มัธยมศึกษาปีที่ 6",
      };
    }
    return null;
  }
  return {
    username: legacy.username || "sss",
    password: legacy.password || "sss",
    citizenId: legacy.citizenId || "",
    firstName: legacy.firstName || "สมชาย",
    lastName: legacy.lastName || "ศิริกุล",
    phone: legacy.phone || "08X-XXX-XXXX",
    email: legacy.email,
    province: legacy.province || "ขอนแก่น",
    school: legacy.school || "โรงเรียนตัวอย่างวิทยา",
    education: legacy.education || "มัธยมศึกษาปีที่ 6",
  };
}

export function readDemoPurchases(): DemoPurchase[] {
  const saved = safeRead<unknown>(DEMO_PURCHASES_KEY, []);
  return Array.isArray(saved) ? saved.filter(isDemoPurchase) : [];
}

export function isPurchaseEntitled(purchase: DemoPurchase) {
  return purchase.paymentStatus !== "refunded";
}

export function readDemoOrders(): DemoOrder[] {
  const saved = safeRead<unknown>(DEMO_ORDERS_KEY, []);
  return Array.isArray(saved) ? saved.filter(isClientOrder) : [];
}

function appendAdminMockWebhook(event: { id: string; order: string; type: string; status: string; received: string }) {
  projectPaymentEvent(event, { read: safeRead, write: safeWrite });
}

function createDemoOrderUnlocked(order: DemoOrder) {
  const current = readDemoOrders();
  const existing = order.id ? current.find((item) => item.id === order.id) : undefined;
  if (existing) {
    const sameOwner = existing.profileSnapshot.username.toLowerCase() === order.profileSnapshot.username.toLowerCase();
    const sameItems = existing.items.length === order.items.length && existing.items.every((item, index) => {
      const requested = order.items[index];
      return item.productId === requested.productId && item.examSet === requested.examSet && item.baseAmount === requested.baseAmount && item.amount === requested.amount && (!requested.version || requested.version === item.version) && (!requested.offerId || !item.offerId || requested.offerId === item.offerId) && (!requested.examSetId || !item.examSetId || requested.examSetId === item.examSetId) && (!requested.catalogSetId || !item.catalogSetId || requested.catalogSetId === item.catalogSetId);
    });
    if (!sameOwner || existing.ref !== order.ref || !sameItems || existing.amount !== order.amount || existing.method !== order.method) throw new Error("ข้อมูลคำสั่งซื้อไม่ตรงกับรายการเดิม");
    return existing;
  }
  if (current.some((item) => item.ref === order.ref)) throw new Error("เลขอ้างอิงคำสั่งซื้อซ้ำ กรุณาลองอีกครั้ง");
  if (isDemoStudentSuspended(order.profileSnapshot.username, order.profileSnapshot.email)) {
    throw new Error("บัญชีผู้เรียนถูกระงับ จึงสร้างคำสั่งซื้อใหม่ไม่ได้");
  }
  if (!order.items.length || order.items.reduce((total, item) => total + item.amount, 0) !== order.amount) {
    throw new Error("ยอดคำสั่งซื้อไม่ตรงกับยอดรวมของ Offer");
  }
  for (const item of order.items) {
    const state = getCatalogOfferState(item.productId, item.examSet || "A");
    if (!state.offer) throw new Error(`ไม่พบ Offer สำหรับ ${item.productId} / ${item.examSet || "A"}`);
    if (!state.readiness.purchasable) {
      throw new Error(`ไม่สามารถสร้างคำสั่งซื้อได้: ${state.readiness.reasons.join(" · ")}`);
    }
    if (item.offerId && item.offerId !== state.offer?.id) throw new Error("Offer ID ไม่ตรงกับ Product และชุดสอบที่เลือก");
    if (item.examSetId && item.examSetId !== state.examSetId) throw new Error("Exam Set ID ไม่ตรงกับ Product และ Offer ที่เลือก");
    if (item.catalogSetId && item.catalogSetId !== state.catalogSetId) throw new Error("Catalog Set ID ไม่ตรงกับ Offer ที่เลือก");
    if (item.version && item.version !== state.version) throw new Error("Version ไม่ตรงกับ Product และ Exam Set ปัจจุบัน");
    if (item.examSnapshot && (item.examSnapshot.productId !== item.productId || item.examSnapshot.examSet !== (item.examSet || "A") || item.examSnapshot.version !== state.version)) {
      throw new Error("Exam Snapshot ไม่ตรงกับ Product, Set และ Version ที่เลือก");
    }
    if (item.baseAmount !== state.offer.price || ![state.offer.price, state.offer.payPrice].includes(item.amount)) {
      throw new Error("ราคาคำสั่งซื้อไม่ตรงกับ Offer ปัจจุบัน");
    }
  }
  const items = order.items.map((item) => {
    const examSet = item.examSet || "A";
    const state = getCatalogOfferState(item.productId, examSet);
    const version = state.version!;
    return {
      ...item,
      offerId: state.offer!.id,
      examSetId: state.examSetId,
      catalogSetId: state.catalogSetId,
      version,
      examSnapshot: item.examSnapshot || createExamVersionSnapshot(item.productId, examSet, version, resolveDemoAnswerKey(item.productId, examSet)),
    };
  });
  const identified = attachOrderIdentity({ ...order, items, studentId: order.studentId || order.profileSnapshot.id }, newMockId);
  safeWrite(DEMO_ORDERS_KEY, [identified, ...current]);
  if (!readDemoOrders().some((row) => row.id === identified.id)) throw new Error("ไม่สามารถบันทึกคำสั่งซื้อจำลองได้ กรุณาลองอีกครั้ง");
  appendAdminMockWebhook({
    id: `EVT-${String(Date.now()).slice(-6)}`,
    order: order.ref,
    type: "payment.pending",
    status: "รอดำเนินการ",
    received: formatThaiDateTime(),
  });
  appendDemoAuditLog("ผู้เรียน Demo", "สร้างคำสั่งซื้อ", `${order.ref} · ${order.amount} บาท`);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-orders-updated"));
  return identified;
}

function repairCanonicalPaidOrder(order: DemoOrder): boolean {
  if (!order.id) return true;
  const purchases = readDemoPurchases();
  const missing = order.items.flatMap((item, index): DemoPurchase[] => {
    const id = purchaseIdentity(order.id!, index);
    if (purchases.some((row) => row.id === id)) return [];
    return [{ id, studentId: order.studentId, orderId: order.id, ref: `${order.ref}-${item.productId}-${item.examSet || index + 1}`, orderRef: order.ref,
      productId: item.productId, offerId: item.offerId, examSet: item.examSet, examSetId: item.examSetId, catalogSetId: item.catalogSetId, version: item.version, examSnapshot: item.examSnapshot, amount: item.amount, baseAmount: item.baseAmount,
      payment: order.method, purchasedAt: order.paidAt || formatThaiDateTime(), purchasedAtIso: new Date().toISOString(),
      receipt: `RC-${order.ref}-${index + 1}`, profileSnapshot: order.profileSnapshot, examStatus: "available", attempts: 0, paymentStatus: "paid" }];
  });
  if (missing.length) safeWrite(DEMO_PURCHASES_KEY, [...purchases, ...missing]);
  const saved = readDemoPurchases();
  return order.items.every((_, index) => saved.some((row) => row.id === purchaseIdentity(order.id!, index)));
}

function repairCanonicalRefund(order: DemoOrder): boolean {
  if (!order.id) return true;
  const purchases = readDemoPurchases();
  const next = purchases.map((purchase) => purchase.orderId === order.id ? { ...purchase, paymentStatus: "refunded" as const } : purchase);
  safeWrite(DEMO_PURCHASES_KEY, next);
  return readDemoPurchases().filter((purchase) => purchase.orderId === order.id).every((purchase) => purchase.paymentStatus === "refunded");
}

/** Retry unfinished canonical entitlement projections after an interrupted write. */
function reconcileCanonicalOrdersUnlocked(): boolean {
  return readDemoOrders().every((order) => !order.id || (order.status === "สำเร็จ" ? repairCanonicalPaidOrder(order) : order.status === "คืนเงินแล้ว" ? repairCanonicalRefund(order) : true));
}

function setDemoOrderStatusUnlocked(ref: string, status: DemoOrderStatus, actor = "ผู้เรียน Demo") {
  const matching = readDemoOrders().filter((order) => order.ref === ref);
  if (matching.length !== 1) return null;
  return transitionDemoOrder((order) => order.ref === ref, status, actor);
}

function setDemoOrderStatusByIdUnlocked(id: string, status: DemoOrderStatus, actor = "ผู้ดูแลระบบ Demo") {
  return transitionDemoOrder((order) => order.id === id, status, actor);
}

function transitionDemoOrder(matches: (order: DemoOrder) => boolean, status: DemoOrderStatus, actor: string) {
  const orders = readDemoOrders();
  const order = orders.find(matches);
  if (!order) return null;
  if (order.status !== "รอชำระ") {
    if (order.status === status) {
      const hadMissingPurchase = status === "สำเร็จ" && !!order.id && order.items.some((_, index) => !readDemoPurchases().some((purchase) => purchase.id === purchaseIdentity(order.id!, index)));
      const repaired = status === "สำเร็จ" ? repairCanonicalPaidOrder(order) : status === "คืนเงินแล้ว" ? repairCanonicalRefund(order) : true;
      if (repaired && hadMissingPurchase) addDemoEmail(order.profileSnapshot.email, `ชำระเงินสำเร็จ ${order.ref}`, `รับชำระเงิน ${order.amount} บาท · เปิดสิทธิ์สอบ ${order.items.length} รายการ (อีเมลนี้เป็นการจำลอง)`);
      if (repaired && typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-purchases-updated"));
      return repaired ? order : null;
    }
    if (!(order.status === "สำเร็จ" && status === "คืนเงินแล้ว")) return null;
  }
  if (status === "สำเร็จ" && order.expiresAt <= Date.now()) {
    transitionDemoOrder(matches, "หมดอายุ", "ระบบ Demo");
    return null;
  }
  const ref = order.ref;
  const nextOrder = { ...order, status, ...(status === "สำเร็จ" ? { paidAt: formatThaiDateTime() } : {}) };
  safeWrite(DEMO_ORDERS_KEY, orders.map((item) => item === order ? nextOrder : item));
  if (!readDemoOrders().some((item) => (order.id ? item.id === order.id : item.ref === order.ref) && item.status === status)) return null;
  appendDemoAuditLog(actor, `เปลี่ยนสถานะคำสั่งซื้อเป็น${status}`, ref);
  const eventTypes: Record<DemoOrderStatus, string> = {
    "รอชำระ": "payment.pending",
    "สำเร็จ": "payment.succeeded",
    "หมดอายุ": "payment.expired",
    "ยกเลิก": "payment.cancelled",
    "ไม่สำเร็จ": "payment.failed",
    "คืนเงินแล้ว": "payment.refunded",
  };
  appendAdminMockWebhook({
    id: `EVT-${String(Date.now()).slice(-6)}`,
    order: ref,
    type: eventTypes[status],
    status: "ประมวลผลแล้ว",
    received: formatThaiDateTime(),
  });
  if (status === "สำเร็จ") {
    const purchases = readDemoPurchases();
    const created = order.items.map((item, index): DemoPurchase => ({
      ...(order.id ? { id: purchaseIdentity(order.id, index), orderId: order.id, studentId: order.studentId } : {}),
      ref: `${ref}-${item.productId}-${item.examSet || index + 1}`,
      orderRef: ref,
      productId: item.productId,
      offerId: item.offerId,
      examSet: item.examSet,
      examSetId: item.examSetId,
      catalogSetId: item.catalogSetId,
      version: item.version,
      examSnapshot: item.examSnapshot,
      amount: item.amount,
      baseAmount: item.baseAmount,
      payment: order.method,
      purchasedAt: nextOrder.paidAt!,
      purchasedAtIso: new Date().toISOString(),
      receipt: `RC-${ref}-${index + 1}`,
      profileSnapshot: order.profileSnapshot,
      examStatus: "available",
      attempts: 0,
      paymentStatus: "paid",
    }));
    safeWrite(DEMO_PURCHASES_KEY, [...purchases.filter((purchase) => order.id ? purchase.orderId !== order.id : purchase.orderRef !== ref), ...created]);
  } else if (status === "คืนเงินแล้ว") {
    safeWrite(DEMO_PURCHASES_KEY, readDemoPurchases().map((purchase) => (order.id ? purchase.orderId === order.id : purchase.orderRef === ref || purchase.ref === ref) ? { ...purchase, paymentStatus: "refunded" } : purchase));
  }
  const reconciled = status === "สำเร็จ" ? repairCanonicalPaidOrder(nextOrder) : status === "คืนเงินแล้ว" ? repairCanonicalRefund(nextOrder) : true;
  if (status === "สำเร็จ" && reconciled) addDemoEmail(order.profileSnapshot.email, `ชำระเงินสำเร็จ ${ref}`, `รับชำระเงิน ${order.amount} บาท · เปิดสิทธิ์สอบ ${order.items.length} รายการ (อีเมลนี้เป็นการจำลอง)`);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("webb-demo-orders-updated"));
    window.dispatchEvent(new Event("webb-demo-purchases-updated"));
  }
  return reconciled ? nextOrder : null;
}

export function isDemoSalesOpen() {
  const adminOpenSales = safeRead<unknown>(adminMockStorageKey("open-sales"), null);
  if (typeof adminOpenSales === "boolean") return adminOpenSales;
  const saved = safeRead<unknown>(DEMO_SALES_OPEN_KEY, true);
  return typeof saved === "boolean" ? saved : true;
}

export function resetWebBDemoData() {
  if (typeof window === "undefined") return;
  const keys = Object.keys(window.localStorage).filter(
    (key) =>
      key.startsWith(ADMIN_MOCK_PREFIX) ||
      key.startsWith(LEGACY_ADMIN_DEMO_PREFIX) ||
      key.startsWith("webb-demo-") ||
      key.startsWith("webb-registration") ||
      key.startsWith("webb-intended-") ||
      key.startsWith("webb-exam-"),
  );
  keys.forEach((key) => window.localStorage.removeItem(key));
  window.localStorage.removeItem("webb-admin-demo-role");
  [
    "webb-demo-auth-updated",
    "webb-demo-orders-updated",
    "webb-demo-purchases-updated",
    "webb-demo-products-updated",
    "webb-admin-demo-updated",
    "webb-admin-mock-updated",
  ].forEach((event) => window.dispatchEvent(new Event(event)));
}

export function appendDemoAuditLog(actor: string, action: string, target: string, commandId?: string) {
  if (typeof window === "undefined") return;
  const canonicalKey = adminMockStorageKey("logs");
  const legacyKey = legacyAdminDemoKey("logs");
  const saved = safeRead<unknown>(canonicalKey, safeRead<unknown>(legacyKey, []));
  const logs = Array.isArray(saved)
    ? saved.filter(
        (item): item is { time: string; actor: string; action: string; target: string; commandId?: string } =>
          isRecord(item) &&
          typeof item.time === "string" &&
          typeof item.actor === "string" &&
          typeof item.action === "string" &&
          typeof item.target === "string",
      )
    : [];
  const next = commandId && logs.some((row) => row.commandId === commandId) ? logs : [{ time: formatThaiDateTime(), actor, action, target, ...(commandId ? { commandId } : {}) }, ...logs];
  safeWrite(canonicalKey, next);
  safeWrite(legacyKey, next);
  window.dispatchEvent(new Event("webb-admin-demo-updated"));
  window.dispatchEvent(new Event("webb-admin-mock-updated"));
}

export function setDemoSalesOpen(open: boolean) {
  safeWrite(DEMO_SALES_OPEN_KEY, open);
  safeWrite(adminMockStorageKey("open-sales"), open);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("webb-demo-products-updated"));
    window.dispatchEvent(new Event("webb-admin-mock-updated"));
  }
}

export function purchaseBelongsToCurrentAccount(purchase: DemoPurchase) {
  const account = readDemoAccount();
  if (!account) return false;
  if (purchase.studentId) return purchase.studentId === account.id;
  if (purchase.profileSnapshot.username.toLowerCase() === account.username.toLowerCase()) return true;

  // Older anonymous demo checkouts used this fallback username before the
  // seeded sss identity was resolved consistently.
  const isSeedDemoAccount = account.username === "sss" && account.email === "somchai@example.com";
  return isSeedDemoAccount && purchase.profileSnapshot.username.toLowerCase() === "somchai";
}

export function readCurrentDemoPurchases() {
  return readDemoPurchases().filter((purchase) => isPurchaseEntitled(purchase) && purchaseBelongsToCurrentAccount(purchase));
}

export function currentPurchaseForProduct(productId: string) {
  const existing = [...readDemoPurchases()].reverse().find((purchase) => isPurchaseEntitled(purchase) && purchase.productId === productId && purchaseBelongsToCurrentAccount(purchase));
  if (existing) return existing;

  return null;
}

export function currentPurchaseForExam(productId: string, examSet?: string) {
  if (examSet) {
    const match = [...readDemoPurchases()].reverse().find((purchase) =>
      isPurchaseEntitled(purchase) && purchase.productId === productId && purchase.examSet === examSet && purchaseBelongsToCurrentAccount(purchase),
    );
    if (match) return match;
    const legacyMatch = [...readDemoPurchases()].reverse().find((purchase) =>
      isPurchaseEntitled(purchase) && purchase.productId === productId && !purchase.examSet && purchaseBelongsToCurrentAccount(purchase),
    );
    if (legacyMatch) return legacyMatch;
    const mockEntitlement = currentPurchaseForProduct(productId);
    return mockEntitlement && !mockEntitlement.examSet ? mockEntitlement : null;
  }
  return currentPurchaseForProduct(productId);
}

export function currentPurchaseForRef(ref?: string) {
  if (!ref) return null;
  const matches = readDemoPurchases().filter((purchase) => isPurchaseEntitled(purchase) && purchase.ref === ref && purchaseBelongsToCurrentAccount(purchase));
  return matches.length === 1 ? matches[0] : null;
}

export function purchasedComponents(purchases: DemoPurchase[]) {
  return new Set(purchases.flatMap((purchase) => productParts[purchase.productId] || [purchase.productId]));
}

export function productIsOwnedOrOverlapping(productId: string, purchases: DemoPurchase[]) {
  const owned = purchasedComponents(purchases);
  return (productParts[productId] || [productId]).some((part) => owned.has(part));
}

export function productComponents(productIdOrName: string) {
  const normalized = productIdOrName.trim().toLowerCase();
  const product = WEBB_PRODUCTS.find((item) => item.id.toLowerCase() === normalized || item.name.toLowerCase() === normalized || normalized.startsWith(`${item.name.toLowerCase()} ·`) || normalized.startsWith(`${item.id.toLowerCase()} ·`));
  const id = product?.id || normalized;
  return new Set(productParts[id] || [id]);
}

export function productsOverlap(left: string, right: string) {
  const leftParts = productComponents(left);
  return [...productComponents(right)].some((part) => leftParts.has(part));
}

export function examResultStorageKey(productId: string, examType: "purchased" | "trial", username?: string, examSet?: string, purchaseId?: string) {
  if (examType === "trial") return `webb-demo-result:${productId}:trial${examSet ? `:${examSet}` : ""}`;
  if (purchaseId) return `webb-demo-result:purchase:${encodeURIComponent(purchaseId)}`;
  const account = readDemoAccount();
  const identity = username || account?.username || account?.email || "guest";
  return `webb-demo-result:${productId}:purchased:${encodeURIComponent(identity.toLowerCase())}${examSet ? `:${examSet}` : ""}`;
}

export function examAnswersStorageKey(productId: string, examType: "purchased" | "trial", username?: string, examSet?: string, purchaseId?: string) {
  if (examType === "trial") return `webb-demo-answers:${productId}:trial${examSet ? `:${examSet}` : ""}`;
  if (purchaseId) return `webb-demo-answers:purchase:${encodeURIComponent(purchaseId)}`;
  const account = readDemoAccount();
  const identity = username || account?.username || account?.email || "guest";
  return `webb-demo-answers:${productId}:purchased:${encodeURIComponent(identity.toLowerCase())}${examSet ? `:${examSet}` : ""}`;
}

export function productAvailability() {
  const rows = readProductSettings();
  return new Map(WEBB_PRODUCTS.map((product) => [
    product.id,
    rows.find((row) => row.id === product.id)?.status !== "ปิดขาย",
  ]));
}

function readAdminProductRows(): {
  id: string;
  price?: number;
  payPrice?: number;
  status?: string;
  version?: string;
  trial?: boolean;
  contentStatus?: string;
}[] {
  const saved = safeRead<unknown>(
    adminMockStorageKey("products"),
    safeRead<unknown>(legacyAdminDemoKey("products"), WEBB_PRODUCTS.map((product, index) => ({
      id: product.id,
      name: product.name,
      price: product.id === "tgat-full" ? 179 : product.price,
      payPrice: product.id === "tgat-full" ? 197 : Math.ceil(product.price * 1.1),
      status: product.id === "tgat-full" ? "เปิดขาย" : "ปิดขาย",
      version: `TGAT-2026.${index + 1}`,
      contentStatus: product.id === "tgat-full" ? "เผยแพร่" : "Draft",
    }))),
  );
  return Array.isArray(saved)
    ? saved.filter(
        (item): item is { id: string } =>
          isRecord(item) && typeof item.id === "string",
      )
    : [];
}

function readAdminExamSetRows(): { id: string; productId: string; name: string; version: string; contentStatus: string; questionCount: number }[] {
  const fallback = WEBB_PRODUCTS.map((product, index) => ({
    id: `${product.id}:A`,
    productId: product.id,
    name: "A",
    version: `TGAT-2026.${index + 1}`,
    contentStatus: product.id === "tgat-full" ? "เผยแพร่" : "Draft",
    questionCount: getExamPlan(product.id, "A").questionCount,
  }));
  const saved = safeRead<unknown>(adminMockStorageKey("exam-sets"), fallback);
  return Array.isArray(saved) ? saved.filter((row): row is { id: string; productId: string; name: string; version: string; contentStatus: string; questionCount: number } =>
    isRecord(row) && typeof row.id === "string" && typeof row.productId === "string" && typeof row.name === "string" && typeof row.version === "string" && typeof row.contentStatus === "string" && typeof row.questionCount === "number",
  ) : [];
}

export function readProductSettings(): DemoProductSettings[] {
  const saved = readAdminProductRows();
  return WEBB_PRODUCTS.map((product, index) => {
    const row = saved.find((item) => item.id === product.id);
    return {
      id: product.id,
      price: typeof row?.price === "number" && Number.isFinite(row.price) ? row.price : product.id === "tgat-full" ? 179 : product.price,
      payPrice: typeof row?.payPrice === "number" && Number.isFinite(row.payPrice) ? row.payPrice : product.id === "tgat-full" ? 179 : product.price,
      status: row?.status === "ปิดขาย" ? "ปิดขาย" : "เปิดขาย",
      version: typeof row?.version === "string" && row.version ? row.version : `TGAT-2026.${index + 1}`,
      trial: Boolean(row?.trial),
    };
  });
}

export function getProductPrice(productId: string) {
  return readProductSettings().find((product) => product.id === productId)?.price
    ?? (productId === "tgat-full" ? 179 : WEBB_PRODUCTS.find((product) => product.id === productId)?.price)
    ?? 0;
}

function isValidAnswerValue(value: string, choiceCount: number): boolean {
  if (!value.trim() || !Number.isInteger(choiceCount) || choiceCount <= 0) return false;
  const choices = value.trim().toUpperCase().split(/[,+\s/]+/).filter(Boolean);
  if (!choices.length) return false;
  return choices.every((choice) => {
    const letter = ({ A: 1, B: 2, C: 3, D: 4, E: 5 } as Record<string, number>)[choice];
    const numeric = /^\d+$/.test(choice) ? Number(choice) : letter;
    return typeof numeric === "number" && numeric >= 1 && numeric <= choiceCount;
  });
}

/** Shared Student/Admin/Checkout view of current Admin-authored Offer readiness. */
export function getCatalogOfferState(productId: string, examSet = "A") {
  const product = readAdminProductRows().find((row) => row.id === productId);
  const plan = getExamPlan(productId, examSet);
  const examSetRow = readAdminExamSetRows().find((row) => row.productId === productId && row.name.toLocaleUpperCase() === examSet.toLocaleUpperCase());
  const sectionSettingsRaw = safeRead<unknown>(adminMockStorageKey("exam-section-settings"), safeRead<unknown>(legacyAdminDemoKey("exam-section-settings"), []));
  const sectionSettings = Array.isArray(sectionSettingsRaw) ? sectionSettingsRaw : [];
  let nextAnswerIndex = 0;
  const examSections = plan.sections.map((section) => {
    const saved = sectionSettings.find((row) => isRecord(row) && row.id === section.id);
    const questionCount = isRecord(saved) && typeof saved.questionCount === "number" && Number.isInteger(saved.questionCount) && saved.questionCount > 0 ? saved.questionCount : section.questionCount;
    const choiceCount = isRecord(saved) && typeof saved.choiceCount === "number" && Number.isInteger(saved.choiceCount) && saved.choiceCount > 0 ? saved.choiceCount : section.choiceCount;
    const resolved = { ...section, questionCount, choiceCount, answerIndexStart: nextAnswerIndex };
    nextAnswerIndex += questionCount;
    return resolved;
  });
  const encodedSet = encodeURIComponent(examSet);
  const answerKeys = readValidAnswerKey(adminMockStorageKey(`answer-key:${productId}:${encodedSet}`)) || readValidAnswerKey(legacyAdminDemoKey(`answer-key:${productId}:${encodedSet}`)) || [];
  const answerRulesRaw = safeRead<unknown>(adminMockStorageKey(`answer-scoring:${productId}:${encodedSet}`), safeRead<unknown>(legacyAdminDemoKey(`answer-scoring:${productId}:${encodedSet}`), []));
  const answerRules = Array.isArray(answerRulesRaw) ? answerRulesRaw : [];
  const dynamicRulesRaw = productId === "tgat3" ? safeRead<unknown>(adminMockStorageKey(`tgat3-dynamic-rules:${encodedSet}`), null) : null;
  const dynamicRules = Array.isArray(dynamicRulesRaw) ? dynamicRulesRaw : [];
  const reviewedRaw = safeRead<unknown>(adminMockStorageKey(`reviewed-answers:${productId}:${encodedSet}`), safeRead<unknown>(legacyAdminDemoKey(`reviewed-answers:${productId}:${encodedSet}`), {}));
  const reviewed = isRecord(reviewedRaw) ? reviewedRaw : {};
  const partAssessments = Object.fromEntries(examSections.map((section) => {
    const start = section.answerIndexStart;
    const end = start + section.questionCount;
    const keyRows = answerKeys.slice(start, end);
    const scoringRows = answerRules.slice(start, end);
    const dynamicScoringRows = dynamicRules.slice(start, end);
    const reviewedRows = keyRows.map((_, index) => reviewed[String(start + index)] === true);
    return [section.id, {
      answerKeys: keyRows.map((value) => ({ value, valid: isValidAnswerValue(value, section.choiceCount) })),
      scoringRules: scoringRows.map((row, index) => ({
        valid: isRecord(row) && ["single", "multiple", "linked"].includes(String(row.responseType)) && typeof row.maxScore === "number" && Number.isFinite(row.maxScore) && row.maxScore > 0 && typeof row.partialScore === "number" && Number.isFinite(row.partialScore) && row.partialScore >= 0 &&
          (productId !== "tgat3" || isValidTgat3ScoringRule(dynamicScoringRows[index])),
      })),
      answerKeyReviewed: reviewedRows.length === section.questionCount && reviewedRows.every(Boolean),
    }];
  }));
  return evaluateCatalogOffer(readCatalog(), productId, examSet, {
    productSaleOpen: product?.status === "เปิดขาย",
    globalSalesOpen: isDemoSalesOpen(),
    productPublished: product?.contentStatus === "เผยแพร่",
    version: product && examSetRow && product.version === examSetRow.version ? product.version : "",
    examSetId: examSetRow?.id,
    productPrice: product?.price,
    productPayPrice: product?.payPrice,
    hasSuppliedExam: plan.hasSuppliedExam && examSetRow?.contentStatus === "เผยแพร่" && examSetRow.questionCount === nextAnswerIndex,
    examSections,
    partAssessments,
    learnerSolutionPublished: isDemoSolutionPublished(productId, examSet, product?.version),
  });
}

export function isDemoStudentSuspended(username: string, email: string) {
  const saved = safeRead<unknown>(
    adminMockStorageKey("students"),
    safeRead<unknown>(legacyAdminDemoKey("students"), []),
  );
  const students = Array.isArray(saved)
    ? saved.filter(
        (item): item is { username?: string; email?: string; status?: string } =>
          isRecord(item),
      )
    : [];
  return students.some((student) => student.status === "ระงับ" && (
    (typeof student.username === "string" && student.username.toLowerCase() === username.toLowerCase()) ||
    (typeof student.email === "string" && student.email.toLowerCase() === email.toLowerCase())
  ));
}

export function addDemoEmail(to: string, subject: string, preview: string, id?: string) {
  const saved = safeRead<unknown>(DEMO_EMAILS_KEY, []);
  const emails = Array.isArray(saved) ? saved.filter(isDemoEmail) : [];
  const existing = id && emails.find((email) => email.id === id);
  if (existing) return existing;
  const sentAt = formatThaiDateTime();
  const email = { id: id || `MAIL-${Date.now()}`, to, subject, preview, sentAt };
  safeWrite(DEMO_EMAILS_KEY, [email, ...emails]);
  return email;
}

export function setPurchaseExamStatusUnlocked(productId: string, examStatus: DemoPurchase["examStatus"], incrementAttempt = false, purchaseRef?: string, purchaseId?: string) {
  const purchases = readDemoPurchases();
  const account = readDemoAccount();
  const matches = purchases.filter((purchase) =>
    (purchaseId ? purchase.id === purchaseId : !purchase.id && (purchaseRef ? purchase.ref === purchaseRef : purchase.productId === productId)) &&
    purchase.productId === productId && !!account && purchaseBelongsToCurrentAccount(purchase));
  if (matches.length !== 1 || !isPurchaseEntitled(matches[0])) return false;
  const target = matches[0];
  if (target.examStatus === examStatus) {
    if (purchaseId) appendDemoAuditLog("ผู้เรียน Demo", `เปลี่ยนสถานะสิทธิ์สอบเป็น ${examStatus}`, purchaseId, `purchase:${purchaseId}:${examStatus}:${target.attempts}`);
    return true;
  }
  const increment = incrementAttempt ? 1 : 0;
  const next = purchases.map((purchase) => purchase === target ? { ...purchase, examStatus, attempts: purchase.attempts + increment } : purchase);
  safeWrite(DEMO_PURCHASES_KEY, next);
  const persisted = readDemoPurchases().find((purchase) => purchaseId ? purchase.id === purchaseId : !purchase.id && purchase.ref === target.ref && purchase.productId === productId && purchase.profileSnapshot.username.toLowerCase() === target.profileSnapshot.username.toLowerCase());
  if (!persisted || persisted.examStatus !== examStatus || persisted.attempts !== target.attempts + increment) return false;
  appendDemoAuditLog("ผู้เรียน Demo", `เปลี่ยนสถานะสิทธิ์สอบเป็น ${examStatus}`, purchaseId || purchaseRef || productId, purchaseId ? `purchase:${purchaseId}:${examStatus}:${persisted.attempts}` : undefined);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-purchases-updated"));
  return true;
}

function approveCanonicalRetryUnlocked(purchaseId: string, requestId?: string): boolean {
  const purchases = readDemoPurchases();
  const purchase = purchases.find((row) => row.id === purchaseId);
  const next = authorizeCanonicalRetry(purchases, purchaseId);
  if (!purchase || !next) return false;
  safeWrite(DEMO_PURCHASES_KEY, next);
  if (!readDemoPurchases().some((row) => row.id === purchaseId && row.examStatus === "available")) return false;
  const key = examResultStorageKey(purchase.productId, "purchased", purchase.profileSnapshot.username, purchase.examSet || "A", purchase.id);
  safeWrite(key, { status: "authorized", ...(requestId ? { retryRequestId: requestId } : {}) });
  if (readSavedExamAttempt(key)?.status !== "authorized") return false;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-purchases-updated"));
  return true;
}

/** Durable request marker prevents a failed ticket projection from reauthorizing an attempt. */
function approveCanonicalRetryRequestUnlocked(requestId: string, purchaseId: string): boolean {
  const ticketKey = adminMockStorageKey("tickets");
  const tickets = safeRead<unknown>(ticketKey, []);
  if (!Array.isArray(tickets)) return false;
  const ticket = tickets.find((row) => isRecord(row) && row.canonicalId === requestId && row.purchaseId === purchaseId);
  if (!isRecord(ticket) || !["รอตรวจ", "รอตรวจสอบ", "อนุมัติ"].includes(String(ticket.status))) return false;
  const purchase = readDemoPurchases().find((row) => row.id === purchaseId && row.paymentStatus === "paid");
  if (!purchase) return false;
  const key = examResultStorageKey(purchase.productId, "purchased", purchase.profileSnapshot.username, purchase.examSet || "A", purchase.id);
  const attempt = readSavedExamAttempt(key);
  const decisionKey = `webb-demo-retry-decision:${encodeURIComponent(requestId)}`;
  const decision = safeRead<unknown>(decisionKey, null);
  if (decision !== null && decision !== purchaseId && (!isRecord(decision) || decision.purchaseId !== purchaseId)) return false;
  if (decision === null) {
    if (ticket.status === "อนุมัติ") return false;
    safeWrite(decisionKey, { purchaseId, previousAttempt: JSON.stringify(attempt) });
    const savedDecision = safeRead<unknown>(decisionKey, null);
    if (!isRecord(savedDecision) || savedDecision.purchaseId !== purchaseId) return false;
  } else if (isRecord(decision) && attempt?.retryRequestId !== requestId && decision.previousAttempt !== JSON.stringify(attempt)) {
    // Recovery must not replace an attempt that changed after this decision.
    return false;
  } else if (typeof decision === "string" && attempt?.retryRequestId !== requestId) {
    // Older markers did not capture the prior attempt, so ambiguity is unsafe.
    return false;
  }
  // An approved request may be retried only to observe its own outcome. A
  // different attempt means this approval has already been superseded.
  if (ticket.status === "อนุมัติ" && attempt?.retryRequestId !== requestId) return false;
  if (attempt?.retryRequestId !== requestId && !approveCanonicalRetryUnlocked(purchaseId, requestId)) return false;
  const next = tickets.map((row) => isRecord(row) && row.canonicalId === requestId ? { ...row, status: "อนุมัติ" } : row);
  safeWrite(ticketKey, next);
  const verified = safeRead<unknown>(ticketKey, []);
  const saved = Array.isArray(verified) && verified.some((row) => isRecord(row) && row.canonicalId === requestId && row.status === "อนุมัติ");
  if (saved && typeof window !== "undefined") window.dispatchEvent(new Event("webb-admin-mock-updated"));
  return saved;
}

export function updateAdminAttempt(productId: string, status: string, score = "—", examSet = "A", canonicalAttemptId?: string) {
  if (typeof window === "undefined") return;
  const product = WEBB_PRODUCTS.find((item) => item.id === productId);
  if (!product) return;
  const canonicalKey = adminMockStorageKey("attempts");
  const legacyKey = legacyAdminDemoKey("attempts");
  const saved = safeRead<unknown>(canonicalKey, safeRead<unknown>(legacyKey, []));
  const attempts = Array.isArray(saved)
    ? saved.filter(
        (item): item is {
          id: string;
          student: string;
          username?: string;
          product: string;
          started?: string;
          status: string;
          score: string;
          events?: { time: string; action: string; detail: string }[];
        } =>
          isRecord(item) &&
          typeof item.id === "string" &&
          typeof item.student === "string" &&
          typeof item.product === "string" &&
          typeof item.status === "string" &&
          typeof item.score === "string",
      )
    : [];
  const account = readDemoAccount();
  const student = account ? `${account.firstName} ${account.lastName}`.trim() : "ผู้เรียน Demo";
  const event = { time: formatThaiDateTime(), action: status === "กำลังสอบ" ? "เริ่มสอบ" : status === "ส่งแล้ว" ? "ส่งข้อสอบ" : status, detail: "ชุด " + examSet + (score !== "—" ? " · คะแนน " + score : "") };
  const active = [...attempts].reverse().find((attempt) => (canonicalAttemptId ? attempt.id === canonicalAttemptId : attempt.status === "กำลังสอบ") && (attempt.username?.toLowerCase() === account?.username.toLowerCase() || (!attempt.username && attempt.student === student)) && productComponents(attempt.product).size === productComponents(productId).size && productsOverlap(attempt.product, productId) && (attempt.product.includes("ชุด " + examSet) || (examSet === "A" && !attempt.product.includes("ชุด "))));
  if (active && active.status === status && active.score === score) {
    appendDemoAuditLog(student, `ข้อสอบ ${status}`, `${product.name} · ${score}`, canonicalAttemptId ? `attempt:${canonicalAttemptId}:${status}` : undefined);
    return;
  }
  if (active) {
    const next = attempts.map((attempt) => attempt.id === active.id ? { ...attempt, status, score, product: product.name + " · ชุด " + examSet, events: [...(attempt.events || []), event] } : attempt);
    safeWrite(canonicalKey, next);
    safeWrite(legacyKey, next);
  } else if (status === "กำลังสอบ" || canonicalAttemptId) {
    const next = [{ id: canonicalAttemptId || "ATT-" + String(Date.now()).slice(-6), student, username: account?.username, product: product.name + " · ชุด " + examSet, started: event.time, status, score, events: [event] }, ...attempts];
    safeWrite(canonicalKey, next);
    safeWrite(legacyKey, next);
  }
  appendDemoAuditLog(student, `ข้อสอบ ${status}`, `${product.name} · ${score}`, canonicalAttemptId ? `attempt:${canonicalAttemptId}:${status}` : undefined);
}

export function readDemoRankings(): DemoRankingResult[] {
  const saved = safeRead<unknown>(DEMO_RANKINGS_KEY, []);
  return Array.isArray(saved) ? saved.filter(isDemoRankingResult) : [];
}

export function recordDemoRankingResult(productId: string, score: number, examSet = "A", attemptId?: string, pinnedVersion?: string) {
  const account = readDemoAccount();
  const purchase = currentPurchaseForProduct(productId);
  if (!account || !purchase) return;
  const products = readAdminProductRows();
  const version = pinnedVersion || products.find((item) => item.id === productId)?.version || "TGAT-2026";
  const results = readDemoRankings();
  if (attemptId && results.some((row) => row.attemptId === attemptId)) {
    appendDemoAuditLog(`${account.firstName} ${account.lastName}`.trim(), "เผยแพร่คะแนนเข้า Ranking Demo", `${WEBB_PRODUCTS.find((item) => item.id === productId)?.name || productId} · ${score}/100`, `ranking:${attemptId}`);
    return;
  }
  const result: DemoRankingResult = {
    ...(attemptId ? { id: `result:${attemptId}`, attemptId } : {}),
    ...(account.id ? { studentId: account.id } : {}),
    username: account.username,
    email: account.email,
    student: `${account.firstName} ${account.lastName}`.trim(),
    grade: account.education,
    province: account.province,
    productId,
    version,
    score: Math.max(0, Math.min(100, score)),
    submittedAt: Date.now(),
    examSet,
  };
  const next = attemptId ? results : results.filter((row) => !(row.username.toLowerCase() === result.username.toLowerCase() && row.productId === productId && row.version === version && (row.examSet || "A") === examSet));
  safeWrite(DEMO_RANKINGS_KEY, [result, ...next]);
  appendDemoAuditLog(result.student, "เผยแพร่คะแนนเข้า Ranking Demo", `${WEBB_PRODUCTS.find((item) => item.id === productId)?.name || productId} · ${result.score}/100`, attemptId ? `ranking:${attemptId}` : undefined);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-ranking-updated"));
}

function readValidAnswerKey(key: string): string[] | null {
  const saved = safeRead<unknown>(key, null);
  return Array.isArray(saved) && saved.every((item): item is string => typeof item === "string")
    ? saved
    : null;
}

export function resolveDemoAnswerKey(productId = "tgat1", examSet = "A") {
  const defaultAnswerKey = ["1", "3", "2", "4", "1"];
  const encodedSet = encodeURIComponent(examSet);
  const setAnswerKey =
    readValidAnswerKey(adminMockStorageKey(`answer-key:${productId}:${encodedSet}`)) ||
    readValidAnswerKey(legacyAdminDemoKey(`answer-key:${productId}:${encodedSet}`));
  const legacyAnswerKey =
    readValidAnswerKey(adminMockStorageKey(`answer-key:${productId}`)) ||
    readValidAnswerKey(legacyAdminDemoKey(`answer-key:${productId}`));
  return (
    setAnswerKey ||
    (examSet === "A"
      ? legacyAnswerKey ||
        (productId === "tgat1"
          ? readValidAnswerKey(adminMockStorageKey("answer-key")) ||
            readValidAnswerKey(legacyAdminDemoKey("answer-key")) ||
            defaultAnswerKey
          : defaultAnswerKey)
      : defaultAnswerKey)
  );
}

export function calculateDemoScore(answers: Record<number, string | string[]>, productId = "tgat1", examSet = "A", pinnedAnswerKey?: string[]) {
  const answerKey = pinnedAnswerKey || resolveDemoAnswerKey(productId, examSet);
  if (!answerKey.length) return 0;
  const normalizeChoice = (c: string) => {
    const val = c.trim().toUpperCase();
    if (val === "A") return "1";
    if (val === "B") return "2";
    if (val === "C") return "3";
    if (val === "D") return "4";
    if (val === "E") return "5";
    return val;
  };
  const correct = answerKey.reduce((total, expected, index) => {
    const answer = answers[index];
    const choices = Array.isArray(answer) ? answer : answer === undefined ? [] : [answer];
    const actual = choices
      .map(Number)
      .filter(Number.isInteger)
      .map((choice) => String(choice + 1))
      .sort()
      .join(",");
    const expectedPattern = expected
      .split(/[,+\s/]+/)
      .filter(Boolean)
      .map(normalizeChoice)
      .sort()
      .join(",");
    return total + (actual === expectedPattern ? 1 : 0);
  }, 0);
  return Math.round((correct / answerKey.length) * 1000) / 10;
}

export function areDemoResultsPublished(resource?: { productId: string; examSet: string; version: string }): boolean {
  const adminMock = safeRead<unknown>(adminMockStorageKey("mock-published-results"), null);
  const legacy = safeRead<unknown>(legacyAdminDemoKey("published-results"), true);
  const fallback = typeof adminMock === "boolean" ? adminMock : typeof legacy === "boolean" ? legacy : true;
  return resource ? readPublication({ kind: "result", ...resource }, fallback) : fallback;
}

export function setDemoResultsPublished(published: boolean) {
  safeWrite(adminMockStorageKey("mock-published-results"), published);
  safeWrite(legacyAdminDemoKey("published-results"), published);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("webb-admin-demo-updated"));
    window.dispatchEvent(new Event("webb-admin-mock-updated"));
    window.dispatchEvent(new Event("storage"));
  }
}

export function matchesLegacySolutionProduct(label: string, productId: string, examSet: string): boolean {
  const product = WEBB_PRODUCTS.find((item) => item.id === productId);
  if (!product) return false;
  return label === "ทุกชุด" || label === product.name || label === `${product.name} · ชุด ${examSet}` ||
    (productId === "tgat-full" && (label === "TGAT" || label === `TGAT · ชุด ${examSet}`));
}

export function isDemoSolutionPublished(productId: string, examSet = "A", version?: string) {
  const saved = safeRead<unknown>(
    adminMockStorageKey("mock-solutions"),
    safeRead<unknown>(legacyAdminDemoKey("solutions"), null),
  );
  const rows = (Array.isArray(saved) ? saved : []).filter(
    (item): item is { product: string; active: boolean; productId?: string; examSet?: string; version?: string } =>
      isRecord(item) && typeof item.product === "string" && typeof item.active === "boolean",
  );
  const identified = rows.filter((item) => item.productId === productId && (item.examSet || "A") === examSet && (!version || item.version === version));
  const related = identified.length ? identified : rows.filter((item) => !item.productId && matchesLegacySolutionProduct(item.product, productId, examSet));
  const fallback = related.length === 0 || related.some((item) => item.active);
  return version ? readPublication({ kind: "solution", productId, examSet, version }, fallback) : fallback;
}

export function isDemoContentPublished(productId: string) {
  const rows = readAdminProductRows();
  const product = rows.find((row) => row.id === productId);
  return !product || !product.contentStatus || product.contentStatus === "เผยแพร่";
}

export function readSocialSettings(): SocialSettings {
  if (isWebbLiveMode()) return defaultSocialSettings;
  const saved = safeRead<unknown>(DEMO_SOCIALS_KEY, {});
  if (!isRecord(saved)) return defaultSocialSettings;
  return {
    lineId: typeof saved.lineId === "string" ? saved.lineId : defaultSocialSettings.lineId,
    lineUrl: typeof saved.lineUrl === "string" ? saved.lineUrl : defaultSocialSettings.lineUrl,
    facebookUrl: typeof saved.facebookUrl === "string" ? saved.facebookUrl : defaultSocialSettings.facebookUrl,
    instagramUrl: typeof saved.instagramUrl === "string" ? saved.instagramUrl : defaultSocialSettings.instagramUrl,
    tiktokUrl: typeof saved.tiktokUrl === "string" ? saved.tiktokUrl : defaultSocialSettings.tiktokUrl,
    youtubeUrl: typeof saved.youtubeUrl === "string" ? saved.youtubeUrl : defaultSocialSettings.youtubeUrl,
    shopeeUrl: typeof saved.shopeeUrl === "string" ? saved.shopeeUrl : defaultSocialSettings.shopeeUrl,
    supportEmail: typeof saved.supportEmail === "string" ? saved.supportEmail : defaultSocialSettings.supportEmail,
  };
}

export function writeSocialSettings(settings: SocialSettings) {
  safeWrite(DEMO_SOCIALS_KEY, settings);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-demo-social-updated"));
}

// Public business commands acquire the same cross-tab lock before reading state.
export const createDemoOrder = (...args: Parameters<typeof createDemoOrderUnlocked>) => withMockBusinessLock(() => createDemoOrderUnlocked(...args));
export const reconcileCanonicalOrders = (...args: Parameters<typeof reconcileCanonicalOrdersUnlocked>) => withMockBusinessLock(() => reconcileCanonicalOrdersUnlocked(...args));
export const setDemoOrderStatus = (...args: Parameters<typeof setDemoOrderStatusUnlocked>) => withMockBusinessLock(() => setDemoOrderStatusUnlocked(...args));
export const setDemoOrderStatusById = (...args: Parameters<typeof setDemoOrderStatusByIdUnlocked>) => withMockBusinessLock(() => setDemoOrderStatusByIdUnlocked(...args));
export const setPurchaseExamStatus = (...args: Parameters<typeof setPurchaseExamStatusUnlocked>) => withMockBusinessLock(() => setPurchaseExamStatusUnlocked(...args));
export const approveCanonicalRetry = (...args: Parameters<typeof approveCanonicalRetryUnlocked>) => withMockBusinessLock(() => approveCanonicalRetryUnlocked(...args));
export const approveCanonicalRetryRequest = (...args: Parameters<typeof approveCanonicalRetryRequestUnlocked>) => withMockBusinessLock(() => approveCanonicalRetryRequestUnlocked(...args));

/** Create and optionally decide a canonical request using fresh persisted rows. */
export function createCanonicalRetryRequest(ticket: { canonicalId: string; purchaseId: string; status: string; [key: string]: unknown }, approve = false) {
  return withMockBusinessLock(() => {
    const key = adminMockStorageKey("tickets");
    const saved = safeRead<unknown>(key, []);
    const rows = Array.isArray(saved) ? saved : [];
    const purchase = readDemoPurchases().find((row) => row.id === ticket.purchaseId && row.paymentStatus === "paid");
    if (!purchase) return false;
    if (!approve && rows.some((row) => isRecord(row) && row.purchaseId === ticket.purchaseId && ["รอตรวจ", "รอตรวจสอบ"].includes(String(row.status)))) return true;
    if (!rows.some((row) => isRecord(row) && row.canonicalId === ticket.canonicalId)) {
      safeWrite(key, [{ ...ticket, status: approve ? "รอตรวจ" : ticket.status }, ...rows]);
    }
    const verified = safeRead<unknown>(key, []);
    if (!Array.isArray(verified) || !verified.some((row) => isRecord(row) && row.canonicalId === ticket.canonicalId && row.purchaseId === ticket.purchaseId)) return false;
    const success = !approve || approveCanonicalRetryRequestUnlocked(ticket.canonicalId, ticket.purchaseId);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-admin-mock-updated"));
    return success;
  });
}

export function rejectCanonicalRetryRequest(requestId: string) {
  return withMockBusinessLock(() => {
    const key = adminMockStorageKey("tickets");
    const rows = safeRead<unknown>(key, []);
    if (!Array.isArray(rows)) return false;
    const ticket = rows.find((row) => isRecord(row) && row.canonicalId === requestId);
    if (!isRecord(ticket) || !["รอตรวจ", "รอตรวจสอบ"].includes(String(ticket.status))) return false;
    // An interrupted approval already owns this decision even before its ticket projection.
    if (safeRead<unknown>(`webb-demo-retry-decision:${encodeURIComponent(requestId)}`, null) !== null) return false;
    safeWrite(key, rows.map((row) => row === ticket ? { ...ticket, status: "ไม่อนุมัติ" } : row));
    const saved = safeRead<unknown>(key, []);
    const success = Array.isArray(saved) && saved.some((row) => isRecord(row) && row.canonicalId === requestId && row.status === "ไม่อนุมัติ");
    if (success && typeof window !== "undefined") window.dispatchEvent(new Event("webb-admin-mock-updated"));
    return success;
  });
}

/** Fixture deletion never owns canonical exam history, even for the same name. */
export function anonymizeAdminFixtureHistory(
  student: { name: string; username?: string },
  fallbackAttempts: unknown[],
  fallbackTickets: unknown[],
) {
  return withMockBusinessLock(() => {
    const deletedName = "ผู้ใช้งานที่ถูกลบไปแล้ว";
    for (const [key, fallback] of [["attempts", fallbackAttempts], ["tickets", fallbackTickets]] as const) {
      const storageKey = adminMockStorageKey(key);
      const saved = safeRead<unknown>(storageKey, fallback);
      if (!Array.isArray(saved)) throw new Error("ข้อมูลประวัติไม่ถูกต้อง");
      const next = saved.map((row) => {
        if (!isRecord(row)) return row;
        const canonical = typeof row.canonicalId === "string" || typeof row.purchaseId === "string" || (typeof row.id === "string" && row.id.startsWith("webb-attempt:"));
        if (canonical) return row;
        const matches = row.student === student.name || (!!student.username && typeof row.username === "string" && row.username.toLowerCase() === student.username.toLowerCase());
        return matches ? { ...row, student: deletedName, username: deletedName } : row;
      });
      // Throw before reporting success if persistence failed. Retrying is safe.
      if (typeof window === "undefined") throw new Error("ไม่สามารถบันทึกประวัติได้");
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    }
    window.dispatchEvent(new Event("webb-admin-mock-updated"));
  });
}

/** Presentation-only attempt actions cannot edit or replace canonical submissions. */
export function mapAdminFixtureAttempts<T extends { id: string }>(fallback: T[], update: (row: T) => T) {
  return withMockBusinessLock(() => {
    const key = adminMockStorageKey("attempts");
    const saved = safeRead<unknown>(key, fallback);
    if (!Array.isArray(saved)) throw new Error("ข้อมูลประวัติไม่ถูกต้อง");
    const next = saved.map((row) => {
      if (!isRecord(row) || typeof row.id !== "string") return row;
      if (row.id.startsWith("webb-attempt:") || typeof row.canonicalId === "string" || typeof row.purchaseId === "string") return row;
      return update(row as T);
    });
    if (typeof window === "undefined") throw new Error("ไม่สามารถบันทึกประวัติได้");
    window.localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event("webb-admin-mock-updated"));
  });
}
