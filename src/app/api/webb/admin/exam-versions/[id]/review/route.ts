import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  computeExamVersionContentHash,
  parseExamVersionManifest,
  restoreLegacyExamVersionPartCodes,
  validatePersistedQuestionBindings,
  verifyExamVersionManifestHash,
} from "@/components/webb/student/exam-version-contract";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { assertReviewerSeparated } from "@/server/webb/review-separation";
import { nextReviewLifecycleState, resolveReviewLifecycleState } from "@/server/webb/review-lifecycle";
import { buildExamVersionReviewItemIds, computePartAwareVersionContentHash, hasCompleteExamVersionReviewCoverage, hasCurrentExamVersionReviewEvidence, validatePdfVersionPart } from "@/server/webb/version-part-settings";

export const runtime = "nodejs";

const inputSchema = z.object({
  action: z.enum(["submit", "approve", "request-changes"]),
  reviewedQuestionIds: z.array(z.string().trim().min(1)).max(500).optional(),
  reason: z.string().trim().min(1).max(1000).optional(),
}).strict();

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord => value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const rows = (value: unknown): JsonRecord[] => Array.isArray(value) ? value.map(record) : [];
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
const partIds = (value: unknown): string[] => Array.isArray(value) ? value.flatMap((entry) => {
  if (typeof entry === "string" && entry.trim()) return [entry];
  const id = record(entry).id;
  return typeof id === "string" && id.trim() ? [id] : [];
}) : [];

function response(status: number, error: string) {
  return Response.json({ ok: false, error }, { status });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return response(403, "Invalid request origin");
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return response(400, "Invalid Review Lifecycle action");
  const access = await authorizeWebbAdmin(parsed.data.action === "submit" ? "catalog.update" : "exam.review");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;

  try {
    const version = await webbPrisma.webbExamVersion.findUnique({
      where: { id },
      include: {
        questions: true,
        parts: { include: { answerSlots: true } },
        answerKeyRevisions: true,
        scoringRevisions: true,
        reviews: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
        examSet: { include: { offers: { include: { offer: true } } } },
      },
    });
    if (!version) return response(404, "Exam Version was not found");

    const authors = version.contentAuthorIds;
    if (!authors.length) return response(422, "Draft Version has no recorded authors; Review is unavailable");
    const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
    if (!manifest || manifest.status !== "draft" || manifest.examVersionId !== version.id ||
      manifest.examSetId !== version.examSetId || manifest.manifestHash !== version.manifestHash ||
      !await verifyExamVersionManifestHash(manifest) || !version.contentHash || manifest.contentHash !== version.contentHash) {
      return response(422, "Draft Version identity or content hash failed Review validation");
    }
    const questionIds = manifest.questionMap.map((question) => question.questionId);
    const requiredPartIds = manifest.contentHashVersion === 2
      ? manifest.parts?.map((part) => part.partId) ?? []
      : [...new Set(version.examSet.offers.flatMap(({ offer }) => partIds(offer.requiredParts)))];
    const pdfParts = version.parts.filter((part) => part.contentMode === "PDF" && requiredPartIds.includes(part.partId));
    const reviewItemIds = buildExamVersionReviewItemIds(questionIds.map((questionId) => ({ questionId })), pdfParts);
    if ((!questionIds.length && !pdfParts.length) || new Set(questionIds).size !== questionIds.length ||
      validatePersistedQuestionBindings(manifest.questionMap, version.questions, version.id, version.revision).length) {
      return response(422, "Persisted Questions do not match the Draft Version");
    }
    if (pdfParts.some((part) => validatePdfVersionPart(part).length > 0)) {
      return response(422, "PDF Part answers or Answer Slots do not match the Draft Version settings");
    }

    const answerRevision = version.answerKeyRevisions.find((row) => row.id === version.answerKeyRevisionId && row.examVersionId === version.id);
    const scoringRevision = version.scoringRevisions.find((row) => row.id === version.scoringRevisionId && row.examVersionId === version.id);
    if (!answerRevision || !scoringRevision) return response(422, "Version-bound Answer Key or Scoring Revision is missing");
    const answerEntries = rows(record(answerRevision.answerKey).entries);
    const scoringEntries = rows(record(scoringRevision.rules).entries);
    const questions = manifest.questionMap.map((reference) => {
        const question = version.questions.find((item) => item.id === reference.questionId)!;
        return { questionId: question.id, partId: question.partId, ordinal: reference.ordinal, content: question.content };
      });
    const contentHash = manifest.contentHashVersion === 2
      ? await computePartAwareVersionContentHash({
        requiredPartIds, questions, answerEntries, scoringEntries,
        ...(Array.isArray(scoringRevision.dynamicRules) ? { tgat3Rules: scoringRevision.dynamicRules } : {}),
        parts: version.parts,
      })
      : await computeExamVersionContentHash({
        requiredPartIds, questions,
        answerKey: { entries: answerEntries as never[] },
        scoring: { entries: scoringEntries as never[] },
        ...(Array.isArray(scoringRevision.dynamicRules) ? { tgat3Rules: scoringRevision.dynamicRules as never } : {}),
      });
    if (contentHash !== version.contentHash) return response(422, "Persisted Draft content failed hash verification");

    const latestReview = version.reviews[0];
    const latestEvidence = record(latestReview?.evidence);
    const currentDecisionMatches = latestReview?.decision.toUpperCase() === "APPROVED" &&
      hasCurrentExamVersionReviewEvidence(latestEvidence, manifest.reviewManifestId, version.manifestHash, version.contentHash);
    const lifecycle = resolveReviewLifecycleState(version.status, latestReview?.decision ?? null, currentDecisionMatches);

    if (parsed.data.action === "submit") {
      const now = new Date();
      const replayed = await webbPrisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "webb_exam_versions" WHERE "id" = ${version.id} FOR UPDATE`;
        const current = await tx.webbExamVersion.findUnique({ where: { id: version.id }, select: { status: true, manifestHash: true, contentHash: true } });
        if (!current || current.manifestHash !== version.manifestHash || current.contentHash !== version.contentHash) {
          throw new Error("Review submission changed concurrently");
        }
        if (current.status === "IN_REVIEW") return true;
        if (current.status !== "DRAFT") throw new Error("Only a Draft Version can be submitted for Review");
        await tx.webbExamVersion.update({ where: { id: version.id }, data: { status: "IN_REVIEW" } });
        await tx.webbAuditLog.create({ data: {
          time: now.toISOString(), actor: access.userId, action: "WEBB_EXAM_SUBMITTED_FOR_REVIEW", target: version.id,
        } });
      }, { isolationLevel: "Serializable" });
      return Response.json({ ok: true, data: {
        id: version.id, status: "IN_REVIEW", reviewState: "SUBMITTED_FOR_REVIEW", ...(replayed ? { replayed: true } : {}),
      } }, { status: replayed ? 200 : 201 });
    }

    try { assertReviewerSeparated(authors, access.userId); }
    catch (error) { return response(403, error instanceof Error ? error.message : "Reviewer must be separate from all content authors"); }
    if (parsed.data.action === "approve" && lifecycle === "APPROVED") {
      return Response.json({ ok: true, data: { id: version.id, status: version.status, reviewState: lifecycle, replayed: true } });
    }
    if (lifecycle !== "SUBMITTED_FOR_REVIEW") return response(409, "Version is not awaiting a Review decision");

    const decision = parsed.data.action === "approve" ? "APPROVED" : "CHANGES_REQUESTED";
    if (decision === "APPROVED") {
      const reviewed = parsed.data.reviewedQuestionIds;
      if (!reviewed || !hasCompleteExamVersionReviewCoverage(reviewItemIds, reviewed)) {
        return response(400, "Review must cover every Question and PDF Answer Slot in the current Version");
      }
    }
    if (decision === "CHANGES_REQUESTED" && !parsed.data.reason) {
      return response(400, "A reason is required when requesting changes");
    }

    const now = new Date();
    const replayed = await webbPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "webb_exam_versions" WHERE "id" = ${version.id} FOR UPDATE`;
      const current = await tx.webbExamVersion.findUnique({ where: { id: version.id }, select: { status: true, manifestHash: true, contentHash: true } });
      if (!current || current.status !== "IN_REVIEW" || current.manifestHash !== version.manifestHash || current.contentHash !== version.contentHash) {
        throw new Error("Review decision changed concurrently");
      }
      const currentLatestReview = await tx.webbReviewRecord.findFirst({ where: { examVersionId: version.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      const currentEvidence = record(currentLatestReview?.evidence);
      const alreadyApproved = currentLatestReview?.decision.toUpperCase() === "APPROVED" &&
        hasCurrentExamVersionReviewEvidence(currentEvidence, manifest.reviewManifestId, current.manifestHash, current.contentHash);
      if (parsed.data.action === "approve" && alreadyApproved) return true;
      if (parsed.data.action === "request-changes" && alreadyApproved) throw new Error("Approved content cannot be returned for changes; edit a new Draft revision");
      await tx.webbReviewRecord.create({ data: {
        id: randomUUID(), examVersionId: version.id, reviewerId: access.userId, decision,
        evidence: {
          manifestId: manifest.reviewManifestId, manifestHash: version.manifestHash, contentHash: version.contentHash,
          reviewedQuestionIds: decision === "APPROVED" ? parsed.data.reviewedQuestionIds : [],
          ...(parsed.data.reason ? { reason: parsed.data.reason } : {}), decidedAt: now.toISOString(),
        },
      } });
      if (decision === "CHANGES_REQUESTED") {
        const changed = await tx.webbExamVersion.updateMany({ where: { id: version.id, status: "IN_REVIEW", manifestHash: version.manifestHash, contentHash: version.contentHash }, data: { status: "DRAFT" } });
        if (changed.count !== 1) throw new Error("Review decision changed concurrently");
      }
      await tx.webbAuditLog.create({ data: {
        time: now.toISOString(), actor: access.userId,
        action: decision === "APPROVED" ? "WEBB_EXAM_REVIEW_APPROVED" : "WEBB_EXAM_CHANGES_REQUESTED",
        target: version.id,
      } });
      return false;
    }, { isolationLevel: "Serializable" });
    if (replayed) return Response.json({ ok: true, data: { id: version.id, status: "IN_REVIEW", reviewState: "APPROVED", replayed: true } });
    const nextState = nextReviewLifecycleState("SUBMITTED_FOR_REVIEW", parsed.data.action === "approve" ? "approve" : "request-changes");
    const nextStatus = decision === "CHANGES_REQUESTED" ? "DRAFT" : "IN_REVIEW";
    return Response.json({ ok: true, data: { id: version.id, status: nextStatus, reviewState: nextState } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && /Only a Draft Version|not awaiting a Review decision|Approved content cannot be returned/.test(error.message)) {
      return response(409, error.message);
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return response(409, "Review Lifecycle changed concurrently; reload and retry");
    }
    if (error instanceof Error && /changed concurrently/.test(error.message)) return response(409, error.message);
    return response(503, "Unable to persist WebB Review Lifecycle action");
  }
}
