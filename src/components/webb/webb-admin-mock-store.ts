import type { DemoPurchase, DemoRankingResult } from "./demo-store";
import { readMockValue, writeMockValue } from "./mock-storage";

export const WEBB_ADMIN_MOCK_PREFIX = "webb-admin-mock:";
export const WEBB_ADMIN_MOCK_UPDATED = "webb-admin-mock-updated";
export const WEBB_ADMIN_MOCK_PURCHASES_KEY = `${WEBB_ADMIN_MOCK_PREFIX}purchases`;
export const WEBB_ADMIN_MOCK_RANKINGS_KEY = `${WEBB_ADMIN_MOCK_PREFIX}rankings`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validRows<T>(value: unknown, isRow: (row: unknown) => row is T, fallback: T[]): T[] {
  return Array.isArray(value) && value.every(isRow) ? value : fallback;
}

function isMockPurchase(value: unknown): value is DemoPurchase {
  return isRecord(value) && typeof value.ref === "string" &&
    typeof value.productId === "string" && typeof value.amount === "number" &&
    isRecord(value.profileSnapshot) && typeof value.profileSnapshot.username === "string" &&
    ["available", "in-progress", "submitted", "interrupted"].includes(String(value.examStatus));
}

function isMockRanking(value: unknown): value is DemoRankingResult {
  return isRecord(value) && typeof value.username === "string" &&
    typeof value.productId === "string" && typeof value.version === "string" &&
    typeof value.score === "number" && typeof value.submittedAt === "number";
}

const mockPurchases: DemoPurchase[] = [
  {
    ref: "DO-2570-0001",
    orderRef: "DO-2570-0001",
    productId: "tgat-full",
    examSet: "A",
    amount: 197,
    baseAmount: 179,
    payment: "PromptPay QR",
    purchasedAt: "2026-07-14 18:20",
    receipt: "ใบเสร็จจำลอง DO-2570-0001",
    profileSnapshot: { username: "sss", citizenId: "", firstName: "สมชาย", lastName: "ศิริกุล", phone: "", email: "somchai@example.com", province: "ขอนแก่น", school: "โรงเรียนตัวอย่างวิทยา", education: "ม.6" },
    examStatus: "submitted",
    attempts: 1,
    paymentStatus: "paid",
  },
  {
    ref: "DO-2570-0002",
    orderRef: "DO-2570-0002",
    productId: "tgat-full",
    examSet: "A",
    amount: 197,
    baseAmount: 179,
    payment: "PromptPay QR",
    purchasedAt: "2026-10-04 12:50",
    receipt: "ใบเสร็จจำลอง DO-2570-0002",
    profileSnapshot: { username: "nicha", citizenId: "", firstName: "ณิชา", lastName: "วัฒนกุล", phone: "", email: "nicha.w@example.test", province: "เชียงใหม่", school: "โรงเรียนเตรียมศึกษา", education: "ม.6" },
    examStatus: "submitted",
    attempts: 1,
    paymentStatus: "paid",
  },
  {
    ref: "DO-2570-0003",
    orderRef: "DO-2570-0003",
    productId: "tgat-full",
    examSet: "A",
    amount: 197,
    baseAmount: 179,
    payment: "PromptPay QR",
    purchasedAt: "2026-10-03 09:45",
    receipt: "ใบเสร็จจำลอง DO-2570-0003",
    profileSnapshot: { username: "thanakorn", citizenId: "", firstName: "ธนกร", lastName: "พิพัฒน์กุล", phone: "", email: "thanakorn@example.test", province: "ขอนแก่น", school: "โรงเรียนหอพระ", education: "ม.5" },
    examStatus: "submitted",
    attempts: 1,
    paymentStatus: "paid",
  },
  {
    ref: "DO-2570-0004",
    orderRef: "DO-2570-0004",
    productId: "tgat-full",
    examSet: "A",
    amount: 197,
    baseAmount: 179,
    payment: "PromptPay QR",
    purchasedAt: "2026-10-02 14:30",
    receipt: "ใบเสร็จจำลอง DO-2570-0004",
    profileSnapshot: { username: "pimchanok", citizenId: "", firstName: "พิมพ์ชนก", lastName: "สุขใจ", phone: "", email: "pimchanok@example.test", province: "เชียงใหม่", school: "โรงเรียนยุพราชวิทยาลัย", education: "ม.6" },
    examStatus: "submitted",
    attempts: 1,
    paymentStatus: "paid",
  },
  {
    ref: "DO-2570-0007",
    orderRef: "DO-2570-0007",
    productId: "tgat-full",
    examSet: "A",
    amount: 197,
    baseAmount: 179,
    payment: "PromptPay QR",
    purchasedAt: "2026-10-06 10:15",
    receipt: "ใบเสร็จจำลอง DO-2570-0007",
    profileSnapshot: { username: "varisara", citizenId: "", firstName: "วริศรา", lastName: "รุ่งเรือง", phone: "", email: "varisara@example.test", province: "เชียงใหม่", school: "โรงเรียนยุพราชวิทยาลัย", education: "ม.6" },
    examStatus: "interrupted",
    attempts: 1,
    paymentStatus: "paid",
  },
];

export function adminMockKey(key: string) {
  return `${WEBB_ADMIN_MOCK_PREFIX}${key}`;
}

export function readAdminMockPurchases() {
  return validRows(readMockValue<unknown>(WEBB_ADMIN_MOCK_PURCHASES_KEY, mockPurchases), isMockPurchase, mockPurchases).map(
    (purchase) => ({
      ...purchase,
      payment: purchase.payment === "Manual Grant" || purchase.ref.startsWith("GRANT-") ? "Manual Grant" : "PromptPay QR",
    }),
  );
}

export function writeAdminMockPurchases(purchases: DemoPurchase[]) {
  writeMockValue(WEBB_ADMIN_MOCK_PURCHASES_KEY, purchases);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WEBB_ADMIN_MOCK_UPDATED));
}

export function readAdminMockRankings() {
  return validRows(readMockValue<unknown>(WEBB_ADMIN_MOCK_RANKINGS_KEY, []), isMockRanking, [] as DemoRankingResult[]);
}

export function writeAdminMockRankings(rankings: DemoRankingResult[]) {
  writeMockValue(WEBB_ADMIN_MOCK_RANKINGS_KEY, rankings);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WEBB_ADMIN_MOCK_UPDATED));
}

export type DemoMockAttempt = {
  id: string;
  student: string;
  username?: string;
  product: string;
  started: string;
  status: "ส่งแล้ว" | "กำลังสอบ" | "รอเริ่มสอบ" | "ผิดปกติ" | "ยกเลิก" | string;
  score: string;
  events?: { time: string; action: string; detail: string }[];
};

export const initialMockAttempts: DemoMockAttempt[] = [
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
  {
    id: "ATT-006",
    student: "ภัทรพล สว่างแจ้ง",
    product: "Full TGAT · ชุด A",
    started: "2026-10-01 14:20",
    status: "ส่งแล้ว",
    score: "74.8 / 100",
  },
];

export const WEBB_ADMIN_MOCK_ATTEMPTS_KEY = `${WEBB_ADMIN_MOCK_PREFIX}attempts`;

function isMockAttempt(value: unknown): value is DemoMockAttempt {
  return isRecord(value) && typeof value.id === "string" &&
    typeof value.student === "string" && typeof value.product === "string" &&
    typeof value.started === "string" && typeof value.status === "string" &&
    typeof value.score === "string";
}

export function readAdminMockAttempts(): DemoMockAttempt[] {
  const legacy = validRows(readMockValue<unknown>("webb-admin-demo:attempts", initialMockAttempts), isMockAttempt, initialMockAttempts);
  return validRows(readMockValue<unknown>(WEBB_ADMIN_MOCK_ATTEMPTS_KEY, legacy), isMockAttempt, legacy);
}

export function writeAdminMockAttempts(attempts: DemoMockAttempt[]) {
  writeMockValue(WEBB_ADMIN_MOCK_ATTEMPTS_KEY, attempts);
  writeMockValue("webb-admin-demo:attempts", attempts);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WEBB_ADMIN_MOCK_UPDATED));
}

