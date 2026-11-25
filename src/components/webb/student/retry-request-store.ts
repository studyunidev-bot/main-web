import { withMockBusinessLock } from "../mock-business-lock";
import { safeRead, safeWrite } from "../demo-store";
import { adminMockKey, WEBB_ADMIN_MOCK_UPDATED } from "../webb-admin-mock-store";

/** Client-owned retry requests; synced with Admin tickets mock store. */
const LEGACY_CLIENT_RETRY_REQUESTS_KEY = "webb-admin-demo:tickets";

export type ClientRetryRequest = {
  id: string;
  student: string;
  product: string;
  productId: string;
  purchaseRef: string;
  purchaseId?: string;
  canonicalId?: string;
  username: string;
  examSet: string;
  reason: string;
  date: string;
  status: "รอตรวจ" | "รอตรวจสอบ" | "อนุมัติ" | "ไม่อนุมัติ";
};

function isValidRetryRequest(row: unknown): row is ClientRetryRequest {
  return (
    row !== null &&
    typeof row === "object" &&
    typeof (row as Record<string, unknown>).id === "string" &&
    typeof (row as Record<string, unknown>).purchaseRef === "string" &&
    typeof (row as Record<string, unknown>).productId === "string" &&
    typeof (row as Record<string, unknown>).status === "string"
  );
}

export function readClientRetryRequests(): ClientRetryRequest[] {
  const canonical = safeRead<unknown>(adminMockKey("tickets"), null);
  if (Array.isArray(canonical)) {
    return canonical.filter(isValidRetryRequest);
  }
  const value = safeRead<unknown>(LEGACY_CLIENT_RETRY_REQUESTS_KEY, []);
  return Array.isArray(value) ? value.filter(isValidRetryRequest) : [];
}

export function writeClientRetryRequests(requests: ClientRetryRequest[]) {
 return withMockBusinessLock(() => {
  requests = [...readClientRetryRequests().filter((row) => row.canonicalId), ...requests.filter((row) => !row.canonicalId)];
  safeWrite(adminMockKey("tickets"), requests);
  safeWrite(LEGACY_CLIENT_RETRY_REQUESTS_KEY, requests);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("webb-admin-demo-updated"));
    window.dispatchEvent(new Event(WEBB_ADMIN_MOCK_UPDATED));
  }
 });
}
