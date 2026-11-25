import "server-only";
import type { Prisma } from "@prisma/client";
import {
  computeExamVersionManifestHash,
  parseExamVersionManifest,
  restoreLegacyExamVersionPartCodes,
  verifyExamVersionManifestHash,
} from "@/components/webb/student/exam-version-contract";
import {
  validateStructuredQuestionSet,
  type StructuredQuestionInput,
} from "@/server/webb/exam-authoring-contract";
import { webbPrisma } from "@/server/webb/prisma";
import { appendDraftContentAuthor } from "@/server/webb/draft-content-authorship";

export class ExamAuthoringError extends Error {
  constructor(readonly code: "NOT_FOUND" | "NOT_DRAFT" | "INVALID_MANIFEST" | "PART_MODE_MISMATCH" | "INVALID_QUESTIONS") {
    super(code);
  }
}

export async function getDraftQuestionTarget(examVersionId: string) {
  const version = await webbPrisma.webbExamVersion.findUnique({ where: { id: examVersionId }, include: { parts: true } });
  if (!version) throw new ExamAuthoringError("NOT_FOUND");
  if (version.status !== "DRAFT") throw new ExamAuthoringError("NOT_DRAFT");
  const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
  if (!manifest || manifest.examVersionId !== examVersionId || manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest)) {
    throw new ExamAuthoringError("INVALID_MANIFEST");
  }
  return { structuredPartIds: version.parts.filter((part) => part.contentMode === "STRUCTURED").map((part) => part.partId) };
}

export async function replaceDraftQuestions(examVersionId: string, questions: readonly StructuredQuestionInput[], authorId: string) {
  return webbPrisma.$transaction(async (tx) => {
    const version = await tx.webbExamVersion.findUnique({ where: { id: examVersionId }, include: { parts: true } });
    if (!version) throw new ExamAuthoringError("NOT_FOUND");
    if (version.status !== "DRAFT") throw new ExamAuthoringError("NOT_DRAFT");
    const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
    if (!manifest || manifest.examVersionId !== examVersionId || manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest)) {
      throw new ExamAuthoringError("INVALID_MANIFEST");
    }
    const structuredParts = new Set(version.parts.filter((part) => part.contentMode === "STRUCTURED").map((part) => part.partId));
    const references = questions.map((question) => ({ questionId: question.id, partId: question.partId, ordinal: question.ordinal }));
    const validation = validateStructuredQuestionSet(questions, references, structuredParts);
    if (validation.issues.length) throw new ExamAuthoringError("INVALID_QUESTIONS");
    const { contentHash: _previousContentHash, ...manifestWithoutContentHash } = manifest;
    const candidate = { ...manifestWithoutContentHash, questionMap: references };
    const manifestHash = await computeExamVersionManifestHash(candidate);
    const nextManifest = parseExamVersionManifest({ ...candidate, manifestHash });
    if (!nextManifest) throw new ExamAuthoringError("INVALID_MANIFEST");
    await tx.webbExamQuestion.deleteMany({ where: { examVersionId } });
    if (questions.length) await tx.webbExamQuestion.createMany({ data: questions.map((question) => ({
      id: question.id,
      examVersionId,
      partId: question.partId,
      versionPartId: version.parts.find((part) => part.partId === question.partId)!.id,
      questionKey: `${question.partId}:${question.ordinal}`,
      revision: version.revision,
      content: question.content as Prisma.InputJsonValue,
    })) });
    await tx.webbExamVersion.update({ where: { id: examVersionId }, data: {
      manifest: nextManifest as unknown as Prisma.InputJsonObject,
      manifestHash,
      contentHash: "",
    } });
    await appendDraftContentAuthor(tx, examVersionId, authorId);
    return tx.webbExamQuestion.findMany({ where: { examVersionId }, orderBy: [{ partId: "asc" }, { questionKey: "asc" }] });
  }, { isolationLevel: "Serializable" });
}
