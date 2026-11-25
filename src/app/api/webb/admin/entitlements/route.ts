import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { isAdminRetryCaseEligible } from "@/server/webb/retry-request-policy";

const querySchema = z.object({
  productId: z.string().trim().min(1).max(120).optional(),
  examSetId: z.string().trim().min(1).max(120).optional(),
  catalog: z.literal("1").optional(),
}).strict().refine((query) => !query.catalog || Boolean(query.examSetId));

const purchaseInclude = {
  order: { select: { id: true, orderRef: true, status: true, baseAmount: true, chargedAmount: true, paymentMethod: true, paidAt: true, createdAt: true } },
  student: { include: { account: { select: { username: true } } } },
  examSet: { select: { id: true, name: true } },
  revocation: { select: { id: true } },
  attempts: {
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    take: 1,
    select: {
      id: true, attemptRef: true, status: true, startedAt: true, submittedAt: true,
      deadlineAt: true, expiredAt: true, completionReason: true, examVersionId: true,
      versionBindingStatus: true, manifestHash: true, examVersion: { select: { status: true } },
    },
  },
} satisfies Prisma.WebbPurchaseInclude;

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("students.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid entitlement filters" }, { status: 400 });
  const { catalog, productId, examSetId } = parsed.data;
  try {
    const purchases = await webbPrisma.webbPurchase.findMany({
      where: {
        order: { status: { in: catalog ? ["PAID", "REFUNDED", "CANCELLED"] : ["PAID", "REFUNDED"] } },
        ...(productId ? { productId } : {}),
        ...(examSetId ? { examSetId } : {}),
      },
      include: {
        ...purchaseInclude,
        requests: {
          where: { type: "RETRY", status: "PENDING", ...(catalog ? {} : { id: { in: [] } }) },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { requestRef: true, reason: true, attemptId: true, attempt: { select: { attemptRef: true } } },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 500,
    });
    return Response.json({ ok: true, data: purchases.map((purchase) => {
      const latestAttempt = purchase.attempts[0];
      const canApproveRetry = Boolean(latestAttempt && isAdminRetryCaseEligible(purchase, latestAttempt));
      const examStatus = latestAttempt?.status === "submitted"
        ? "submitted"
        : latestAttempt?.status === "in_progress"
          ? "in-progress"
          : latestAttempt?.status === "interrupted"
            ? "interrupted"
            : purchase.examStatus === "started"
              ? "in-progress"
              : purchase.examStatus;
      return {
        id: purchase.id,
        studentId: purchase.studentId,
        orderId: purchase.order.id,
        ref: purchase.order.orderRef,
        orderRef: purchase.order.orderRef,
        productId: purchase.productId,
        subjectTitle: purchase.subjectTitle,
        offerId: purchase.offerId || undefined,
        examSet: purchase.examSet?.name || purchase.setName,
        examSetId: purchase.examSetId || undefined,
        amount: purchase.order.chargedAmount,
        baseAmount: purchase.order.baseAmount,
        payment: purchase.order.paymentMethod,
        purchasedAt: purchase.order.createdAt.toISOString(),
        purchasedAtIso: purchase.order.createdAt.toISOString(),
        receipt: purchase.order.orderRef,
        profileSnapshot: {
          id: purchase.studentId,
          username: purchase.student.account?.username || purchase.student.email.split("@")[0],
          citizenId: purchase.student.citizenId || "",
          firstName: purchase.student.firstName,
          lastName: purchase.student.lastName,
          phone: purchase.student.phone || "",
          email: purchase.student.email,
          province: purchase.student.province || "",
          school: purchase.student.school || "",
          education: purchase.student.education || "",
        },
        examStatus,
        attempts: purchase.attemptsUsed,
        paymentStatus: purchase.order.status === "REFUNDED" ? "refunded" : "paid",
        revoked: Boolean(purchase.revocation),
        ...(catalog ? {
          billCancelled: purchase.order.status === "CANCELLED",
          canApproveRetry,
          canResetRound: Boolean(latestAttempt && isAdminRetryCaseEligible(purchase, latestAttempt, true)),
          pendingRetries: purchase.requests.map(({ requestRef, reason, attemptId, attempt }) => ({
            requestRef, reason, attemptRef: attempt?.attemptRef,
            canApprove: canApproveRetry && latestAttempt?.id === attemptId,
          })),
        } : {}),
        latestAttempt: latestAttempt ? {
          id: latestAttempt.id,
          attemptRef: latestAttempt.attemptRef,
          status: latestAttempt.status,
          startedAt: latestAttempt.startedAt.toISOString(),
          submittedAt: latestAttempt.submittedAt?.toISOString() || null,
          ...(catalog ? {
            deadlineAt: latestAttempt.deadlineAt?.toISOString() ?? null,
            completionReason: latestAttempt.completionReason,
          } : {}),
        } : undefined,
      };
    }) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB entitlement store unavailable" }, { status: 503 });
  }
}
