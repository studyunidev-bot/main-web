import type { StudentQuestionAnswerContract } from "./student-answer-contract";
import { parseExamVersionManifest, validatePersistedQuestionBindings, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { parseStructuredQuestion, type StructuredQuestionInput } from "@/server/webb/exam-authoring-contract";
import { validateStudentAnswerSnapshot } from "@/server/webb/student-answer-contract";
import { projectWebbAttemptForStudent, type AttemptRuntimeRecord } from "@/server/webb/student-attempt-view";
import { buildWebbAttemptDeadline } from "@/server/webb/exam-attempt-deadline";
import { parseVersionPartSettingsSnapshot, projectPdfVersionPartQuestions, validatePdfVersionArtifactCoverage, validatePdfVersionPart } from "@/server/webb/version-part-settings";
export { projectWebbAttemptForStudent } from "@/server/webb/student-attempt-view";

type RuntimeQuestionRecord = { id: string; partId: string; questionKey: string; revision: number; content: unknown };
type RuntimeVersionRecord = {
  id: string;
  status: string;
  manifestHash: string;
  manifest: unknown;
  revision: number;
  answerKeyRevisionId: string | null;
  scoringRevisionId: string | null;
  questions: RuntimeQuestionRecord[];
  parts?: {
    id: string; partId: string; partCodeSnapshot: string; titleSnapshot: string; position: number; contentMode: string;
    metadataSnapshot: unknown; answerSlots: { id: string; slotKey: string; ordinal: number; responseType: string }[];
  }[];
  artifacts?: { artifactId: string; partId: string | null; versionPartId: string | null }[];
  durationMinutesSnapshot?: number | null;
};

export async function buildStudentExamRuntime(attempt: AttemptRuntimeRecord, version: RuntimeVersionRecord, purchasedPartIds?: ReadonlySet<string> | null) {
  const manifest = parseExamVersionManifest(version.manifest);
  if (attempt.status !== "in_progress" || attempt.examVersionId !== version.id || attempt.manifestHash !== version.manifestHash ||
    attempt.versionBindingStatus !== "KNOWN" || version.status !== "PUBLISHED" || !manifest ||
    manifest.examVersionId !== version.id || manifest.manifestHash !== version.manifestHash ||
    !await verifyExamVersionManifestHash(manifest) ||
    (!manifest.questionMap.length && !(manifest.contentHashVersion === 2 && manifest.parts?.some((part) => part.contentMode === "pdf"))) ||
    manifest.answerKeyRevisionId !== attempt.answerKeyRevisionId || manifest.scoringRevisionId !== attempt.scoringRevisionId ||
    version.answerKeyRevisionId !== attempt.answerKeyRevisionId || version.scoringRevisionId !== attempt.scoringRevisionId) {
    throw new Error("STUDENT_VERSION_BINDING_INVALID");
  }
  if (!manifest.parts || manifest.parts.length === 0) {
    throw new Error("STUDENT_CONTENT_NOT_READY");
  }
  const versionParts = version.parts || [];
  if (manifest.contentHashVersion === 2 && (manifest.parts.length !== versionParts.length || manifest.parts.some((snapshot) => {
    const part = versionParts.find((row) => row.partId === snapshot.partId);
    return !part || part.partCodeSnapshot !== snapshot.partCode || part.titleSnapshot !== snapshot.title ||
      part.position !== snapshot.ordinal || part.contentMode.toLowerCase() !== snapshot.contentMode;
  }))) throw new Error("STUDENT_CONTENT_INVALID");
  const issues = validatePersistedQuestionBindings(manifest.questionMap, version.questions.map((row) => ({
    examVersionId: version.id,
    ...row,
  })), version.id, version.revision);
  if (issues.length || version.questions.length !== manifest.questionMap.length) throw new Error("STUDENT_CONTENT_INVALID");
  if (manifest.contentHashVersion === 2 && manifest.questionMap.some((reference) =>
    !manifest.parts?.some((part) => part.partId === reference.partId))) throw new Error("STUDENT_CONTENT_INVALID");
  const questionById = new Map(version.questions.map((row) => [row.id, row]));
  type StudentQuestion = StudentQuestionAnswerContract & { partId: string; ordinal: number };
  const questions = manifest.contentHashVersion === 2 ? manifest.parts.flatMap<StudentQuestion>((snapshot) => {
    const part = versionParts.find((row) => row.partId === snapshot.partId)!;
    const references = manifest.questionMap.filter((reference) => reference.partId === snapshot.partId);
    if (snapshot.contentMode === "pdf") {
      if (part.contentMode !== "PDF" || references.length || validatePdfVersionPart(part).length) throw new Error("STUDENT_CONTENT_INVALID");
      return projectPdfVersionPartQuestions(part);
    }
    if (part.contentMode !== "STRUCTURED" || !references.length) throw new Error("STUDENT_CONTENT_INVALID");
    return references.map((reference) => {
      const row = questionById.get(reference.questionId);
      if (!row || row.partId !== reference.partId) throw new Error("STUDENT_CONTENT_INVALID");
      try {
        return parseStructuredQuestion({ id: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content });
      } catch {
        return { id: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content as StudentQuestion["content"] };
      }
    });
  }) : manifest.questionMap.map((reference) => {
    const row = questionById.get(reference.questionId);
    if (!row || row.partId !== reference.partId) throw new Error("STUDENT_CONTENT_INVALID");
    try {
      return parseStructuredQuestion({ id: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content });
    } catch {
      return { id: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content as StudentQuestion["content"] };
    }
  });
  const scopedQuestions = purchasedPartIds ? questions.filter((question) => purchasedPartIds.has(question.partId)) : questions;
  if (!scopedQuestions.length) throw new Error("STUDENT_CONTENT_NOT_READY");
  if (manifest.contentHashVersion === 2) {
    const artifactIssues = validatePdfVersionArtifactCoverage(
      manifest.parts.map((part) => part.partId),
      versionParts.map((part) => ({ id: part.id, partId: part.partId, contentMode: part.contentMode })),
      manifest.artifacts.map((artifact) => ({ id: artifact.id, partId: artifact.partId })),
      (version.artifacts || []).map((artifact) => ({ artifactId: artifact.artifactId, partId: artifact.partId, versionPartId: artifact.versionPartId })),
    );
    if (artifactIssues.length) throw new Error("STUDENT_CONTENT_INVALID");
  }
  let durationSeconds: number | null = null;
  let deadlineAt: string | null = null;
  if (Array.isArray(version.parts)) {
    const recordedDuration = attempt.durationSeconds;
    if (typeof recordedDuration !== "number" || !Number.isInteger(recordedDuration) || recordedDuration < 60 || recordedDuration > 86_400 || !attempt.deadlineAt ||
      buildWebbAttemptDeadline(attempt.startedAt, recordedDuration).getTime() !== attempt.deadlineAt.getTime()) {
      throw new Error("STUDENT_DURATION_INVALID");
    }
    durationSeconds = recordedDuration;
    deadlineAt = attempt.deadlineAt.toISOString();
  }
  return {
    attempt: projectWebbAttemptForStudent(attempt),
    exam: {
      versionId: version.id,
      manifestHash: version.manifestHash,
      parts: manifest.parts.filter((part) => !purchasedPartIds || purchasedPartIds.has(part.partId)).map((snapshot) => {
        const part = versionParts.find((row) => row.partId === snapshot.partId);
        return snapshot.contentMode === "pdf" && part?.contentMode === "PDF" &&
          manifest.artifacts.some((artifact) => artifact.partId === snapshot.partId) &&
          parseVersionPartSettingsSnapshot(part.metadataSnapshot)?.hideMultipleAnswerLabels
          ? { ...snapshot, hideMultipleAnswerLabels: true }
          : snapshot;
      }),
      artifacts: manifest.artifacts.filter(({ partId }) => !purchasedPartIds || purchasedPartIds.has(partId))
        .map(({ id, partId }) => ({ id, partId })),
      questions: scopedQuestions,
      durationSeconds,
      deadlineAt,
    },
  };
}

export { validateStudentAnswerSnapshot } from "@/server/webb/student-answer-contract";
