import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { decideRetryRequestReplay, isRetryTicketEligible } from "@/server/webb/retry-request-policy";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

const schema = z.object({
  attemptRef: z.string().trim().min(1).max(120),
  reason: z.string().trim().min(3).max(1000),
}).strict();

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  try {
    const tickets = await webbPrisma.webbTicket.findMany({
      where: { studentId: identity.student.id, status: { in: ["รอพิจารณา", "อนุมัติแล้ว", "ปฏิเสธ"] } },
      select: { ticketRef: true, attemptRef: true, reason: true, status: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return Response.json({ ok: true, data: tickets.map((ticket) => ({
      ticketRef: ticket.ticketRef,
      attemptRef: ticket.attemptRef,
      reason: ticket.reason,
      status: ticket.status === "อนุมัติแล้ว" ? "อนุมัติ" as const : ticket.status === "ปฏิเสธ" ? "ปฏิเสธ" as const : "รอตรวจ" as const,
      createdAt: ticket.createdAt.toISOString(),
    })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถโหลดคำร้องได้ในขณะนี้" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณาระบุ Attempt และเหตุผลของคำร้อง" }, { status: 400 });

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const attempt = await tx.webbAttempt.findUnique({
        where: { attemptRef: parsed.data.attemptRef },
        include: { purchase: { include: { order: true, examSet: true, revocation: true } }, examVersion: { select: { status: true } } },
      });
      if (!attempt || attempt.purchase.studentId !== identity.student.id) throw new Error("ATTEMPT_NOT_FOUND");
      if (attempt.purchase.revocation) throw new Error("PURCHASE_REVOKED");
      const existing = await tx.webbTicket.findFirst({ where: { studentId: identity.student.id, attemptRef: attempt.attemptRef } });
      const replay = decideRetryRequestReplay(existing, parsed.data.reason);
      if (replay === "replay") return { ticket: existing!, replayed: true };
      if (replay === "conflict") throw new Error("RETRY_REQUEST_ALREADY_EXISTS");
      if (!isRetryTicketEligible({
        orderStatus: attempt.purchase.order.status,
        purchaseBindingStatus: attempt.purchase.versionBindingStatus,
        attemptBindingStatus: attempt.versionBindingStatus,
        purchaseVersionId: attempt.purchase.examVersionId,
        attemptVersionId: attempt.examVersionId,
        attemptVersionStatus: attempt.examVersion?.status ?? "UNKNOWN",
        purchaseManifestHash: attempt.purchase.manifestHash,
        attemptManifestHash: attempt.manifestHash,
        purchaseStatus: attempt.purchase.examStatus,
        attemptStatus: attempt.status,
        attemptsUsed: attempt.purchase.attemptsUsed,
        attemptsLimit: attempt.purchase.attemptsLimit,
        attemptExpiredAt: attempt.expiredAt, completionReason: attempt.completionReason,
      })) throw new Error("RETRY_REQUEST_NOT_ELIGIBLE");

      const student = identity.student;
      const ticket = await tx.webbTicket.create({
        data: {
          ticketRef: `TKT-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
          studentId: student.id,
          studentName: student.displayName || `${student.firstName} ${student.lastName}`.trim(),
          product: attempt.purchase.examSet?.name || attempt.purchase.subjectTitle,
          attemptRef: attempt.attemptRef,
          reason: parsed.data.reason,
          status: "รอพิจารณา",
        },
      });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(),
        actor: student.id,
        action: "ส่งคำร้องขอสอบใหม่",
        target: ticket.ticketRef,
      } });
      return { ticket, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result.ticket, replayed: result.replayed }, {
      status: result.replayed ? 200 : 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      ATTEMPT_NOT_FOUND: [404, "ไม่พบรอบสอบของบัญชีนี้"],
      RETRY_REQUEST_NOT_ELIGIBLE: [409, "Attempt นี้ยังไม่เข้าเงื่อนไขขอสอบใหม่"],
      RETRY_REQUEST_ALREADY_EXISTS: [409, "Attempt นี้มีคำร้องขอสอบใหม่แล้ว"],
      PURCHASE_REVOKED: [409, "Purchase นี้ถูกถอนสิทธิ์แล้ว"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "Attempt นี้มีการเปลี่ยนแปลงพร้อมกัน กรุณาโหลดใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ไม่สามารถบันทึกคำร้องขอสอบใหม่ได้ในขณะนี้" }, { status: 503 });
  }
}
