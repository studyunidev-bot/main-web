import type { Prisma } from "@prisma/client";

type VersionRef = {
  id: string;
  examSetId: string;
  revision: number;
};

type RolloverAttempt = {
  id: string;
  status: string;
  versionBindingStatus: string;
  examVersionId: string | null;
  manifestHash: string | null;
  examVersion: VersionRef | null;
};

type RolloverPurchase = {
  id: string;
  examSetId: string | null;
  examVersionId: string | null;
  manifestHash: string | null;
  versionBindingStatus: string;
  examStatus: string;
  attemptsUsed: number;
  orderStatus: string;
  isRevoked: boolean;
  examVersion: VersionRef | null;
  attempts: RolloverAttempt[];
};

export type ExamVersionRolloverTarget = VersionRef & { manifestHash: string };

export type ExamVersionRolloverPlan = {
  purchaseId: string;
  previousVersionId: string;
  previousManifestHash: string;
  attemptIds: string[];
  attemptsUsedAfter: number;
};

type ReplacedAttemptState = {
  status: string;
  examVersionId: string | null;
  versionBindingStatus: string;
  examVersion: VersionRef | null;
  purchase: {
    examSetId: string | null;
    examVersionId: string | null;
    versionBindingStatus: string;
    examVersion: VersionRef | null;
  };
};

export function isAttemptVersionReplaced(attempt: ReplacedAttemptState) {
  const previousVersion = attempt.examVersion;
  const currentVersion = attempt.purchase.examVersion;
  return attempt.status === "interrupted" &&
    attempt.versionBindingStatus === "KNOWN" &&
    attempt.purchase.versionBindingStatus === "KNOWN" &&
    Boolean(attempt.examVersionId && attempt.purchase.examVersionId) &&
    attempt.examVersionId !== attempt.purchase.examVersionId &&
    previousVersion?.id === attempt.examVersionId &&
    currentVersion?.id === attempt.purchase.examVersionId &&
    previousVersion.examSetId === attempt.purchase.examSetId &&
    currentVersion.examSetId === attempt.purchase.examSetId &&
    currentVersion.revision > previousVersion.revision;
}

/** Pure eligibility and attempt-slot planner; it does not mutate persistence. */
export function planExamVersionRollover(
  purchases: readonly RolloverPurchase[],
  target: ExamVersionRolloverTarget,
): ExamVersionRolloverPlan[] {
  return purchases.flatMap((purchase) => {
    const currentVersion = purchase.examVersion;
    const eligible = purchase.examSetId === target.examSetId &&
      purchase.versionBindingStatus === "KNOWN" &&
      (purchase.examStatus === "started" || (purchase.examStatus === "available" && purchase.attempts.every((attempt) => attempt.status === "interrupted"))) &&
      purchase.orderStatus === "PAID" &&
      !purchase.isRevoked &&
      Boolean(purchase.examVersionId && purchase.manifestHash) &&
      currentVersion?.id === purchase.examVersionId &&
      currentVersion.examSetId === target.examSetId &&
      currentVersion.revision < target.revision &&
      currentVersion.id !== target.id;
    if (!eligible) return [];

    const activeAttempts = purchase.attempts.filter((attempt) => attempt.status === "in_progress");
    if ((purchase.examStatus === "started" && !activeAttempts.length) || activeAttempts.some((attempt) =>
      attempt.versionBindingStatus !== "KNOWN" ||
      attempt.examVersionId !== purchase.examVersionId ||
      attempt.manifestHash !== purchase.manifestHash ||
      attempt.examVersion?.id !== purchase.examVersionId ||
      attempt.examVersion.examSetId !== target.examSetId ||
      attempt.examVersion.revision >= target.revision
    )) return [];
    const attemptIds = activeAttempts.map((attempt) => attempt.id);
    if (!attemptIds.length && purchase.examStatus !== "available") return [];

    return [{
      purchaseId: purchase.id,
      previousVersionId: purchase.examVersionId!,
      previousManifestHash: purchase.manifestHash!,
      attemptIds,
      attemptsUsedAfter: Math.max(0, purchase.attemptsUsed - attemptIds.length),
    }];
  });
}

/**
 * Applies rollover inside the caller's publication transaction. The caller
 * owns transaction boundaries and isolation; this function never commits.
 */
export async function rolloverActiveExamAttempts(
  tx: Prisma.TransactionClient,
  target: ExamVersionRolloverTarget,
  publishedAt: Date,
  actorId: string,
  matchingOfferIds: readonly string[],
) {
  if (!matchingOfferIds.length) return { purchasesRolledOver: 0, attemptsRolledOver: 0 };

  const purchases = await tx.webbPurchase.findMany({
    where: {
      examSetId: target.examSetId,
      offerId: { in: [...matchingOfferIds] },
      versionBindingStatus: "KNOWN",
      OR: [
        { examStatus: "started", attempts: { some: { status: "in_progress" } } },
        { examStatus: "available", attempts: { none: { status: { not: "interrupted" } } } },
      ],
      order: { status: "PAID" },
      revocation: { is: null },
    },
    include: {
      examVersion: { select: { id: true, examSetId: true, revision: true } },
      order: { select: { status: true } },
      revocation: { select: { id: true } },
      attempts: {
        where: { status: "in_progress" },
        include: { examVersion: { select: { id: true, examSetId: true, revision: true } } },
      },
    },
  });

  const targetParts = purchases.some((purchase) => purchase.requiredPartIds.length)
    ? await tx.webbExamVersionPart.findMany({ where: { examVersionId: target.id }, select: { partId: true } })
    : [];
  const targetPartIds = new Set(targetParts.map((part) => part.partId));
  const eligiblePurchases = purchases.filter((purchase) => purchase.requiredPartIds.every((id) => targetPartIds.has(id)));
  const plan = planExamVersionRollover(eligiblePurchases.map((purchase) => ({
    id: purchase.id,
    examSetId: purchase.examSetId,
    examVersionId: purchase.examVersionId,
    manifestHash: purchase.manifestHash,
    versionBindingStatus: purchase.versionBindingStatus,
    examStatus: purchase.examStatus,
    attemptsUsed: purchase.attemptsUsed,
    orderStatus: purchase.order.status,
    isRevoked: purchase.revocation !== null,
    examVersion: purchase.examVersion,
    attempts: purchase.attempts,
  })), target);

  let attemptsRolledOver = 0;
  for (const item of plan) {
    const interrupted = item.attemptIds.length ? await tx.webbAttempt.updateMany({
      where: {
        id: { in: item.attemptIds },
        purchaseId: item.purchaseId,
        status: "in_progress",
        examVersionId: item.previousVersionId,
        manifestHash: item.previousManifestHash,
        versionBindingStatus: "KNOWN",
      },
      data: { status: "interrupted" },
    }) : { count: 0 };
    if (interrupted.count !== item.attemptIds.length) {
      throw new Error("Active Exam Attempts changed during publication; reload and retry");
    }

    const rebound = await tx.webbPurchase.updateMany({
      where: {
        id: item.purchaseId,
        examSetId: target.examSetId,
        offerId: { in: [...matchingOfferIds] },
        examVersionId: item.previousVersionId,
        manifestHash: item.previousManifestHash,
        versionBindingStatus: "KNOWN",
        examStatus: item.attemptIds.length ? "started" : "available",
        order: { status: "PAID" },
        revocation: { is: null },
      },
      data: {
        examVersionId: target.id,
        manifestHash: target.manifestHash,
        versionBindingStatus: "KNOWN",
        examStatus: "available",
        attemptsUsed: item.attemptsUsedAfter,
      },
    });
    if (rebound.count !== 1) {
      throw new Error("Student purchase changed during publication; reload and retry");
    }

    await tx.webbAuditLog.create({ data: {
      time: publishedAt.toISOString(),
      actor: actorId,
      action: "WEBB_ACTIVE_ATTEMPT_VERSION_ROLLED_OVER",
      target: item.purchaseId,
    } });
    attemptsRolledOver += interrupted.count;
  }

  return { purchasesRolledOver: plan.length, attemptsRolledOver };
}
