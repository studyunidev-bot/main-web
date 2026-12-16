import { describeCategoryScoringIssue, validateAdminExamPartSettings } from "../../components/webb/admin/admin-exam-part-settings-contract.ts";
import { authoredPdfAnswerIssues, unreachablePdfMaximums } from "../../components/webb/admin/authored-pdf-answer";
import { computeExamVersionContentHash } from "../../components/webb/student/exam-version-contract.ts";
import type { ExamVersionManifest } from "../../components/webb/student/exam-version-contract.ts";

export function requiresIndependentExamReview(manifest: Pick<ExamVersionManifest, "activationMode">) {
  return manifest.activationMode !== "admin-save";
}

type Part = { partId: string; contentMode: string; metadataSnapshot: unknown };
type Question = { partId: string; ordinal: number; content: unknown };
export type PdfVersionPartSnapshot = Part & {
  answerSlots: readonly { slotKey: string; ordinal: number; responseType: string }[];
};

export type PdfRuntimeQuestion = {
  id: string;
  partId: string;
  ordinal: number;
  content: {
    schemaVersion: 1;
    prompt: string;
    responseType: "single" | "multiple" | "linked";
    choices: { id: string; text: string }[];
  };
};

export type PdfVersionPartReadiness = {
  questionCount: number;
  examQuestionCount: number;
  answerKeys: { value: string; valid: boolean }[];
  scoringRules: { valid: boolean }[];
  answerKeyReviewed: boolean;
  published: boolean;
};

export function projectExamVersionPartsForContentHash(parts: readonly {
  partId: string;
  contentMode: string;
  metadataSnapshot: unknown;
  answerSlots?: readonly { slotKey: string; ordinal: number; responseType: string }[];
}[]) {
  return parts.map((part) => ({
    partId: part.partId,
    contentMode: part.contentMode,
    metadataSnapshot: part.metadataSnapshot,
    answerSlots: (part.answerSlots || []).map((slot) => ({
      slotKey: slot.slotKey,
      ordinal: slot.ordinal,
      responseType: slot.responseType,
    })),
  }));
}

export function computePartAwareVersionContentHash(input: {
  requiredPartIds: readonly string[];
  questions: readonly { questionId: string; partId: string; ordinal: number; content: unknown }[];
  answerEntries: readonly unknown[];
  scoringEntries: readonly unknown[];
  tgat3Rules?: readonly unknown[];
  parts: readonly {
    partId: string;
    contentMode: string;
    metadataSnapshot: unknown;
    answerSlots?: readonly { slotKey: string; ordinal: number; responseType: string }[];
  }[];
}) {
  return computeExamVersionContentHash({
    requiredPartIds: input.requiredPartIds,
    questions: input.questions,
    answerKey: { entries: input.answerEntries },
    scoring: { entries: input.scoringEntries },
    ...(input.tgat3Rules ? { tgat3Rules: input.tgat3Rules } : {}),
    partSettings: projectExamVersionPartsForContentHash(input.parts),
  });
}

export function parseVersionPartSettingsSnapshot(value: unknown) {
  const settings = validateAdminExamPartSettings(value);
  if (settings) return settings;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const snapshot = value as Record<string, unknown>;
  if (Object.hasOwn(snapshot, "responseMode")) return null;
  return validateAdminExamPartSettings({ ...snapshot, responseMode: "single" });
}

export function resolveVersionPartResponseFormat(
  settings: ReturnType<typeof parseVersionPartSettingsSnapshot>,
  questionContent: unknown,
) {
  const authored = questionContent as {
    choices?: unknown[];
    responseType?: string;
    response?: { type?: string; config?: { optionIds?: unknown[] } };
  } | null | undefined;
  const authoredChoices = authored?.choices ?? authored?.response?.config?.optionIds;
  return {
    choiceCount: settings?.choiceCount ?? (Array.isArray(authoredChoices) ? authoredChoices.length : null),
    responseMode: settings?.responseMode ?? authored?.responseType ?? authored?.response?.type ?? null,
  };
}

export function examPartSettingsDraftScope(examSetId: string) {
  return { examSetId, status: "DRAFT" as const };
}

export function shouldAutoSeedPdfDraft(input: {
  sourceVersionId?: string;
  requiredPartIds: readonly string[];
  parts?: readonly { partId: string; contentMode: string }[];
}) {
  const required = input.requiredPartIds;
  const parts = input.parts || [];
  if (input.sourceVersionId?.trim() || !required.length || !parts.length ||
    new Set(required).size !== required.length || parts.length !== required.length ||
    new Set(parts.map((part) => part.partId)).size !== parts.length ||
    parts.some((part) => part.contentMode.toLowerCase() !== "pdf")) return false;
  const requestedIds = new Set(parts.map((part) => part.partId));
  return required.every((partId) => requestedIds.has(partId));
}

export function resolvePdfDraftSourceVersionId(
  shouldAutoSeed: boolean,
  bindings: readonly { examVersionId: string | null; versionBindingStatus: string; examVersionStatus: string | null }[] | null | undefined,
) {
  if (!shouldAutoSeed) return undefined;
  const versionIds = new Set((bindings || []).map((binding) => binding.examVersionId).filter((id): id is string => Boolean(id)));
  if (!bindings?.length || versionIds.size !== 1 || bindings.some((binding) =>
    binding.versionBindingStatus !== "KNOWN" || !binding.examVersionId || binding.examVersionStatus !== "PUBLISHED")) {
    throw new Error("PDF Draft requires a verified current Published Version binding");
  }
  return bindings[0].examVersionId!;
}

export function validatePublishedPartSettings(parts: readonly Part[], questions: readonly Question[], requiredPartIds: readonly string[]) {
  for (const partId of requiredPartIds) {
    const part = parts.find((row) => row.partId === partId);
    if (!part || part.contentMode !== "STRUCTURED") continue;
    const settings = validateAdminExamPartSettings(part.metadataSnapshot);
    if (!settings || describeCategoryScoringIssue(settings)) return false;
    const rows = questions.filter((question) => question.partId === partId);
    if (rows.length > settings.questionCount || rows.some((question) =>
      question.ordinal < settings.questionStart || question.ordinal >= settings.questionStart + settings.questionCount)) return false;
    for (const question of rows) {
      const content = question.content;
      if (!content || typeof content !== "object" || Array.isArray(content)) return false;
      const authored = content as Record<string, unknown>;
      if (authored.schemaVersion === 1 &&
        (authored.responseType !== settings.responseMode || !Array.isArray(authored.choices) ||
          authored.choices.length !== settings.choiceCount)) return false;
    }
  }
  return true;
}

/** Validates the saved PDF answer key and its persisted slots without manufacturing Question rows. */
export function validatePdfVersionPart(part: PdfVersionPartSnapshot, options?: { forPublication: boolean }): string[] {
  const issues: string[] = [];
  if (part.contentMode.toUpperCase() !== "PDF") return [`pdf-part-mode-invalid:${part.partId}`];

  const settings = validateAdminExamPartSettings(part.metadataSnapshot);
  if (!settings) return [`pdf-settings-invalid:${part.partId}`];
  if (describeCategoryScoringIssue(settings)) return [`category-scoring-invalid:${part.partId}`];
  if (options?.forPublication) {
    issues.push(...unreachablePdfMaximums(settings).map((ordinal) => `pdf-full-score-unreachable:${part.partId}:${ordinal}`));
  }
  const answers = settings.answers || [];
  const categories = settings.categories || [];
  const categoryIds = new Set(categories.map((category) => category.id));
  if (answers.length !== settings.questionCount) issues.push(`pdf-answer-count-mismatch:${part.partId}`);
  issues.push(...authoredPdfAnswerIssues(settings).map((ordinal) => `pdf-answer-scoring-invalid:${part.partId}:${ordinal}`));
  answers.forEach((answer, index) => {
    const ordinal = index + 1;
    if (typeof answer.value !== "string" || !answer.value.trim() || !Number.isFinite(answer.score) || answer.score <= 0) {
      issues.push(`pdf-answer-invalid:${part.partId}:${ordinal}`);
    }
    const responseType = answer.type || settings.responseMode;
    if (responseType !== "single" && responseType !== "multiple" &&
      !(responseType === "linked" && (answer.scoring || settings.responseMode === "linked"))) {
      issues.push(`pdf-answer-response-mismatch:${part.partId}:${ordinal}`);
    }
    if (answer.categoryId !== undefined && !categoryIds.has(answer.categoryId)) {
      issues.push(`pdf-answer-category-invalid:${part.partId}:${ordinal}`);
    }
  });

  const slots = [...part.answerSlots].slice().sort((left, right) => left.ordinal - right.ordinal || left.slotKey.localeCompare(right.slotKey));
  if (slots.length !== settings.questionCount || new Set(slots.map((slot) => slot.ordinal)).size !== settings.questionCount ||
    new Set(slots.map((slot) => slot.slotKey)).size !== settings.questionCount ||
    slots.some((slot, index) => !slot.slotKey.trim() || slot.ordinal !== index + 1)) {
    issues.push(`pdf-answer-slots-mismatch:${part.partId}`);
  }
  slots.forEach((slot) => {
    const expected = answers[slot.ordinal - 1]?.type || settings.responseMode;
    if (slot.responseType !== expected) issues.push(`pdf-answer-slot-response-mismatch:${part.partId}:${slot.ordinal}`);
  });
  return [...new Set(issues)];
}

/** Accepts structured Question IDs and zero-based PDF slot keys for a Part-aware Version. */
export function validatePartAwareAnswerKeys(
  answerKeys: readonly string[],
  structuredQuestionIds: ReadonlySet<string>,
  pdfParts: readonly PdfVersionPartSnapshot[],
  structuredQuestionCounts: ReadonlyMap<string, number> = new Map(),
) {
  const partsById = new Map(pdfParts.map((part) => [part.partId, part]));
  const pdfSlotKeys = new Set(pdfParts.flatMap((part) => part.answerSlots.map((slot) => slot.slotKey)));
  return answerKeys.every((key) => {
    if (structuredQuestionIds.has(key) || pdfSlotKeys.has(key)) return true;
    const match = /^part:([^:]+):(0|[1-9]\d*)$/.exec(key);
    if (!match) return false;
    const part = partsById.get(match[1]);
    if (part && part.contentMode.toUpperCase() === "PDF") {
      const settings = validateAdminExamPartSettings(part.metadataSnapshot);
      return Boolean(settings && Number(match[2]) < settings.questionCount);
    }
    const structuredCount = structuredQuestionCounts.get(match[1]);
    return typeof structuredCount === "number" && Number(match[2]) < structuredCount;
  });
}

export function validatePdfVersionArtifactCoverage(
  requiredPartIds: readonly string[],
  parts: readonly { id: string; partId: string; contentMode: string }[],
  manifestArtifacts: readonly { id: string; partId: string }[],
  storedArtifacts: readonly { artifactId: string; partId: string | null; versionPartId: string | null }[],
) {
  const issues: string[] = [];
  const required = new Set(requiredPartIds);
  const partById = new Map(parts.map((part) => [part.partId, part]));
  const artifactIds = new Set<string>();
  const storedById = new Map<string, typeof storedArtifacts[number]>();

  if (required.size !== requiredPartIds.length) issues.push("duplicate-required-part");
  if (storedArtifacts.length !== manifestArtifacts.length) issues.push("stored-artifact-count-mismatch");
  for (const artifact of manifestArtifacts) {
    if (artifactIds.has(artifact.id)) issues.push(`duplicate-artifact-id:${artifact.id}`);
    artifactIds.add(artifact.id);
    const part = partById.get(artifact.partId);
    if (!required.has(artifact.partId) || !part || part.contentMode.toUpperCase() !== "PDF") {
      issues.push(`artifact-part-invalid:${artifact.id}`);
    }
  }
  for (const stored of storedArtifacts) {
    if (storedById.has(stored.artifactId)) issues.push(`duplicate-stored-artifact:${stored.artifactId}`);
    storedById.set(stored.artifactId, stored);
    if (!artifactIds.has(stored.artifactId)) issues.push(`orphan-stored-artifact:${stored.artifactId}`);
  }

  for (const partId of requiredPartIds) {
    const part = partById.get(partId);
    if (!part) {
      issues.push(`required-version-part-missing:${partId}`);
      continue;
    }
    const byPart = manifestArtifacts.filter((artifact) => artifact.partId === partId);
    if (part.contentMode.toUpperCase() === "PDF") {
      if (byPart.length !== 1) issues.push(`pdf-artifact-count-invalid:${partId}`);
      for (const artifact of byPart) {
        const stored = storedById.get(artifact.id);
        if (!stored || stored.partId !== partId || stored.versionPartId !== part.id) {
          issues.push(`stored-pdf-artifact-binding-invalid:${artifact.id}`);
        }
      }
    } else if (byPart.length > 0) {
      issues.push(`structured-part-has-pdf-artifact:${partId}`);
    }
  }
  return [...new Set(issues)];
}

/** Projects answer controls from the immutable Part snapshot; source question text remains in its PDF artifact. */
export function projectPdfVersionPartQuestions(part: PdfVersionPartSnapshot): PdfRuntimeQuestion[] {
  const issues = validatePdfVersionPart(part);
  if (issues.length) throw new Error(`PDF_PART_RUNTIME_INVALID:${issues.join(",")}`);
  const settings = validateAdminExamPartSettings(part.metadataSnapshot)!;
  return part.answerSlots.slice().sort((left, right) => left.ordinal - right.ordinal).map((slot) => ({
    id: slot.slotKey,
    partId: part.partId,
    ordinal: settings.questionStart + slot.ordinal - 1,
    content: {
      schemaVersion: 1,
      prompt: "ตอบจากเอกสารข้อสอบ",
      responseType: slot.responseType as "single" | "multiple" | "linked",
      choices: Array.from({ length: settings.choiceCount }, (_, index) => ({
        id: String(index + 1),
        text: `ตัวเลือก ${index + 1}`,
      })),
    },
  }));
}

export function projectPdfVersionPartReadiness(
  part: PdfVersionPartSnapshot,
  reviewedItemIds: readonly string[],
): PdfVersionPartReadiness | null {
  const settings = validateAdminExamPartSettings(part.metadataSnapshot);
  if (!settings) return null;
  const answers = settings.answers || [];
  const slots = part.answerSlots.slice().sort((left, right) => left.ordinal - right.ordinal);
  return {
    questionCount: settings.questionCount,
    examQuestionCount: slots.length,
    answerKeys: answers.map((answer) => ({ value: answer.value, valid: Boolean(answer.value.trim()) })),
    scoringRules: answers.map((answer) => ({ valid: Number.isFinite(answer.score) && answer.score > 0 })),
    answerKeyReviewed: slots.length === settings.questionCount && slots.every((slot) => reviewedItemIds.includes(`pdf:${part.partId}:${slot.ordinal}`)),
    published: validatePdfVersionPart(part).length === 0,
  };
}

export function buildExamVersionReviewItemIds(
  structuredQuestions: readonly { questionId: string }[],
  pdfParts: readonly Pick<PdfVersionPartSnapshot, "partId" | "contentMode" | "answerSlots">[],
) {
  const ids = structuredQuestions.map((question) => question.questionId);
  for (const part of pdfParts.filter((row) => row.contentMode.toUpperCase() === "PDF").slice().sort((left, right) => left.partId.localeCompare(right.partId))) {
    for (const slot of part.answerSlots.slice().sort((left, right) => left.ordinal - right.ordinal)) {
      ids.push(`pdf:${part.partId}:${slot.ordinal}`);
    }
  }
  return [...new Set(ids)];
}

export function hasCompleteExamVersionReviewCoverage(expected: readonly string[], reviewed: readonly string[]) {
  return expected.length > 0 && new Set(expected).size === expected.length &&
    reviewed.length === expected.length && new Set(reviewed).size === reviewed.length &&
    expected.every((id) => reviewed.includes(id));
}

export function hasCurrentExamVersionReviewEvidence(
  evidence: unknown,
  manifestId: string,
  manifestHash: string,
  contentHash: string,
) {
  if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) return false;
  const row = evidence as Record<string, unknown>;
  return row.manifestId === manifestId && row.manifestHash === manifestHash && row.contentHash === contentHash;
}
