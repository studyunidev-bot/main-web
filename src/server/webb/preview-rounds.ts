import { resolveStandardTgat1Settings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { randomUUID } from "node:crypto";
import type { Prisma, WebbPreviewRound } from "@prisma/client";
import type { WebBExamPreviewSection } from "@/components/webb/WebBExam";
import type { PreviewAnswers, PreviewKind, PreviewRound, PreviewRoundAction } from "@/components/webb/student/preview-round-contract";
import { buildAdminArtifactPreviewUrl } from "@/components/webb/admin/admin-artifact-preview-url";
import { webbPrisma } from "@/server/webb/prisma";
import { buildWebbAttemptDeadline } from "@/server/webb/exam-attempt-deadline";
import { examSetTimeWarningSettingKey, getPublishedVersionDurationSeconds, resolveExamTimeWarningMinutes } from "@/server/webb/exam-duration-contract";
import { examFamilyRelations, paidDurationSettingKeys, resolvePaidDurationMinutes } from "@/server/webb/tgat-exam-settings";
import { resolveTrialExamDuration, resolveTrialExamWarning, TRIAL_EXAM_DURATION_SETTING_KEY, TRIAL_EXAM_WARNING_SETTING_KEY } from "@/server/webb/trial-duration-setting";
import { selectPrimarySetOffer } from "@/server/webb/primary-set-offer";
import { parseVersionPartSettingsSnapshot } from "@/server/webb/version-part-settings";
import { parseExamVersionManifest, validatePersistedQuestionBindings, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";

import type { LiveQuestion } from "@/components/webb/student/live-exam-runtime-contract";
import { parseStructuredQuestion } from "./exam-authoring-contract";

function choiceIds(question: LiveQuestion) {
  const content = question.content;
  if (content.schemaVersion === 1) return content.choices.map(({ id }) => id);
  const choices = content.blocks.find((block) => block.type === "choice-set")?.choices;
  return Array.isArray(choices) ? (choices as { id: string }[]).map(({ id }) => id) : [];
}

type OpenInput = { examSetId: string; kind: PreviewKind; versionId?: string; restartFrom?: string; entryId?: string };
async function serializable<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (let retry = 0; ; retry++) {
    try {
      return await webbPrisma.$transaction(operation, { isolationLevel: "Serializable" });
    } catch (error) {
      if (retry >= 2 || typeof error !== "object" || !error || !("code" in error) ||
        !["P2034", "P2002"].includes(String(error.code))) throw error;
    }
  }
}

function project(round: WebbPreviewRound): PreviewRound {
  return {
    id: round.id,
    examVersionId: round.examVersionId,
    startedAt: round.startedAt.toISOString(),
    deadlineAt: round.deadlineAt.toISOString(),
    finishedAt: round.finishedAt?.toISOString() ?? null,
    durationSeconds: round.durationSeconds,
    warningMinutes: round.warningMinutes,
    status: round.status as PreviewRound["status"],
    revision: round.revision,
    answers: round.answers as PreviewAnswers,
    sections: round.sections as unknown as WebBExamPreviewSection[],
    serverNow: new Date().toISOString(),
  };
}

async function expireIfDue(tx: Prisma.TransactionClient, round: WebbPreviewRound, now: Date) {
  if (round.status !== "in_progress" || now < round.deadlineAt) return round;
  return tx.webbPreviewRound.update({
    where: { id: round.id },
    data: { status: "expired", finishedAt: round.deadlineAt, revision: { increment: 1 } },
  });
}

export async function openPreviewRound(adminId: string, input: OpenInput) {
  const round = await serializable(async (tx) => {
    const scope = { adminId, examSetId: input.examSetId, kind: input.kind };
    if (input.entryId) {
      const replay = await tx.webbPreviewRound.findUnique({
        where: { adminId_examSetId_kind_entryId: { ...scope, entryId: input.entryId } },
      });
      if (replay) return expireIfDue(tx, replay, new Date());
    }
    const stored = await tx.webbPreviewRound.findUnique({
      where: { adminId_examSetId_kind_isCurrent: { ...scope, isCurrent: true } },
    });
    if (stored && !input.entryId) {
      const current = await expireIfDue(tx, stored, new Date());
      if (!input.restartFrom || current.status === "in_progress") return current;
    }
    if (input.restartFrom && stored?.id !== input.restartFrom) throw new Error("PREVIEW_CONFLICT");

    const examSet = await tx.webbExamSet.findUnique({
      where: { id: input.examSetId },
      select: {
        parts: { select: { id: true, code: true } },
        offers: {
          where: { offer: { product: { isTrial: input.kind === "trial" } } },
          select: {
            offerId: true, versionBindingStatus: true, examVersionId: true,
            offer: { select: { status: true, requiredParts: true, _count: { select: { examSets: true } } } },
          },
        },
      },
    });
    if (!examSet?.offers.length) throw new Error("PREVIEW_NOT_FOUND");
    let currentVersionId: string | null | undefined;
    if (input.kind === "trial") {
      currentVersionId = (await tx.webbExamVersion.findFirst({
        where: { examSetId: input.examSetId, status: { in: ["DRAFT", "PUBLISHED"] }, parts: { some: {} } },
        orderBy: { revision: "desc" },
        select: { id: true },
      }))?.id;
    } else {
      const primary = selectPrimarySetOffer(examSet.offers.map((bound) => ({
        offerId: bound.offerId, setCount: bound.offer._count.examSets, status: bound.offer.status,
        requiredParts: bound.offer.requiredParts,
        boundToVersion: bound.versionBindingStatus === "KNOWN" && Boolean(bound.examVersionId),
      })), examSet.parts);
      if (primary.state === "selected") {
        currentVersionId = examSet.offers.find((bound) => bound.offerId === primary.offerId &&
          bound.versionBindingStatus === "KNOWN")?.examVersionId;
      }
    }
    const versionId = input.kind === "trial" && input.versionId && !input.restartFrom && !input.entryId ? input.versionId : currentVersionId;
    if (!versionId) throw new Error("PREVIEW_VERSION_INVALID");
    const version = await tx.webbExamVersion.findUnique({
      where: { id: versionId, examSetId: input.examSetId },
      include: {
        examSet: { select: { durationMinutes: true, ...examFamilyRelations } },
        parts: { orderBy: { position: "asc" } },
        questions: true,
        answerKeyRevisions: true,
        artifacts: { where: { retirements: { none: {} } } },
      },
    });
    const manifest = parseExamVersionManifest(version?.manifest);
    if (!version || !manifest || manifest.examVersionId !== version.id || manifest.examSetId !== version.examSetId ||
      manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest) ||
      !["DRAFT", "PUBLISHED"].includes(version.status) || (input.kind === "paid" && version.status !== "PUBLISHED")) {
      throw new Error("PREVIEW_VERSION_INVALID");
    }

    const warningKey = examSetTimeWarningSettingKey(version.examSetId);
    const settingKeys = [
      warningKey, TRIAL_EXAM_DURATION_SETTING_KEY, TRIAL_EXAM_WARNING_SETTING_KEY,
      ...paidDurationSettingKeys(input.kind === "paid" ? [version.examSet] : []),
      ...version.parts.map((part) => `exam-part-settings:${version.examSetId}:${part.partId}`),
    ];
    const settingsRows = await tx.webbSystemSetting.findMany({ where: { settingKey: { in: settingKeys } }, select: { settingKey: true, value: true } });
    const settingsByKey = new Map(settingsRows.map((row) => [row.settingKey, row.value]));
    if (input.kind === "trial" && validatePersistedQuestionBindings(manifest.questionMap, version.questions, version.id, version.revision).length) {
      throw new Error("PREVIEW_CONTENT_INVALID");
    }
    const storedKey = version.answerKeyRevisions.find(({ id }) => id === version.answerKeyRevisionId)?.answerKey as {
      entries?: { questionId: string; value: unknown; score?: number }[];
    } | null;
    const keyByQuestion = new Map((Array.isArray(storedKey?.entries) ? storedKey.entries : []).map((entry) => [entry.questionId, entry]));
    const sections = version.parts.map((part): WebBExamPreviewSection => {
      const storedSettings = parseVersionPartSettingsSnapshot(part.metadataSnapshot) ??
        (manifest.contentHashVersion !== 2
          ? parseVersionPartSettingsSnapshot(settingsByKey.get(`exam-part-settings:${version.examSetId}:${part.partId}`))
          : null);
      const settings = part.contentMode === "PDF"
        ? resolveStandardTgat1Settings(storedSettings, part.partCodeSnapshot, part.titleSnapshot) : storedSettings;
      const artifact = version.artifacts.find((row) => row.partId === part.partId && row.versionPartId === part.id &&
        manifest.artifacts.some((ref) => ref.id === row.artifactId && ref.partId === part.partId));
      if (input.kind === "trial" && part.contentMode === "STRUCTURED") {
        const questions = manifest.questionMap.filter(({ partId }) => partId === part.partId)
          .sort((left, right) => left.ordinal - right.ordinal)
          .map(({ questionId: id, ordinal, partId }) => {
            const question = version.questions.find((row) => row.id === id);
            try {
              return parseStructuredQuestion({ id, partId, ordinal, content: question?.content });
            } catch {
              throw new Error("PREVIEW_CONTENT_INVALID");
            }
          });
        if (!questions.length) throw new Error("PREVIEW_CONTENT_INVALID");
        return {
          id: part.partId, code: part.partCodeSnapshot, title: part.titleSnapshot, examPdfUrl: "",
          questions, questionCount: questions.length, questionStart: questions[0].ordinal,
          choiceCount: Math.max(...questions.map((question) => choiceIds(question).length)),
          scoreMaximum: settings?.scoreMaximum ?? 100, durationMinutes: settings?.durationMinutes ?? 0,
          answers: questions.map((question) => {
            const expected = keyByQuestion.get(question.id);
            const choices = choiceIds(question);
            const values = Array.isArray(expected?.value) ? expected.value : [expected?.value];
            const indices = values.map((value) => choices.indexOf(String(value)));
            return {
              value: choices.length && indices.every((index) => index >= 0) ? indices.map((index) => index + 1).join(",") : "",
              score: typeof expected?.score === "number" ? expected.score : 1,
            };
          }),
        };
      }
      if (!settings || (part.contentMode === "PDF" && !artifact)) throw new Error("PREVIEW_CONTENT_INVALID");
      return {
        id: part.partId,
        code: part.partCodeSnapshot,
        title: part.titleSnapshot,
        examPdfUrl: artifact ? buildAdminArtifactPreviewUrl(version.id, artifact.artifactId) : "",
        questionCount: settings.questionCount,
        questionStart: settings.questionStart,
        choiceCount: settings.choiceCount,
        responseMode: settings.responseMode,
        hideMultipleAnswerLabels: Boolean(artifact) && settings.hideMultipleAnswerLabels === true,
        durationMinutes: settings.durationMinutes,
        scoreMaximum: settings.scoreMaximum,
        categoryScoring: settings.categoryScoring,
        categories: settings.categories,
        answers: (settings.answers ?? []).map((answer) => ({
          ...answer,
          categoryTitle: settings.categories?.find((category) => category.id === answer.categoryId)?.name,
        })),
      };
    });
    if (!sections.some((section) => section.examPdfUrl || section.questions?.length)) throw new Error("PREVIEW_CONTENT_INVALID");
    const setDuration = resolvePaidDurationMinutes(version.examSet, settingsByKey);
    const durationSeconds = input.kind === "trial"
      ? resolveTrialExamDuration(settingsByKey.get(TRIAL_EXAM_DURATION_SETTING_KEY)) * 60
      : setDuration === null
        ? getPublishedVersionDurationSeconds(version.parts, version.durationMinutesSnapshot)
        : setDuration * 60;
    if (!durationSeconds || !Number.isInteger(durationSeconds) || durationSeconds < 60 || durationSeconds > 86400) throw new Error("PREVIEW_CONTENT_INVALID");
    const warningMinutes = input.kind === "trial"
      ? resolveTrialExamWarning(settingsByKey.get(TRIAL_EXAM_WARNING_SETTING_KEY))
      : resolveExamTimeWarningMinutes(settingsByKey.get(warningKey));
    const startedAt = new Date();
    const data = {
      id: randomUUID(),
      ...scope,
      entryId: input.entryId,
      isCurrent: true,
      examVersionId: version.id,
      manifestHash: version.manifestHash,
      startedAt,
      deadlineAt: buildWebbAttemptDeadline(startedAt, durationSeconds),
      finishedAt: null,
      durationSeconds,
      warningMinutes,
      status: "in_progress",
      revision: 0,
      answers: {},
      sections: JSON.parse(JSON.stringify(sections)) as Prisma.InputJsonValue,
    };
    if (stored) {
      await tx.webbPreviewRound.update({
        where: { id: stored.id },
        data: {
          isCurrent: null,
          ...(stored.status === "in_progress" && input.entryId ? {
            status: "superseded",
            finishedAt: startedAt,
            revision: { increment: 1 },
          } : {}),
        },
      });
    }
    return tx.webbPreviewRound.create({ data });
  });
  return project(round);
}

function validatePreviewAnswers(answers: PreviewAnswers, sections: readonly WebBExamPreviewSection[]) {
  const formats = sections.flatMap((section) => Array.from({ length: section.questionCount }, (_, index) => {
    const question = section.questions?.[index];
    return { question, count: question ? choiceIds(question).length : section.choiceCount };
  }));
  for (const [index, answer] of Object.entries(answers)) {
    const format = formats[Number(index)];
    if (!/^(0|[1-9]\d*)$/.test(index) || !format) throw new Error("PREVIEW_ANSWERS_INVALID");
    if (format.question && format.count === 0) {
      if (typeof answer !== "string" || !answer.length) throw new Error("PREVIEW_ANSWERS_INVALID");
      continue;
    }
    const choices = Array.isArray(answer) ? answer : [answer];
    if (!choices.length || new Set(choices).size !== choices.length ||
      choices.some((choice) => !/^(0|[1-9]\d*)$/.test(choice) || Number(choice) >= format.count)) {
      throw new Error("PREVIEW_ANSWERS_INVALID");
    }
  }
}

export async function updatePreviewRound(adminId: string, input: PreviewRoundAction) {
  const round = await serializable(async (tx) => {
    const stored = await tx.webbPreviewRound.findFirst({ where: { id: input.roundId, adminId } });
    if (!stored) throw new Error("PREVIEW_NOT_FOUND");
    const now = new Date();
    const current = await expireIfDue(tx, stored, now);
    if (current.status === "superseded" && input.action !== "check") throw new Error("PREVIEW_SUPERSEDED");
    if (input.action === "check" || current.status !== "in_progress") return current;
    if (input.revision !== current.revision) throw new Error("PREVIEW_CONFLICT");

    const revision = { increment: 1 };
    if ("answers" in input) {
      validatePreviewAnswers(input.answers, current.sections as unknown as WebBExamPreviewSection[]);
      return tx.webbPreviewRound.update({ where: { id: current.id }, data: {
        answers: input.answers,
        revision,
        ...(input.action === "submit" ? { status: "submitted", finishedAt: now } : {}),
      } });
    }
    const seconds = input.action === "test-expiry" ? 5 : current.warningMinutes * 60;
    if (!seconds) return current;
    const deadlineAt = new Date(Math.min(current.deadlineAt.getTime(), now.getTime() + seconds * 1000));
    return tx.webbPreviewRound.update({ where: { id: current.id }, data: { deadlineAt, revision } });
  });
  return project(round);
}
