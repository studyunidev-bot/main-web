import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { buildStudentExamRuntime, projectWebbAttemptForStudent, validateStudentAnswerSnapshot } from "@/server/webb/student-runtime-contract";
import { requirePurchasedPartIds } from "@/server/webb/exam-part-availability";
import { webbPrisma } from "@/server/webb/prisma";
import { getWebbAttemptDeadlineState } from "@/server/webb/exam-attempt-deadline";
import { validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { parseVersionPartSettingsSnapshot } from "@/server/webb/version-part-settings";
import { isAttemptVersionReplaced } from "@/server/webb/exam-version-rollover";
import { finalizeWebbAttempt } from "@/server/webb/finalize-attempt";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

const linkedValue = z.union([z.string().max(20_000), z.array(z.string().max(2_000)).max(100)]);
const answerValue = z.union([z.string().max(20_000), z.number().finite(), z.array(z.string().max(2_000)).max(100), z.record(z.string().max(128), linkedValue)]);
const saveSchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
  answers: z.record(z.string().min(1).max(200), answerValue),
}).strict();

async function findOwnedAttempt(id: string, studentId: string) {
  return webbPrisma.webbAttempt.findFirst({
    where: { OR: [{ id }, { attemptRef: id }, { purchaseId: id }], purchase: { studentId, order: { status: "PAID" }, revocation: { is: null } } },
    include: {
      result: { select: { id: true, isPublished: true } },
      examVersion: { include: { questions: true, parts: { include: { answerSlots: true } }, artifacts: true } },
      purchase: { select: {
        examSetId: true,
        examVersionId: true,
        manifestHash: true,
        versionBindingStatus: true,
        examStatus: true,
        attemptsUsed: true,
        attemptsLimit: true,
        examVersion: { select: { id: true, examSetId: true, revision: true } },
        requiredPartIds: true,
        offer: { select: { requiredParts: true } },
      } },
    },
    orderBy: { startedAt: "desc" },
  });
}

type AnswerPartSnapshot = {
  partId: string;
  partCodeSnapshot: string;
  contentMode: string;
  metadataSnapshot: unknown;
  answerSlots: Array<{ slotKey: string; ordinal: number; responseType: string }>;
};

function validatePartAnswerSnapshot(
  parts: readonly AnswerPartSnapshot[],
  requiredPartsValue: unknown,
  answers: Record<string, unknown>,
) {
  const configuredPartRefs = Array.isArray(requiredPartsValue)
    ? requiredPartsValue.filter((value): value is string => typeof value === "string")
    : [];
  const mappedPartIds = configuredPartRefs
    .map((value) => parts.find((part) => part.partId === value || part.partCodeSnapshot === value)?.partId)
    .filter((value): value is string => Boolean(value));
  const allowedPartIds = new Set(mappedPartIds.length ? mappedPartIds : parts.map((part) => part.partId));
  const normalized: Record<string, string | string[]> = {};

  for (const [key, value] of Object.entries(answers)) {
    const match = /^part:([^:]+):(0|[1-9]\d*)$/.exec(key);
    if (!match) throw new Error("ANSWER_QUESTION_MISMATCH");
    const [, partId, rawIndex] = match;
    const part = parts.find((candidate) => candidate.partId === partId);
    const settings = part ? parseVersionPartSettingsSnapshot(part.metadataSnapshot) : null;
    const index = Number(rawIndex);
    if (!part || !allowedPartIds.has(part.partId) || !settings || index >= settings.questionCount) {
      throw new Error("ANSWER_QUESTION_MISMATCH");
    }

    const isChoice = (choice: unknown) => typeof choice === "string" && /^[1-9]\d*$/.test(choice) && Number(choice) <= settings.choiceCount;
    const responseType = part.contentMode.toUpperCase() === "PDF"
      ? part.answerSlots.find((slot) => slot.ordinal === index + 1)?.responseType ??
        (settings.answers?.[index]?.type || settings.responseMode)
      : settings.responseMode;
    if (responseType === "multiple") {
      if (!Array.isArray(value) || value.length === 0 || new Set(value).size !== value.length || !value.every(isChoice)) {
        throw new Error("ANSWER_RESPONSE_INVALID");
      }
      normalized[key] = value as string[];
    } else {
      if (!isChoice(value)) throw new Error("ANSWER_RESPONSE_INVALID");
      normalized[key] = value as string;
    }
  }

  return normalized;
}

function validateAttemptAnswerSnapshot(
  questions: (Parameters<typeof validateStudentAnswerSnapshot>[0][number] & { partId: string; ordinal: number })[],
  parts: readonly AnswerPartSnapshot[],
  requiredParts: unknown,
  answers: Record<string, unknown>,
) {
  const keys = Object.keys(answers);
  const hasPartKeys = keys.some((key) => key.startsWith("part:"));
  if (!hasPartKeys) return validateStudentAnswerSnapshot(questions, answers);
  const partAnswers = Object.fromEntries(Object.entries(answers).filter(([key]) => key.startsWith("part:")));
  const questionAnswers = Object.fromEntries(Object.entries(answers).filter(([key]) => !key.startsWith("part:")));
  const normalizedQuestions = validateStudentAnswerSnapshot(questions, questionAnswers);
  const normalizedParts = validatePartAnswerSnapshot(parts, requiredParts, partAnswers);
  for (const key of Object.keys(partAnswers)) {
    const match = /^part:([^:]+):(0|[1-9]\d*)$/.exec(key);
    if (!match) throw new Error("ANSWER_QUESTION_MISMATCH");
    const [, partId, rawIndex] = match;
    const index = Number(rawIndex);
    const part = parts.find((row) => row.partId === partId);
    if (!part) throw new Error("ANSWER_QUESTION_MISMATCH");
    const questionId = part.contentMode.toUpperCase() === "PDF"
      ? part.answerSlots.find((slot) => slot.ordinal === index + 1)?.slotKey
      : questions.filter((question) => question.partId === partId).slice().sort((left, right) => left.ordinal - right.ordinal)[index]?.id;
    if (questionId && Object.hasOwn(questionAnswers, questionId)) throw new Error("ANSWER_QUESTION_MISMATCH");
  }
  return { ...normalizedQuestions, ...normalizedParts };
}

export async function GET(request: Request, context: Context) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  try {
    const attempt = await findOwnedAttempt(id, identity.student.id);
    if (!attempt) return Response.json({ ok: false, error: "ไม่พบรอบสอบ" }, { status: 404 });
    // A purchase lookup asks for the current round, which may not have started yet.
    if (id === attempt.purchaseId && attempt.purchase.examStatus === "available" &&
      attempt.purchase.attemptsUsed < attempt.purchase.attemptsLimit) {
      if (isAttemptVersionReplaced(attempt)) {
        return Response.json({ ok: false, code: "ATTEMPT_VERSION_REPLACED", error: "มีข้อสอบฉบับใหม่แล้ว กรุณาเริ่มสอบจากสิทธิ์เดิมอีกครั้ง" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
      }
      return Response.json({ ok: false, error: "ไม่พบรอบสอบ" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
    }
    const respond = (data: unknown) => Response.json({ ok: true, data }, { headers: { "Cache-Control": "private, no-store" } });
    if (attempt.status === "submitted") {
      return respond({
        attempt: projectWebbAttemptForStudent(attempt), exam: null, answers: {},
        ...(attempt.completionReason === "TIMEOUT" && attempt.result?.isPublished ? { resultId: attempt.result.id } : {}),
      });
    }
    if (isAttemptVersionReplaced(attempt)) {
      return Response.json({ ok: false, code: "ATTEMPT_VERSION_REPLACED", error: "มีข้อสอบฉบับใหม่แล้ว กรุณาเริ่มสอบจากสิทธิ์เดิมอีกครั้ง" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    }
    if (attempt.status === "interrupted") {
      return respond({ attempt: projectWebbAttemptForStudent(attempt), exam: null, answers: {} });
    }
    if (attempt.status !== "in_progress") return Response.json({ ok: false, error: "ไม่พบรอบสอบ" }, { status: 404 });
    if (attempt.purchase.examStatus !== "started" || attempt.purchase.versionBindingStatus !== "KNOWN" ||
      attempt.purchase.examVersionId !== attempt.examVersionId || attempt.purchase.manifestHash !== attempt.manifestHash) {
      return Response.json({ ok: false, error: "สิทธิ์สอบไม่ตรงกับรอบสอบปัจจุบัน" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    }
    if (getWebbAttemptDeadlineState(attempt.status, attempt.deadlineAt, new Date()) === "expired") {
      const expired = await finalizeWebbAttempt({ attemptId: attempt.id, studentId: identity.student.id, answers: null, reason: "TIMEOUT" });
      return respond({
        attempt: projectWebbAttemptForStudent(expired.attempt), exam: null, answers: {},
        ...(expired.result.isPublished ? { resultId: expired.result.id } : {}),
      });
    }
    if (!attempt.examVersion) return Response.json({ ok: false, error: "รอบสอบนี้ไม่มี Published Version ที่ยืนยันได้" }, { status: 409 });
    const purchasedPartIds = requirePurchasedPartIds(attempt.purchase.requiredPartIds, attempt.examVersion.parts);
    const runtimeData = await buildStudentExamRuntime(attempt, attempt.examVersion, purchasedPartIds);
    const persistedAnswers = attempt.answersJson && typeof attempt.answersJson === "object" && !Array.isArray(attempt.answersJson)
      ? attempt.answersJson as Record<string, unknown> : {};
    const answers = validateAttemptAnswerSnapshot(
      runtimeData.exam.questions,
      attempt.examVersion.parts,
      purchasedPartIds ? [...purchasedPartIds] : attempt.purchase.offer?.requiredParts,
      persistedAnswers,
    );
    return respond({ ...runtimeData, answers, serverNow: new Date().toISOString() });
  } catch (error) {
    const messages: Record<string, [number, string]> = {
      STUDENT_VERSION_BINDING_INVALID: [409, "Published Version หรือข้อมูลสิทธิ์สอบไม่ตรงกัน"],
      STUDENT_CONTENT_NOT_READY: [409, "Published Version ยังไม่มีชุดคำถามที่ระบบผู้เรียนรองรับ"],
      STUDENT_CONTENT_INVALID: [409, "Question Snapshot ไม่สมบูรณ์หรือไม่ตรงกับ Published Version"],
      STUDENT_DURATION_INVALID: [409, "รอบสอบนี้ไม่มี Deadline ที่ยืนยันได้"],
      ANSWER_QUESTION_MISMATCH: [409, "คำตอบที่บันทึกไว้ไม่ตรงกับ Published Version"],
      ANSWER_RESPONSE_INVALID: [409, "คำตอบที่บันทึกไว้ไม่ตรงกับ Response Type"],
    };
    if (error instanceof Error && messages[error.message]) {
      const [status, message] = messages[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    return Response.json({ ok: false, error: "ไม่สามารถโหลดรอบสอบได้ในขณะนี้" }, { status: 503 });
  }
}

export async function PATCH(request: Request, context: Context) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "รูปแบบคำตอบหรือ Revision ไม่ถูกต้อง" }, { status: 400 });
  const { id } = await context.params;
  try {
    const saved = await webbPrisma.$transaction(async (tx) => {
      const attempt = await tx.webbAttempt.findFirst({
        where: { OR: [{ id }, { attemptRef: id }], purchase: { studentId: identity.student.id, order: { status: "PAID" }, revocation: { is: null } } },
        include: {
          examVersion: { include: { questions: true, parts: { include: { answerSlots: true } }, artifacts: true } },
          purchase: { select: {
            examSetId: true,
            examVersionId: true,
            versionBindingStatus: true,
            examVersion: { select: { id: true, examSetId: true, revision: true } },
            requiredPartIds: true,
            offer: { select: { requiredParts: true } },
          } },
        },
      });
      if (!attempt) throw new Error("ATTEMPT_NOT_FOUND");
      if (isAttemptVersionReplaced(attempt)) throw new Error("ATTEMPT_VERSION_REPLACED");
      if (attempt.status !== "in_progress" || !attempt.examVersion) throw new Error("ATTEMPT_NOT_ACTIVE");
      const now = new Date();
      if (getWebbAttemptDeadlineState(attempt.status, attempt.deadlineAt, now) === "expired") {
        return null;
      }
      if (attempt.updatedAt.toISOString() !== parsed.data.expectedUpdatedAt) throw new Error("ATTEMPT_CONFLICT");
      const purchasedPartIds = requirePurchasedPartIds(attempt.purchase.requiredPartIds, attempt.examVersion.parts);
      const runtimeData = await buildStudentExamRuntime(attempt, attempt.examVersion, purchasedPartIds);
      const answers = validateAttemptAnswerSnapshot(
        runtimeData.exam.questions,
        attempt.examVersion.parts,
        purchasedPartIds ? [...purchasedPartIds] : attempt.purchase.offer?.requiredParts,
        parsed.data.answers,
      );
      const updated = await tx.webbAttempt.updateMany({
        where: { id: attempt.id, status: "in_progress", updatedAt: attempt.updatedAt },
        data: { answersJson: answers as Prisma.InputJsonObject },
      });
      if (updated.count !== 1) throw new Error("ATTEMPT_CONFLICT");
      return tx.webbAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    }, { isolationLevel: "Serializable" });
    if (!saved) return Response.json({ ok: false, error: "หมดเวลาสอบแล้ว; ระบบรักษาคำตอบที่บันทึกล่าสุดไว้" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    return Response.json({ ok: true, data: { attemptId: saved.id, updatedAt: saved.updatedAt.toISOString() } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "ATTEMPT_VERSION_REPLACED") {
      return Response.json({ ok: false, code: error.message, error: "มีข้อสอบฉบับใหม่แล้ว กรุณาเริ่มสอบจากสิทธิ์เดิมอีกครั้ง" }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    }
    const errors: Record<string, [number, string]> = {
      ATTEMPT_NOT_FOUND: [404, "ไม่พบรอบสอบ"],
      ATTEMPT_NOT_ACTIVE: [409, "รอบสอบนี้ไม่ได้กำลังทำอยู่"],
      ATTEMPT_CONFLICT: [409, "คำตอบเปลี่ยนจากอีกแท็บ กรุณาโหลดสถานะล่าสุดก่อนบันทึก"],
      STUDENT_VERSION_BINDING_INVALID: [409, "Published Version หรือข้อมูลสิทธิ์สอบไม่ตรงกัน"],
      STUDENT_CONTENT_NOT_READY: [409, "Published Version ยังไม่มีชุดคำถามที่ระบบผู้เรียนรองรับ"],
      STUDENT_CONTENT_INVALID: [409, "Question Snapshot ไม่สมบูรณ์หรือไม่ตรงกับ Published Version"],
      STUDENT_DURATION_INVALID: [409, "รอบสอบนี้ไม่มี Deadline ที่ยืนยันได้"],
      ANSWER_QUESTION_MISMATCH: [400, "พบคำตอบของ Question ที่ไม่ได้อยู่ใน Version นี้"],
      ANSWER_RESPONSE_INVALID: [400, "คำตอบไม่ตรงกับ Response Type หรือยังต้องให้ผู้ตรวจประเมิน"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "รอบสอบถูกเปลี่ยนพร้อมกัน กรุณาโหลดคำตอบล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "บันทึกคำตอบไม่สำเร็จ" }, { status: 503 });
  }
}
