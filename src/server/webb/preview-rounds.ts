import { randomUUID } from "node:crypto";
import type { Prisma, WebbPreviewRound } from "@prisma/client";
import type { WebBExamPreviewSection } from "@/components/webb/WebBExam";
import type { PreviewAnswers, PreviewKind, PreviewRound, PreviewRoundAction } from "@/components/webb/student/preview-round-contract";
import { buildAdminArtifactPreviewUrl } from "@/components/webb/admin/admin-artifact-preview-url";
import { webbPrisma } from "@/server/webb/prisma";
import { buildWebbAttemptDeadline } from "@/server/webb/exam-attempt-deadline";
import { examSetTimeWarningSettingKey, getPublishedVersionDurationSeconds, isTgatExamSet, resolveExamSetDurationMinutes, resolveExamTimeWarningMinutes } from "@/server/webb/exam-duration-contract";
import { examFamilyRelations, parseTgatDurationMinutes, TGAT_DISPLAY_SETTING_KEY } from "@/server/webb/tgat-exam-settings";
import { resolveTrialExamDuration, resolveTrialExamWarning, TRIAL_EXAM_DURATION_SETTING_KEY, TRIAL_EXAM_WARNING_SETTING_KEY } from "@/server/webb/trial-duration-setting";
import { selectPrimarySetOffer } from "@/server/webb/primary-set-offer";
import { parseVersionPartSettingsSnapshot } from "@/server/webb/version-part-settings";
import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";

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
      ...(input.kind === "paid" && isTgatExamSet(version.examSet) ? [TGAT_DISPLAY_SETTING_KEY] : []),
      ...version.parts.map((part) => `exam-part-settings:${version.examSetId}:${part.partId}`),
    ];
    const settingsRows = await tx.webbSystemSetting.findMany({ where: { settingKey: { in: settingKeys } }, select: { settingKey: true, value: true } });
    const settingsByKey = new Map(settingsRows.map((row) => [row.settingKey, row.value]));
    const sections = version.parts.map((part): WebBExamPreviewSection => {
      const settings = parseVersionPartSettingsSnapshot(part.metadataSnapshot) ??
        (manifest.contentHashVersion !== 2
          ? parseVersionPartSettingsSnapshot(settingsByKey.get(`exam-part-settings:${version.examSetId}:${part.partId}`))
          : null);
      const artifact = version.artifacts.find((row) => row.partId === part.partId && row.versionPartId === part.id &&
        manifest.artifacts.some((ref) => ref.id === row.artifactId && ref.partId === part.partId));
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
    if (!sections.some((section) => section.examPdfUrl)) throw new Error("PREVIEW_CONTENT_INVALID");
    const setDuration = resolveExamSetDurationMinutes(version.examSet, parseTgatDurationMinutes(settingsByKey.get(TGAT_DISPLAY_SETTING_KEY)));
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
  const choiceCounts = sections.flatMap((section) => Array<number>(section.questionCount).fill(section.choiceCount));
  for (const [index, answer] of Object.entries(answers)) {
    const choiceCount = choiceCounts[Number(index)];
    const choices = Array.isArray(answer) ? answer : [answer];
    if (!/^(0|[1-9]\d*)$/.test(index) || !choiceCount || !choices.length || new Set(choices).size !== choices.length ||
      choices.some((choice) => !/^(0|[1-9]\d*)$/.test(choice) || Number(choice) >= choiceCount)) {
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
