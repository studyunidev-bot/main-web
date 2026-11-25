import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { decideRetryTicketTransition, isRetryTicketEligible, type RetryTicketAction } from "@/server/webb/retry-request-policy";
import { resetRetriedAttempt } from "@/server/webb/reset-retried-attempt";
import { readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";
import { z } from "zod";

const canonicalTicketStatuses = ["รอพิจารณา", "อนุมัติแล้ว", "ปฏิเสธ"] as const;
const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["ทั้งหมด", "รอตรวจ", "อนุมัติ", "ไม่อนุมัติ"]).default("ทั้งหมด"),
});

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("approvals.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    page: params.get("page") ?? undefined,
    limit: params.get("limit") ?? undefined,
    q: params.get("q") ?? undefined,
    status: params.get("status") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid approval filters or pagination" }, { status: 400 });

  try {
    const { page, limit, q, status } = parsed.data;
    const dbStatus = status === "อนุมัติ" ? "อนุมัติแล้ว" : status === "ไม่อนุมัติ" ? "ปฏิเสธ" : undefined;
    const where = {
      status: status === "ทั้งหมด" ? { in: [...canonicalTicketStatuses] } : status === "รอตรวจ" ? "รอพิจารณา" : dbStatus,
      ...(q ? { OR: [
        { ticketRef: { contains: q, mode: "insensitive" as const } },
        { studentName: { contains: q, mode: "insensitive" as const } },
        { product: { contains: q, mode: "insensitive" as const } },
        { attemptRef: { contains: q, mode: "insensitive" as const } },
        { reason: { contains: q, mode: "insensitive" as const } },
      ] } : {}),
    };
    const [tickets, total] = await webbPrisma.$transaction([
      webbPrisma.webbTicket.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      webbPrisma.webbTicket.count({ where }),
    ]);
    return Response.json({ ok: true, data: tickets.map((ticket) => ({
      id: ticket.ticketRef,
      canonicalId: ticket.id,
      student: ticket.studentName,
      product: ticket.product,
      attemptRef: ticket.attemptRef || "",
      reason: ticket.reason,
      date: ticket.createdAt.toISOString(),
      status: ticket.status === "อนุมัติแล้ว" ? "อนุมัติ" as const : ticket.status === "ปฏิเสธ" ? "ไม่อนุมัติ" as const : "รอตรวจ" as const,
    })), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB approval store unavailable" }, { status: 503 });
  }
}

const decisionSchema = z.object({ ticketId: z.string().trim().min(1).max(120), action: z.enum(["อนุมัติ", "ปฏิเสธ"]) }).strict();

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("approvals.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid approval decision" }, { status: 400 });
  const action = parsed.data.action as RetryTicketAction;

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const ticket = await tx.webbTicket.findUnique({ where: { ticketRef: parsed.data.ticketId } });
      if (!ticket) throw new Error("TICKET_NOT_FOUND");
      const transition = decideRetryTicketTransition(ticket.status, action);
      if (transition === "replay") return { ticketRef: ticket.ticketRef, status: ticket.status, replayed: true };
      if (transition === "conflict") throw new Error("TICKET_ALREADY_DECIDED");

      if (action === "อนุมัติ") {
        if (!ticket.attemptRef) throw new Error("RETRY_ATTEMPT_BINDING_MISSING");
        const attempt = await tx.webbAttempt.findUnique({
          where: { attemptRef: ticket.attemptRef },
          include: { purchase: { include: { order: true, revocation: true } }, examVersion: { select: { status: true } } },
        });
        if (!attempt || attempt.purchase.studentId !== ticket.studentId || attempt.purchase.revocation ||
          !isRetryTicketEligible({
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
          })) throw new Error("RETRY_ATTEMPT_NOT_ELIGIBLE");
        if ((await readWebbActiveRegradeVersionIds(tx, attempt.examVersionId ? [attempt.examVersionId] : [])).size) {
          throw new Error("RETRY_ATTEMPT_NOT_ELIGIBLE");
        }
        const alreadyGranted = await tx.webbTicket.findFirst({
          where: { id: { not: ticket.id }, attemptRef: ticket.attemptRef, status: "อนุมัติแล้ว" },
          select: { id: true },
        });
        if (alreadyGranted) throw new Error("RETRY_ALREADY_GRANTED");
        const reservation = await tx.webbPurchase.updateMany({
          where: {
            id: attempt.purchaseId,
            studentId: ticket.studentId,
            order: { status: "PAID" },
            examStatus: attempt.purchase.examStatus,
            attemptsUsed: attempt.purchase.attemptsUsed,
            attemptsLimit: attempt.purchase.attemptsLimit,
          },
          data: { attemptsLimit: { increment: 1 }, examStatus: "available" },
        });
        if (reservation.count !== 1) throw new Error("RETRY_ATTEMPT_CONFLICT");
        if (!(await resetRetriedAttempt(tx, attempt.purchaseId, attempt.id))) throw new Error("RETRY_ATTEMPT_CONFLICT");
      }

      const status = action === "อนุมัติ" ? "อนุมัติแล้ว" : "ปฏิเสธ";
      await tx.webbTicket.update({ where: { id: ticket.id }, data: { status } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: action === "อนุมัติ" ? "อนุมัติคำร้องขอสอบใหม่" : "ปฏิเสธคำร้องขอสอบใหม่",
        target: ticket.ticketRef,
      } });
      return { ticketRef: ticket.ticketRef, status, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      TICKET_NOT_FOUND: [404, "ไม่พบคำร้อง"],
      TICKET_ALREADY_DECIDED: [409, "คำร้องนี้ได้รับการพิจารณาแล้วด้วยผลลัพธ์อื่น"],
      RETRY_ATTEMPT_BINDING_MISSING: [409, "คำร้องไม่มี Attempt ที่ผูกไว้"],
      RETRY_ATTEMPT_NOT_ELIGIBLE: [409, "Attempt ไม่เข้าเงื่อนไขขอสอบใหม่"],
      RETRY_ALREADY_GRANTED: [409, "Attempt นี้ได้รับสิทธิ์สอบใหม่แล้ว"],
      RETRY_ATTEMPT_CONFLICT: [409, "สิทธิ์สอบเปลี่ยนแปลงระหว่างพิจารณา กรุณาโหลดใหม่"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "คำร้องหรือสิทธิ์สอบเปลี่ยนพร้อมกัน กรุณาโหลดใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "Unable to persist WebB approval decision" }, { status: 503 });
  }
}
