import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { requirePurchasedPartIds } from "@/server/webb/exam-part-availability";
import { webbPrisma } from "@/server/webb/prisma";
import { buildStudentExamRuntime, projectWebbAttemptForStudent } from "@/server/webb/student-runtime-contract";
import { getPublishedVersionDurationSeconds, isTgatExamSet, resolveExamSetDurationMinutes } from "@/server/webb/exam-duration-contract";
import { examFamilyRelations, readTgatDurationMinutes } from "@/server/webb/tgat-exam-settings";
import { buildWebbAttemptDeadline } from "@/server/webb/exam-attempt-deadline";
import { attachScoringCategorySnapshot, type ScoringCategorySnapshot } from "@/server/webb/versioned-scoring";
import { validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { historicalRegradeClosedMessage, readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";

export const runtime = "nodejs";

const schema = z.object({ purchaseId: z.string().min(1) }).strict();
const versionInclude = {
  publishedAnswerKeyRevision: true,
  publishedScoringRevision: true,
  questions: true,
  parts: { include: { answerSlots: true } },
  artifacts: true,
} satisfies Prisma.WebbExamVersionInclude;

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ไม่พบสิทธิ์สอบที่ต้องการเริ่ม" }, { status: 400 });
  try {
    const attempt = await webbPrisma.$transaction(async (tx) => {
      const purchase = await tx.webbPurchase.findFirst({
        where: { id: parsed.data.purchaseId, studentId: identity.student.id, order: { status: "PAID" }, revocation: { is: null } },
        include: {
          examSet: { select: { durationMinutes: true, ...examFamilyRelations } },
          examVersion: { include: versionInclude },
        },
      });
      if (!purchase) throw new Error("PURCHASE_NOT_FOUND");
      if (purchase.versionBindingStatus !== "KNOWN" || !purchase.examVersionId || !purchase.manifestHash) throw new Error("VERSION_LEGACY_UNKNOWN");
      if (purchase.examStatus !== "available" || purchase.attemptsUsed >= purchase.attemptsLimit) throw new Error("ATTEMPT_LIMIT_REACHED");
      const retryBinding = purchase.attemptsUsed > 0 && purchase.offerId && purchase.examSetId
        ? await tx.webbOfferSet.findUnique({
          where: { offerId_examSetId: { offerId: purchase.offerId, examSetId: purchase.examSetId } },
          select: { versionBindingStatus: true, examVersion: { include: versionInclude } },
        })
        : null;
      const offeredVersion = retryBinding?.versionBindingStatus === "KNOWN" ? retryBinding.examVersion : null;
      const purchasedScope = purchase.requiredPartIds.length
        ? purchase.requiredPartIds
        : purchase.examVersion?.parts.map((part) => part.partId) ?? [];
      const offeredPartIds = new Set(offeredVersion?.parts.map((part) => part.partId));
      const retryVersion = offeredVersion?.status === "PUBLISHED" && offeredVersion.examSetId === purchase.examSetId &&
        purchase.examVersion && offeredVersion.revision > purchase.examVersion.revision &&
        purchasedScope.every((partId) => offeredPartIds.has(partId)) ? offeredVersion : null;
      const version = retryVersion ?? purchase.examVersion;
      if ((await readWebbActiveRegradeVersionIds(tx, [purchase.examVersionId, ...(retryVersion ? [retryVersion.id] : [])])).size) {
        throw new Error("HISTORICAL_REGRADE_CLOSED");
      }
      const answerKey = version?.publishedAnswerKeyRevision;
      const scoring = version?.publishedScoringRevision;
      if (!version || version.status !== "PUBLISHED" ||
        (!retryVersion && (version.id !== purchase.examVersionId || version.manifestHash !== purchase.manifestHash)) ||
        !answerKey || !scoring ||
        scoring.rules === null ||
        answerKey.examVersionId !== version.id || scoring.examVersionId !== version.id ||
        answerKey.id !== version.answerKeyRevisionId || scoring.id !== version.scoringRevisionId) throw new Error("VERSION_REVISION_MISMATCH");

      const purchasedPartIds = requirePurchasedPartIds(retryVersion ? purchasedScope : purchase.requiredPartIds, version.parts);
      const startedAt = new Date();
      const tgatMinutes = isTgatExamSet(purchase.examSet) ? await readTgatDurationMinutes(tx) : null;
      const setDuration = resolveExamSetDurationMinutes(purchase.examSet, tgatMinutes);
      const durationSeconds = setDuration === null || setDuration === undefined
        ? getPublishedVersionDurationSeconds(version.parts, version.durationMinutesSnapshot)
        : Number.isInteger(setDuration) && setDuration >= 1 && setDuration <= 1_440
          ? setDuration * 60
          : null;
      if (durationSeconds === null) throw new Error("STUDENT_DURATION_INVALID");
      const deadlineAt = buildWebbAttemptDeadline(startedAt, durationSeconds);
      const categorySnapshot: ScoringCategorySnapshot = {
        categoriesByPart: {},
        assignmentsByPart: {},
      };
      for (const part of version.parts) {
        const versionSettings = validateAdminExamPartSettings(part.metadataSnapshot);
        categorySnapshot.categoriesByPart[part.partId] = versionSettings?.categories ?? [];
        const snapshotAnswers = versionSettings?.answers;
        const hasSnapshotAssignments = Boolean(snapshotAnswers?.some((answer) => answer.categoryId));
        if (snapshotAnswers && versionSettings?.questionCount && snapshotAnswers.length === versionSettings.questionCount && hasSnapshotAssignments) {
          categorySnapshot.assignmentsByPart[part.partId] = Object.fromEntries(
            snapshotAnswers.map((answer, index) => [String(index + 1), answer.categoryId ?? null]),
          );
        }
      }
      const scoringSnapshot = attachScoringCategorySnapshot(scoring.rules, categorySnapshot);
      const runtime = await buildStudentExamRuntime({
        id: "pending", attemptRef: "pending", status: "in_progress", startedAt, submittedAt: null, updatedAt: startedAt,
        durationSeconds, deadlineAt, expiredAt: null,
        examVersionId: version.id, manifestHash: version.manifestHash, answerKeyRevisionId: answerKey.id,
        scoringRevisionId: scoring.id, versionBindingStatus: "KNOWN",
      }, version, purchasedPartIds);

      const reservation = await tx.webbPurchase.updateMany({
        where: { id: purchase.id, studentId: identity.student.id, examStatus: "available", revocation: { is: null },
          attemptsUsed: purchase.attemptsUsed, attemptsLimit: purchase.attemptsLimit, examVersionId: purchase.examVersionId, manifestHash: purchase.manifestHash },
        data: { attemptsUsed: { increment: 1 }, examStatus: "started",
          ...(retryVersion ? { examVersionId: retryVersion.id, manifestHash: retryVersion.manifestHash, requiredPartIds: purchasedScope } : {}) },
      });
      if (reservation.count !== 1) throw new Error("ATTEMPT_CONFLICT");
      const suffix = randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
      const created = await tx.webbAttempt.create({
        data: {
          attemptRef: `ATT-${suffix}`,
          purchaseId: purchase.id,
          examVersionId: version.id,
          manifestHash: version.manifestHash,
          answerKeyRevisionId: answerKey.id,
          scoringRevisionId: scoring.id,
          versionBindingStatus: "KNOWN",
          scoringSnapshot: scoringSnapshot as Prisma.InputJsonValue,
          startedAt,
          lastSeenAt: startedAt,
          durationSeconds,
          deadlineAt,
          status: "in_progress",
        },
      });
      return { attempt: projectWebbAttemptForStudent(created), exam: runtime.exam };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: attempt }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      PURCHASE_NOT_FOUND: [404, "ไม่พบสิทธิ์สอบที่ชำระเงินแล้ว"],
      VERSION_LEGACY_UNKNOWN: [409, "สิทธิ์สอบนี้ไม่มีหลักฐาน Version ที่ยืนยันได้ ต้องให้ผู้ดูแลตรวจสอบก่อนเริ่มสอบ"],
      ATTEMPT_LIMIT_REACHED: [409, "สิทธิ์สอบนี้เริ่มแล้วหรือใช้สิทธิ์สอบครบแล้ว สอบได้ครั้งเดียว"],
      HISTORICAL_REGRADE_CLOSED: [409, historicalRegradeClosedMessage],
      VERSION_REVISION_MISMATCH: [409, "Answer Key หรือ Scoring Revision ไม่ตรงกับ Exam Version ของสิทธิ์สอบ"],
      STUDENT_VERSION_BINDING_INVALID: [409, "Published Version หรือข้อมูลสิทธิ์สอบไม่ตรงกัน"],
      STUDENT_CONTENT_NOT_READY: [409, "Published Version ยังไม่มีชุดคำถามที่ระบบผู้เรียนรองรับ"],
      STUDENT_CONTENT_INVALID: [409, "Question Snapshot ไม่สมบูรณ์หรือไม่ตรงกับ Published Version"],
      STUDENT_DURATION_INVALID: [409, "Published Version ไม่มีเวลาสอบที่ถูกต้องและบันทึกไว้"],
      ATTEMPT_CONFLICT: [409, "สิทธิ์สอบถูกเริ่มจากคำขออื่นแล้ว กรุณาโหลดสถานะล่าสุด"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, ...(error.message === "ATTEMPT_LIMIT_REACHED" ? { code: "EXAM_ALREADY_STARTED" } : {}), error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "สิทธิ์สอบถูกเปลี่ยนแปลงพร้อมกัน กรุณาตรวจสอบสถานะล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ไม่สามารถเริ่มสอบได้ในขณะนี้" }, { status: 503 });
  }
}
