import type { PreviewKind, PreviewRound, PreviewRoundAction } from "./preview-round-contract";
import { LiveExamApiError } from "./live-exam-api";

async function request(method: "POST" | "PATCH", payload: object): Promise<PreviewRound> {
  const body = JSON.stringify(payload);
  const response = await fetch("/api/webb/admin/preview-rounds", {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: method === "PATCH" && new TextEncoder().encode(body).byteLength < 32_000,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok || !result.data) {
    throw new LiveExamApiError(result?.error || "ไม่สามารถติดต่อระบบ Preview ได้", response.status);
  }
  return result.data;
}

export function openPreviewRound(examSetId: string, kind: PreviewKind, entryId: string, restartFrom?: string) {
  return request("POST", { examSetId, kind, entryId, restartFrom });
}

export function changePreviewRound(action: PreviewRoundAction) {
  return request("PATCH", action);
}
