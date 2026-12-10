import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { buildTrialRuntime, createTrialActiveKey, createTrialEntryKey, resolveTrialDuration, trialAttemptInclude, trialDeadline } from "@/server/webb/trial-attempt-service";
import { getWebbAttemptDeadlineState } from "@/server/webb/exam-attempt-deadline";
import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { resolveOfferPartIds } from "@/server/webb/exam-set-binding-parts";
import { readDisabledExamPartIds } from "@/server/webb/exam-part-availability";
import { resolveTrialExamDuration, TRIAL_EXAM_DURATION_SETTING_KEY } from "@/server/webb/trial-duration-setting";
import { createGuestTrialActiveKey, resolveTrialAttemptOwner } from "@/server/webb/trial-guest-session";
import { projectWebbAttemptForStudent } from "@/server/webb/student-attempt-view";
import { trialPublicSubjectWhere } from "@/server/webb/public-catalog-policy";

export const runtime = "nodejs";

const schema = z.object({
  product: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  set: z.string().min(1).max(120),
  restartFrom: z.string().uuid().optional(),
  entryId: z.string().uuid().optional(),
}).strict();

function isTrialStartConflict(error: unknown) {
  if (error instanceof Error && error.message === "TRIAL_ATTEMPT_CHANGED") return true;
  return typeof error === "object" && error !== null && "code" in error &&
    (error.code === "P2034" || error.code === "P2002");
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลข้อสอบทดลองไม่ถูกต้อง" }, { status: 400 });
  const { product, set, restartFrom, entryId } = parsed.data;
  const ownerContext = resolveTrialAttemptOwner(request, identity?.student.id, !entryId);
  const owner = ownerContext.owner;
  if (!owner) {
    return Response.json({ ok: false, code: "TRIAL_SESSION_REQUIRED", error: "กรุณาเปิดเซสชันทดลองสอบก่อน" }, { status: 428 });
  }
  const activeKey = owner.studentId
    ? createTrialActiveKey(owner.studentId, product, set)
    : createGuestTrialActiveKey(owner.guestSessionHash!, product, set);
  const entryKey = entryId ? createTrialEntryKey(activeKey, entryId) : null;

  try {
    const startTrial = () => webbPrisma.$transaction(async (tx) => {
      const now = new Date();
      if (entryKey) {
        const replay = await tx.webbTrialAttempt.findFirst({ where: { ...owner, entryKey }, include: trialAttemptInclude });
        if (replay) {
          const attempt = getWebbAttemptDeadlineState(replay.status, replay.deadlineAt, now) === "expired"
            ? await tx.webbTrialAttempt.update({ where: { id: replay.id },
              data: { status: "expired", expiredAt: replay.deadlineAt, activeKey: null }, include: trialAttemptInclude })
            : replay;
          return { attempt, created: false };
        }
      }
      if (!entryKey || restartFrom) {
        let existing = await tx.webbTrialAttempt.findFirst({
          where: { ...owner, productCode: product, setName: set },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          include: trialAttemptInclude,
        });
        if (!entryKey && existing) {
          const deadlineState = getWebbAttemptDeadlineState(existing.status, existing.deadlineAt, now);
          if (deadlineState === "active") return { attempt: existing, created: false };
          if (deadlineState === "expired") {
            existing = await tx.webbTrialAttempt.update({ where: { id: existing.id },
              data: { status: "expired", expiredAt: existing.deadlineAt, activeKey: null }, include: trialAttemptInclude });
          }
          if (!restartFrom && existing.status !== "superseded") return { attempt: existing, created: false };
        }
        if (restartFrom && existing?.id !== restartFrom) throw new Error("TRIAL_RESTART_CONFLICT");
      }
      const binding = await tx.webbOfferSet.findFirst({
        where: {
          offer: { status: "ACTIVE", product: { code: product, isTrial: true, isActive: true, isPublished: true } },
          examSet: { name: set, isActive: true, ...trialPublicSubjectWhere },
        },
        orderBy: [{ position: "asc" }, { offer: { name: "asc" } }, { offerId: "asc" }],
        include: {
          offer: { include: { product: true } },
          examVersion: { include: { questions: true, parts: { include: { answerSlots: true } }, artifacts: true, answerKeyRevisions: true, scoringRevisions: true } },
          examSet: {
            include: {
              parts: true,
              versions: {
                where: { status: { in: ["DRAFT", "PUBLISHED"] } },
                orderBy: { revision: "desc" },
                take: 1,
                include: { questions: true, parts: { include: { answerSlots: true } }, artifacts: true, answerKeyRevisions: true, scoringRevisions: true },
              },
            },
          },
        },
      });
      const appliedVersion = binding?.versionBindingStatus === "KNOWN" ? binding.examVersion : null;
      const version = binding?.examSet.versions[0] ?? appliedVersion;
      const answerKey = version?.answerKeyRevisions.find((row) => row.id === version.answerKeyRevisionId);
      const scoring = version?.scoringRevisions.find((row) => row.id === version.scoringRevisionId);
      if (!binding || !version || !["DRAFT", "PUBLISHED"].includes(version.status) || !version.manifestHash) {
        throw new Error("TRIAL_NOT_FOUND");
      }
      const durationSetting = await tx.webbSystemSetting.findUnique({
        where: { settingKey: TRIAL_EXAM_DURATION_SETTING_KEY },
        select: { value: true },
      });
      const manifest = parseExamVersionManifest(version.manifest);
      const versionPartIds = version.parts.map((part) => part.partId);
      const manifestPartIds = manifest?.parts?.map((part) => part.partId) ?? [];
      const configuredPartIds = resolveOfferPartIds(binding.offer.requiredParts, binding.examSet.parts);
      const requiredPartIds = configuredPartIds.length ? configuredPartIds : versionPartIds;
      if ((await readDisabledExamPartIds(tx, requiredPartIds)).size > 0) throw new Error("TRIAL_NOT_FOUND");
      if (!manifest || manifest.examVersionId !== version.id || manifest.examSetId !== binding.examSetId ||
        manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest)) {
        throw new Error("STUDENT_VERSION_BINDING_INVALID");
      }
      if (requiredPartIds.length < 1 || new Set(requiredPartIds).size !== requiredPartIds.length ||
        requiredPartIds.some((partId) => !versionPartIds.includes(partId) || !manifestPartIds.includes(partId))) {
        throw new Error("TRIAL_REQUIRED_PARTS_MISMATCH");
      }
      const durationSeconds = resolveTrialDuration(version, resolveTrialExamDuration(durationSetting?.value));
      if (entryKey) {
        await tx.webbTrialAttempt.updateMany({
          where: { ...owner, activeKey, status: "in_progress" },
          data: { status: "superseded", activeKey: null },
        });
      }
      const startedAt = new Date();
      const deadlineAt = trialDeadline(startedAt, durationSeconds);
      const attempt = await tx.webbTrialAttempt.create({
        data: {
          attemptRef: `TR-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
          activeKey,
          entryKey,
          ...owner,
          productCode: binding.offer.product.code,
          productTitle: binding.offer.product.name,
          setName: binding.examSet.name,
          examVersionId: version.id,
          manifestHash: version.manifestHash,
          answerKeyRevisionId: answerKey?.id ?? null,
          scoringRevisionId: scoring?.id ?? null,
          versionBindingStatus: "KNOWN",
          answerKeySnapshot: answerKey ? answerKey.answerKey as Prisma.InputJsonValue : {},
          scoringSnapshot: scoring ? scoring.rules as Prisma.InputJsonValue : {},
          startedAt,
          durationSeconds,
          deadlineAt,
          status: "in_progress",
          answersJson: {},
        },
        include: trialAttemptInclude,
      });
      const initialRuntime = await buildTrialRuntime(attempt);
      const snapshottedAttempt = await tx.webbTrialAttempt.update({
        where: { id: attempt.id },
        data: { contentSnapshot: { exam: initialRuntime.exam } as Prisma.InputJsonValue },
        include: trialAttemptInclude,
      });
      return { attempt: snapshottedAttempt, created: true };
    }, { isolationLevel: "Serializable" });
    const result = await startTrial().catch((error: unknown) => {
      if (isTrialStartConflict(error)) return startTrial();
      throw error;
    });

    const data = result.attempt.status === "in_progress"
      ? await buildTrialRuntime(result.attempt)
      : { attempt: projectWebbAttemptForStudent(result.attempt), exam: null, answers: {} };
    const headers = new Headers({ "Cache-Control": "private, no-store" });
    if (ownerContext.setCookie) headers.set("Set-Cookie", ownerContext.setCookie);
    return Response.json({ ok: true, data: { ...data, serverNow: new Date().toISOString() } }, {
      status: result.created ? 201 : 200,
      headers,
    });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      TRIAL_NOT_FOUND: [404, "ชุดทดลองนี้ยังไม่มีเนื้อหาข้อสอบที่เริ่มทำได้ กรุณาบันทึกข้อสอบหรือ PDF ของชุดนี้ก่อน"],
      TRIAL_REQUIRED_PARTS_MISMATCH: [409, "ข้อสอบทดลองยังมี Part ไม่ครบตามที่ตั้งค่าไว้"],
      STUDENT_VERSION_BINDING_INVALID: [409, "ข้อมูลชุดทดลองไม่สมบูรณ์ กรุณาตรวจข้อสอบของชุดนี้"],
      STUDENT_CONTENT_NOT_READY: [409, "ข้อสอบทดลองยังไม่รองรับเนื้อหาที่เปิดสอบได้"],
      STUDENT_CONTENT_INVALID: [409, "เนื้อหาข้อสอบทดลองไม่สมบูรณ์"],
      STUDENT_DURATION_INVALID: [409, "ข้อสอบทดลองไม่มีเวลาสอบที่ยืนยันได้"],
      TRIAL_VERSION_NOT_FOUND: [409, "ไม่พบ Version ของรอบสอบทดลองนี้ กรุณาเริ่มรอบใหม่"],
      TRIAL_RESTART_CONFLICT: [409, "รอบสอบทดลองเปลี่ยนแล้ว กรุณาโหลดสถานะล่าสุด"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (isTrialStartConflict(error)) {
      return Response.json({ ok: false, error: "มีการเริ่มข้อสอบทดลองพร้อมกัน กรุณาลองโหลดอีกครั้ง" }, { status: 409 });
    }
    console.error("[webb][trial-attempts][POST] start failed", error);
    const diagnosticCode = typeof error === "object" && error !== null && "code" in error &&
      typeof error.code === "string" && /^P\d{4}$/.test(error.code)
      ? error.code
      : error instanceof Error ? error.name : "UnknownError";
    return Response.json({ ok: false, error: "ไม่สามารถเริ่มข้อสอบทดลองได้ในขณะนี้",
      ...(process.env.NODE_ENV === "development" ? { diagnosticCode } : {}) }, { status: 503 });
  }
}
