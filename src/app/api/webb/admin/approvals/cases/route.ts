import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { isAdminRetryCaseEligible } from "@/server/webb/retry-request-policy";
import { resetRetriedAttempt } from "@/server/webb/reset-retried-attempt";
import { readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";
import { hashWebbRequestPayload } from "@/server/webb/student-request-contract";

export const runtime = "nodejs";

const searchSchema = z.object({ q: z.string().trim().min(2).max(100) });
const createSchema = z.object({
  studentId: z.string().uuid(),
  purchaseId: z.string().uuid(),
  attemptRef: z.string().trim().min(1).max(120),
  reason: z.string().trim().max(1000).default(""),
  decision: z.enum(["approve", "pending", "reset"]),
}).strict().refine((input) => input.decision !== "reset" || input.reason.length >= 3);

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("approvals.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = searchSchema.safeParse({ q: new URL(request.url).searchParams.get("q") ?? "" });
  if (!parsed.success) return Response.json({ ok: false, error: "กรอกชื่อผู้เรียน ชื่อผู้ใช้ หรืออีเมลอย่างน้อย 2 ตัวอักษร" }, { status: 400 });
  try {
    const q = parsed.data.q;
    const students = await webbPrisma.webbStudentProfile.findMany({
      where: {
        status: { not: "ลบข้อมูลแล้ว" },
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { displayName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
          { citizenId: { contains: q } },
          { account: { is: { username: { contains: q, mode: "insensitive" } } } },
        ],
      },
      select: {
        id: true, firstName: true, lastName: true, displayName: true, email: true, phone: true,
        account: { select: { username: true } },
        purchases: {
          where: { order: { status: "PAID" }, revocation: { is: null } },
          orderBy: { createdAt: "desc" },
          select: {
            id: true, productId: true, subjectTitle: true, setName: true, examStatus: true,
            attemptsLimit: true, attemptsUsed: true, versionBindingStatus: true, examVersionId: true, manifestHash: true,
            order: { select: { orderRef: true, status: true } }, revocation: { select: { id: true } },
            attempts: {
              orderBy: { createdAt: "desc" }, take: 10,
              select: { attemptRef: true, status: true, expiredAt: true, completionReason: true, versionBindingStatus: true, examVersionId: true, manifestHash: true, examVersion: { select: { status: true } } },
            },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
    });
    return Response.json({ ok: true, data: students.map((student) => ({
      id: student.id,
      name: student.displayName || `${student.firstName} ${student.lastName}`.trim(),
      username: student.account?.username || "",
      email: student.email,
      purchases: student.purchases.flatMap((purchase) => purchase.attempts
        .filter((attempt) => isAdminRetryCaseEligible(purchase, attempt))
        .map((attempt) => ({
          id: purchase.id,
          attemptRef: attempt.attemptRef,
          completionReason: attempt.completionReason,
          productId: purchase.productId,
          title: purchase.subjectTitle,
          setName: purchase.setName,
          orderRef: purchase.order.orderRef,
        }))),
    })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถค้นหารายการซื้อของผู้เรียนได้ในขณะนี้" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("approvals.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลนักเรียน รายการซื้อ หรือผลการดำเนินการไม่ถูกต้อง" }, { status: 400 });
  const input = parsed.data;
  const isReset = input.decision === "reset";
  const approve = input.decision !== "pending";
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const purchase = await tx.webbPurchase.findFirst({
        where: { id: input.purchaseId, studentId: input.studentId },
        include: { student: true, order: true, revocation: true, attempts: { where: { attemptRef: input.attemptRef }, include: { examVersion: { select: { status: true } } } } },
      });
      const attempt = purchase?.attempts[0];
      if (!purchase || !attempt || attempt.purchaseId !== purchase.id || !isAdminRetryCaseEligible(purchase, attempt, isReset)) throw new Error("CASE_NOT_ELIGIBLE");
      if (isReset && !isAdminRetryCaseEligible(purchase, attempt) && !await tx.webbAdminMembership.findFirst({
        where: { userId: access.userId, isActive: true, role: { key: "super-admin", isActive: true } },
        select: { id: true },
      })) throw new Error("CASE_RESET_FORBIDDEN");
      if ((await readWebbActiveRegradeVersionIds(tx, attempt.examVersionId ? [attempt.examVersionId] : [])).size) {
        throw new Error("CASE_NOT_ELIGIBLE");
      }
      const now = new Date();
      const reason = input.reason || "ผู้เรียนแจ้งผ่าน LINE ขอเปิดสิทธิ์สอบใหม่";
      const requestRef = `WR-${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
      const requestKey = `${isReset ? "admin-reset" : "admin-line"}:${randomUUID()}`;
      const payloadHash = hashWebbRequestPayload({ type: "RETRY", purchaseId: purchase.id, attemptId: attempt.id, reason });
      const status = approve ? "APPROVED" : "PENDING";
      const duplicate = await tx.webbStudentRequest.findFirst({ where: { type: "RETRY", purchaseId: purchase.id, attemptId: attempt.id, status: { in: ["PENDING", "APPROVED"] } }, select: { id: true } });
      if (duplicate) throw new Error("CASE_ALREADY_EXISTS");
      const requestRow = await tx.webbStudentRequest.create({ data: {
        requestRef, studentId: purchase.studentId, purchaseId: purchase.id, attemptId: attempt.id,
        type: "RETRY", status, requestKey, payloadHash, reason,
        ...(approve ? { decisionNote: isReset ? reason : "เจ้าหน้าที่เปิดเคสจาก LINE และอนุมัติทันที", decidedById: access.userId, decidedAt: now } : {}),
        events: { create: { actorId: access.userId, action: isReset ? "ADMIN_RESET_EXAM_ATTEMPT" : approve ? "ADMIN_CREATED_AND_APPROVED" : "ADMIN_CREATED_FROM_LINE", toStatus: status, note: reason } },
      } });
      if (approve) {
        const updated = await tx.webbPurchase.updateMany({
          where: { id: purchase.id, studentId: purchase.studentId, order: { status: "PAID" }, examStatus: purchase.examStatus, attemptsUsed: purchase.attemptsUsed, attemptsLimit: purchase.attemptsLimit },
          data: { attemptsLimit: { increment: 1 }, examStatus: "available" },
        });
        if (updated.count !== 1) throw new Error("CASE_TARGET_CONFLICT");
        if (!(await resetRetriedAttempt(tx, purchase.id, attempt.id))) throw new Error("CASE_TARGET_CONFLICT");
      }
      await tx.webbAuditLog.create({ data: {
        time: now.toISOString(), actor: access.userId,
        action: isReset ? "ยกเลิกรอบสอบและให้สอบใหม่" : approve ? "เปิดเคสและอนุมัติสอบใหม่จาก LINE" : "เปิดเคสสอบใหม่จาก LINE",
        target: requestRef,
      } });
      return { requestRef: requestRow.requestRef, status: requestRow.status };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      CASE_RESET_FORBIDDEN: [403, "ต้องเป็น Super Admin จึงจะยกเลิกรอบสอบและให้สอบใหม่ได้"],
      CASE_NOT_ELIGIBLE: [409, "รายการซื้อหรือ Attempt นี้ไม่เข้าเงื่อนไขขอสอบใหม่"],
      CASE_ALREADY_EXISTS: [409, "รายการนี้มีเคสรอพิจารณาหรือได้รับสิทธิ์สอบใหม่แล้ว"],
      CASE_TARGET_CONFLICT: [409, "สิทธิ์สอบเปลี่ยนแปลงระหว่างบันทึก กรุณาค้นหาใหม่"],
    };
    if (error instanceof Error && errors[error.message]) return Response.json({ ok: false, error: errors[error.message][1] }, { status: errors[error.message][0] });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "ข้อมูลเปลี่ยนแปลงระหว่างบันทึก กรุณาค้นหาใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "ไม่สามารถเปิดเคสสอบใหม่ได้ในขณะนี้" }, { status: 503 });
  }
}
