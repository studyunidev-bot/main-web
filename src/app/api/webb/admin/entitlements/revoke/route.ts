import { z } from "zod";
import { randomUUID } from "node:crypto";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { evaluateWebbRevokeEligibility } from "@/server/webb/refund-revoke-policy";
import { webbPrisma } from "@/server/webb/prisma";
import { hashWebbRequestPayload } from "@/server/webb/student-request-contract";

const schema = z.object({ requestRef: z.string().trim().min(1).max(120), note: z.string().trim().min(3).max(1000) }).strict();
const directSchema = z.object({ purchaseId: z.string().uuid(), note: z.string().trim().min(3).max(1000) }).strict();

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("approvals.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const root = await webbPrisma.webbAdminMembership.findFirst({ where: { userId: access.userId, isActive: true, role: { key: "super-admin", isActive: true } }, select: { id: true } }).catch(() => null);
  if (!root) return Response.json({ ok: false, error: "ต้องเป็น Super Admin จึงจะถอนสิทธิ์สอบได้" }, { status: 403 });
  const parsed = directSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลรายการซื้อหรือเหตุผลไม่ถูกต้อง" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const purchase = await tx.webbPurchase.findUnique({
        where: { id: parsed.data.purchaseId },
        include: { order: true, attempts: { select: { status: true } }, revocation: true },
      });
      if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
      if (purchase.revocation) return { revokedAt: purchase.revocation.revokedAt, replayed: true };
      if (purchase.examStatus !== "submitted") throw new Error("REVOKE_NOT_ELIGIBLE");
      const eligibility = evaluateWebbRevokeEligibility({
        paid: purchase.order.status === "PAID", alreadyRevoked: false, attempts: purchase.attempts,
      });
      if (!eligibility.allowed) throw new Error(eligibility.activeAttempt ? "REVOKE_ACTIVE_ATTEMPT" : "REVOKE_NOT_ELIGIBLE");
      const now = new Date();
      const changed = await tx.webbPurchase.updateMany({
        where: { id: purchase.id, order: { status: "PAID" }, revocation: { is: null }, attempts: { none: { status: "in_progress" } } },
        data: { updatedAt: now },
      });
      if (changed.count !== 1) throw new Error("REVOKE_TARGET_CONFLICT");
      await tx.webbPurchaseRevocation.create({ data: { purchaseId: purchase.id, revokedById: access.userId, reason: parsed.data.note, revokedAt: now } });
      const requestRef = `WR-${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
      await tx.webbStudentRequest.create({ data: {
        requestRef, studentId: purchase.studentId, purchaseId: purchase.id, type: "REVOKE", status: "APPROVED",
        requestKey: `admin-direct:${randomUUID()}`,
        payloadHash: hashWebbRequestPayload({ type: "REVOKE", purchaseId: purchase.id, attemptId: null, reason: parsed.data.note }),
        reason: parsed.data.note, decisionNote: parsed.data.note, decidedById: access.userId, decidedAt: now,
        events: { create: { actorId: access.userId, action: "DIRECT_REVOKE_PURCHASE_ACCESS", toStatus: "APPROVED", note: parsed.data.note } },
      } });
      await tx.webbAuditLog.create({ data: { time: now.toISOString(), actor: access.userId,
        action: `Revoke WebB Purchase access; history retained: ${parsed.data.note}`, target: purchase.id } });
      return { revokedAt: now, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { purchaseId: parsed.data.purchaseId, accessRevokedAt: result.revokedAt }, replayed: result.replayed, historyPreserved: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, [number, string]> = {
        PURCHASE_NOT_FOUND: [404, "ไม่พบรายการซื้อ"],
        REVOKE_ACTIVE_ATTEMPT: [409, "รอบสอบยังดำเนินอยู่ ไม่สามารถถอนสิทธิ์ได้"],
        REVOKE_NOT_ELIGIBLE: [409, "รายการซื้อนี้ถอนสิทธิ์ไม่ได้"],
        REVOKE_TARGET_CONFLICT: [409, "สิทธิ์สอบเปลี่ยนระหว่างดำเนินการ กรุณาโหลดใหม่"],
      };
      if (messages[error.message]) return Response.json({ ok: false, error: messages[error.message][1] }, { status: messages[error.message][0] });
    }
    return Response.json({ ok: false, error: "ถอนสิทธิ์สอบไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("approvals.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const root = await webbPrisma.webbAdminMembership.findFirst({ where: { userId: access.userId, isActive: true, role: { key: "super-admin", isActive: true } }, select: { id: true } }).catch(() => null);
  if (!root) return Response.json({ ok: false, error: "WebB Super Admin permission required for entitlement revocation" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid entitlement revocation request" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const row = await tx.webbStudentRequest.findUnique({
        where: { requestRef: parsed.data.requestRef },
        include: { purchase: { include: { order: true, attempts: { select: { status: true } }, revocation: true } } },
      });
      if (!row || row.type !== "REVOKE" || !row.purchase) throw new Error("REVOKE_REQUEST_NOT_FOUND");
      if (row.status === "APPROVED" && row.purchase.revocation) return { request: row, revocation: row.purchase.revocation, replayed: true };
      if (row.status !== "PENDING") throw new Error("REVOKE_REQUEST_DECIDED");
      if (row.purchase.studentId !== row.studentId) throw new Error("REVOKE_OWNERSHIP_MISMATCH");
      const eligibility = evaluateWebbRevokeEligibility({
        paid: row.purchase.order.status === "PAID", alreadyRevoked: Boolean(row.purchase.revocation), attempts: row.purchase.attempts,
      });
      if (!eligibility.allowed) throw new Error(eligibility.activeAttempt ? "REVOKE_ACTIVE_ATTEMPT" : "REVOKE_NOT_ELIGIBLE");
      const now = new Date();
      const changed = await tx.webbPurchase.updateMany({
        where: { id: row.purchase.id, studentId: row.studentId, order: { status: "PAID" }, revocation: { is: null },
          attempts: { none: { status: "in_progress" } } },
        data: { updatedAt: now },
      });
      if (changed.count !== 1) throw new Error("REVOKE_TARGET_CONFLICT");
      const revocation = await tx.webbPurchaseRevocation.create({ data: { purchaseId: row.purchase.id, revokedById: access.userId, reason: parsed.data.note, revokedAt: now } });
      const updated = await tx.webbStudentRequest.update({ where: { id: row.id }, data: {
        status: "APPROVED", decisionNote: parsed.data.note, decidedById: access.userId, decidedAt: now,
        events: { create: { actorId: access.userId, action: "REVOKE_PURCHASE_ACCESS", fromStatus: "PENDING", toStatus: "APPROVED", note: parsed.data.note } },
      } });
      await tx.webbAuditLog.create({ data: {
        time: now.toISOString(), actor: access.userId,
        action: `Revoke WebB Purchase access; history retained: ${parsed.data.note}`, target: row.purchase.id,
      } });
      return { request: updated, revocation, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { requestRef: result.request.requestRef, purchaseId: result.revocation.purchaseId, accessRevokedAt: result.revocation.revokedAt }, replayed: result.replayed, historyPreserved: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      REVOKE_REQUEST_NOT_FOUND: [404, "ไม่พบคำร้องถอนสิทธิ์"],
      REVOKE_REQUEST_DECIDED: [409, "คำร้องถอนสิทธิ์ได้รับการพิจารณาแล้ว"],
      REVOKE_OWNERSHIP_MISMATCH: [409, "Purchase ไม่สอดคล้องกับเจ้าของคำร้อง"],
      REVOKE_ACTIVE_ATTEMPT: [409, "ไม่สามารถถอนสิทธิ์ขณะที่มีรอบสอบกำลังดำเนินอยู่"],
      REVOKE_NOT_ELIGIBLE: [409, "Purchase นี้ไม่เข้าเงื่อนไขถอนสิทธิ์"],
      REVOKE_TARGET_CONFLICT: [409, "Purchase เปลี่ยนระหว่างถอนสิทธิ์ กรุณาตรวจสอบแล้วลองใหม่"],
    };
    if (error instanceof Error && errors[error.message]) return Response.json({ ok: false, error: errors[error.message][1] }, { status: errors[error.message][0] });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Purchase เปลี่ยนระหว่างดำเนินการ กรุณาตรวจสอบแล้วลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to revoke WebB entitlement" }, { status: 503 });
  }
}
