/**
 * Webb Client API Helper (Student Journey)
 * Provides typed, fail-safe communication with /api/webb endpoints.
 */
import { isWebbLiveMode } from "./webb-runtime-mode.ts";

export const isLiveWebbApi = isWebbLiveMode;

let pendingStudentSession: Promise<Response> | undefined;

export function fetchWebbStudentSession(): Promise<Response> {
  if (!pendingStudentSession) {
    pendingStudentSession = fetch("/api/webb/auth/student/session", {
      credentials: "same-origin", cache: "no-store",
    }).finally(() => { pendingStudentSession = undefined; });
  }
  return pendingStudentSession.then((response) => response.clone());
}

export type WebbTrialOfferingPart = {
  id: string;
  title: string;
  position: number;
  contentMode?: "pdf" | "structured";
  questionCount?: number;
  questionStart?: number;
  durationMinutes?: number;
  choiceCount?: number;
  scoreMaximum?: number;
  responseMode?: "single" | "multiple" | "pair" | "linked";
  examPdfUrl?: string;
  answers?: Array<{ value: string; score: number }>;
};

export type WebbTrialOffering = {
  offerId?: string;
  productId: string;
  title: string;
  displayTitle?: string;
  set: string;
  setId: string;
  setPosition: number;
  offerPosition: number;
  durationMinutes: number | null;
  warningMinutes?: number;
  questionCount: number;
  questionStart?: number;
  choiceCount?: number;
  scoreMaximum?: number;
  responseMode?: "single" | "multiple" | "pair" | "linked";
  examPdfUrl?: string;
  answers?: Array<{ value: string; score: number }>;
  parts: WebbTrialOfferingPart[];
};

export function sortWebbTrialOfferings(offerings: readonly WebbTrialOffering[]) {
  return [...offerings].sort((left, right) =>
    left.setPosition - right.setPosition ||
    left.set.localeCompare(right.set, "th") ||
    left.offerPosition - right.offerPosition ||
    left.title.localeCompare(right.title, "th") ||
    (left.offerId ?? left.setId).localeCompare(right.offerId ?? right.setId),
  );
}

export class WebbStudentRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

async function webbStudentRequest(url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    throw new WebbStudentRequestError(result?.error || `WebB request failed (${response.status})`, response.status, result?.code);
  }
  return result;
}
export async function fetchWebbEntitlementsApi() {
  try {
    const result = await webbStudentRequest("/api/webb/exam/entitlements");
    if (!Array.isArray(result.data)) throw new Error("รูปแบบข้อมูลสิทธิ์สอบไม่ถูกต้อง");
    return result.data as unknown[];
  } catch (error) {
    if (isLiveWebbApi()) throw error;
    console.warn("[Webb API] Entitlements fallback to mock:", error);
    return null;
  }
}

export type WebbEntitlementView = {
  subjectId: string;
  family?: { id: string; name: string };
  productId: string;
  title: string;
  detail: string;
  set: string;
  duration: string;
  questions: string;
  status: "available" | "in-progress" | "submitted" | "interrupted";
  purchaseRef?: string;
  purchaseId: string;
  resultId?: string;
};

export function mapWebbEntitlements(rows: unknown[]): WebbEntitlementView[] {
  return rows.map((value) => {
    if (!value || typeof value !== "object") throw new TypeError("Invalid WebB entitlement");
    const row = value as Record<string, unknown>;
    if (
      typeof row.id !== "string" || typeof row.productId !== "string" ||
      typeof row.subjectTitle !== "string" || typeof row.setName !== "string"
    ) throw new TypeError("Invalid WebB entitlement fields");

    const status = row.examStatus === "started" ? "in-progress" : row.examStatus;
    if (!["available", "in-progress", "submitted", "interrupted"].includes(String(status))) {
      throw new TypeError("Invalid WebB entitlement status");
    }
    const order = row.order && typeof row.order === "object" ? row.order as Record<string, unknown> : null;
    const family = row.family && typeof row.family === "object" ? row.family as Record<string, unknown> : null;
    const partTitles = Array.isArray(row.partTitles)
      ? row.partTitles.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : [];
    const durationMinutes = typeof row.durationMinutes === "number" && row.durationMinutes > 0 ? row.durationMinutes : null;
    const questionCount = typeof row.questionCount === "number" && row.questionCount > 0 ? row.questionCount : null;
    return {
      subjectId: typeof row.subjectId === "string" ? row.subjectId : row.productId,
      family: typeof family?.id === "string" && typeof family.name === "string"
        ? { id: family.id, name: family.name }
        : undefined,
      productId: row.productId,
      title: row.subjectTitle,
      detail: partTitles.length > 0 ? partTitles.join(" · ") : row.subjectTitle,
      set: row.setName,
      duration: durationMinutes !== null ? `${durationMinutes} นาที` : "—",
      questions: questionCount !== null ? `${questionCount} ข้อ` : "—",
      status: status as WebbEntitlementView["status"],
      purchaseRef: typeof order?.orderRef === "string" ? order.orderRef : undefined,
      purchaseId: row.id,
      resultId: typeof row.resultId === "string" ? row.resultId : undefined,
    };
  });
}

export async function fetchWebbCatalog() {
  try {
    return await webbStudentRequest("/api/webb/catalog");
  } catch (err) {
    if (isLiveWebbApi()) throw err;
    console.warn("[Webb API] Catalog fallback to mock:", err);
    return null;
  }
}

export async function fetchWebbTrialCatalogApi(): Promise<WebbTrialOffering[]> {
  const result = await webbStudentRequest("/api/webb/exam/trial/catalog");
  if (!Array.isArray(result.data)) throw new Error("รูปแบบรายการข้อสอบทดลองไม่ถูกต้อง");
  return result.data as WebbTrialOffering[];
}

export async function createWebbOrderApi(orderData: { items: { offerId: string; examSetId: string; quote?: string }[] }, idempotencyKey: string) {
  try {
    return await webbStudentRequest("/api/webb/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(orderData),
    });
  } catch (err) {
    if (isLiveWebbApi()) throw err;
    console.warn("[Webb API] Order fallback to mock:", err);
    return null;
  }
}

export async function fetchWebbOrdersApi({ allowGuest = false, orderRef }: { allowGuest?: boolean; orderRef?: string } = {}) {
  try {
    const url = orderRef === undefined ? "/api/webb/orders" : `/api/webb/orders?ref=${encodeURIComponent(orderRef)}`;
    const result = await webbStudentRequest(url);
    if (!Array.isArray(result.data)) throw new Error("รูปแบบข้อมูล Order ไม่ถูกต้อง");
    return result;
  } catch (err) {
    if (allowGuest && err instanceof WebbStudentRequestError && err.status === 401) return null;
    if (isLiveWebbApi()) throw err;
    console.warn("[Webb API] Orders fallback to mock:", err);
    return null;
  }
}

export async function fetchWebbStudentRequestsApi() {
  const response = await webbStudentRequest("/api/webb/student/requests");
  if (!Array.isArray(response.data)) throw new Error("รูปแบบประวัติคำร้องไม่ถูกต้อง");
  return response.data as unknown[];
}

export async function createWebbStudentRequestApi(
  input: { type: "RETRY"; purchaseId: string; attemptId: string; reason: string },
  idempotencyKey: string,
) {
  return webbStudentRequest("/api/webb/student/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export async function payWebbOrderApi(orderRef: string, outcome: "success" | "failed" | "cancelled" | "timeout" = "success") {
  try {
    return await webbStudentRequest(`/api/webb/orders/${encodeURIComponent(orderRef)}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outcome }),
    });
  } catch (err) {
    if (isLiveWebbApi()) throw err;
    console.warn("[Webb API] Payment fallback to mock:", err);
    return null;
  }
}

export async function submitWebbExamApi(attemptId: string, payload: {
  answers: Record<string, string | string[]>;
}) {
  try {
    return await webbStudentRequest(`/api/webb/exam/attempts/${encodeURIComponent(attemptId)}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (isLiveWebbApi()) throw err;
    console.warn("[Webb API] Submit fallback to mock:", err);
    return null;
  }
}
