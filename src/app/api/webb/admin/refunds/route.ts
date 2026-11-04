import { Prisma } from "@prisma/client";
import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { evaluateWebbRefundEligibility, hasExactWebbRefundEntitlementMapping } from "@/server/webb/refund-revoke-policy";
import { verifyWebbBundleSnapshot } from "@/server/webb/bundle-checkout-contract";
import { webbPrisma } from "@/server/webb/prisma";

const schema = z.object({ requestRef: z.string().trim().min(1).max(120), note: z.string().trim().min(3).max(1000) }).strict();

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("orders.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid refund authorization request" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const row = await tx.webbStudentRequest.findUnique({
        where: { requestRef: parsed.data.requestRef },
        include: { purchase: { include: { order: { include: { items: true, bundle: true, purchases: { include: { attempts: { select: { status: true } } } } } } } } },
      });
      if (!row || row.type !== "REFUND" || !row.purchase) throw new Error("REFUND_REQUEST_NOT_FOUND");
      if (row.status === "APPROVED") {
        const existing = await tx.webbRefundDecision.findUnique({ where: { requestId: row.id } });
        if (existing) return { decision: existing, replayed: true };
      }
      if (row.status !== "PENDING") throw new Error("REFUND_REQUEST_DECIDED");
      const order = row.purchase.order;
      if (row.purchase.studentId !== row.studentId || order.purchases.some((purchase) => purchase.studentId !== row.studentId)) throw new Error("REFUND_OWNERSHIP_MISMATCH");
      if (order.bundle && !verifyWebbBundleSnapshot(order.bundle.composition)) throw new Error("REFUND_ENTITLEMENT_SET_INCOMPLETE");
      const bundleMembers = order.bundle?.composition && typeof order.bundle.composition === "object" && !Array.isArray(order.bundle.composition)
        ? (order.bundle.composition as { members?: unknown }).members
        : null;
      const expectedBindings = Array.isArray(bundleMembers)
        ? bundleMembers.map((member) => {
          if (!member || typeof member !== "object" || Array.isArray(member)) return { productId: "", examSetId: null, examVersionId: null, manifestHash: null };
          const value = member as Record<string, unknown>;
          return {
            productId: typeof value.productId === "string" ? value.productId : "",
            examSetId: typeof value.examSetId === "string" ? value.examSetId : null,
            examVersionId: typeof value.examVersionId === "string" ? value.examVersionId : null,
            manifestHash: typeof value.manifestHash === "string" ? value.manifestHash : null,
          };
        })
        : order.items.map(({ productId, examSetId, examVersionId, manifestHash }) => ({ productId, examSetId, examVersionId, manifestHash }));
      const entitlementMappingValid = hasExactWebbRefundEntitlementMapping(
        expectedBindings,
        order.items.map(({ productId, examSetId, examVersionId, manifestHash }) => ({ productId, examSetId, examVersionId, manifestHash })),
        order.purchases.map(({ productId, examSetId, examVersionId, manifestHash }) => ({ productId, examSetId, examVersionId, manifestHash })),
      );
      const eligibility = evaluateWebbRefundEligibility({
        order: { status: order.status, chargedAmount: order.chargedAmount, currencyCode: order.currencyCode },
        purchases: order.purchases.map((purchase) => ({ attemptsUsed: purchase.attemptsUsed, attempts: purchase.attempts })),
        alreadyAuthorized: Boolean(await tx.webbRefundDecision.findUnique({ where: { orderId: order.id }, select: { id: true } })),
        entitlementMappingValid,
      });
      if (!eligibility.allowed) throw new Error("REFUND_NOT_ELIGIBLE");
      const now = new Date();
      const decision = await tx.webbRefundDecision.create({ data: {
        requestId: row.id, orderId: order.id, amount: new Prisma.Decimal(eligibility.amount.toFixed(2)),
        currencyCode: eligibility.currencyCode, status: "AUTHORIZED_PENDING_SETTLEMENT", authorizedById: access.userId,
        authorizedAt: now, decisionNote: parsed.data.note,
      } });
      await tx.webbStudentRequest.update({ where: { id: row.id }, data: {
        status: "APPROVED", decisionNote: parsed.data.note, decidedById: access.userId, decidedAt: now,
        events: { create: { actorId: access.userId, action: "AUTHORIZE_FULL_ORDER_REFUND_PENDING_SETTLEMENT", fromStatus: "PENDING", toStatus: "APPROVED", note: parsed.data.note } },
      } });
      await tx.webbAuditLog.create({ data: {
        time: now.toISOString(), actor: access.userId,
        action: `Authorize full-order refund pending provider settlement: ${parsed.data.note}`, target: order.orderRef,
      } });
      return { decision, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result.decision, replayed: result.replayed, settlementConfirmed: false, entitlementChanged: false }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      REFUND_REQUEST_NOT_FOUND: [404, "ไม่พบคำร้องคืนเงิน"],
      REFUND_REQUEST_DECIDED: [409, "คำร้องคืนเงินได้รับการพิจารณาแล้ว"],
      REFUND_OWNERSHIP_MISMATCH: [409, "รายการซื้อในคำสั่งซื้อไม่สอดคล้องกับเจ้าของคำร้อง"],
      REFUND_ENTITLEMENT_SET_INCOMPLETE: [409, "จำนวน Entitlement ไม่ครบตามคำสั่งซื้อ จึงยังอนุมัติคืนเงินไม่ได้"],
      REFUND_NOT_ELIGIBLE: [409, "คืนเงินได้เฉพาะยอดเต็มของคำสั่งซื้อที่ชำระแล้ว ระบุสกุลเงินได้ และยังไม่เคยเริ่มสอบ"],
    };
    if (error instanceof Error && errors[error.message]) return Response.json({ ok: false, error: errors[error.message][1] }, { status: errors[error.message][0] });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "คำสั่งซื้อเปลี่ยนระหว่างอนุมัติ กรุณาตรวจสอบแล้วลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to authorize WebB refund" }, { status: 503 });
  }
}
