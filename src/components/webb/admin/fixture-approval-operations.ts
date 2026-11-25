import { formatThaiDateTime } from "../data";
import { withMockBusinessLock } from "../mock-business-lock";
import { safeRead, safeWrite, type DemoPurchase } from "../demo-store";
import { adminMockKey, readAdminMockPurchases, writeAdminMockPurchases, WEBB_ADMIN_MOCK_UPDATED } from "../webb-admin-mock-store";

export type LegacyApprovalTicket = {
  id: string;
  student: string;
  product: string;
  productId?: string;
  purchaseRef?: string;
  username?: string;
  examSet?: string;
  status: string;
  [key: string]: unknown;
};

function updateTickets<T extends LegacyApprovalTicket>(fallback: T[], update: (rows: T[]) => T[]) {
  const saved = safeRead<unknown>(adminMockKey("tickets"), fallback);
  if (!Array.isArray(saved)) throw new Error("ข้อมูลคำร้องไม่ถูกต้อง");
  const rows = saved as T[];
  const next = update(rows);
  safeWrite(adminMockKey("tickets"), next);
  return next;
}

function appendAttempt(ticket: LegacyApprovalTicket, detail: string, suffix: string) {
  const attempts = safeRead<Record<string, unknown>[]>(adminMockKey("attempts"), []);
  safeWrite(adminMockKey("attempts"), [{
    id: `ATT-${String(Date.now()).slice(-6)}`,
    student: ticket.student,
    username: ticket.username,
    product: `${ticket.product}${suffix}`,
    started: "รอเริ่มสอบ",
    status: "รอเริ่มสอบ",
    score: "—",
    events: [{ time: formatThaiDateTime(), action: detail, detail: `${ticket.id} · เปิดสิทธิ์สอบใหม่ ชุด ${ticket.examSet || "A"}` }],
  }, ...attempts]);
}

function appendLog(actor: string, action: string, target: string) {
  const logs = safeRead<Record<string, unknown>[]>(adminMockKey("logs"), []);
  safeWrite(adminMockKey("logs"), [{ time: formatThaiDateTime(), actor, action, target }, ...logs]);
}

function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(WEBB_ADMIN_MOCK_UPDATED));
}

export function approveLegacyApproval<T extends LegacyApprovalTicket>(ticket: T, fallback: T[], actor: string) {
  return withMockBusinessLock(() => {
    if (!ticket.purchaseRef || !ticket.username) return false;
    const purchases = readAdminMockPurchases();
    const linked = purchases.find((purchase) => purchase.paymentStatus === "paid" && purchase.ref === ticket.purchaseRef && purchase.profileSnapshot.username.toLowerCase() === ticket.username!.toLowerCase());
    if (!linked) return false;
    const nextPurchases: DemoPurchase[] = purchases.map((purchase) => purchase.ref === ticket.purchaseRef ? { ...purchase, examStatus: "available" } : purchase);
    writeAdminMockPurchases(nextPurchases);
    appendAttempt(ticket, "อนุมัติคำร้อง", " · รอบอนุมัติใหม่");
    appendLog(actor, "อนุมัติสอบใหม่", `${ticket.student} · ${ticket.product} · ${ticket.id}`);
    updateTickets(fallback, (rows) => rows.map((row) => row.id === ticket.id && !row.canonicalId ? { ...row, status: "อนุมัติ" } : row));
    notify();
    return true;
  });
}

export function rejectLegacyApproval<T extends LegacyApprovalTicket>(ticket: T, fallback: T[], actor: string) {
  return withMockBusinessLock(() => {
    updateTickets(fallback, (rows) => rows.map((row) => row.id === ticket.id && !row.canonicalId ? { ...row, status: "ไม่อนุมัติ" } : row));
    appendLog(actor, "ปฏิเสธคำร้องสอบใหม่", `${ticket.student} · ${ticket.product} · ${ticket.id}`);
    notify();
    return true;
  });
}

export function createLegacyApproval<T extends LegacyApprovalTicket>(ticket: T, fallback: T[], actor: string, approve: boolean) {
  return withMockBusinessLock(() => {
    if (approve) {
      const purchases = readAdminMockPurchases();
      const linked = purchases.find((purchase) => purchase.paymentStatus === "paid" && purchase.ref === ticket.purchaseRef && purchase.profileSnapshot.username.toLowerCase() === ticket.username?.toLowerCase());
      if (!linked) return false;
      writeAdminMockPurchases(purchases.map((purchase) => purchase.ref === ticket.purchaseRef ? { ...purchase, examStatus: "available" } : purchase));
      appendAttempt(ticket, "เจ้าหน้าที่เปิดเคสและอนุมัติสอบใหม่", " · รอบอนุมัติใหม่ (LINE)");
    }
    appendLog(actor, approve ? "เปิดเคสและอนุมัติสอบใหม่ (LINE)" : "เปิดเคสขอสอบใหม่ (LINE)", `${ticket.student} · ${ticket.product} · ${ticket.id}`);
    updateTickets(fallback, (rows) => [ticket, ...rows.filter((row) => row.id !== ticket.id)]);
    notify();
    return true;
  });
}
