import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { isSameOriginMutation, getWebbStudentIdentity } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { isSerializationConflict, retryWebbOrderTransaction } from "@/server/webb/order-idempotency-core";
import { isOrderPartScopeCurrent, readDisabledExamPartIds, readOfferPartScope } from "@/server/webb/exam-part-availability";
import { historicalRegradeClosedMessage, readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";
import { verifyWebbBundleSnapshot } from "@/server/webb/bundle-checkout-contract";
import { isWebbPaymentSimulatorEnabled, isWebbPublicDemoOrder, readWebbPublicDemoExamSetId, WEBB_DEMO_PAYMENT_METHOD, webbPaymentOutcome, withWebbPaymentWindow } from "@/server/webb/payment-simulator-policy";
import { resolveWebbGlobalSalesOpen } from "@/server/webb/public-catalog-policy";

export const runtime = "nodejs";

const schema = z.object({ outcome: z.enum(["success", "failed", "cancelled", "timeout"]) }).strict();
const statusByOutcome = { success: "PAID", failed: "FAILED", cancelled: "CANCELLED", timeout: "EXPIRED" } as const;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const demoExamSetId = readWebbPublicDemoExamSetId(process.env);
  if (demoExamSetId === null && !isWebbPaymentSimulatorEnabled(process.env, identity.student.id)) return Response.json({ ok: false, error: "Payment Simulator is not enabled for this test account" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "สถานะการชำระเงินไม่ถูกต้อง" }, { status: 400 });
  const { id: orderIdentifier } = await context.params;
  try {
    const result = await retryWebbOrderTransaction(() => webbPrisma.$transaction(async (tx) => {
      const order = await tx.webbOrder.findFirst({
        where: { studentId: identity.student.id, OR: [{ id: orderIdentifier }, { orderRef: orderIdentifier }] },
        include: { items: { include: { examVersion: true } }, purchases: true, bundle: true },
      });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (demoExamSetId !== null && !isWebbPublicDemoOrder(order, demoExamSetId)) {
        throw new Error("ORDER_NOT_PUBLIC_DEMO");
      }
      const now = new Date();
      const outcome = order.status === "PENDING" || order.status === "EXPIRED" ?
        webbPaymentOutcome(order.createdAt, now, parsed.data.outcome) : parsed.data.outcome;
      const nextStatus = statusByOutcome[outcome];
      if (order.status === nextStatus) return { order, replayed: true };
      if (order.status === "PAID") throw new Error("ORDER_ALREADY_PAID");
      if (order.status !== "PENDING") throw new Error("ORDER_NOT_PENDING");
      if (demoExamSetId !== null) {
        const sales = await tx.webbSystemSetting.findUnique({ where: { settingKey: "sales" }, select: { value: true } });
        if (!resolveWebbGlobalSalesOpen(true, sales?.value)) throw new Error("PUBLIC_DEMO_SALES_PAUSED");
      }

      if (nextStatus === "PAID") {
        if (!order.items.length || order.purchases.length) throw new Error("ORDER_ENTITLEMENT_STATE_INVALID");
        let purchaseRows: (Prisma.WebbPurchaseCreateManyInput & { offerId: string; examSetId: string; requiredPartIds: string[] })[];
        if (order.bundle) {
          const composition = order.bundle.composition;
          if (!verifyWebbBundleSnapshot(composition) || !composition || typeof composition !== "object" || Array.isArray(composition)) {
            throw new Error("ORDER_BUNDLE_SNAPSHOT_INVALID");
          }
          const members = (composition as { members?: unknown }).members;
          if (!Array.isArray(members) || !members.length ||
            (composition as { compositionHash?: unknown }).compositionHash !== order.bundle.compositionHash ||
            (composition as { currencyCode?: unknown }).currencyCode !== order.bundle.currencyCode ||
            (composition as { taxTreatment?: unknown }).taxTreatment !== order.bundle.taxTreatment) throw new Error("ORDER_BUNDLE_SNAPSHOT_INVALID");
          const memberRows = members as { examSetId: string; examSetName: string; productId: string; examVersionId: string; manifestHash: string; requiredPartIds?: string[] }[];
          const versions = await tx.webbExamVersion.findMany({ where: { id: { in: memberRows.map((member) => member.examVersionId) } } });
          if (versions.length !== memberRows.length || memberRows.some((member) => {
            const version = versions.find((row) => row.id === member.examVersionId);
            return !version || version.status !== "PUBLISHED" || version.examSetId !== member.examSetId || version.manifestHash !== member.manifestHash;
          })) throw new Error("ORDER_VERSION_BINDING_INVALID");
          purchaseRows = memberRows.map((member) => ({
            orderId: order.id, studentId: order.studentId, productId: member.productId,
            subjectTitle: (composition as { offerName: string }).offerName, setName: member.examSetName,
            offerId: order.bundle!.offerId, examSetId: member.examSetId, examVersionId: member.examVersionId,
            manifestHash: member.manifestHash, requiredPartIds: member.requiredPartIds ?? [], versionBindingStatus: "KNOWN" as const,
          }));
        } else {
          purchaseRows = order.items.map((item) => {
            const version = item.examVersion;
            if (!item.offerId || !item.examSetId || !item.examVersionId || !item.manifestHash ||
              !version || version.status !== "PUBLISHED" || version.examSetId !== item.examSetId ||
              version.manifestHash !== item.manifestHash) throw new Error("ORDER_VERSION_BINDING_INVALID");
            return {
              orderId: order.id,
              studentId: order.studentId,
              productId: item.productId,
              subjectTitle: item.title,
              setName: item.setId,
              offerId: item.offerId,
              examSetId: item.examSetId,
              examVersionId: item.examVersionId,
              manifestHash: item.manifestHash,
              requiredPartIds: item.requiredPartIds,
              versionBindingStatus: "KNOWN" as const,
            };
          });
        }
        if ((await readWebbActiveRegradeVersionIds(tx,
          purchaseRows.flatMap(({ examVersionId }) => examVersionId ? [examVersionId] : []))).size) {
          throw new Error("HISTORICAL_REGRADE_CLOSED");
        }
        const [offers, disabled] = await Promise.all([
          tx.webbOffer.findMany({
            where: { id: { in: [...new Set(purchaseRows.map((row) => row.offerId))] } },
            select: { id: true, requiredParts: true, examSets: {
              select: { examSetId: true, examSet: { select: { parts: { select: { id: true, code: true } } } } },
            } },
          }),
          readDisabledExamPartIds(tx),
        ]);
        for (const row of purchaseRows) {
          const offer = offers.find((entry) => entry.id === row.offerId);
          const parts = offer?.examSets.find((binding) => binding.examSetId === row.examSetId)?.examSet.parts;
          if (!offer || !parts) throw new Error("ORDER_PART_SCOPE_CHANGED");
          const { configured, available } = readOfferPartScope(offer.requiredParts, parts, disabled);
          if (!isOrderPartScopeCurrent(row.requiredPartIds, configured, available)) throw new Error("ORDER_PART_SCOPE_CHANGED");
        }
        const owned = await tx.webbPurchase.findFirst({
          where: {
            studentId: order.studentId,
            revocation: null,
            OR: purchaseRows.flatMap((purchase) => [
              { examSetId: purchase.examSetId },
              { examVersionId: purchase.examVersionId },
              { productId: purchase.productId, setName: purchase.setName },
            ]),
          },
          select: { id: true },
        });
        if (owned) throw new Error("ORDER_ALREADY_OWNS_CONTENT");
        await tx.webbPurchase.createMany({ data: purchaseRows });
      }
      const updated = await tx.webbOrder.update({
        where: { id: order.id },
        data: { status: nextStatus, paymentMethod: WEBB_DEMO_PAYMENT_METHOD, ...(nextStatus === "PAID" ? { paidAt: now } : {}) },
        include: { items: true, purchases: true, bundle: true },
      });
      await tx.webbAuditLog.create({
        data: {
          time: now.toISOString(),
          actor: identity.student.id,
          action: `Payment simulator outcome: ${outcome}`,
          target: order.orderRef,
        },
      });
      return { order: updated, replayed: false };
    }, { isolationLevel: "Serializable" }));
    return Response.json({ ok: true, data: withWebbPaymentWindow(result.order, true), purchases: result.order.purchases, replayed: result.replayed, simulatorEnabled: true, serverTime: new Date() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const knownErrors: Record<string, [number, string]> = {
      ORDER_NOT_PUBLIC_DEMO: [403, "คำสั่งซื้อนี้ไม่รองรับการชำระเงินแบบ Demo"],
      PUBLIC_DEMO_SALES_PAUSED: [409, "ระบบปิดรับการชำระเงินแบบ Demo ชั่วคราว"],
      ORDER_PART_SCOPE_CHANGED: [409, "รายละเอียดชุดสอบมีการเปลี่ยนแปลง กรุณาตรวจสอบรายการล่าสุดก่อนยืนยันซื้อ"],
      ORDER_NOT_FOUND: [404, "ไม่พบคำสั่งซื้อ"],
      ORDER_ALREADY_PAID: [409, "คำสั่งซื้อนี้ชำระเงินแล้ว"],
      ORDER_NOT_PENDING: [409, "คำสั่งซื้อนี้ไม่อยู่ในสถานะรอชำระ"],
      ORDER_ALREADY_OWNS_CONTENT: [409, "คุณมีสิทธิ์สอบรายการนี้แล้ว ไม่สามารถซื้อซ้ำได้"],
      ORDER_ENTITLEMENT_STATE_INVALID: [409, "ข้อมูลสิทธิ์สอบของคำสั่งซื้อไม่สอดคล้องกัน"],
      ORDER_VERSION_BINDING_INVALID: [409, "Exam Version ในคำสั่งซื้อไม่ตรงกับ Version ที่เผยแพร่"],
      HISTORICAL_REGRADE_CLOSED: [409, historicalRegradeClosedMessage],
      ORDER_BUNDLE_SNAPSHOT_INVALID: [409, "ข้อมูล Bundle ในคำสั่งซื้อไม่ถูกต้อง"],
    };
    if (error instanceof Error && knownErrors[error.message]) {
      const [status, message] = knownErrors[error.message];
      return Response.json({ ok: false, ...(error.message === "ORDER_PART_SCOPE_CHANGED" ? { code: error.message } : {}), error: message }, { status });
    }
    if (isSerializationConflict(error)) {
      return Response.json({ ok: false, error: "คำสั่งซื้อเปลี่ยนระหว่างดำเนินการ กรุณาตรวจสอบสถานะก่อนลองใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ไม่สามารถบันทึกผลการชำระเงินจำลองได้" }, { status: 503 });
  }
}
