import { webbPrisma } from "@/server/webb/prisma";
import { finalizeWebbAttempt } from "@/server/webb/finalize-attempt";

export async function sweepWebbAttempts(now = new Date()) {
  const candidates = await webbPrisma.$queryRaw<Array<{ id: string; attemptRef: string; studentId: string }>>`
    SELECT a.id, a."attemptRef", p."studentId"
    FROM webb_attempts a
    JOIN webb_purchases p ON p.id = a."purchaseId"
    JOIN webb_orders o ON o.id = p."orderId"
    WHERE a.status = 'in_progress' AND a."deadlineAt" <= ${now}
      AND p."examStatus" = 'started' AND o.status = 'PAID'
      AND a."versionBindingStatus" = 'KNOWN' AND p."versionBindingStatus" = 'KNOWN'
      AND a."examVersionId" = p."examVersionId" AND a."manifestHash" = p."manifestHash"
      AND NOT EXISTS (SELECT 1 FROM webb_purchase_revocations r WHERE r."purchaseId" = p.id)
    ORDER BY a."deadlineAt"
    LIMIT 100
  `;
  let finalized = 0;
  const failures: string[] = [];
  for (const attempt of candidates) {
    try {
      const result = await finalizeWebbAttempt({
        attemptId: attempt.id, studentId: attempt.studentId, answers: null, reason: "TIMEOUT",
      });
      if (!result.replayed) finalized += 1;
    } catch (error) {
      if (error instanceof Error && ["ATTEMPT_NOT_ACTIVE", "ATTEMPT_NOT_FOUND", "ATTEMPT_NOT_EXPIRED", "ATTEMPT_VERSION_REPLACED"].includes(error.message)) continue;
      if (typeof error === "object" && error && "code" in error && ["P2034", "P2002"].includes(String(error.code))) continue;
      failures.push(attempt.attemptRef);
      console.error(`[WebB Exam Sweep] Failed ${attempt.attemptRef}`, error);
    }
  }
  return { checked: candidates.length, finalized, failures };
}
