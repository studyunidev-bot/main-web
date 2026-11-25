import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { buildTrialRuntime, trialAttemptInclude } from "@/server/webb/trial-attempt-service";
import { validateStudentAnswerSnapshot } from "@/server/webb/student-runtime-contract";
import { getWebbAttemptDeadlineState } from "@/server/webb/exam-attempt-deadline";
import { resolveTrialAttemptOwner } from "@/server/webb/trial-guest-session";

export const runtime = "nodejs";
const answerValue = z.union([z.string().max(20_000), z.number().finite(), z.array(z.string().max(2_000)).max(100), z.record(z.string().max(128), z.union([z.string().max(20_000), z.array(z.string().max(2_000)).max(100)]))]);
const schema = z.object({ answers: z.record(z.string().min(1).max(200), answerValue) }).strict();

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  const owner = resolveTrialAttemptOwner(request, identity?.student.id).owner;
  if (!owner) return Response.json({ ok: false, error: "Trial session required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "รูปแบบคำตอบไม่ถูกต้อง" }, { status: 400 });
  const { id } = await context.params;

  try {
    const outcome = await webbPrisma.$transaction(async (tx) => {
      const attempt = await tx.webbTrialAttempt.findFirst({
        where: { OR: [{ id }, { attemptRef: id }], ...owner },
        include: { ...trialAttemptInclude, result: true },
      });
      if (!attempt) throw new Error("TRIAL_ATTEMPT_NOT_FOUND");
      if (attempt.status === "submitted") return { replayed: true, expired: false };
      if (attempt.status !== "in_progress") throw new Error("TRIAL_ATTEMPT_NOT_ACTIVE");
      const now = new Date();
      if (getWebbAttemptDeadlineState(attempt.status, attempt.deadlineAt, now) === "expired") {
        const changed = await tx.webbTrialAttempt.updateMany({
          where: { id: attempt.id, ...owner, status: "in_progress", updatedAt: attempt.updatedAt },
          data: { status: "expired", expiredAt: now, activeKey: null },
        });
        if (changed.count !== 1) throw new Error("TRIAL_ATTEMPT_CONFLICT");
        return { result: null, replayed: false, expired: true };
      }

      const runtime = await buildTrialRuntime(attempt);
      const answers = validateStudentAnswerSnapshot(runtime.exam.questions, parsed.data.answers);
      const updated = await tx.webbTrialAttempt.updateMany({
        where: { id: attempt.id, ...owner, status: "in_progress", updatedAt: attempt.updatedAt },
        data: { status: "submitted", submittedAt: now, answersJson: answers as Prisma.InputJsonObject, activeKey: null },
      });
      if (updated.count !== 1) throw new Error("TRIAL_ATTEMPT_CONFLICT");
      return { replayed: false, expired: false };
    }, { isolationLevel: "Serializable" });
    if (outcome.expired) return Response.json({ ok: false, error: "หมดเวลาสอบทดลองแล้ว; ระบบเก็บคำตอบที่บันทึกล่าสุดไว้" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    return Response.json({ ok: true, data: { submitted: true }, replayed: outcome.replayed }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      TRIAL_ATTEMPT_NOT_FOUND: [404, "ไม่พบรอบสอบทดลอง"],
      TRIAL_ATTEMPT_NOT_ACTIVE: [409, "รอบสอบทดลองนี้สิ้นสุดแล้ว"],
      TRIAL_ATTEMPT_CONFLICT: [409, "รอบสอบทดลองถูกเปลี่ยนพร้อมกัน กรุณาโหลดสถานะล่าสุด"],
      ANSWER_QUESTION_MISMATCH: [400, "พบคำตอบของ Question ที่ไม่ได้อยู่ใน Version นี้"],
      ANSWER_RESPONSE_INVALID: [400, "คำตอบไม่ตรงกับ Response Type ของข้อสอบ"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "มีการส่งข้อสอบทดลองพร้อมกัน กรุณาโหลดผลล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ส่งข้อสอบทดลองไม่สำเร็จ" }, { status: 503 });
  }
}
