import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";

const querySchema = z.object({
  productId: z.string().trim().min(1).max(120).optional(),
  examSetId: z.string().trim().min(1).max(120).optional(),
}).strict();

const purchaseInclude = {
  order: { select: { id: true, orderRef: true, status: true, baseAmount: true, chargedAmount: true, paymentMethod: true, paidAt: true, createdAt: true } },
  student: { include: { account: { select: { username: true } } } },
  examSet: { select: { id: true, name: true } },
  revocation: { select: { id: true } },
  attempts: { select: { status: true } },
} satisfies Prisma.WebbPurchaseInclude;

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("students.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid entitlement filters" }, { status: 400 });
  try {
    const purchases = await webbPrisma.webbPurchase.findMany({
      where: {
        order: { status: { in: ["PAID", "REFUNDED"] } },
        ...(parsed.data.productId ? { productId: parsed.data.productId } : {}),
        ...(parsed.data.examSetId ? { examSetId: parsed.data.examSetId } : {}),
      },
      include: purchaseInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 500,
    });
    return Response.json({ ok: true, data: purchases.map((purchase) => {
      const submitted = purchase.attempts.some((attempt) => attempt.status === "submitted");
      const active = purchase.attempts.some((attempt) => attempt.status === "in_progress");
      const interrupted = purchase.attempts.some((attempt) => attempt.status === "interrupted");
      return {
        id: purchase.id,
        studentId: purchase.studentId,
        orderId: purchase.order.id,
        ref: purchase.order.orderRef,
        orderRef: purchase.order.orderRef,
        productId: purchase.productId,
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
        examStatus: submitted ? "submitted" : active ? "in-progress" : interrupted ? "interrupted" : "available",
        attempts: purchase.attemptsUsed,
        paymentStatus: purchase.order.status === "REFUNDED" ? "refunded" : "paid",
        revoked: Boolean(purchase.revocation),
      };
    }) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB entitlement store unavailable" }, { status: 503 });
  }
}
