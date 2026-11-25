import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { decideWebbStudentRequest } from "@/server/webb/student-request-contract";
import { isRetryTicketEligible } from "@/server/webb/retry-request-policy";
import { readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";
import { webbPrisma } from "@/server/webb/prisma";
import { resetRetriedAttempt } from "@/server/webb/reset-retried-attempt";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(100).optional(),
  examSetId: z.string().trim().min(1).max(120).optional(),
  type: z.enum(["ALL", "RETRY", "REFUND", "REVOKE"]).default("ALL"),
  status: z.enum(["ALL", "PENDING", "APPROVED", "REJECTED"]).default("ALL"),
});

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("approvals.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid request filters" }, { status: 400 });
  const { page, limit, q, type, status, examSetId } = parsed.data;
  const where = { ...(type === "ALL" ? {} : { type }), ...(status === "ALL" ? {} : { status }),
    ...(examSetId ? { purchase: { examSetId } } : {}),
    ...(q ? { OR: [
      { requestRef: { contains: q, mode: "insensitive" as const } },
      { reason: { contains: q, mode: "insensitive" as const } },
      { student: { is: { firstName: { contains: q, mode: "insensitive" as const } } } },
      { student: { is: { lastName: { contains: q, mode: "insensitive" as const } } } },
      { purchase: { is: { subjectTitle: { contains: q, mode: "insensitive" as const } } } },
    ] } : {}) };
  try {
    const [rows, total] = await webbPrisma.$transaction([
      webbPrisma.webbStudentRequest.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
        select: { id: true, requestRef: true, studentId: true, purchaseId: true, attemptId: true, type: true, status: true, reason: true, decisionNote: true, decidedById: true, decidedAt: true, createdAt: true,
          student: { select: { firstName: true, lastName: true, account: { select: { username: true } } } },
          purchase: { select: { productId: true, subjectTitle: true, setName: true, order: { select: { orderRef: true } } } },
          attempt: { select: { attemptRef: true } },
        } }),
      webbPrisma.webbStudentRequest.count({ where }),
    ]);
    return Response.json({ ok: true, data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB request store unavailable" }, { status: 503 });
  }
}

const decisionSchema = z.object({ requestRef: z.string().trim().min(1).max(120), action: z.enum(["APPROVE", "REJECT"]), note: z.string().trim().min(3).max(1000) }).strict();

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("approvals.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid request decision" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const row = await tx.webbStudentRequest.findUnique({
        where: { requestRef: parsed.data.requestRef },
        include: { purchase: { include: { order: true, examVersion: { select: { status: true } }, revocation: true } }, attempt: { include: { examVersion: { select: { status: true } } } } },
      });
      if (!row) throw new Error("REQUEST_NOT_FOUND");
      const nextStatus = decideWebbStudentRequest(row.status, parsed.data.action);
      if (nextStatus === "REPLAY") return { request: row, replayed: true, effectApplied: false };
      if (nextStatus === "CONFLICT") throw new Error("REQUEST_ALREADY_DECIDED");
      if (parsed.data.action === "APPROVE" && row.type !== "RETRY") throw new Error("SPECIALIZED_DECISION_REQUIRED");
      let effectApplied = false;
      if (parsed.data.action === "APPROVE" && row.type === "RETRY") {
        const purchase = row.purchase;
        const attempt = row.attempt;
        if (!purchase || !attempt || purchase.revocation || purchase.studentId !== row.studentId || attempt.purchaseId !== purchase.id ||
          !isRetryTicketEligible({ orderStatus: purchase.order.status, purchaseBindingStatus: purchase.versionBindingStatus,
            attemptBindingStatus: attempt.versionBindingStatus, purchaseVersionId: purchase.examVersionId,
            attemptVersionId: attempt.examVersionId, attemptVersionStatus: attempt.examVersion?.status ?? "UNKNOWN",
            purchaseManifestHash: purchase.manifestHash, attemptManifestHash: attempt.manifestHash,
            purchaseStatus: purchase.examStatus, attemptStatus: attempt.status, attemptsUsed: purchase.attemptsUsed,
            attemptsLimit: purchase.attemptsLimit, attemptExpiredAt: attempt.expiredAt, completionReason: attempt.completionReason })) throw new Error("REQUEST_NOT_ELIGIBLE");
        if ((await readWebbActiveRegradeVersionIds(tx, purchase.examVersionId ? [purchase.examVersionId] : [])).size) {
          throw new Error("REQUEST_NOT_ELIGIBLE");
        }
        const changed = await tx.webbPurchase.updateMany({
          where: { id: purchase.id, studentId: row.studentId, order: { status: "PAID" }, examStatus: purchase.examStatus, attemptsUsed: purchase.attemptsUsed, attemptsLimit: purchase.attemptsLimit },
          data: { attemptsLimit: { increment: 1 }, examStatus: "available" },
        });
        if (changed.count !== 1) throw new Error("REQUEST_TARGET_CONFLICT");
        if (!(await resetRetriedAttempt(tx, purchase.id, attempt.id))) throw new Error("REQUEST_TARGET_CONFLICT");
        effectApplied = true;
      }
      const decidedAt = new Date();
      const updated = await tx.webbStudentRequest.update({ where: { id: row.id }, data: {
        status: nextStatus, decisionNote: parsed.data.note, decidedById: access.userId, decidedAt,
        events: { create: { actorId: access.userId, action: parsed.data.action, fromStatus: row.status, toStatus: nextStatus, note: parsed.data.note } },
      } });
      await tx.webbAuditLog.create({ data: { time: decidedAt.toISOString(), actor: access.userId, action: `${parsed.data.action} ${row.type} request`, target: row.requestRef } });
      return { request: updated, replayed: false, effectApplied };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result.request, replayed: result.replayed, effectApplied: result.effectApplied,
      note: result.request.type === "REFUND" || result.request.type === "REVOKE" ? "Decision does not settle a provider payment or change entitlement." : undefined }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      REQUEST_NOT_FOUND: [404, "ไม่พบคำร้อง"],
      REQUEST_ALREADY_DECIDED: [409, "คำร้องนี้ได้รับการพิจารณาแล้วด้วยผลลัพธ์อื่น"],
      REQUEST_NOT_ELIGIBLE: [409, "Purchase หรือ Attempt ไม่เข้าเงื่อนไขที่อนุมัติได้"],
      REQUEST_TARGET_CONFLICT: [409, "สิทธิ์สอบเปลี่ยนแปลงระหว่างพิจารณา กรุณาโหลดใหม่"],
      SPECIALIZED_DECISION_REQUIRED: [409, "Refund และ Revoke ต้องใช้ Endpoint ที่ตรวจสิทธิ์และ Eligibility เฉพาะ"],
    };
    if (error instanceof Error && errors[error.message]) return Response.json({ ok: false, error: errors[error.message][1] }, { status: errors[error.message][0] });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "คำร้องเปลี่ยนระหว่างพิจารณา กรุณาโหลดใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to persist WebB request decision" }, { status: 503 });
  }
}
