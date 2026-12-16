import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { adminExamPartSettingsKey, validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { formatResultAnswer } from "@/components/webb/student/result-types";
import { readScoringCategorySnapshot } from "@/server/webb/versioned-scoring";
import { getPreferredWebbRankingVersion, getWebbResultRanks } from "@/server/webb/ranking";
import { dashboardDateRangeUtc } from "@/server/webb/dashboard-reporting";
import {
  adminResultReportQuery, summarizeResultScorePercent, type AdminResultReport,
} from "@/server/webb/admin-results-reporting";
import { z } from "zod";

type ResultCategoryFallback = {
  categories: { id: string; name: string; position: number }[];
  assignments: Record<string, string | null>;
  assignmentsByOrdinal: Record<string, string>;
};

const uuid = z.string().uuid();

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});

const querySchema = z.object({
  scope: z.enum(["current", "history"]).default("current"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(120).optional(),
  education: z.string().trim().min(1).max(64).optional(),
  province: z.string().trim().min(1).max(128).optional(),
  from: date.optional(),
  to: date.optional(),
  productId: z.string().trim().min(1).max(128).optional(),
  examSetId: z.string().trim().min(1).max(128).optional(),
  examVersionId: z.string().trim().min(1).max(128).optional(),
  versionBindingStatus: z.enum(["KNOWN", "LEGACY_UNKNOWN"]).optional(),
  isPublished: z.enum(["true", "false"]).optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

function safeParts(
  value: unknown,
  settingsByPart: ReadonlyMap<string, ReturnType<typeof validateAdminExamPartSettings>>,
  snapshotByPart: ReadonlyMap<string, ResultCategoryFallback>,
  versionParts: readonly { partId: string; partCodeSnapshot: string; titleSnapshot: string }[],
) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const part = item as Record<string, unknown>;
    if (typeof part.partId !== "string" || typeof part.score !== "number" || !Number.isFinite(part.score)
      || typeof part.maxScore !== "number" || !Number.isFinite(part.maxScore)) return [];
    const categoryScoring = part.categoryScoring === true;
    const setting = categoryScoring ? undefined : settingsByPart.get(part.partId);
    const categoryFallback = categoryScoring ? undefined : snapshotByPart.get(part.partId);
    const categoryCatalog = [...(categoryFallback?.categories || []), ...(setting?.categories || [])];
    const questions = Array.isArray(part.questions) ? part.questions.flatMap((item, index) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const question = item as Record<string, unknown>;
      const earned = typeof question.earned === "number" ? question.earned : question.rawScore;
      const maximum = typeof question.maximum === "number" ? question.maximum : question.maxRawScore;
      if (typeof earned !== "number" || !Number.isFinite(earned) || typeof maximum !== "number" || !Number.isFinite(maximum)) return [];
      const savedAnswer = setting?.answers?.[index];
      const questionNumber = String(question.questionNumber ?? index + 1);
      const categoryCandidates = [
        question.categoryId,
        categoryFallback?.assignmentsByOrdinal[questionNumber],
        categoryFallback?.assignments[String(index + 1)],
        savedAnswer?.categoryId,
      ].filter((candidate): candidate is string => typeof candidate === "string");
      const categoryId = categoryCandidates.find((candidate) => categoryCatalog.some((row) => row.id === candidate))
        || categoryCandidates[0];
      const category = categoryId ? categoryCatalog.find((candidate) => candidate.id === categoryId) : undefined;
      return [{ questionIndex: index, questionNumber: String(question.questionNumber ?? index + 1),
        answer: typeof question.answer === "string" ? question.answer : formatResultAnswer(question.answer) ?? "—", earned, maximum,
        correct: typeof question.correct === "boolean" ? question.correct : maximum > 0 && earned >= maximum,
        ...(typeof question.groupIndex === "number" && Number.isInteger(question.groupIndex) ? { groupIndex: question.groupIndex } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(category ? { categoryTitle: category.name }
          : typeof question.categoryTitle === "string" ? { categoryTitle: question.categoryTitle }
            : categoryId ? { categoryTitle: categoryId } : {}),
      }];
    }) : [];
    const savedCategories = Array.isArray(part.categories) ? part.categories.flatMap((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const category = item as Record<string, unknown>;
      if (typeof category.categoryId !== "string" || typeof category.title !== "string" ||
        typeof category.score !== "number" || !Number.isFinite(category.score) ||
        typeof category.maxScore !== "number" || !Number.isFinite(category.maxScore) ||
        typeof category.questionCount !== "number" || !Number.isInteger(category.questionCount) || category.questionCount < 0) return [];
      return [{ categoryId: category.categoryId, title: category.title, score: category.score,
        maxScore: category.maxScore, questionCount: category.questionCount }];
    }) : [];
    const categoryTotals = new Map<string, { title: string; earned: number; maximum: number; questionCount: number }>();
    for (const question of questions) {
      if (!question.categoryId || !question.categoryTitle) continue;
      const total = categoryTotals.get(question.categoryId) || {
        title: question.categoryTitle, earned: 0, maximum: 0, questionCount: 0,
      };
      total.earned += question.earned;
      total.maximum += question.maximum;
      total.questionCount += 1;
      categoryTotals.set(question.categoryId, total);
    }
    const categories = categoryScoring || savedCategories.length ? savedCategories : [...categoryTotals.entries()].map(([categoryId, total]) => ({
      categoryId,
      title: total.title,
      score: total.maximum > 0 ? Math.round(total.earned / total.maximum * 1000) / 10 : 0,
      maxScore: 100,
      questionCount: total.questionCount,
    }));
    const snapshot = versionParts.find(({ partId }) => partId === part.partId);
    const partCode = snapshot?.partCodeSnapshot || (typeof part.partCode === "string" ? part.partCode : null);
    const savedTitle = typeof part.title === "string" ? part.title.trim() : "";
    const title = [snapshot?.titleSnapshot, savedTitle, partCode, part.partId]
      .find((label) => label && !uuid.safeParse(label).success) ?? "—";
    return [{ partId: part.partId, partCode, title,
      score: part.score, maxScore: part.maxScore,
      ...(categoryScoring ? { categoryScoring: true as const } : {}),
      ...(questions.length ? { questions } : {}), ...(categories.length ? { categories } : {}) }];
  });
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("results.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    scope: params.get("scope") ?? undefined,
    page: params.get("page") ?? undefined,
    limit: params.get("limit") ?? undefined,
    q: params.get("q") ?? undefined,
    education: params.get("education") ?? undefined,
    province: params.get("province") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    productId: params.get("productId") ?? undefined,
    examSetId: params.get("examSetId") ?? undefined,
    examVersionId: params.get("examVersionId") ?? undefined,
    versionBindingStatus: params.get("versionBindingStatus") ?? undefined,
    isPublished: params.get("isPublished") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid results filters or pagination" }, { status: 400 });

  try {
    const { page, limit, from, to, isPublished, ...filters } = parsed.data;
    const { scope } = filters;
    const dateRange = dashboardDateRangeUtc(from, to);
    const { report, returnedResults } = await webbPrisma.$transaction(async (tx) => {
      const [report] = await tx.$queryRaw<AdminResultReport[]>(adminResultReportQuery({
        ...filters, ...dateRange, page, limit,
        isPublished: isPublished === undefined ? undefined : isPublished === "true",
      }));
      const results = await tx.webbExamResult.findMany({
        where: { id: { in: report.rows.map(({ id }) => id) } },
        select: {
          id: true, totalScore: true, maxScore: true, partsJson: true,
          isPublished: true, createdAt: true,
          examVersionId: true, manifestHash: true, versionBindingStatus: true, scoringSnapshot: true,
          attempt: { select: { attemptRef: true, startedAt: true, submittedAt: true, durationSeconds: true } },
          purchase: { select: {
            productId: true, subjectTitle: true, setName: true, examSetId: true, offer: { select: { name: true } },
            student: { select: { id: true, firstName: true, lastName: true, displayName: true,
              education: true, school: true, province: true } },
          } },
        },
      });
      const byId = new Map(results.map((row) => [row.id, row]));
      return {
        report,
        returnedResults: report.rows.map(({ id, historyReason }) => {
          const result = byId.get(id);
          if (!result) throw new Error("WebB result report row missing");
          return { ...result, historyReason };
        }),
      };
    }, { isolationLevel: "RepeatableRead" });
    const publishedVersionIds = scope === "history" ? [] : [...new Set(report.byVersionAndPublication.flatMap((bucket) =>
      bucket.examVersionId && bucket.isPublished && bucket.versionBindingStatus === "KNOWN"
        ? [bucket.examVersionId]
        : [],
    ))];
    const rankingVersions = publishedVersionIds.length ? await webbPrisma.webbExamVersion.findMany({
      where: { id: { in: publishedVersionIds }, status: "PUBLISHED", publishedAt: { not: null } },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }], select: { id: true },
    }) : [];
    const [rankingExamVersionId, ranks] = await Promise.all([
      getPreferredWebbRankingVersion(rankingVersions.map(({ id }) => id)),
      getWebbResultRanks(scope === "current" ? returnedResults.filter(({ isPublished }) => isPublished) : []),
    ]);
    const versionIds = [...new Set(returnedResults.flatMap((result) => result.examVersionId ? [result.examVersionId] : []))];
    const versionRows = versionIds.length ? await webbPrisma.webbExamVersion.findMany({
      where: { id: { in: versionIds } },
      select: { id: true, manifest: true, parts: { select: { partId: true, partCodeSnapshot: true, titleSnapshot: true } } },
    }) : [];
    const partsByVersion = new Map(versionRows.map((version) => [version.id, version.parts]));
    const questionRefsByVersion = new Map(versionRows.map((version) => {
      const manifest = asRecord(version.manifest);
      const refs = Array.isArray(manifest.questionMap) ? manifest.questionMap.flatMap((item) => {
        const ref = asRecord(item);
        return typeof ref.questionId === "string" && typeof ref.partId === "string" &&
          typeof ref.ordinal === "number" && Number.isInteger(ref.ordinal)
          ? [{ questionId: ref.questionId, partId: ref.partId, ordinal: ref.ordinal }]
          : [];
      }) : [];
      return [version.id, refs] as const;
    }));
    const categorySnapshotByResult = new Map<string, Map<string, ResultCategoryFallback>>();
    for (const result of returnedResults) {
      const snapshot = readScoringCategorySnapshot(result.scoringSnapshot);
      const questions = questionRefsByVersion.get(result.examVersionId || "") || [];
      const scoreEntries = Array.isArray(asRecord(result.scoringSnapshot).entries)
        ? asRecord(result.scoringSnapshot).entries as unknown[]
        : [];
      const scoringCategoryByQuestion = new Map(scoreEntries.flatMap((entry) => {
        const row = asRecord(entry);
        return typeof row.questionId === "string" && typeof row.categoryId === "string"
          ? [[row.questionId, row.categoryId] as const]
          : [];
      }));
      const partIds = new Set([
        ...Object.keys(snapshot?.categoriesByPart || {}),
        ...Object.keys(snapshot?.assignmentsByPart || {}),
        ...questions.map((question) => question.partId),
      ]);
      const byPart = new Map<string, ResultCategoryFallback>();
      for (const partId of partIds) {
        const assignments = { ...(snapshot?.assignmentsByPart[partId] || {}) };
        const assignmentsByOrdinal: Record<string, string> = {};
        const partQuestions = questions.filter((question) => question.partId === partId).sort((a, b) => a.ordinal - b.ordinal);
        for (const [index, question] of partQuestions.entries()) {
          const categoryId = scoringCategoryByQuestion.get(question.questionId);
          const localOrdinal = String(index + 1);
          const hasSnapshotAssignment = typeof assignments[localOrdinal] === "string";
          if (typeof categoryId === "string" && !hasSnapshotAssignment) {
            assignments[localOrdinal] = categoryId;
            assignmentsByOrdinal[String(question.ordinal)] = categoryId;
          }
        }
        byPart.set(partId, {
          categories: snapshot?.categoriesByPart[partId] || [],
          assignments,
          assignmentsByOrdinal,
        });
      }
      categorySnapshotByResult.set(result.id, byPart);
    }
    const categorySettingKeys = new Set<string>();
    for (const result of returnedResults) {
      if (typeof result.purchase.examSetId !== "string" || !Array.isArray(result.partsJson)) continue;
      for (const value of result.partsJson) {
        if (!value || typeof value !== "object" || Array.isArray(value)) continue;
        const part = value as Record<string, unknown>;
        if (typeof part.partId !== "string" || !Array.isArray(part.questions)) continue;
        const needsFallback = part.questions.some((question) =>
          !!question && typeof question === "object" && !Array.isArray(question) &&
          (typeof (question as Record<string, unknown>).categoryId !== "string" ||
            typeof (question as Record<string, unknown>).categoryTitle !== "string"),
        );
        if (needsFallback) categorySettingKeys.add(adminExamPartSettingsKey(result.purchase.examSetId, part.partId));
      }
    }
    const categorySettingRows = categorySettingKeys.size ? await webbPrisma.webbSystemSetting.findMany({
      where: { settingKey: { in: [...categorySettingKeys] } },
      select: { settingKey: true, value: true },
    }) : [];
    const categorySettingsByKey = new Map(categorySettingRows.map((row) => [row.settingKey, validateAdminExamPartSettings(row.value)]));
    const hasMore = page * limit < report.count;
    return Response.json({
      ok: true,
      data: returnedResults.map((result) => ({
        id: result.id,
        attemptRef: result.attempt.attemptRef,
        student: {
          id: result.purchase.student.id,
          name: result.purchase.student.displayName
            || `${result.purchase.student.firstName} ${result.purchase.student.lastName}`.trim(),
          education: result.purchase.student.education,
          school: result.purchase.student.school,
          province: result.purchase.student.province,
        },
        productId: result.purchase.productId,
        productTitle: result.purchase.subjectTitle,
        packageName: result.purchase.offer?.name ?? null,
        examDurationSeconds: result.attempt.durationSeconds,
        setName: result.purchase.setName,
        examVersionId: result.examVersionId,
        manifestHash: result.manifestHash,
        versionBindingStatus: result.versionBindingStatus,
        totalScore: result.totalScore,
        maxScore: result.maxScore,
        parts: safeParts(
          result.partsJson,
          new Map((Array.isArray(result.partsJson) ? result.partsJson : []).flatMap((value) => {
            if (!value || typeof value !== "object" || Array.isArray(value) || typeof (value as Record<string, unknown>).partId !== "string") return [];
            const partId = (value as Record<string, unknown>).partId as string;
            const key = typeof result.purchase.examSetId === "string" ? adminExamPartSettingsKey(result.purchase.examSetId, partId) : "";
            return key ? [[partId, categorySettingsByKey.get(key) || null] as const] : [];
          })),
          categorySnapshotByResult.get(result.id) || new Map(),
          partsByVersion.get(result.examVersionId ?? "") ?? [],
        ),
        rankPosition: ranks.get(result.id)?.rankPosition ?? null,
        rankTotal: ranks.get(result.id)?.rankTotal ?? null,
        isPublished: result.isPublished,
        historyReason: result.historyReason,
        submittedAt: result.attempt.submittedAt?.toISOString() ?? result.createdAt.toISOString(),
        durationSeconds: result.attempt.submittedAt
          ? Math.max(0, Math.floor((result.attempt.submittedAt.getTime() - result.attempt.startedAt.getTime()) / 1000))
          : null,
      })),
      nextPage: hasMore ? page + 1 : null,
      pagination: { page, limit, total: report.count },
      report: {
        count: report.count, submittedCount: report.submittedCount,
        totalScore: report.totalScore, highestScore: report.highestScore,
        averageScore: report.averageScore, averageMaxScore: report.averageMaxScore,
        ...summarizeResultScorePercent(report.scales),
        rankingExamVersionId,
        latestPublishedExamVersionId: rankingVersions[0]?.id ?? null,
        byVersionAndPublication: report.byVersionAndPublication,
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB results store unavailable" }, { status: 503 });
  }
}

const publicationSchema = z.object({
  examVersionId: z.string().trim().min(1).max(128),
  isPublished: z.boolean(),
}).strict();

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("results.publish");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = publicationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid result publication request" }, { status: 400 });
  try {
    const { examVersionId, isPublished } = parsed.data;
    const version = await webbPrisma.webbExamVersion.findFirst({
      where: { id: examVersionId, status: "PUBLISHED", publishedAt: { not: null } },
      select: { manifestHash: true },
    });
    if (!version?.manifestHash) return Response.json({ ok: false, error: "Published exam version not found" }, { status: 404 });
    const updated = await webbPrisma.$transaction(async (tx) => {
      const changed = await tx.webbExamResult.updateMany({
        where: {
          examVersionId, manifestHash: version.manifestHash, versionBindingStatus: "KNOWN",
          isPublished: !isPublished,
          attempt: { status: "submitted", examVersionId, manifestHash: version.manifestHash,
            versionBindingStatus: "KNOWN" },
          purchase: { examVersionId, manifestHash: version.manifestHash,
            versionBindingStatus: "KNOWN", order: { status: "PAID" } },
        },
        data: { isPublished },
      });
      if (changed.count > 0) await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: isPublished ? "เผยแพร่ผลสอบ WebB" : "ยกเลิกเผยแพร่ผลสอบ WebB",
        target: `${examVersionId}:${version.manifestHash}:${changed.count}`,
      } });
      return changed.count;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { examVersionId, isPublished, updated, replayed: updated === 0 } },
      { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB results store unavailable" }, { status: 503 });
  }
}
