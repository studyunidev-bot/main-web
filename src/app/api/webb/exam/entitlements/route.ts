import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { requirePurchasedPartIds } from "@/server/webb/exam-part-availability";
import { webbPrisma } from "@/server/webb/prisma";
import { pinnedDurationMinutes, pinnedQuestionCount } from "@/server/webb/student-entitlement-summary";
import { canReadWebbPurchaseSolutions } from "@/server/webb/solutions-contract";
import { isTgatExamSet, resolveExamSetDurationMinutes } from "@/server/webb/exam-duration-contract";
import { parseTgatDurationMinutes, TGAT_DISPLAY_SETTING_KEY } from "@/server/webb/tgat-exam-settings";

import { selectReadableStudentPaidResults } from "@/server/webb/student-result-view";

const familyInfo = { select: { id: true, code: true, name: true } } as const;
const familyRelations = {
  family: familyInfo,
  subject: { select: { family: familyInfo } },
};

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  try {
    const purchases = await webbPrisma.webbPurchase.findMany({
      where: {
        studentId: identity.student.id,
        order: { status: "PAID" },
        revocation: { is: null },
      },
      include: {
        order: { select: { orderRef: true, status: true } },
        offer: { select: { id: true, name: true, requiredParts: true, product: { select: { code: true, name: true } } } },
        examSet: {
          select: {
            id: true,
            familyId: true,
            ...familyRelations,
            durationMinutes: true,
            parts: {
              orderBy: [{ position: "asc" }, { title: "asc" }],
              select: { id: true, code: true, title: true, position: true },
            },
            versions: {
              orderBy: { revision: "desc" },
              take: 1,
              select: {
                id: true,
                parts: {
                  orderBy: { position: "asc" },
                  select: { partId: true, metadataSnapshot: true },
                },
              },
            },
          },
        },
        examVersion: {
          select: {
            id: true,
            examSet: { select: familyRelations },
            revision: true,
            manifestHash: true,
            status: true,
            publishedAt: true,
            durationMinutesSnapshot: true,
            parts: { orderBy: { position: "asc" }, select: { partId: true, metadataSnapshot: true } },
            questions: { select: { id: true, partId: true } },
          },
        },
        attempts: {
          orderBy: { startedAt: "desc" },
          select: { id: true, createdAt: true, attemptRef: true, status: true, completionReason: true, startedAt: true, submittedAt: true, expiredAt: true, durationSeconds: true, examVersionId: true, manifestHash: true, versionBindingStatus: true },
        },
        results: {
          where: { isPublished: true },
          orderBy: { createdAt: "desc" },
          select: { id: true, purchaseId: true, attemptId: true, partsJson: true, examVersionId: true, manifestHash: true, versionBindingStatus: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const settingKeys = [
      ...(purchases.some((purchase) => isTgatExamSet(purchase.examSet)) ? [TGAT_DISPLAY_SETTING_KEY] : []),
      ...new Set(
        purchases.flatMap((purchase) =>
          (purchase.examSet?.parts ?? []).flatMap((part) => [
            `exam-part-settings:${purchase.examSet!.id}:${part.id}`,
            ...(part.code
              ? [
                  `exam-part-settings:${purchase.examSet!.id}:${part.code}`,
                  `exam-part-settings:${purchase.examSet!.id}:${part.code.toLowerCase()}-part`,
                ]
              : []),
          ]),
        ),
      ),
    ];
    const settingRows = settingKeys.length
      ? await webbPrisma.webbSystemSetting.findMany({
          where: { settingKey: { in: settingKeys } },
          select: { settingKey: true, value: true },
        })
      : [];
    const settingsByKey = new Map(settingRows.map((row) => [row.settingKey, row.value]));
    const tgatMinutes = parseTgatDurationMinutes(settingsByKey.get(TGAT_DISPLAY_SETTING_KEY));

    const enriched = purchases.map((purchase) => {
      const examSet = purchase.examSet;
      const setDuration = resolveExamSetDurationMinutes(examSet, tgatMinutes);
      const version = purchase.examVersion;
      const family = examSet?.family ?? examSet?.subject?.family ??
        version?.examSet.family ?? version?.examSet.subject?.family;
      const latestAttempt = [...purchase.attempts].sort((left, right) =>
        right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id))[0];
      const attemptsById = new Map(purchase.attempts.map((attempt) => [attempt.id, attempt]));
      const { results } = selectReadableStudentPaidResults(purchase.results.map((result) => {
        const attempt = attemptsById.get(result.attemptId);
        return { ...result, purchase, attempt: attempt ? { ...attempt, purchaseId: purchase.id } : null, examVersion: version };
      }));
      const summary = {
        id: purchase.id,
        orderId: purchase.orderId,
        order: { orderRef: purchase.order.orderRef },
        productId: purchase.productId,
        subjectId: examSet?.familyId ?? purchase.productId,
        family: family ? { id: family.id, name: family.name } : null,
        subjectTitle: purchase.subjectTitle,
        setName: purchase.setName,
        offerId: purchase.offerId,
        examSetId: purchase.examSetId,
        examVersionId: purchase.examVersionId,
        examVersion: version && { id: version.id, revision: version.revision, status: version.status },
        manifestHash: purchase.manifestHash,
        versionBindingStatus: purchase.versionBindingStatus,
        examStatus: purchase.examStatus,
        attemptsLimit: purchase.attemptsLimit,
        attemptsUsed: purchase.attemptsUsed,
        attempts: purchase.attempts.map(({ createdAt, ...attempt }) => attempt),
        solutionsEligible: canReadWebbPurchaseSolutions({ ...purchase, attempts: [latestAttempt] }, version),
        resultId: results[0]?.id ?? null,
      };
      if (!examSet || !examSet.parts.length) {
        return {
          ...summary,
          durationMinutes: typeof purchase.attempts?.[0]?.durationSeconds === "number" && purchase.attempts[0].status === "in_progress"
            ? Math.ceil(purchase.attempts[0].durationSeconds / 60)
            : setDuration ?? purchase.examVersion?.durationMinutesSnapshot ?? null,
          questionCount: purchase.examVersion?.questions?.length ?? null,
          partTitles: [],
        };
      }

      const configuredPartRefs = Array.isArray(purchase.offer?.requiredParts)
        ? purchase.offer!.requiredParts.filter((value): value is string => typeof value === "string")
        : [];
      const mappedPartIds = configuredPartRefs
        .map((value) => examSet.parts.find((part) => part.id === value || part.code === value)?.id)
        .filter((value): value is string => Boolean(value));
      const purchasedPartIds = requirePurchasedPartIds(purchase.requiredPartIds, version?.parts ?? []);
      const requiredPartIds = purchasedPartIds ? [...purchasedPartIds] : [
        ...new Set(mappedPartIds.length ? mappedPartIds : examSet.parts.map((part) => part.id)),
      ];
      const pinnedPartIds = new Set(purchase.examVersion?.parts.map((part) => part.partId));
      const activeParts = examSet.parts.filter((part) =>
        requiredPartIds.includes(part.id) && (!pinnedPartIds.size || pinnedPartIds.has(part.id)));
      const versionParts = purchase.examVersion?.parts ?? examSet.versions[0]?.parts ?? [];

      let totalQuestions = 0;
      let totalDuration = 0;

      for (const part of activeParts) {
        const rawSetting =
          settingsByKey.get(`exam-part-settings:${examSet.id}:${part.id}`) ??
          (part.code
            ? settingsByKey.get(`exam-part-settings:${examSet.id}:${part.code}`) ??
              settingsByKey.get(`exam-part-settings:${examSet.id}:${part.code.toLowerCase()}-part`)
            : undefined);
        const fallback =
          rawSetting && typeof rawSetting === "object" && !Array.isArray(rawSetting)
            ? (rawSetting as Record<string, unknown>)
            : {};
        const versionPart = versionParts.find((row) => row.partId === part.id);
        const metadata =
          versionPart?.metadataSnapshot &&
          typeof versionPart.metadataSnapshot === "object" &&
          !Array.isArray(versionPart.metadataSnapshot)
            ? (versionPart.metadataSnapshot as Record<string, unknown>)
            : {};
        const structuredCount =
          purchase.examVersion?.questions?.filter((q) => q.partId === part.id).length ?? 0;

        const qCount = pinnedQuestionCount(metadata.questionCount, fallback.questionCount, structuredCount);
        const dMin =
          typeof fallback.durationMinutes === "number" && fallback.durationMinutes > 0
            ? fallback.durationMinutes
            : typeof metadata.durationMinutes === "number" && metadata.durationMinutes > 0
              ? metadata.durationMinutes
              : 0;

        totalQuestions += qCount;
        totalDuration += dMin;
      }

      const activeDurationMinutes = typeof purchase.attempts?.[0]?.durationSeconds === "number" && purchase.attempts[0].status === "in_progress"
        ? Math.ceil(purchase.attempts[0].durationSeconds / 60)
        : null;
      const durationMinutes = activeDurationMinutes ?? setDuration ?? pinnedDurationMinutes(
        purchase.examVersion?.durationMinutesSnapshot, null, totalDuration,
      );
      const questionCount =
        totalQuestions > 0
          ? totalQuestions
          : (purchase.examVersion?.questions?.length ?? null);

      return {
        ...summary,
        durationMinutes,
        questionCount,
        partTitles: activeParts.map((part) => part.title),
      };
    });

    return Response.json({ ok: true, data: enriched }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถโหลดสิทธิ์สอบได้" }, { status: 503 });
  }
}
