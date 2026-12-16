import type { Prisma } from "@prisma/client";
import {
  computeExamVersionManifestHash,
  computeExamVersionContentHash,
  parseExamVersionManifest,
  restoreLegacyExamVersionPartCodes,
  validateExamVersionPublication,
  verifyExamVersionManifestHash,
} from "@/components/webb/student/exam-version-contract";
import { isValidTgat3ScoringRule } from "@/components/webb/tgat3-scoring";
import { parseStructuredQuestion } from "@/server/webb/exam-authoring-contract";
import { scoreWithRegisteredAlgorithm } from "@/server/webb/scoring-handler-registry";
import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { InvalidWebbPdfError } from "@/server/webb/pdf-validation";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { assertReviewerSeparated } from "@/server/webb/review-separation";
import { buildExamVersionReviewItemIds, computePartAwareVersionContentHash, hasCompleteExamVersionReviewCoverage, validatePdfVersionArtifactCoverage, validatePdfVersionPart, validatePublishedPartSettings } from "@/server/webb/version-part-settings";
import { activatePublishedExamSetForCatalog } from "@/server/webb/exam-set-publication";

export const runtime = "nodejs";

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord => value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const rows = (value: unknown): JsonRecord[] => Array.isArray(value) ? value.map(record) : [];
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const partIds = (value: unknown): string[] => Array.isArray(value) ? value.flatMap((item) => {
  if (typeof item === "string" && item.trim()) return [item];
  const id = record(item).id;
  return typeof id === "string" && id.trim() ? [id] : [];
}) : [];
const sameMembers = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && new Set(left).size === left.length && right.every((item) => left.includes(item));

function issueText(issues: readonly { code: string; subject?: string }[]) {
  return issues.map((issue) => issue.subject ? `${issue.code} (${issue.subject})` : issue.code).join(", ");
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("exam.publish");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;

  try {
    const version = await webbPrisma.webbExamVersion.findUnique({
      where: { id },
      include: {
        questions: true,
        parts: { include: { answerSlots: true } },
        artifacts: true,
        answerKeyRevisions: true,
        scoringRevisions: true,
        reviews: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
        examSet: {
          include: {
            offers: {
              include: { offer: { include: { product: { select: { isTrial: true } } } } },
            },
          },
        },
      },
    });
    if (!version) return Response.json({ ok: false, error: "Exam Version was not found" }, { status: 404 });
    if (version.status !== "IN_REVIEW") return Response.json({ ok: false, error: "Only an approved Version awaiting publication can be published" }, { status: 409 });

    const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
    if (!manifest || manifest.status !== "draft" || manifest.examVersionId !== version.id || manifest.examSetId !== version.examSetId ||
      manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest)) {
      return Response.json({ ok: false, error: "Manifest identity or SHA-256 verification failed" }, { status: 422 });
    }
    if (!manifest.contentHash || manifest.contentHash !== version.contentHash) {
      return Response.json({ ok: false, error: "Manifest content hash does not match the saved Version record" }, { status: 422 });
    }
    if (!version.answerKeyRevisionId || !version.scoringRevisionId ||
      manifest.answerKeyRevisionId !== version.answerKeyRevisionId || manifest.scoringRevisionId !== version.scoringRevisionId) {
      return Response.json({ ok: false, error: "Answer Key or Scoring Revision does not match the Exam Version" }, { status: 422 });
    }
    const answerKey = version.answerKeyRevisions.find((revision) => revision.id === version.answerKeyRevisionId && revision.examVersionId === version.id);
    const scoring = version.scoringRevisions.find((revision) => revision.id === version.scoringRevisionId && revision.examVersionId === version.id);
    if (!answerKey || !scoring) return Response.json({ ok: false, error: "Version-bound Answer Key or Scoring Revision is missing" }, { status: 422 });

    const requiredPartIds = [...new Set(version.examSet.offers.flatMap(({ offer }) => partIds(offer.requiredParts)))];
    if (!requiredPartIds.length) {
      return Response.json({ ok: false, error: "No valid Required Parts are configured for this Exam Set" }, { status: 422 });
    }
    const questionIds = manifest.questionMap.map((question) => question.questionId);
    const questionRows = new Map(version.questions.map((question) => [question.id, question]));
    const versionParts = new Map(version.parts.map((part) => [part.partId, part]));
    const requiredPdfParts = manifest.contentHashVersion === 2
      ? version.parts.filter((part) => requiredPartIds.includes(part.partId) && part.contentMode === "PDF")
      : [];
    if (manifest.contentHashVersion === 2) {
      if (!manifest.parts || manifest.parts.length !== version.parts.length || manifest.parts.some((part) => {
        const saved = versionParts.get(part.partId);
        return !saved || saved.partCodeSnapshot !== part.partCode || saved.titleSnapshot !== part.title ||
          saved.position !== part.ordinal || saved.contentMode.toLowerCase() !== part.contentMode;
      }) || requiredPartIds.some((partId) => !versionParts.has(partId))) {
        return Response.json({ ok: false, error: "Version Part snapshots do not match the Exam Set" }, { status: 422 });
      }
      if ((!questionIds.length && !requiredPdfParts.length) || new Set(questionIds).size !== questionIds.length || questionRows.size !== questionIds.length || questionIds.some((questionId) => {
        const question = questionRows.get(questionId);
        const ref = manifest.questionMap.find((item) => item.questionId === questionId);
        const ownedPart = ref ? versionParts.get(ref.partId) : undefined;
        return !question || question.examVersionId !== version.id || question.partId !== ref?.partId || question.revision !== version.revision ||
          !ownedPart || ownedPart.contentMode !== "STRUCTURED" || question.versionPartId !== ownedPart.id || !requiredPartIds.includes(question.partId);
      })) return Response.json({ ok: false, error: "Question snapshot does not match this Version and Revision" }, { status: 422 });
      if (requiredPartIds.some((partId) => {
        const part = versionParts.get(partId)!;
        const count = manifest.questionMap.filter((reference) => reference.partId === partId).length;
        return part.contentMode === "STRUCTURED" ? count === 0 : count !== 0;
      })) return Response.json({ ok: false, error: "Question Map does not match the required Structured/PDF Parts" }, { status: 422 });
      if (requiredPdfParts.some((part) => validatePdfVersionPart(part, { forPublication: true }).length > 0)) {
        return Response.json({ ok: false, error: "PDF Part answers or Answer Slots do not match the saved Version settings" }, { status: 422 });
      }
    } else if (!questionIds.length || new Set(questionIds).size !== questionIds.length || questionRows.size !== questionIds.length || questionIds.some((questionId) => {
      const question = questionRows.get(questionId);
      const ref = manifest.questionMap.find((item) => item.questionId === questionId);
      const ownedPart = ref ? versionParts.get(ref.partId) : undefined;
      return !question || question.examVersionId !== version.id || question.partId !== ref?.partId || question.revision !== version.revision ||
        (manifest.parts?.length ? !ownedPart || ownedPart.contentMode !== "STRUCTURED" || question.versionPartId !== ownedPart.id : false);
    })) return Response.json({ ok: false, error: "Question snapshot does not match this Version and Revision" }, { status: 422 });
    if (!validatePublishedPartSettings(version.parts, manifest.questionMap.map((reference) => ({
      partId: reference.partId,
      ordinal: reference.ordinal,
      content: questionRows.get(reference.questionId)?.content,
    })), requiredPartIds)) {
      return Response.json({ ok: false, error: "Published Part settings do not match the Question range, response mode, choices, duration or score maximum" }, { status: 422 });
    }

    const keyEntries = rows(record(answerKey.answerKey).entries);
    const scoreEntries = rows(record(scoring.rules).entries);
    const keyIds = strings(keyEntries.map((entry) => entry.questionId));
    const scoreIds = strings(scoreEntries.map((entry) => entry.questionId));
    if (keyIds.length !== questionIds.length || new Set(keyIds).size !== questionIds.length ||
      keyIds.some((questionId) => {
        const value = keyEntries.find((row) => row.questionId === questionId)?.value;
        return !questionIds.includes(questionId) || value === undefined || value === null ||
          (typeof value === "string" && !value.trim()) || !(typeof value === "string" || typeof value === "number" || Array.isArray(value));
      })) {
      return Response.json({ ok: false, error: "Answer Key entries are incomplete or bound to another Version" }, { status: 422 });
    }
    if (scoreIds.length !== questionIds.length || new Set(scoreIds).size !== questionIds.length ||
      scoreIds.some((questionId) => {
        const row = scoreEntries.find((entry) => entry.questionId === questionId);
        const question = questionRows.get(questionId);
        const content = record(question?.content);
        if (!questionIds.includes(questionId) || typeof row?.maxScore !== "number" || !Number.isFinite(row.maxScore) || row.maxScore <= 0) return true;
        if (content.schemaVersion === 2) {
          let authored;
          try { authored = parseStructuredQuestion({ id: question!.id, partId: question!.partId, ordinal: manifest.questionMap.find((item) => item.questionId === questionId)!.ordinal, content }); }
          catch { return true; }
          if (typeof row.algorithm !== "string" || typeof row.algorithmVersion !== "number") return true;
          // Manual grading cannot be published until persisted pending-review results are supported.
          if (authored.content.schemaVersion === 2 && authored.content.response.type === "manual") return true;
          const probe = scoreWithRegisteredAlgorithm({ algorithm: row.algorithm, version: row.algorithmVersion,
            response: keyEntries.find((entry) => entry.questionId === questionId)?.value,
            answerKey: keyEntries.find((entry) => entry.questionId === questionId)?.value,
            maxScore: row.maxScore, config: row.config });
          return probe.status !== "scored";
        }
        return !["single", "multiple", "linked"].includes(String(row?.responseType)) ||
          typeof row?.partialScore !== "number" || !Number.isFinite(row.partialScore) || row.partialScore < 0 || row.partialScore > row.maxScore;
      })) {
      return Response.json({ ok: false, error: "Scoring entries are incomplete, unsupported, or bound to another Version" }, { status: 422 });
    }
    const dynamicRules = scoring.dynamicRules;
    if (dynamicRules !== null && dynamicRules !== undefined &&
      (!Array.isArray(dynamicRules) || dynamicRules.some((rule) => !isValidTgat3ScoringRule(rule) || record(rule).isReviewed !== true))) {
      return Response.json({ ok: false, error: "TGAT3 scoring rules are invalid or unreviewed" }, { status: 422 });
    }
    const answerKeyHash = await computeExamVersionManifestHash({ entries: keyEntries });
    const scoringHash = await computeExamVersionManifestHash({ rules: record(scoring.rules), dynamicRules: dynamicRules ?? null });
    if (answerKey.contentHash !== answerKeyHash || scoring.contentHash !== scoringHash) {
      return Response.json({ ok: false, error: "Answer Key or Scoring Revision content hash mismatch" }, { status: 422 });
    }

    const trialOffers = version.examSet.offers.filter(({ offer }) => offer.product.isTrial);
    if (trialOffers.some(({ offer }) => {
      const parts = partIds(offer.requiredParts);
      return parts.length < 1 || new Set(parts).size !== parts.length ||
        parts.some((partId) => !version.parts.some((part) => part.partId === partId) ||
          !manifest.parts?.some((part) => part.partId === partId));
    })) {
      return Response.json({ ok: false, error: "ข้อสอบทดลองต้องมี Required Parts ครบตามจำนวน Part ที่ผูกกับชุดนี้ใน Published Version" }, { status: 422 });
    }
    if (requiredPartIds.includes("tgat3")) {
      const tgat3Questions = manifest.questionMap.filter((question) => question.partId === "tgat3");
      if (!Array.isArray(dynamicRules) || dynamicRules.length !== tgat3Questions.length ||
        dynamicRules.some((rule, index) => !isValidTgat3ScoringRule(rule) || record(rule).isReviewed !== true ||
          record(rule).partId !== "tgat3" || record(rule).questionNumber !== tgat3Questions[index]?.ordinal)) {
        return Response.json({ ok: false, error: "TGAT3 Dynamic Scoring Revision is incomplete or unreviewed" }, { status: 422 });
      }
    }
    const review = version.reviews[0];
    const reviewEvidence = record(review?.evidence);
    const reviewItemIds = manifest.contentHashVersion === 2
      ? buildExamVersionReviewItemIds(manifest.questionMap, requiredPdfParts)
      : questionIds;
    const reviewMatchesCurrentVersion = review?.decision.toUpperCase() === "APPROVED" &&
      reviewEvidence.manifestId === manifest.reviewManifestId &&
      reviewEvidence.manifestHash === version.manifestHash && reviewEvidence.contentHash === version.contentHash &&
      hasCompleteExamVersionReviewCoverage(reviewItemIds, strings(reviewEvidence.reviewedQuestionIds));
    if (reviewMatchesCurrentVersion && review) {
      try { assertReviewerSeparated(version.contentAuthorIds, review.reviewerId); }
      catch { return Response.json({ ok: false, error: "Published Version cannot use self-review evidence" }, { status: 422 }); }
    }
    if (!review || !reviewMatchesCurrentVersion) return Response.json({ ok: false, error: "A current approved review covering every Version question is required" }, { status: 422 });

    const content = {
      requiredPartIds,
      questions: manifest.questionMap.map((reference) => {
        const row = questionRows.get(reference.questionId)!;
        return { questionId: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content };
      }),
      answerKey: { revisionId: answerKey.id, entries: keyEntries },
      scoring: { revisionId: scoring.id, entries: scoreEntries },
      ...(Array.isArray(dynamicRules) ? { tgat3Rules: dynamicRules } : {}),
      review: {
        manifestId: manifest.reviewManifestId,
        reviewerId: review.reviewerId,
        reviewedQuestionIds: strings(record(review.evidence).reviewedQuestionIds),
        reviewedAt: typeof record(review.evidence).reviewedAt === "string" ? record(review.evidence).reviewedAt : review.createdAt.toISOString(),
      },
    };
    const contentHash = manifest.contentHashVersion === 2
      ? await computePartAwareVersionContentHash({
        requiredPartIds, questions: content.questions, answerEntries: keyEntries, scoringEntries: scoreEntries,
        ...(Array.isArray(dynamicRules) ? { tgat3Rules: dynamicRules } : {}), parts: version.parts,
      })
      : await computeExamVersionContentHash(content);
    if (contentHash !== version.contentHash) {
      return Response.json({ ok: false, error: "Answer Key, Scoring, Review, or Required Parts content hash mismatch" }, { status: 422 });
    }
    const artifactRows = new Map(version.artifacts.map((artifact) => [artifact.artifactId, artifact]));
    if (manifest.contentHashVersion === 2 && (version.artifacts.some((artifact) => artifact.mediaType !== "application/pdf") ||
      validatePdfVersionArtifactCoverage(
        requiredPartIds,
        version.parts.map((part) => ({ id: part.id, partId: part.partId, contentMode: part.contentMode })),
        manifest.artifacts.map((artifact) => ({ id: artifact.id, partId: artifact.partId })),
        version.artifacts.map((artifact) => ({ artifactId: artifact.artifactId, partId: artifact.partId, versionPartId: artifact.versionPartId })),
      ).length)) return Response.json({ ok: false, error: "PDF artifacts must be stored exactly once against each required PDF Part" }, { status: 422 });
    if (manifest.artifacts.length !== artifactRows.size || manifest.artifacts.some((artifact) => {
      const stored = artifactRows.get(artifact.id);
      const ownedPart = versionParts.get(artifact.partId);
      return !stored || stored.examVersionId !== version.id || stored.partId !== artifact.partId ||
        stored.sha256 !== artifact.sha256 || stored.objectKey !== artifact.objectKey || stored.objectVersion !== artifact.objectVersion ||
        (manifest.parts?.length ? !ownedPart || ownedPart.contentMode !== "PDF" || stored.versionPartId !== ownedPart.id : false);
    })) return Response.json({ ok: false, error: "Artifact references do not match the stored Version records" }, { status: 422 });
    const storage = createDevelopmentExamArtifactStorage();
    const artifactSources = await Promise.all(manifest.artifacts.map(async (artifact) => {
      const stored = artifactRows.get(artifact.id)!;
      const file = await storage.readForPublication(artifact);
      if (!file || BigInt(file.size) !== stored.byteLength) throw new Error(`Artifact ${artifact.id} is missing or failed SHA-256 verification`);
      return { artifactId: artifact.id, file };
    }));

    const validation = await validateExamVersionPublication({
      requiredPartIds,
      manifest,
      answerKey: { revisionId: answerKey.id, questionIds: keyIds },
      scoring: { revisionId: scoring.id, questionIds: scoreIds },
      review: { manifestId: manifest.reviewManifestId, questionIds: strings(record(review.evidence).reviewedQuestionIds) },
      reviewItemIds,
      artifactSources,
    });
    if (!validation.ready) return Response.json({ ok: false, error: `Publication blocked: ${issueText(validation.issues)}`, issues: validation.issues }, { status: 422 });

    const publishedAt = new Date();
    const publishedPayload = { ...manifest, status: "published" as const, publishedAt: publishedAt.toISOString() };
    const manifestHash = await computeExamVersionManifestHash(publishedPayload);
    const publishedManifest = parseExamVersionManifest({ ...publishedPayload, manifestHash });
    if (!publishedManifest || !await verifyExamVersionManifestHash(publishedManifest)) {
      return Response.json({ ok: false, error: "Published Manifest SHA-256 verification failed" }, { status: 422 });
    }
    const updated = await webbPrisma.$transaction(async (tx) => {
      const currentBindings = await tx.webbOfferSet.findMany({
        where: { examSetId: version.examSetId },
        select: { offerId: true, offer: { select: { requiredParts: true, product: { select: { id: true, isTrial: true } } } } },
      });
      const currentRequiredParts = [...new Set(currentBindings.flatMap((binding) => partIds(binding.offer.requiredParts)))];
      if (!sameMembers(currentRequiredParts, requiredPartIds)) throw new Error("Offer Required Parts changed during publication; reload and retry");
      const changed = await tx.webbExamVersion.updateMany({
        where: { id: version.id, status: "IN_REVIEW", manifestHash: version.manifestHash, contentHash: version.contentHash },
        data: { status: "PUBLISHED", manifest: publishedManifest as unknown as Prisma.InputJsonObject,
          manifestHash, canonicalization: "WEBB-CJSON-1", publishedAt,
          durationMinutesSnapshot: version.examSet.durationMinutes ?? undefined },
      });
      if (changed.count !== 1) throw new Error("Exam Version changed during publication; reload and retry");
      const matchingOfferIds = currentBindings.filter((binding) =>
        sameMembers(partIds(binding.offer.requiredParts), requiredPartIds),
      ).map((binding) => binding.offerId);
      if (matchingOfferIds.length) await tx.webbOfferSet.updateMany({
        where: { examSetId: version.examSetId, offerId: { in: matchingOfferIds } },
        data: { examVersionId: version.id, versionBindingStatus: "KNOWN" },
      });
      const matchingProductIds = currentBindings
        .filter((binding) => matchingOfferIds.includes(binding.offerId) && !binding.offer.product.isTrial)
        .map((binding) => binding.offer.product.id);
      if (matchingProductIds.length) {
        await activatePublishedExamSetForCatalog(tx, version.examSetId, matchingProductIds, access.userId);
      }
      await tx.webbAuditLog.create({ data: {
        time: publishedAt.toISOString(), actor: access.userId,
        action: "WEBB_EXAM_VERSION_PUBLISHED", target: version.id,
      } });
      return tx.webbExamVersion.findUniqueOrThrow({ where: { id: version.id }, select: { id: true, status: true, revision: true, manifestHash: true, publishedAt: true } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: updated });
  } catch (error) {
    if (error instanceof InvalidWebbPdfError) return Response.json({ ok: false, error: error.message }, { status: 422 });
    if (error instanceof Error && /storage is not configured/i.test(error.message)) {
      return Response.json({ ok: false, error: "Development Artifact Storage is not configured" }, { status: 503 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "Publication conflicted with a concurrent exam update; reload and retry" }, { status: 409 });
    }
    if (error instanceof Error && /missing or failed SHA-256|changed during publication|Offer Required Parts changed|Active Exam Attempts changed|Student purchase changed/.test(error.message)) {
      return Response.json({ ok: false, error: error.message }, { status: 409 });
    }
    return Response.json({ ok: false, error: "Unable to validate and publish WebB Exam Version" }, { status: 503 });
  }
}
