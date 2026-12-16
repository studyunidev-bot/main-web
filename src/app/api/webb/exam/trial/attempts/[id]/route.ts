import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { buildTrialRuntime, trialAttemptInclude } from "@/server/webb/trial-attempt-service";
import { projectWebbAttemptForStudent } from "@/server/webb/student-attempt-view";
import { getWebbAttemptDeadlineState } from "@/server/webb/exam-attempt-deadline";
import { validateStudentAnswerSnapshot } from "@/server/webb/student-runtime-contract";
import { resolveTrialAttemptOwner } from "@/server/webb/trial-guest-session";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

const linkedValue = z.union([z.string().max(20_000), z.array(z.string().max(2_000)).max(100)]);
const answerValue = z.union([z.string().max(20_000), z.number().finite(), z.array(z.string().max(2_000)).max(100), z.record(z.string().max(128), linkedValue)]);
const saveSchema = z.object({ expectedUpdatedAt: z.string().datetime(), answers: z.record(z.string().min(1).max(200), answerValue) }).strict();
const offeringSchema = z.object({ product: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), set: z.string().min(1).max(120) });

export async function GET(request: Request, context: Context) {
  const identity = await getWebbStudentIdentity(request);
  const owner = resolveTrialAttemptOwner(request, identity?.student.id).owner;
  if (!owner) return Response.json({ ok: false, error: "Trial session required" }, { status: 401 });
  const { id } = await context.params;
  const query = new URL(request.url).searchParams;
  const offering = query.has("product") || query.has("set")
    ? offeringSchema.safeParse({ product: query.get("product"), set: query.get("set") })
    : undefined;
  if (offering && !offering.success) {
    return Response.json({ ok: false, error: "ข้อมูลข้อสอบทดลองไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const where = {
      OR: [{ id }, { attemptRef: id }],
      ...owner,
      ...(offering?.success ? { productCode: offering.data.product, setName: offering.data.set } : {}),
    };
    const readAttempt = () => webbPrisma.webbTrialAttempt.findFirst({ where, include: trialAttemptInclude });
    let attempt = await readAttempt();
    const now = new Date();
    if (attempt && getWebbAttemptDeadlineState(attempt.status, attempt.deadlineAt, now) === "expired") {
      await webbPrisma.webbTrialAttempt.updateMany({
        where: { id: attempt.id, ...owner, status: "in_progress", deadlineAt: { lte: now } },
        data: { status: "expired", expiredAt: attempt.deadlineAt, activeKey: null },
      });
      attempt = await readAttempt();
    }
    if (!attempt) return Response.json({ ok: false, error: "ไม่พบรอบสอบทดลอง" }, { status: 404 });
    if (!["in_progress", "submitted", "expired", "superseded"].includes(attempt.status)) {
      return Response.json({ ok: false, error: "รอบสอบทดลองนี้สิ้นสุดแล้ว" }, { status: 409 });
    }
    const data = attempt.status === "in_progress"
      ? await buildTrialRuntime(attempt)
      : { attempt: projectWebbAttemptForStudent(attempt), exam: null, answers: {} };
    return Response.json({ ok: true, data: { ...data, serverNow: new Date().toISOString() } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && ["STUDENT_VERSION_BINDING_INVALID", "STUDENT_CONTENT_NOT_READY", "STUDENT_CONTENT_INVALID", "STUDENT_DURATION_INVALID"].includes(error.message)) {
      return Response.json({ ok: false, error: "ข้อมูลรอบสอบทดลองไม่สมบูรณ์หรือเปลี่ยนไประหว่างสอบ" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "โหลดรอบสอบทดลองไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request, context: Context) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  const owner = resolveTrialAttemptOwner(request, identity?.student.id).owner;
  if (!owner) return Response.json({ ok: false, error: "Trial session required" }, { status: 401 });
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "รูปแบบคำตอบหรือ Revision ไม่ถูกต้อง" }, { status: 400 });
  const { id } = await context.params;

  try {
    const saved = await webbPrisma.$transaction(async (tx) => {
      const attempt = await tx.webbTrialAttempt.findFirst({
        where: { OR: [{ id }, { attemptRef: id }], ...owner },
        include: trialAttemptInclude,
      });
      if (!attempt) throw new Error("TRIAL_ATTEMPT_NOT_FOUND");
      if (attempt.status !== "in_progress") throw new Error("TRIAL_ATTEMPT_NOT_ACTIVE");
      const now = new Date();
      if (getWebbAttemptDeadlineState(attempt.status, attempt.deadlineAt, now) === "expired") {
        await tx.webbTrialAttempt.updateMany({
          where: { id: attempt.id, ...owner, status: "in_progress", updatedAt: attempt.updatedAt },
          data: { status: "expired", expiredAt: now, activeKey: null },
        });
        return null;
      }
      if (attempt.updatedAt.toISOString() !== parsed.data.expectedUpdatedAt) throw new Error("TRIAL_ATTEMPT_CONFLICT");
      const runtime = await buildTrialRuntime(attempt);
      const answers = validateStudentAnswerSnapshot(runtime.exam.questions, parsed.data.answers);
      const updated = await tx.webbTrialAttempt.updateMany({
        where: { id: attempt.id, ...owner, status: "in_progress", updatedAt: attempt.updatedAt },
        data: { answersJson: answers as Prisma.InputJsonObject },
      });
      if (updated.count !== 1) throw new Error("TRIAL_ATTEMPT_CONFLICT");
      return tx.webbTrialAttempt.findUniqueOrThrow({ where: { id: attempt.id }, select: { id: true, updatedAt: true } });
    }, { isolationLevel: "Serializable" });
    if (!saved) return Response.json({ ok: false, error: "หมดเวลาสอบทดลองแล้ว; ระบบเก็บคำตอบที่บันทึกล่าสุดไว้" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    return Response.json({ ok: true, data: { attemptId: saved.id, updatedAt: saved.updatedAt.toISOString() } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      TRIAL_ATTEMPT_NOT_FOUND: [404, "ไม่พบรอบสอบทดลอง"],
      TRIAL_ATTEMPT_NOT_ACTIVE: [409, "รอบสอบทดลองนี้ส่งคำตอบแล้วหรือไม่ได้กำลังสอบ"],
      TRIAL_ATTEMPT_CONFLICT: [409, "คำตอบเปลี่ยนจากอีกแท็บ กรุณาโหลดคำตอบล่าสุดก่อนบันทึก"],
      ANSWER_QUESTION_MISMATCH: [400, "พบคำตอบของ Question ที่ไม่ได้อยู่ใน Version นี้"],
      ANSWER_RESPONSE_INVALID: [400, "คำตอบไม่ตรงกับ Response Type ของข้อสอบ"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "รอบสอบถูกบันทึกพร้อมกัน กรุณาโหลดคำตอบล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "บันทึกคำตอบไม่สำเร็จ" }, { status: 503 });
  }
}
