import type { Prisma } from "@prisma/client";

export async function resetRetriedAttempt(tx: Prisma.TransactionClient, purchaseId: string, attemptId: string) {
  const current = await tx.webbAttempt.findFirst({
    where: { purchaseId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  if (current?.id !== attemptId) return false;
  // Keep the attempt reference for request history while retiring its exam state.
  const previousRounds = {
    purchaseId,
    OR: [{ id: attemptId }, { completionReason: { in: ["EXIT", "DISCONNECT"] } }],
  };
  await tx.webbAttempt.updateMany({
    where: { ...previousRounds, status: { in: ["submitted", "interrupted"] } },
    data: { status: "cancelled", answersJson: {}, durationSeconds: null, deadlineAt: null, expiredAt: null, lastSeenAt: null },
  });
  await tx.webbExamResult.updateMany({
    where: { purchaseId, attempt: { ...previousRounds, status: "cancelled" }, isPublished: true },
    data: { isPublished: false },
  });
  return true;
}
