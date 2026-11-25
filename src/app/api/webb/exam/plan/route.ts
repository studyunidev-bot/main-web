import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { examSetTimeWarningSettingKey, getPublishedVersionDurationSeconds, isTgatExamSet, resolveExamSetDurationMinutes, resolveExamTimeWarningMinutes } from "@/server/webb/exam-duration-contract";
import { examFamilyRelations, readTgatDurationMinutes } from "@/server/webb/tgat-exam-settings";
import { requirePurchasedPartIds, resolveExamPlanPartIds } from "@/server/webb/exam-part-availability";
import { webbPrisma } from "@/server/webb/prisma";
import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { parseVersionPartSettingsSnapshot, resolveVersionPartResponseFormat } from "@/server/webb/version-part-settings";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };

function unavailable(status: number, error: string) {
  return Response.json({ ok: false, error }, { status, headers });
}

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return unavailable(401, "กรุณาเข้าสู่ระบบ");
  const purchaseId = new URL(request.url).searchParams.get("purchaseId")?.trim();
  if (!purchaseId) return unavailable(400, "ไม่พบสิทธิ์สอบที่ต้องการดู");

  try {
    const purchase = await webbPrisma.webbPurchase.findFirst({
      where: { id: purchaseId, studentId: identity.student.id, order: { status: "PAID" }, revocation: null },
      select: {
        subjectTitle: true,
        setName: true,
        examStatus: true,
        examSetId: true,
        examVersionId: true,
        manifestHash: true,
        versionBindingStatus: true,
        requiredPartIds: true,
        offer: { select: { requiredParts: true } },
        examSet: { select: { durationMinutes: true, ...examFamilyRelations } },
        examVersion: { select: {
          id: true, status: true, manifest: true, manifestHash: true, durationMinutesSnapshot: true,
          parts: { orderBy: { position: "asc" }, select: {
            id: true, partId: true, partCodeSnapshot: true, titleSnapshot: true, position: true,
            metadataSnapshot: true, contentMode: true,
          } },
          questions: { select: { id: true, content: true } },
          artifacts: { where: { retirements: { none: {} } }, select: { artifactId: true, partId: true, versionPartId: true } },
        } },
        attempts: { take: 1, orderBy: { startedAt: "desc" }, select: { id: true, status: true, durationSeconds: true } },
      },
    });
    if (!purchase?.examSetId) return unavailable(404, "ไม่พบสิทธิ์สอบในชุดนี้");
    const version = purchase.examVersion;
    const manifest = parseExamVersionManifest(version?.manifest);
    if (purchase.versionBindingStatus !== "KNOWN" || version?.status !== "PUBLISHED" ||
      !manifest || manifest.examVersionId !== purchase.examVersionId || manifest.manifestHash !== purchase.manifestHash ||
      manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest)) {
      return unavailable(409, "ข้อสอบยังไม่พร้อมใช้งาน");
    }

    const scopedIds = resolveExamPlanPartIds(
      requirePurchasedPartIds(purchase.requiredPartIds, version.parts), version.parts, purchase.offer?.requiredParts,
    );
    const contentByQuestionId = new Map(version.questions.map((question) => [question.id, question.content]));
    const parts = version.parts.flatMap((part) => {
      if (scopedIds.size && !scopedIds.has(part.partId)) return [];
      const settings = parseVersionPartSettingsSnapshot(part.metadataSnapshot);
      const questions = manifest.questionMap.filter((question) => question.partId === part.partId);
      const artifact = version.artifacts.find((item) => item.partId === part.partId && item.versionPartId === part.id &&
        manifest.artifacts.some((entry) => entry.id === item.artifactId && entry.partId === part.partId));
      const questionCount = part.contentMode === "PDF" ? settings?.questionCount : questions.length;
      const questionStart = settings?.questionStart ?? questions[0]?.ordinal;
      const { choiceCount, responseMode } = resolveVersionPartResponseFormat(settings, contentByQuestionId.get(questions[0]?.questionId));
      if (!questionCount || !questionStart || (part.contentMode === "PDF" && (!artifact || !choiceCount || !responseMode))) return [];
      return [{
        id: part.partId,
        code: part.partCodeSnapshot,
        title: part.titleSnapshot,
        position: part.position,
        questionCount,
        questionStart,
        durationMinutes: settings?.durationMinutes ?? null,
        choiceCount,
        scoreMaximum: settings?.scoreMaximum ?? null,
        responseMode,
        ...(part.contentMode === "PDF" && artifact && settings?.hideMultipleAnswerLabels ? { hideMultipleAnswerLabels: true } : {}),
        examFileName: settings?.examFileName ?? "",
        examPdfUrl: artifact ? `/api/webb/student/exam-artifacts/${encodeURIComponent(artifact.artifactId)}` : "",
      }];
    });
    const primaryPart = parts[0];
    if (!primaryPart || parts.length !== (scopedIds.size || version.parts.length)) {
      return unavailable(409, "ข้อสอบยังไม่พร้อมใช้งาน");
    }
    const activeAttempt = purchase.attempts[0]?.status === "in_progress" ? purchase.attempts[0] : null;
    const tgatMinutes = !activeAttempt && isTgatExamSet(purchase.examSet) ? await readTgatDurationMinutes(webbPrisma) : null;
    const versionSeconds = getPublishedVersionDurationSeconds(version.parts, version.durationMinutesSnapshot);
    const durationMinutes = activeAttempt?.durationSeconds
      ? Math.ceil(activeAttempt.durationSeconds / 60)
      : resolveExamSetDurationMinutes(purchase.examSet, tgatMinutes) ?? (versionSeconds === null ? null : versionSeconds / 60);
    const warningSetting = await webbPrisma.webbSystemSetting.findUnique({
      where: { settingKey: examSetTimeWarningSettingKey(purchase.examSetId) },
      select: { value: true },
    });

    return Response.json({
      ok: true,
      data: {
        title: purchase.subjectTitle,
        setId: purchase.examSetId,
        setName: purchase.setName,
        partId: primaryPart.id,
        partCode: primaryPart.code,
        partTitle: primaryPart.title,
        questionCount: parts.reduce((total, part) => total + part.questionCount, 0),
        questionStart: primaryPart.questionStart,
        durationMinutes,
        warningMinutes: resolveExamTimeWarningMinutes(warningSetting?.value),
        choiceCount: primaryPart.choiceCount,
        scoreMaximum: parts.every((part) => part.scoreMaximum !== null)
          ? parts.reduce((total, part) => total + (part.scoreMaximum ?? 0), 0)
          : null,
        responseMode: primaryPart.responseMode,
        examFileName: primaryPart.examFileName,
        examPdfUrl: primaryPart.examPdfUrl,
        parts,
        examStatus: purchase.examStatus === "started" ? "in-progress" : purchase.examStatus,
        attemptId: activeAttempt?.id ?? null,
      },
    }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "STUDENT_VERSION_BINDING_INVALID") {
      return unavailable(409, "สิทธิ์สอบไม่ตรงกับพาร์ทในเวอร์ชันข้อสอบ");
    }
    return unavailable(503, "ไม่สามารถโหลดข้อมูลข้อสอบได้");
  }
}
