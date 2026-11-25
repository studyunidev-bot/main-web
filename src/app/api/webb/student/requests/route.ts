import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { isWebbRequestTargetValid, hashWebbRequestPayload } from "@/server/webb/student-request-contract";
import { isRetryTicketEligible } from "@/server/webb/retry-request-policy";
import { readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";
const schema = z.object({
  type: z.enum(["RETRY", "REFUND", "REVOKE"]),
  purchaseId: z.string().trim().min(1).max(120),
  attemptId: z.string().trim().min(1).max(120).nullable().optional(),
  reason: z.string().trim().min(3).max(1000),
}).strict();

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  try {
    const rows = await webbPrisma.webbStudentRequest.findMany({
      where: { studentId: identity.student.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
      select: { requestRef: true, type: true, status: true, purchaseId: true, attemptId: true, reason: true, decisionNote: true, createdAt: true, decidedAt: true },
    });
    return Response.json({ ok: true, data: rows }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถโหลดคำร้องได้ในขณะนี้" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const requestKey = request.headers.get("idempotency-key");
  if (!requestKey || requestKey.length > 200 || requestKey.trim() !== requestKey || /[\u0000-\u001f\u007f]/.test(requestKey)) {
    return Response.json({ ok: false, error: "กรุณาระบุ Request Key ที่ถูกต้อง" }, { status: 400 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isWebbRequestTargetValid(parsed.success ? parsed.data.type : "", parsed.success ? parsed.data.purchaseId : null, parsed.success ? parsed.data.attemptId ?? null : null)) {
    return Response.json({ ok: false, error: "กรุณาระบุชนิดคำร้องและ Purchase/Attempt ที่ถูกต้อง" }, { status: 400 });
  }
  const input = parsed.data;
  const payloadHash = hashWebbRequestPayload({ type: input.type, purchaseId: input.purchaseId, attemptId: input.attemptId ?? null, reason: input.reason });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const prior = await tx.webbStudentRequest.findUnique({ where: { studentId_requestKey: { studentId: identity.student.id, requestKey } } });
      if (prior) {
        if (prior.payloadHash !== payloadHash) throw new Error("IDEMPOTENCY_CONFLICT");
        return { request: prior, replayed: true };
      }
      const purchase = await tx.webbPurchase.findFirst({
        where: { id: input.purchaseId, studentId: identity.student.id, revocation: { is: null } },
        include: { order: true, examVersion: { select: { status: true } }, revocation: true },
      });
      if (!purchase || purchase.order.status !== "PAID" || purchase.versionBindingStatus !== "KNOWN" || !purchase.examVersionId || !purchase.manifestHash) throw new Error("PURCHASE_NOT_ELIGIBLE");
      const attempt = input.type === "RETRY" ? await tx.webbAttempt.findFirst({
          where: { id: input.attemptId!, purchaseId: purchase.id },
          include: { examVersion: { select: { status: true } } },
        }) : null;
      if (input.type === "RETRY") {
        if (!attempt || (await readWebbActiveRegradeVersionIds(tx, [purchase.examVersionId])).size || !isRetryTicketEligible({
          orderStatus: purchase.order.status, purchaseBindingStatus: purchase.versionBindingStatus,
          attemptBindingStatus: attempt.versionBindingStatus, purchaseVersionId: purchase.examVersionId,
          attemptVersionId: attempt.examVersionId, attemptVersionStatus: attempt.examVersion?.status ?? "UNKNOWN",
          purchaseManifestHash: purchase.manifestHash, attemptManifestHash: attempt.manifestHash,
          purchaseStatus: purchase.examStatus, attemptStatus: attempt.status, attemptsUsed: purchase.attemptsUsed,
          attemptsLimit: purchase.attemptsLimit, attemptExpiredAt: attempt.expiredAt, completionReason: attempt.completionReason,
        })) throw new Error("REQUEST_NOT_ELIGIBLE");
      }
      const duplicate = await tx.webbStudentRequest.findFirst({ where: {
        studentId: identity.student.id, type: input.type, purchaseId: purchase.id, attemptId: attempt?.id ?? null, status: "PENDING",
      } });
      if (duplicate) throw new Error("REQUEST_ALREADY_OPEN");
      const requestRow = await tx.webbStudentRequest.create({ data: {
        requestRef: `WR-${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`,
        studentId: identity.student.id, purchaseId: purchase.id, attemptId: attempt?.id ?? null,
        type: input.type, requestKey, payloadHash, reason: input.reason,
        events: { create: { actorId: identity.student.id, action: "SUBMITTED", toStatus: "PENDING", note: input.reason } },
      } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: identity.student.id, action: `ส่งคำร้อง ${input.type}`, target: requestRow.requestRef } });
      return { request: requestRow, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result.request, replayed: result.replayed }, { status: result.replayed ? 200 : 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      IDEMPOTENCY_CONFLICT: [409, "Request Key นี้ถูกใช้กับข้อมูลคำร้องอื่นแล้ว"],
      PURCHASE_NOT_ELIGIBLE: [409, "Purchase นี้ไม่เข้าเงื่อนไขคำร้อง"],
      REQUEST_NOT_ELIGIBLE: [409, "Attempt นี้ยังไม่เข้าเงื่อนไขคำร้อง"],
      REQUEST_ALREADY_OPEN: [409, "มีคำร้องประเภทเดียวกันที่รอพิจารณาอยู่แล้ว"],
    };
    if (error instanceof Error && errors[error.message]) return Response.json({ ok: false, error: errors[error.message][1] }, { status: errors[error.message][0] });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Purchase เปลี่ยนระหว่างบันทึกคำร้อง กรุณาตรวจสอบแล้วลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "ไม่สามารถบันทึกคำร้องได้ในขณะนี้" }, { status: 503 });
  }
}
