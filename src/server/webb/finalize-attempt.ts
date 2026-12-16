import type { Prisma } from "@prisma/client";
import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { readScoringCategorySnapshot, scoreWebbVersionedAnswers } from "@/server/webb/versioned-scoring";
import { requirePurchasedPartIds } from "@/server/webb/exam-part-availability";
import { webbPrisma } from "@/server/webb/prisma";
import { buildWebbAttemptDeadline, getWebbAttemptDeadlineState } from "@/server/webb/exam-attempt-deadline";
import { resolveStandardTgat1Settings, validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { combinesByMean } from "@/components/webb/admin/exam-scoring-profiles";
import { gradeAuthoredPdfAnswer, matchesPdfChoiceKey, resolvePdfAnswerPairs } from "@/components/webb/admin/authored-pdf-answer";
import { applyWebbCategoryScoring, meanWebbPartPercentage, splitWebbLinkedQuestionScores } from "@/server/webb/category-scoring";
import { isAttemptVersionReplaced } from "@/server/webb/exam-version-rollover";
import { validatePartAwareAnswerKeys, validatePdfVersionArtifactCoverage, validatePdfVersionPart } from "@/server/webb/version-part-settings";

type WebbCompletionReason = "SUBMIT" | "TIMEOUT";

type GradedQuestion = { questionNumber: string; earned: number; maximum: number; correct: boolean; categoryId?: string };
type GradedPart = { partId: string; score: number; maxScore: number; questions?: GradedQuestion[] };

export async function finalizeWebbAttempt(input: { attemptId: string; studentId: string; answers: Record<string, unknown> | null; reason: WebbCompletionReason }) {
  const { attemptId, studentId, answers, reason } = input;
    const result = await webbPrisma.$transaction(async (tx) => {
      const attempt = await tx.webbAttempt.findFirst({
        where: { OR: [{ id: attemptId }, { attemptRef: attemptId }], purchase: { studentId: studentId, order: { status: "PAID" }, revocation: { is: null } } },
        include: webbAttemptScoringInclude,
      });
      if (!attempt) throw new Error("ATTEMPT_NOT_FOUND");
      if (attempt.status === "submitted" && attempt.result) return { attempt, result: attempt.result, replayed: true, expired: false };
      if (isAttemptVersionReplaced(attempt)) throw new Error("ATTEMPT_VERSION_REPLACED");
      if (attempt.status !== "in_progress") throw new Error("ATTEMPT_NOT_ACTIVE");
      const version = attempt.examVersion;
      const manifest = version ? parseExamVersionManifest(version.manifest) : null;
      let durationSeconds: number | null = attempt.durationSeconds;
      if ((typeof durationSeconds !== "number" || !Number.isInteger(durationSeconds) || durationSeconds < 60 || durationSeconds > 86_400) && manifest?.contentHashVersion !== 2 && attempt.purchase.examSetId) {
        const setParts = await tx.webbExamPart.findMany({ where: { examSetId: attempt.purchase.examSetId } });
        const settingKeys = setParts.flatMap((p) => [
          `exam-part-settings:${attempt.purchase.examSetId}:${p.id}`,
          ...(p.code ? [`exam-part-settings:${attempt.purchase.examSetId}:${p.code}`] : []),
        ]);
        const settings = await tx.webbSystemSetting.findMany({ where: { settingKey: { in: settingKeys } } });
        let totalMin = 0;
        for (const s of settings) {
          const val = s.value as Record<string, unknown> | null;
          if (typeof val?.durationMinutes === "number" && val.durationMinutes > 0) totalMin += val.durationMinutes;
        }
        if (totalMin > 0) durationSeconds = totalMin * 60;
      }
      if (!version || typeof durationSeconds !== "number" || !Number.isInteger(durationSeconds) || durationSeconds < 60 || durationSeconds > 86_400 || !attempt.deadlineAt ||
        buildWebbAttemptDeadline(attempt.startedAt, durationSeconds).getTime() !== attempt.deadlineAt.getTime()) {
        throw new Error("STUDENT_DURATION_INVALID");
      }
      const now = new Date();
      const timedOut = getWebbAttemptDeadlineState(attempt.status, attempt.deadlineAt, now) === "expired";
      if (reason === "TIMEOUT" && !timedOut) throw new Error("ATTEMPT_NOT_EXPIRED");
      const savedAnswerSnapshot = attempt.answersJson && typeof attempt.answersJson === "object" && !Array.isArray(attempt.answersJson)
        ? attempt.answersJson as Record<string, unknown>
        : {};
      const submittedAnswers = timedOut || answers === null ? savedAnswerSnapshot : answers;
      const { score, scoringSnapshot, key, scoring } = await gradeWebbPinnedAnswers(tx, attempt, submittedAnswers);
      const updatedAttempt = await tx.webbAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "submitted",
          submittedAt: now,
          completionReason: timedOut ? "TIMEOUT" : reason,
          expiredAt: timedOut ? attempt.deadlineAt : null,
          answersJson: submittedAnswers as Prisma.InputJsonObject,
        },
      });
      const savedResult = await tx.webbExamResult.create({
        data: {
          purchaseId: attempt.purchaseId,
          attemptId: attempt.id,
          examVersionId: version.id,
          manifestHash: version.manifestHash,
          answerKeyRevisionId: key.id,
          scoringRevisionId: scoring.id,
          versionBindingStatus: "KNOWN",
          answerKeySnapshot: key.answerKey as Prisma.InputJsonValue,
          scoringSnapshot: scoringSnapshot as Prisma.InputJsonValue,
          totalScore: score.totalScore,
          maxScore: score.maxScore,
          partsJson: score.parts as Prisma.InputJsonValue,
          isPublished: true,
        },
      });
      await tx.webbPurchase.update({ where: { id: attempt.purchaseId }, data: { examStatus: "submitted" } });
      if (timedOut) {
        await tx.webbAuditLog.create({ data: {
          time: now.toISOString(), actor: studentId, action: "หมดเวลาสอบและส่งคำตอบอัตโนมัติ", target: attempt.attemptRef,
        } });
      }
      return { attempt: updatedAttempt, result: savedResult, replayed: false, expired: timedOut };
    }, { isolationLevel: "Serializable" });
  return result;
}

export const webbAttemptScoringInclude = {
  purchase: { include: {
    offer: true,
    examVersion: { select: { id: true, examSetId: true, revision: true } },
  } },
  result: true,
  examVersion: {
    include: {
      questions: true,
      parts: { include: { answerSlots: true } },
      artifacts: true,
      publishedAnswerKeyRevision: true,
      publishedScoringRevision: true,
    },
  },
  answerKeyRevision: true,
  scoringRevision: true,
} satisfies Prisma.WebbAttemptInclude;

export async function gradeWebbPinnedAnswers(
  tx: Prisma.TransactionClient,
  attempt: Prisma.WebbAttemptGetPayload<{ include: typeof webbAttemptScoringInclude }>,
  submittedAnswers: Record<string, unknown>,
  categoryWeights?: Readonly<Record<string, Readonly<Record<string, number>>>>,
) {
  const version = attempt.examVersion;
  const manifest = version ? parseExamVersionManifest(version.manifest) : null;
  const key = attempt.answerKeyRevision;
  const scoring = attempt.scoringRevision;
  if (attempt.versionBindingStatus !== "KNOWN" || !attempt.examVersionId || !attempt.manifestHash ||
    attempt.purchase.versionBindingStatus !== "KNOWN" || attempt.purchase.examVersionId !== attempt.examVersionId ||
    attempt.purchase.manifestHash !== attempt.manifestHash || !version || version.status !== "PUBLISHED" ||
    version.id !== attempt.examVersionId || version.manifestHash !== attempt.manifestHash || !manifest ||
    manifest.manifestHash !== attempt.manifestHash || !(await verifyExamVersionManifestHash(manifest)) ||
    manifest.answerKeyRevisionId !== attempt.answerKeyRevisionId || manifest.scoringRevisionId !== attempt.scoringRevisionId ||
    !key || !scoring || key.id !== version.answerKeyRevisionId || scoring.id !== version.scoringRevisionId ||
    key.id !== attempt.answerKeyRevisionId || scoring.id !== attempt.scoringRevisionId ||
    key.examVersionId !== version.id || scoring.examVersionId !== version.id) throw new Error("VERSION_REVISION_MISMATCH");
  const dbQuestions = new Map(version.questions.map((question) => [question.id, question]));
  const versionPartById = new Map(version.parts.map((part) => [part.partId, part]));
  const pdfPartIds = manifest.parts?.filter((part) => part.contentMode === "pdf").map((part) => part.partId) ?? [];
  if ((!manifest.questionMap.length && !pdfPartIds.length) || manifest.questionMap.length !== version.questions.length ||
    manifest.questionMap.some((ref) => {
      const question = dbQuestions.get(ref.questionId);
      const part = versionPartById.get(ref.partId);
      return !question || question.partId !== ref.partId ||
        manifest.contentHashVersion === 2 && (!part || part.contentMode !== "STRUCTURED");
    }) || manifest.contentHashVersion === 2 && (
      !manifest.parts || manifest.parts.length !== version.parts.length || manifest.parts.some((snapshot) => {
        const part = versionPartById.get(snapshot.partId);
        return !part || part.partCodeSnapshot !== snapshot.partCode || part.titleSnapshot !== snapshot.title ||
          part.position !== snapshot.ordinal || part.contentMode.toLowerCase() !== snapshot.contentMode;
      }) || pdfPartIds.some((partId) => {
        const part = versionPartById.get(partId);
        return !part || validatePdfVersionPart(part).length > 0;
      }) || validatePdfVersionArtifactCoverage(
        manifest.parts.map((part) => part.partId),
        version.parts.map((part) => ({ id: part.id, partId: part.partId, contentMode: part.contentMode })),
        manifest.artifacts.map((artifact) => ({ id: artifact.id, partId: artifact.partId })),
        version.artifacts.map((artifact) => ({ artifactId: artifact.artifactId, partId: artifact.partId, versionPartId: artifact.versionPartId })),
      ).length > 0
    )) {
    throw new Error("VERSION_CONTENT_MISMATCH");
  }
  const purchasedPartIds = requirePurchasedPartIds(attempt.purchase.requiredPartIds, version.parts);
  const allowedQuestions = manifest.questionMap.filter((ref) => !purchasedPartIds || purchasedPartIds.has(ref.partId));
  const questionIds = new Set(allowedQuestions.map((ref) => ref.questionId));
  const answerKeys = Object.keys(submittedAnswers);
  const hasPartPrefixKeys =
    answerKeys.length > 0 && answerKeys.every((k) => k.startsWith("part:"));
  const isPartAwareVersion = manifest.contentHashVersion === 2;
  const pdfParts = version.parts.filter((part) =>
    pdfPartIds.includes(part.partId) && (!purchasedPartIds || purchasedPartIds.has(part.partId)));
  const structuredQuestionCounts = new Map<string, number>();
  for (const reference of allowedQuestions) {
    if (versionPartById.get(reference.partId)?.contentMode !== "STRUCTURED") continue;
    structuredQuestionCounts.set(reference.partId, (structuredQuestionCounts.get(reference.partId) || 0) + 1);
  }
  const validPartAwareAnswerKeys = validatePartAwareAnswerKeys(
    answerKeys,
    questionIds,
    pdfParts,
    structuredQuestionCounts,
  );
  if (isPartAwareVersion || purchasedPartIds
    ? !validPartAwareAnswerKeys
    : !hasPartPrefixKeys && answerKeys.some((questionId) => !questionIds.has(questionId))) {
    throw new Error("ANSWER_QUESTION_MISMATCH");
  }
  const answersForScoring = { ...submittedAnswers };
  const structuredLocalIndexes = new Map<string, number>();
  for (const reference of allowedQuestions) {
    if (versionPartById.get(reference.partId)?.contentMode !== "STRUCTURED") continue;
    const localIndex = structuredLocalIndexes.get(reference.partId) || 0;
    structuredLocalIndexes.set(reference.partId, localIndex + 1);
    const partKey = `part:${reference.partId}:${localIndex}`;
    if (!Object.hasOwn(answersForScoring, partKey)) continue;
    if (Object.hasOwn(answersForScoring, reference.questionId)) throw new Error("ANSWER_QUESTION_MISMATCH");
    answersForScoring[reference.questionId] = answersForScoring[partKey];
    delete answersForScoring[partKey];
  }
  for (const part of pdfParts) {
    for (const slot of part.answerSlots) {
      if (!Object.hasOwn(answersForScoring, slot.slotKey)) continue;
      const partKey = `part:${part.partId}:${slot.ordinal - 1}`;
      if (Object.hasOwn(answersForScoring, partKey)) throw new Error("ANSWER_QUESTION_MISMATCH");
      answersForScoring[partKey] = answersForScoring[slot.slotKey];
      delete answersForScoring[slot.slotKey];
    }
  }
  const scoringSnapshot = attempt.scoringSnapshot ?? scoring.rules;
  if (scoringSnapshot === null) throw new Error("SCORING_REVISION_INVALID");
  const categorySnapshot = readScoringCategorySnapshot(scoringSnapshot);

  const examSetId = attempt.purchase.examSetId || version.examSetId;
  const settingKeys = manifest.contentHashVersion === 2 ? [] : version.parts.flatMap((part) => [
    `exam-part-settings:${examSetId}:${part.partId}`,
    ...(part.partCodeSnapshot
      ? [
          `exam-part-settings:${examSetId}:${part.partCodeSnapshot}`,
          `exam-part-settings:${examSetId}:${part.partCodeSnapshot.toLowerCase()}-part`,
        ]
      : []),
  ]);
  const settingRows = settingKeys.length
    ? await tx.webbSystemSetting.findMany({
        where: { settingKey: { in: settingKeys } },
        select: { settingKey: true, value: true },
      })
    : [];
  const settingsByKey = new Map(settingRows.map((row) => [row.settingKey, row.value]));
  const hasCustomPartSettingsCount = settingRows.some((row) => {
    const val = row.value && typeof row.value === "object" && !Array.isArray(row.value)
      ? (row.value as Record<string, unknown>)
      : null;
    return typeof val?.questionCount === "number" && val.questionCount !== manifest.questionMap.length;
  });
  const isPartKeyedSubmission =
    (isPartAwareVersion && pdfPartIds.length > 0) ||
    (!isPartAwareVersion && (hasPartPrefixKeys || (answerKeys.length === 0 && hasCustomPartSettingsCount)));

  let score: {
    totalScore: number;
    maxScore: number;
    parts: GradedPart[];
  };

  if (isPartKeyedSubmission) {
    const configuredPartRefs = purchasedPartIds ? [...purchasedPartIds] : Array.isArray(attempt.purchase.offer?.requiredParts)
      ? attempt.purchase.offer!.requiredParts.filter((value): value is string => typeof value === "string")
      : [];
    const mappedPartIds = configuredPartRefs
      .map((value) => version.parts.find((part) => part.partId === value || part.partCodeSnapshot === value)?.partId)
      .filter((value): value is string => Boolean(value));
    const requiredPartIds = new Set(mappedPartIds.length ? mappedPartIds : version.parts.map((part) => part.partId));
    let partsToGrade: typeof version.parts;
    if (isPartAwareVersion) {
      partsToGrade = version.parts.filter((part) => part.contentMode === "PDF" && requiredPartIds.has(part.partId));
    } else {
      const setParts = await tx.webbExamPart.findMany({
        where: { examSetId },
        orderBy: { position: "asc" },
      });
      const legacyPartIds = configuredPartRefs
        .map((value) => setParts.find((p) => p.id === value || p.code === value)?.id)
        .filter((value): value is string => Boolean(value));
      const activeSetParts = setParts.filter((p) => (legacyPartIds.length ? legacyPartIds : setParts.map((row) => row.id)).includes(p.id));
      partsToGrade = activeSetParts.length > 0
        ? activeSetParts.map((p) => {
            const vp = version.parts.find((v) => v.partId === p.id);
            return {
              ...vp!,
              partId: p.id,
              partCodeSnapshot: p.code,
              titleSnapshot: p.title,
              metadataSnapshot: vp?.metadataSnapshot ?? {},
            };
          })
        : version.parts;
    }

    const partResults = partsToGrade.map((part) => {
      const rawSystemSetting =
        settingsByKey.get(`exam-part-settings:${examSetId}:${part.partId}`) ??
        (part.partCodeSnapshot
          ? settingsByKey.get(`exam-part-settings:${examSetId}:${part.partCodeSnapshot}`) ??
            settingsByKey.get(`exam-part-settings:${examSetId}:${part.partCodeSnapshot.toLowerCase()}-part`)
          : undefined);
      const metaObj =
        part.metadataSnapshot && typeof part.metadataSnapshot === "object" && !Array.isArray(part.metadataSnapshot)
          ? (part.metadataSnapshot as Record<string, unknown>)
          : {};
      const systemSettingObj =
        rawSystemSetting && typeof rawSystemSetting === "object" && !Array.isArray(rawSystemSetting)
          ? rawSystemSetting as Record<string, unknown>
          : {};
      // A published attempt must use the settings captured by its Version. Keep the
      // mutable system setting only as a fallback for older versions without a snapshot.
      const snapshotSettings = resolveStandardTgat1Settings(
        validateAdminExamPartSettings(metaObj) ?? validateAdminExamPartSettings(systemSettingObj),
        part.partCodeSnapshot, part.titleSnapshot,
      );
      const settingObj = snapshotSettings
        ? { ...systemSettingObj, ...snapshotSettings }
        : systemSettingObj;
      const categoriesForPart = categorySnapshot?.categoriesByPart[part.partId] ?? snapshotSettings?.categories ?? [];
      const categoryAssignments = categorySnapshot?.assignmentsByPart[part.partId];
      const rawAnswers = Array.isArray(settingObj.answers) && settingObj.answers.length > 0
        ? settingObj.answers
        : Array.isArray(metaObj.answers)
          ? metaObj.answers
          : [];
      const qCount =
        typeof settingObj.questionCount === "number" && settingObj.questionCount > 0
          ? settingObj.questionCount
          : typeof metaObj.questionCount === "number" && metaObj.questionCount > 0
            ? metaObj.questionCount
            : rawAnswers.length || 1;
      const hasIncompleteAnswerKey = rawAnswers.some((answer) => {
        if (!answer || typeof answer !== "object" || Array.isArray(answer)) return true;
        const entry = answer as Record<string, unknown>;
        return typeof entry.value !== "string" || !entry.value.trim() ||
          typeof entry.score !== "number" || !Number.isFinite(entry.score) || entry.score <= 0;
      });
      if (rawAnswers.length !== qCount || hasIncompleteAnswerKey) {
        throw new Error("PART_ANSWER_KEY_INVALID");
      }
      const qStart =
        typeof settingObj.questionStart === "number" && settingObj.questionStart > 0
          ? settingObj.questionStart
          : typeof metaObj.questionStart === "number" && metaObj.questionStart > 0
            ? metaObj.questionStart
            : 1;

      let earnedPoints = 0;
      let possiblePoints = 0;
      const questionBreakdown: Array<GradedQuestion & {
        questionIndex: number; number: number; answer: string; selected: string | null; categoryTitle?: string;
      }> = [];
      const categoryTotals = new Map<string, { earned: number; possible: number; questionCount: number }>();
      const authoredAnswers = snapshotSettings?.answers
        ? resolvePdfAnswerPairs(snapshotSettings.answers, snapshotSettings.choiceCount) : undefined;
      const linkedCompanions = new Set(authoredAnswers?.flatMap((answer) =>
        answer.scoring?.mode === "linked" ? [answer.scoring.pairedOrdinal] : [],
      ));
      const submittedAnswerAt = (ordinal: number) => answersForScoring[`part:${part.partId}:${ordinal - 1}`];

      for (let i = 0; i < qCount; i++) {
        const entry =
          rawAnswers[i] && typeof rawAnswers[i] === "object" && !Array.isArray(rawAnswers[i])
            ? (rawAnswers[i] as Record<string, unknown>)
            : {};
        const expectedVal = (entry.value as string).trim();

        // PDF answers were accepted as stable slot keys and normalized into
        // part-index keys above. Grade from that normalized snapshot so the
        // scorer reads the same answer namespace for both save and submit.
        const submittedRaw = submittedAnswerAt(i + 1);
        const submittedStr = Array.isArray(submittedRaw)
          ? submittedRaw.map(String).sort().join(",")
          : submittedRaw !== undefined && submittedRaw !== null
            ? String(submittedRaw).trim()
            : "";
        const authoredAnswer = authoredAnswers?.[i];
        const authoredScore = linkedCompanions.has(i + 1) ? { earned: 0, maximum: 0 }
          : authoredAnswer && snapshotSettings
            ? gradeAuthoredPdfAnswer(authoredAnswer, submittedRaw, snapshotSettings.choiceCount, submittedAnswerAt)
            : null;
        const itemWeight = authoredScore?.maximum ?? (typeof entry.score === "number" && entry.score > 0 ? entry.score : 100 / qCount);
        const exactMatch = (entry.type ?? settingObj.responseMode) === "linked"
          ? submittedStr === expectedVal : matchesPdfChoiceKey(expectedVal, submittedRaw);
        const itemEarned = authoredScore?.earned ?? (exactMatch ? itemWeight : 0);
        const isCorrect = itemWeight > 0 && itemEarned === itemWeight;
        possiblePoints += itemWeight;
        earnedPoints += itemEarned;
        const ordinal = String(i + 1);
        const categoryId = categoryAssignments && Object.prototype.hasOwnProperty.call(categoryAssignments, ordinal)
          ? categoryAssignments[ordinal] || undefined
          : typeof entry.categoryId === "string" ? entry.categoryId : undefined;
        const category = categoryId ? categoriesForPart.find((candidate) => candidate.id === categoryId) : undefined;
        if (category) {
          const total = categoryTotals.get(category.id) || { earned: 0, possible: 0, questionCount: 0 };
          total.earned += itemEarned;
          total.possible += itemWeight;
          total.questionCount += 1;
          categoryTotals.set(category.id, total);
        }

        questionBreakdown.push({
          questionIndex: i,
          questionNumber: String(qStart + i),
          number: qStart + i,
          answer: submittedStr || "—",
          selected: submittedStr || null,
          correct: isCorrect,
          earned: itemEarned,
          maximum: itemWeight,
          ...(category ? { categoryId: category.id, categoryTitle: category.name } : {}),
        });
      }

      const categoryResults = [...categoryTotals.entries()].map(([categoryId, total]) => ({
        categoryId,
        title: categoriesForPart.find((category) => category.id === categoryId)?.name || categoryId,
        score: total.possible > 0 ? total.earned / total.possible * 100 : 0,
        maxScore: 100,
        questionCount: total.questionCount,
      }));

      const finalPartScore =
        possiblePoints > 0
          ? Math.min(100, earnedPoints / possiblePoints * 100)
          : 0;

      const linkedPairs = authoredAnswers?.flatMap((answer, index) => answer.scoring?.mode === "linked"
        ? [[String(qStart + index), String(qStart + answer.scoring.pairedOrdinal - 1)] as const] : []) ?? [];
      return {
        partId: part.partId,
        title: part.titleSnapshot || part.partId,
        score: finalPartScore,
        maxScore: 100,
        ...(categoryResults.length ? { categories: categoryResults } : {}),
        questions: splitWebbLinkedQuestionScores(questionBreakdown, linkedPairs).map((row) => ({
          ...row, isCorrect: row.correct, score: row.earned, maxScore: row.maximum,
        })),
      };
    });

    if (isPartAwareVersion) {
      const structuredQuestions = manifest.questionMap.filter((reference) =>
        versionPartById.get(reference.partId)?.contentMode === "STRUCTURED");
      const structuredScore = allowedQuestions.length
        ? scoreWebbVersionedAnswers({
            questions: structuredQuestions.map((reference) => ({
              ...reference,
              content: dbQuestions.get(reference.questionId)?.content,
            })),
            partIds: purchasedPartIds,
            answerKey: key.answerKey,
            scoringRules: scoringSnapshot,
            answers: answersForScoring,
            partMaximums: Object.fromEntries(version.parts.map((part) => [part.partId, 100])),
            categoriesByPart: categorySnapshot?.categoriesByPart ?? Object.fromEntries(version.parts.map((part) => [
              part.partId,
              validateAdminExamPartSettings(part.metadataSnapshot)?.categories || [],
            ])),
            categoryAssignmentsByPart: categorySnapshot?.assignmentsByPart,
          })
        : null;
      const structuredParts = (structuredScore?.parts || [])
        .filter((part) => requiredPartIds.has(part.partId))
        .map((part) => ({
          ...part,
          title: versionPartById.get(part.partId)?.titleSnapshot || part.partId,
        }));
      const combinedParts = [...structuredParts, ...partResults]
        .sort((left, right) => (versionPartById.get(left.partId)?.position ?? 0) - (versionPartById.get(right.partId)?.position ?? 0));
      score = {
        totalScore: meanWebbPartPercentage(combinedParts),
        maxScore: 100,
        parts: combinedParts,
      };
    } else {
      score = { totalScore: meanWebbPartPercentage(partResults), maxScore: 100, parts: partResults };
    }
  } else {
    score = scoreWebbVersionedAnswers({
      questions: manifest.questionMap.map((reference) => ({ ...reference, content: dbQuestions.get(reference.questionId)?.content })),
      partIds: purchasedPartIds,
      answerKey: key.answerKey,
      scoringRules: scoringSnapshot,
      answers: answersForScoring,
      partMaximums: Object.fromEntries(version.parts.map((part) => [part.partId, 100])),
      categoriesByPart: categorySnapshot?.categoriesByPart ?? Object.fromEntries(version.parts.map((part) => [
        part.partId,
        validateAdminExamPartSettings(part.metadataSnapshot)?.categories || [],
      ])),
      categoryAssignmentsByPart: categorySnapshot?.assignmentsByPart,
    });
  }
  const weightedSettings = new Map(version.parts.flatMap((part) => {
    if (purchasedPartIds && !purchasedPartIds.has(part.partId)) return [];
    const stored = validateAdminExamPartSettings(part.metadataSnapshot);
    const settings = part.contentMode === "PDF"
      ? resolveStandardTgat1Settings(stored, part.partCodeSnapshot, part.titleSnapshot) : stored;
    const override = categoryWeights?.[part.partId];
    if (override && !settings) throw new Error("CATEGORY_SCORING_SETTINGS_INVALID");
    if (!settings || (!settings.categoryScoring && !override)) return [];
    return [[part.partId, override ? {
      ...settings, categoryScoring: true,
      categories: settings.categories?.map((category) => ({ ...category, maxScore: override[category.id] })),
    } : settings] as const];
  }));
  if (weightedSettings.size) {
    if ([...weightedSettings.keys()].some((id) => !score.parts.some((part) => part.partId === id))) {
      throw new Error("CATEGORY_SCORING_PART_MISSING");
    }
    const parts = score.parts.map((part) => {
      const settings = weightedSettings.get(part.partId);
      return settings ? applyWebbCategoryScoring({ ...part, questions: part.questions ?? [] }, settings) : part;
    });
    const maxScore = parts.length === 1 ? parts[0].maxScore : score.maxScore;
    const totalScore = parts.length === 1 ? parts[0].score : isPartKeyedSubmission ? meanWebbPartPercentage(parts) : parts.reduce((sum, part) => sum + part.score / part.maxScore * 100, 0);
    score = { parts, maxScore, totalScore: Math.min(maxScore, totalScore) };
  }
  if (!isPartKeyedSubmission && combinesByMean(score.parts.map((part) =>
    validateAdminExamPartSettings(versionPartById.get(part.partId)?.metadataSnapshot)?.scoringProfile))) {
    score = { ...score, totalScore: meanWebbPartPercentage(score.parts), maxScore: 100 };
  }
  return { score, scoringSnapshot, key, scoring };
}
