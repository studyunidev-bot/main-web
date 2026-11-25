import { createHash } from "node:crypto";

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const row = value as Record<string, unknown>;
  return `{${Object.keys(row).sort().map((key) => `${JSON.stringify(key)}:${canonical(row[key])}`).join(",")}}`;
}

export function hashWebbRequestPayload(value: unknown) {
  return createHash("sha256").update(canonical(value)).digest("hex");
}

export function isWebbRequestTargetValid(type: string, purchaseId: string | null, attemptId: string | null) {
  if (type === "RETRY") return Boolean(purchaseId && attemptId);
  if (type === "REFUND" || type === "REVOKE") return Boolean(purchaseId && !attemptId);
  return false;
}

export function decideWebbStudentRequest(status: string, action: "APPROVE" | "REJECT") {
  if (status === "PENDING") return action === "APPROVE" ? "APPROVED" as const : "REJECTED" as const;
  if ((status === "APPROVED" && action === "APPROVE") || (status === "REJECTED" && action === "REJECT")) return "REPLAY" as const;
  return "CONFLICT" as const;
}
