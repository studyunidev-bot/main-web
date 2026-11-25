import type { Prisma } from "@prisma/client";

/** Expose a set in the purchase catalog only after its complete Version is published and bound. */
export async function activatePublishedExamSetForCatalog(
  tx: Prisma.TransactionClient,
  examSetId: string,
  productIds: readonly string[],
  actorId: string,
) {
  const [setResult, productResult] = await Promise.all([
    tx.webbExamSet.updateMany({
      where: { id: examSetId, isActive: false },
      data: { isActive: true },
    }),
    productIds.length
      ? tx.webbProduct.updateMany({
          where: { id: { in: [...new Set(productIds)] }, isActive: true, isTrial: false, isPublished: false },
          data: { isPublished: true },
        })
      : Promise.resolve({ count: 0 }),
  ]);

  if (setResult.count > 0 || productResult.count > 0) {
    await tx.webbAuditLog.create({
      data: {
        time: new Date().toISOString(),
        actor: actorId,
        action: "WEBB_PUBLISHED_EXAM_SET_ENABLED_IN_CATALOG",
        target: examSetId,
      },
    });
  }
}
