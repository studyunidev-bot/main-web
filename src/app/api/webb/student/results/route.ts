import { Prisma } from "@prisma/client";
import { formatExamTypeLabel } from "@/components/webb/exam-type-label";
import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { requirePurchasedPartIds, resolveExamPlanPartIds } from "@/server/webb/exam-part-availability";
import { webbPrisma } from "@/server/webb/prisma";
import { projectStudentResultParts, selectReadableStudentPaidResults } from "@/server/webb/student-result-view";
import { getWebbResultRanks } from "@/server/webb/ranking";
import { parseVersionPartSettingsSnapshot, resolveVersionPartResponseFormat } from "@/server/webb/version-part-settings";

function regradeUnprojectedPdfAnswers(result: {
  partsJson: unknown;
  attempt?: { answersJson?: unknown } | null;
  examVersion?: { parts?: Array<{
    partId: string;
    titleSnapshot: string;
    metadataSnapshot: unknown;
    answerSlots: Array<{ slotKey: string; ordinal: number }>;
  }> } | null;
}) {
  const answers = result.attempt?.answersJson;
  const savedAnswers = answers && typeof answers === "object" && !Array.isArray(answers)
    ? answers as Record<string, unknown>
    : {};
  const hasSavedSlotAnswers = Object.keys(savedAnswers).some((key) => /:slot-/.test(key));
  const persistedParts = Array.isArray(result.partsJson) ? result.partsJson : [];
  const allPersistedAnswersBlank = persistedParts.length > 0 && persistedParts.every((part) => {
    const rows = part && typeof part === "object" && Array.isArray((part as Record<string, unknown>).questions)
      ? (part as Record<string, unknown>).questions as Array<Record<string, unknown>>
      : [];
    return rows.length > 0 && rows.every((row) => row.answer == null || row.answer === "" || row.answer === "—");
  });
  if (!hasSavedSlotAnswers || !allPersistedAnswersBlank) return null;

  const parts = (result.examVersion?.parts || []).flatMap((part) => {
    const metadata = part.metadataSnapshot && typeof part.metadataSnapshot === "object" && !Array.isArray(part.metadataSnapshot)
      ? part.metadataSnapshot as Record<string, unknown>
      : {};
    const answerRows = Array.isArray(metadata.answers) ? metadata.answers : [];
    const slots = [...part.answerSlots].sort((a, b) => a.ordinal - b.ordinal);
    if (answerRows.length === 0 || answerRows.length !== slots.length) return [];
    const categories = Array.isArray(metadata.categories) ? metadata.categories as Array<Record<string, unknown>> : [];
    const orderedCategoryIds = categories
      .filter((category) => typeof category.id === "string")
      .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))
      .map((category) => String(category.id));
    const categoryById = new Map(categories.flatMap((category) =>
      typeof category.id === "string" && typeof category.name === "string"
        ? [[category.id, category.name] as const]
        : [],
    ));
    const categoryTotals = new Map<string, { earned: number; maximum: number; count: number; title: string }>();
    const questions = slots.map((slot, index) => {
      const key = answerRows[index] && typeof answerRows[index] === "object" && !Array.isArray(answerRows[index])
        ? answerRows[index] as Record<string, unknown>
        : {};
      const rawAnswer = savedAnswers[slot.slotKey];
      const answer = Array.isArray(rawAnswer)
        ? rawAnswer.map(String).sort().join(",")
        : rawAnswer === undefined || rawAnswer === null ? "" : String(rawAnswer).trim();
      const expected = Array.isArray(key.value)
        ? key.value.map(String).sort().join(",")
        : typeof key.value === "string" ? key.value.trim() : "";
      const maximum = typeof key.score === "number" && key.score > 0 ? key.score : 100 / answerRows.length;
      const correct = Boolean(answer && expected && answer === expected);
      const earned = correct ? maximum : 0;
      const categoryId = typeof key.categoryId === "string" && categoryById.has(key.categoryId) ? key.categoryId : null;
      if (categoryId) {
        const total = categoryTotals.get(categoryId) || {
          earned: 0, maximum: 0, count: 0, title: categoryById.get(categoryId)!,
        };
        total.earned += earned;
        total.maximum += maximum;
        total.count += 1;
        categoryTotals.set(categoryId, total);
      }
      const questionStart = typeof metadata.questionStart === "number" && metadata.questionStart > 0 ? metadata.questionStart : 1;
      return {
        questionIndex: index,
        questionNumber: String(questionStart + index),
        number: questionStart + index,
        answer: answer || "—",
        selected: answer || null,
        correct,
        isCorrect: correct,
        earned: Math.round(earned * 100) / 100,
        maximum: Math.round(maximum * 100) / 100,
        score: Math.round(earned * 100) / 100,
        maxScore: Math.round(maximum * 100) / 100,
        ...(categoryId ? { categoryId, categoryTitle: categoryById.get(categoryId) } : {}),
      };
    });
    const possible = questions.reduce((sum, question) => sum + question.maximum, 0);
    const earned = questions.reduce((sum, question) => sum + question.earned, 0);
    const score = possible > 0 ? Math.round((earned / possible) * 10_000) / 100 : 0;
    return [{
      partId: part.partId,
      title: part.titleSnapshot || part.partId,
      score,
      maxScore: 100,
      questions,
      categories: orderedCategoryIds.flatMap((categoryId) => {
        const total = categoryTotals.get(categoryId);
        return total ? [{
          categoryId,
          title: total.title,
          score: total.maximum > 0 ? Math.round((total.earned / total.maximum) * 1000) / 10 : 0,
          maxScore: 100,
          questionCount: total.count,
        }] : [];
      }),
    }];
  });
  if (parts.length === 0) return null;
  return {
    parts,
    totalScore: Math.round((parts.reduce((sum, part) => sum + part.score, 0) / parts.length) * 100) / 100,
  };
}

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  try {
    const resultId = new URL(request.url).searchParams.get("result")?.trim();
    if (resultId && resultId.length > 128) return Response.json({ ok: false, error: "Invalid result ID" }, { status: 400 });
    const results = await webbPrisma.webbExamResult.findMany({
      where: {
        ...(resultId ? { id: resultId } : {}),
        purchase: {
          studentId: identity.student.id,
          order: { status: "PAID" },
          revocation: { is: null },
        },
        isPublished: true,
      },
      select: {
        id: true,
        purchaseId: true,
        attemptId: true,
        totalScore: true,
        maxScore: true,
        partsJson: true,
        createdAt: true,
        examVersionId: true,
        manifestHash: true,
        versionBindingStatus: true,
        purchase: {
          select: {
            id: true,
            examVersionId: true,
            manifestHash: true,
            versionBindingStatus: true,
            productId: true,
            subjectTitle: true,
            setName: true,
            offerId: true,
            offer: { select: { requiredParts: true } },
            examSetId: true,
          },
        },
        attempt: {
          select: {
            id: true,
            purchaseId: true,
            examVersionId: true,
            manifestHash: true,
            versionBindingStatus: true,
            status: true,
            startedAt: true,
            submittedAt: true,
            durationSeconds: true,
            answersJson: true,
          },
        },
        examVersion: {
          select: {
            id: true,
            manifestHash: true,
            manifest: true,
            durationMinutesSnapshot: true,
            questions: { select: { id: true, content: true } },
            parts: {
              select: {
                partId: true,
                titleSnapshot: true,
                partCodeSnapshot: true,
                metadataSnapshot: true,
                answerSlots: { select: { slotKey: true, ordinal: true, responseType: true }, orderBy: { ordinal: "asc" } },
                _count: { select: { questions: true } },
              },
              orderBy: { position: "asc" },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    const { results: latestPaidResults, invalidRequested } = selectReadableStudentPaidResults(results, resultId);
    if (invalidRequested) {
      return Response.json({ ok: false, error: "ข้อมูลผลสอบไม่ผ่านการตรวจสอบ Version Binding" }, { status: 503 });
    }
    const purchaseIds = [...new Set(latestPaidResults.map((result) => result.purchaseId))];
    // Legacy purchases used their full pinned Version before the part-scope column existed.
    const purchaseScopes = purchaseIds.length ? await webbPrisma.$queryRaw<{ id: string; partIds: string[] | null }[]>(Prisma.sql`
      SELECT p.id, to_jsonb(p)->'requiredPartIds' AS "partIds"
      FROM "webb_purchases" p
      WHERE p.id IN (${Prisma.join(purchaseIds)}) AND p."studentId" = ${identity.student.id}
    `) : [];
    const partScopeByPurchase = new Map<string, string[] | null>(purchaseScopes.map(({ id, partIds }) => [id, partIds] as const));
    const ranks = await getWebbResultRanks(purchaseScopes.some(({ partIds }) => partIds !== null) ? latestPaidResults : []);
    const paidData = latestPaidResults.map((result) => {
      const version = result.examVersion;
      const partScope = partScopeByPurchase.get(result.purchaseId);
      if (partScope === undefined) throw new Error("STUDENT_RESULT_PURCHASE_MISSING");
      const purchasedPartIds = requirePurchasedPartIds(partScope ?? undefined, version?.parts ?? []);
      const versionParts = (version?.parts ?? []).filter((part) => !purchasedPartIds || purchasedPartIds.has(part.partId));
      const manifest = result.examVersion?.manifest;
      const questionMap = manifest && typeof manifest === "object" && !Array.isArray(manifest) &&
        Array.isArray((manifest as Record<string, unknown>).questionMap)
        ? (manifest as Record<string, unknown>).questionMap as Array<Record<string, unknown>>
        : [];
      const versionQuestions = new Map((result.examVersion?.questions || []).map((question) => [question.id, question.content]));
      const structuredResponseTypes = new Map(questionMap.flatMap((reference) => {
        if (typeof reference.questionId !== "string" || typeof reference.partId !== "string" || typeof reference.ordinal !== "number") return [];
        const content = versionQuestions.get(reference.questionId);
        if (!content || typeof content !== "object" || Array.isArray(content)) return [];
        const record = content as Record<string, unknown>;
        const response = record.response;
        const type = typeof record.responseType === "string" ? record.responseType
          : response && typeof response === "object" && !Array.isArray(response) && typeof (response as Record<string, unknown>).type === "string"
            ? (response as Record<string, unknown>).type as string : null;
        return type ? [[`${reference.partId}:${reference.ordinal}`, type] as const] : [];
      }));
      const partTitles: Record<string, string> = {};
      let totalQuestions = 0;
      let summedPartMinutes = 0;
      for (const vp of versionParts) {
        if (vp.titleSnapshot) partTitles[vp.partId] = vp.titleSnapshot;
        totalQuestions += vp._count.questions || vp.answerSlots.length;
        const meta = vp.metadataSnapshot as Record<string, unknown> | null;
        if (typeof meta?.durationMinutes === "number" && meta.durationMinutes > 0) {
          summedPartMinutes += meta.durationMinutes;
        }
      }
      const durationSeconds = result.attempt.durationSeconds;
      const totalDurationMinutes = typeof durationSeconds === "number" && durationSeconds > 0
        ? durationSeconds / 60
        : result.examVersion?.durationMinutesSnapshot ?? (summedPartMinutes || null);

      let timeSpentSeconds: number | null = null;
      if (result.attempt?.startedAt && result.attempt?.submittedAt) {
        timeSpentSeconds = Math.max(
          0,
          Math.floor(
            (new Date(result.attempt.submittedAt).getTime() -
              new Date(result.attempt.startedAt).getTime()) /
              1000,
          ),
        );
      }

      const hours = Math.floor((timeSpentSeconds ?? 0) / 3600);
      const minutes = Math.floor(((timeSpentSeconds ?? 0) % 3600) / 60);
      const seconds = (timeSpentSeconds ?? 0) % 60;
      let timeSpentText = "";
      if (hours > 0) {
        timeSpentText = `${hours} ชั่วโมง ${minutes} นาที`;
      } else if (minutes > 0) {
        timeSpentText = `${minutes} นาที ${seconds > 0 ? `${seconds} วินาที` : ""}`.trim();
      } else if (timeSpentSeconds !== null) {
        timeSpentText = `${seconds} วินาที`;
      } else {
        timeSpentText = "—";
      }

      const persistedParts = projectStudentResultParts(result.partsJson);
      const repairedProjection = purchasedPartIds || persistedParts.some((part) => part.categoryScoring)
        ? null : regradeUnprojectedPdfAnswers(result);
      const sourceParts: typeof persistedParts = repairedProjection?.parts ?? persistedParts;
      const parts = sourceParts.filter((part) => !purchasedPartIds || purchasedPartIds.has(part.partId)).map((p) => {
        const versionPart = versionParts.find((part) => part.partId === p.partId);
        const metadata = versionPart?.metadataSnapshot && typeof versionPart.metadataSnapshot === "object" && !Array.isArray(versionPart.metadataSnapshot)
          ? versionPart.metadataSnapshot as Record<string, unknown> : {};
        const answers = Array.isArray(metadata.answers) ? metadata.answers as Array<Record<string, unknown>> : [];
        const responseMode = typeof metadata.responseMode === "string" ? metadata.responseMode : null;
        const choiceCount = typeof metadata.choiceCount === "number" && metadata.choiceCount > 0 ? metadata.choiceCount : null;
        const questionStart = typeof metadata.questionStart === "number" ? metadata.questionStart : 1;
        const pMax = typeof p.maxScore === "number" && p.maxScore > 0 ? p.maxScore : 100;
        const normalizedScore = pMax !== 100 ? Math.round(((p.score / pMax) * 100) * 10) / 10 : p.score;
        const questions = p.questions?.map((question, index) => {
          const row = question as Record<string, unknown>;
          const questionIndex = typeof row.questionIndex === "number" ? row.questionIndex : index;
          const number = Number(row.questionNumber);
          const slot = versionPart?.answerSlots.find((candidate) => candidate.ordinal === (Number.isInteger(number) ? number - questionStart + 1 : questionIndex + 1))
            || versionPart?.answerSlots[questionIndex];
          const answerRule = answers[questionIndex];
          return {
            ...row,
            responseType: slot?.responseType || structuredResponseTypes.get(`${p.partId}:${number}`) ||
              (typeof answerRule?.type === "string" ? answerRule.type : responseMode),
          };
        });
        const responseTypes = new Set(questions?.map((question) => question.responseType).filter((type): type is string => typeof type === "string"));
        return {
          ...p,
          title: partTitles[p.partId] || p.title,
          partCode: versionPart?.partCodeSnapshot || null,
          score: p.categoryScoring ? p.score : normalizedScore,
          maxScore: p.categoryScoring ? p.maxScore : 100,
          responseMode: responseTypes.size > 1 ? "mixed" : responseTypes.size === 1 ? [...responseTypes][0] : responseMode,
          choiceCount,
          questions,
        };
      });
      const partQuestionsSum = parts.reduce(
        (sum, p) => sum + (Array.isArray(p.questions) ? p.questions.length : 0),
        0,
      );
      if (partQuestionsSum > 0) {
        totalQuestions ||= partQuestionsSum;
      }
      const planPartIds = resolveExamPlanPartIds(purchasedPartIds, versionParts, result.purchase.offer?.requiredParts);
      const choiceType = formatExamTypeLabel(versionParts
        .filter((part) => !planPartIds.size || planPartIds.has(part.partId))
        .map((part) => {
          const firstQuestion = questionMap.find((reference) => reference.partId === part.partId);
          const authored = typeof firstQuestion?.questionId === "string" ? versionQuestions.get(firstQuestion.questionId) : undefined;
          return resolveVersionPartResponseFormat(parseVersionPartSettingsSnapshot(part.metadataSnapshot), authored);
        }));

      const resMax = typeof result.maxScore === "number" && result.maxScore > 0 ? result.maxScore : 100;
      const nativeTotalScale = persistedParts.length === 1 && persistedParts[0].categoryScoring === true;
      const storedTotalScore = !nativeTotalScale && resMax !== 100
        ? Math.round(((result.totalScore / resMax) * 100) * 10) / 10
        : result.totalScore;

      return {
        id: result.id,
        totalScore: repairedProjection?.totalScore ?? storedTotalScore,
        maxScore: nativeTotalScale ? result.maxScore : 100,
        partsJson: parts,
        parts,
        rankPosition: ranks.get(result.id)?.rankPosition ?? null,
        rankTotal: ranks.get(result.id)?.rankTotal ?? null,
        createdAt: result.createdAt,
        examVersionId: result.examVersionId,
        manifestHash: result.manifestHash,
        versionBindingStatus: result.versionBindingStatus,
        purchase: {
          productId: result.purchase.productId,
          subjectTitle: result.purchase.subjectTitle,
          setName: result.purchase.setName,
          offerId: result.purchase.offerId,
          examSetId: result.purchase.examSetId,
        },
        attempt: {
          startedAt: result.attempt.startedAt,
          submittedAt: result.attempt.submittedAt,
          durationSeconds: result.attempt.durationSeconds,
          timeSpentText,
          answers: result.attempt.answersJson || null,
        },
        examStats: {
          totalQuestions: totalQuestions || null,
          durationMinutes: totalDurationMinutes,
          choiceType,
        },
      };
    });
    const data = paidData.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return Response.json({ ok: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถโหลดผลสอบได้" }, { status: 503 });
  }
}
