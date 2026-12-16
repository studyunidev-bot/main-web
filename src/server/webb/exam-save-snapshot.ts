import { validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { validatePdfVersionPart, validatePublishedPartSettings } from "@/server/webb/version-part-settings";

type SavePart = {
  partId: string;
  contentMode: "PDF" | "STRUCTURED";
  settings: unknown;
  slots: Array<{ slotKey: string; ordinal: number; responseType: string }>;
};
type SaveArtifact = { partId: string; artifactId: string; verified: boolean };
type StructuredQuestion = { partId: string; ordinal: number; content: unknown };
type SaveIssue = { partId: string; code: string };

/** Never choose among different PDF bytes by revision order. */
export function chooseSavePdfCandidate<T extends { sha256: string }>(
  candidates: readonly T[], selected?: T,
): T | null {
  if (selected) return selected;
  const distinct = [...new Map(candidates.map((candidate) => [candidate.sha256, candidate])).values()];
  return distinct.length === 1 ? distinct[0] : null;
}

export function buildExamSaveSnapshot(input: {
  requiredPartIds: string[];
  partSettings: SavePart[];
  artifacts: SaveArtifact[];
  structuredQuestions: StructuredQuestion[];
}):
  | { ready: true; parts: Array<{ partId: string; contentMode: "PDF" | "STRUCTURED"; questionCount: number; artifactId?: string }> }
  | { ready: false; issues: SaveIssue[] } {
  const issues: SaveIssue[] = [];
  const required = new Set(input.requiredPartIds);
  if (!required.size || required.size !== input.requiredPartIds.length) {
    issues.push({ partId: "set", code: "required-parts-invalid" });
  }
  const parts = input.requiredPartIds.flatMap<{ partId: string; contentMode: "PDF" | "STRUCTURED"; questionCount: number; artifactId?: string }>((partId) => {
    const matches = input.partSettings.filter((part) => part.partId === partId);
    if (matches.length !== 1) {
      issues.push({ partId, code: matches.length ? "part-ambiguous" : "part-missing" });
      return [];
    }
    const part = matches[0];
    const settings = validateAdminExamPartSettings(part.settings);
    if (!settings) {
      issues.push({ partId, code: "settings-invalid" });
      return [];
    }
    const artifacts = input.artifacts.filter((artifact) => artifact.partId === partId);
    if (part.contentMode === "PDF") {
      const pdfIssues = validatePdfVersionPart({
        partId, contentMode: "PDF", metadataSnapshot: settings, answerSlots: part.slots,
      }, { forPublication: true });
      issues.push(...pdfIssues.map((issue) => ({ partId, code: issue.split(":")[0] })));
      if (artifacts.length !== 1) {
        issues.push({ partId, code: artifacts.length ? "pdf-artifact-ambiguous" : "pdf-artifact-missing" });
      } else if (!artifacts[0].verified || !artifacts[0].artifactId.trim()) {
        issues.push({ partId, code: "pdf-artifact-unverified" });
      }
      if (input.structuredQuestions.some((question) => question.partId === partId)) {
        issues.push({ partId, code: "pdf-part-has-structured-question" });
      }
      return [{ partId, contentMode: part.contentMode, questionCount: settings.questionCount,
        ...(artifacts.length === 1 ? { artifactId: artifacts[0].artifactId } : {}) }];
    }
    if (artifacts.length || part.slots.length) issues.push({ partId, code: "structured-part-has-pdf-content" });
    const questions = input.structuredQuestions.filter((question) => question.partId === partId);
    const first = settings.questionStart;
    if (questions.length !== settings.questionCount ||
      new Set(questions.map((question) => question.ordinal)).size !== settings.questionCount ||
      questions.some((question) => question.ordinal < first || question.ordinal >= first + settings.questionCount)) {
      issues.push({ partId, code: "structured-question-count-mismatch" });
    } else if (!validatePublishedPartSettings(
      [{ partId, contentMode: "STRUCTURED", metadataSnapshot: settings }], questions, [partId],
    )) {
      issues.push({ partId, code: "structured-question-invalid" });
    }
    return [{ partId, contentMode: part.contentMode, questionCount: settings.questionCount }];
  });
  for (const part of input.partSettings) if (!required.has(part.partId)) issues.push({ partId: part.partId, code: "unexpected-part" });
  for (const artifact of input.artifacts) if (!required.has(artifact.partId)) issues.push({ partId: artifact.partId, code: "unexpected-artifact" });
  for (const question of input.structuredQuestions) if (!required.has(question.partId)) issues.push({ partId: question.partId, code: "unexpected-question" });
  return issues.length ? { ready: false, issues: [...new Map(issues.map((issue) => [`${issue.partId}:${issue.code}`, issue])).values()] }
    : { ready: true, parts };
}
