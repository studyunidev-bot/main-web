import type { Prisma } from "@prisma/client";
import { examSetTimeWarningSettingKey } from "./exam-duration-contract";
import { examPartDisabledKey } from "./exam-part-availability";

export async function readTrialExamDeletion(tx: Prisma.TransactionClient, offerId: string, examSetId: string) {
  const binding = await tx.webbOfferSet.findUnique({
    where: { offerId_examSetId: { offerId, examSetId } },
    select: {
      offer: { select: {
        status: true, productId: true, product: { select: { isTrial: true, code: true } },
        _count: { select: { examSets: true, purchases: true, orderItems: true, orderBundles: true } },
      } },
      examSet: { select: {
        parts: { select: { id: true } },
        _count: { select: { offers: true, purchases: true, orderItems: true } },
      } },
    },
  });
  if (!binding?.offer.product.isTrial) return null;
  const { offer, examSet } = binding;
  if (offer._count.examSets !== 1) {
    return { action: "blocked", reason: "แพ็กเกตนี้ใช้ร่วมกับชุดสอบอื่น", binding } as const;
  }

  const protectedVersion = await tx.webbExamVersion.findFirst({
    where: {
      examSetId,
      OR: [
        { status: { not: "DRAFT" } },
        { publishedAt: { not: null } },
        { trialAttempts: { some: {} } },
        { trialResults: { some: {} } },
        { attempts: { some: {} } },
        { results: { some: {} } },
        { purchases: { some: {} } },
        { orderItems: { some: {} } },
        { scoreRegrades: { some: {} } },
        { previewRounds: { some: {} } },
        { reviews: { some: {} } },
        { solutions: { some: {} } },
        { artifacts: { some: { retirements: { some: {} } } } },
        { offerSets: { some: { offerId: { not: offerId } } } },
        { revisions: { some: { examSetId: { not: examSetId } } } },
      ],
    },
    select: { id: true },
  });
  const productReferences = { productId: { in: [offer.productId, offer.product.code] }, OR: [{ examSetId }, { examSetId: null }] };
  const [legacyPurchases, legacyOrders] = await Promise.all([
    tx.webbPurchase.count({ where: productReferences }),
    tx.webbOrderItem.count({ where: productReferences }),
  ]);
  if (protectedVersion || examSet._count.offers > 1 || examSet._count.purchases || examSet._count.orderItems ||
    offer._count.purchases || offer._count.orderItems || offer._count.orderBundles || legacyPurchases || legacyOrders) {
    return { action: "archive", reason: "ชุดนี้มีประวัติการสอบ การเผยแพร่ หรือข้อมูลอ้างอิง", binding } as const;
  }
  if (offer.status === "ACTIVE") {
    return { action: "deactivate", reason: "ปิดใช้งานหน้าบ้านก่อนลบชุดทดลอง", binding } as const;
  }
  return { action: "delete", reason: "", binding } as const;
}

export async function deleteUnusedTrialExam(
  tx: Prisma.TransactionClient,
  input: { offerId: string; examSetId: string; productId: string; partIds: string[]; actor: string },
) {
  const { offerId, examSetId, productId, partIds, actor } = input;
  const versionScope = { examVersion: { examSetId } };
  await tx.webbOfferSet.delete({ where: { offerId_examSetId: { offerId, examSetId } } });
  await tx.webbExamVersion.updateMany({
    where: { examSetId },
    data: { answerKeyRevisionId: null, scoringRevisionId: null, parentVersionId: null },
  });

  // Content-addressed objects can be shared with other sets. Remove only this set's database references.
  await tx.webbExamVersionArtifact.deleteMany({ where: versionScope });
  await tx.webbExamAnswerSlot.deleteMany({ where: { versionPart: versionScope } });
  await tx.webbExamQuestion.deleteMany({ where: versionScope });
  await tx.webbExamVersionPart.deleteMany({ where: versionScope });
  await tx.webbAnswerKeyRevision.deleteMany({ where: versionScope });
  await tx.webbScoringRevision.deleteMany({ where: versionScope });
  await tx.webbExamVersion.deleteMany({ where: { examSetId } });
  await tx.webbExamPart.deleteMany({ where: { examSetId } });
  await tx.webbSystemSetting.deleteMany({ where: { OR: [
    { settingKey: { in: [
      `exam-save-error:${examSetId}`, examSetTimeWarningSettingKey(examSetId),
      ...partIds.flatMap((id) => [examPartDisabledKey(id), `exam-part-tutor:v1:${id}`]),
    ] } },
    ...["exam-part-settings", "exam-part-draft", "exam-part-draft-pdf"].map((prefix) => ({
      settingKey: { startsWith: `${prefix}:${examSetId}:` },
    })),
  ] } });
  await tx.webbExamSet.delete({ where: { id: examSetId } });
  await tx.webbOffer.delete({ where: { id: offerId } });
  await tx.webbProduct.deleteMany({
    where: { id: productId, isTrial: true, offers: { none: {} } },
  });
  await tx.webbAuditLog.create({ data: {
    time: new Date().toISOString(), actor, action: "Deleted WebB Trial Exam Set", target: `${offerId}:${examSetId}`,
  } });
}
