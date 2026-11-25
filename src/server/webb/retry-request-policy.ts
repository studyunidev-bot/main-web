export type RetryTicketAction = "อนุมัติ" | "ปฏิเสธ";
export type RetryTicketStatus = "รอพิจารณา" | "อนุมัติแล้ว" | "ปฏิเสธ";

export function decideRetryTicketTransition(status: string, action: RetryTicketAction): "apply" | "replay" | "conflict" {
  if (status === "รอพิจารณา") return "apply";
  if (status === "อนุมัติแล้ว" && action === "อนุมัติ") return "replay";
  if (status === "ปฏิเสธ" && action === "ปฏิเสธ") return "replay";
  return "conflict";
}

export function decideRetryRequestReplay(
  existing: Readonly<{ reason: string }> | null,
  reason: string,
): "new" | "replay" | "conflict" {
  if (!existing) return "new";
  return existing.reason === reason ? "replay" : "conflict";
}

export function isRetryTicketEligible(input: Readonly<{
  orderStatus: string;
  purchaseBindingStatus: string;
  attemptBindingStatus: string;
  purchaseVersionId: string | null;
  attemptVersionId: string | null;
  attemptVersionStatus: string;
  purchaseManifestHash: string | null;
  attemptManifestHash: string | null;
  purchaseStatus: string;
  attemptStatus: string;
  attemptsUsed: number;
  attemptsLimit: number;
  attemptExpiredAt?: Date | null;
  completionReason?: string | null;
}>, allowFinishedRound = false): boolean {
  const completedAttempt = input.attemptStatus === "submitted" && input.purchaseStatus === "submitted" &&
    (allowFinishedRound || input.completionReason === "EXIT" || input.completionReason === "DISCONNECT");
  const expiredAttempt = input.attemptStatus === "interrupted" && input.purchaseStatus === "interrupted" &&
    input.attemptExpiredAt instanceof Date && Number.isFinite(input.attemptExpiredAt.getTime());
  return input.orderStatus === "PAID" && input.purchaseBindingStatus === "KNOWN" && input.attemptBindingStatus === "KNOWN" &&
    Boolean(input.purchaseVersionId && input.purchaseVersionId === input.attemptVersionId) &&
    input.attemptVersionStatus === "PUBLISHED" && Boolean(input.purchaseManifestHash && input.purchaseManifestHash === input.attemptManifestHash) &&
    (completedAttempt || expiredAttempt) &&
    Number.isInteger(input.attemptsUsed) && Number.isInteger(input.attemptsLimit) &&
    input.attemptsUsed >= input.attemptsLimit && input.attemptsLimit >= 1;
}

export function isAdminRetryCaseEligible(purchase: {
  order: { status: string };
  revocation: unknown;
  versionBindingStatus: string;
  examVersionId: string | null;
  manifestHash: string | null;
  examStatus: string;
  attemptsUsed: number;
  attemptsLimit: number;
}, attempt: {
  versionBindingStatus: string;
  examVersionId: string | null;
  manifestHash: string | null;
  status: string;
  expiredAt: Date | null;
  completionReason: string | null;
  examVersion: { status: string } | null;
}, allowFinishedRound = false) {
  return !purchase.revocation && isRetryTicketEligible({
    orderStatus: purchase.order.status,
    purchaseBindingStatus: purchase.versionBindingStatus,
    attemptBindingStatus: attempt.versionBindingStatus,
    purchaseVersionId: purchase.examVersionId,
    attemptVersionId: attempt.examVersionId,
    attemptVersionStatus: attempt.examVersion?.status ?? "UNKNOWN",
    purchaseManifestHash: purchase.manifestHash,
    attemptManifestHash: attempt.manifestHash,
    purchaseStatus: purchase.examStatus,
    attemptStatus: attempt.status,
    attemptsUsed: purchase.attemptsUsed,
    attemptsLimit: purchase.attemptsLimit,
    attemptExpiredAt: attempt.expiredAt, completionReason: attempt.completionReason,
  }, allowFinishedRound);
}
