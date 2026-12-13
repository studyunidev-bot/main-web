import "server-only";
import { evaluateOfferReadiness } from "@/components/webb/student/catalog-readiness";
import { offerBundleSaleBlockers } from "@/server/webb/bundle-sale-gate";
import { computeExamVersionManifestHash, parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { buildExamVersionReviewItemIds, computePartAwareVersionContentHash, hasCompleteExamVersionReviewCoverage, projectPdfVersionPartReadiness, requiresIndependentExamReview, validatePdfVersionArtifactCoverage, validatePdfVersionPart } from "@/server/webb/version-part-settings";
import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { isStudentRuntimePartReady, publicCatalogVisibilityBlockers, publicCatalogVisibilityStatus, resolveWebbGlobalSalesOpen } from "@/server/webb/public-catalog-policy";
import { offerPartQuote, readDisabledExamPartIds, readOfferPartScope } from "@/server/webb/exam-part-availability";
import { resolveSetOfferPayPrice, selectPrimarySetOffer } from "@/server/webb/primary-set-offer";
import { webbPrisma } from "@/server/webb/prisma";
import { historicalRegradeClosedMessage, readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";
import { readPaidDurationSettings, resolvePaidDurationMinutes } from "@/server/webb/tgat-exam-settings";
import { readWebbPublicDemoExamSetId } from "@/server/webb/payment-simulator-policy";
import type { Prisma } from "@prisma/client";

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord => value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : {};
const rows = (value: unknown): JsonRecord[] => Array.isArray(value) ? value.map(record) : [];

export async function versionReady(version: {
  id: string; examSetId: string; status: string; manifest: unknown; manifestHash: string; contentHash: string;
  revision: number;
  answerKeyRevisionId: string | null; scoringRevisionId: string | null;
  publishedAnswerKeyRevision: { id: string; examVersionId: string; answerKey: unknown; contentHash: string } | null;
  publishedScoringRevision: { id: string; examVersionId: string; rules: unknown; dynamicRules: unknown; contentHash: string } | null;
  parts: { id: string; partId: string; partCodeSnapshot: string; titleSnapshot: string; position: number; contentMode: string; metadataSnapshot: unknown; answerSlots: { id: string; slotKey: string; ordinal: number; responseType: string }[] }[];
  questions: { id: string; examVersionId: string; partId: string; versionPartId: string | null; revision: number; content: unknown }[];
  reviews: { id: string; decision: string; evidence: unknown }[];
  artifacts: { artifactId: string; partId: string | null; versionPartId: string | null; objectKey: string; objectVersion: string; sha256: string; byteLength: bigint; mediaType: string }[];
}, requiredPartIds: readonly string[]) {
  const manifest = parseExamVersionManifest(version.manifest);
  if (!manifest || !(await verifyExamVersionManifestHash(version.manifest)) || version.status !== "PUBLISHED" || manifest.status !== "published" ||
    manifest.examVersionId !== version.id || manifest.examSetId !== version.examSetId ||
    manifest.manifestHash !== version.manifestHash || manifest.contentHash !== version.contentHash ||
    !manifest.parts || manifest.parts.length !== version.parts.length || manifest.parts.some((part) => {
      const saved = version.parts.find((row) => row.partId === part.partId);
      return !saved || saved.position !== part.ordinal || saved.contentMode.toLowerCase() !== part.contentMode ||
        (manifest.contentHashVersion === 2 && (saved.partCodeSnapshot !== part.partCode || saved.titleSnapshot !== part.title));
    })) return null;
  const versionPartIds = manifest.parts.map((part) => part.partId);
  if (requiredPartIds.some((partId) => !versionPartIds.includes(partId))) return null;
  if (!version.answerKeyRevisionId || !version.scoringRevisionId ||
    version.publishedAnswerKeyRevision?.id !== version.answerKeyRevisionId ||
    version.publishedAnswerKeyRevision.examVersionId !== version.id ||
    version.publishedScoringRevision?.id !== version.scoringRevisionId ||
    version.publishedScoringRevision.examVersionId !== version.id ||
    manifest.answerKeyRevisionId !== version.answerKeyRevisionId ||
    manifest.scoringRevisionId !== version.scoringRevisionId) return null;

  const questionIds = new Set(version.questions.map((question) => question.id));
  const questionMap = manifest.questionMap;
  const partById = new Map(version.parts.map((part) => [part.partId, part]));
  const pdfParts = manifest.contentHashVersion === 2
    ? version.parts.filter((part) => versionPartIds.includes(part.partId) && part.contentMode === "PDF")
    : [];
  if ((!questionMap.length && !(manifest.contentHashVersion === 2 && pdfParts.length)) || questionMap.length !== version.questions.length ||
    questionMap.some((ref) => {
      const question = version.questions.find((row) => row.id === ref.questionId);
      const part = partById.get(ref.partId);
      return !question || !questionIds.has(ref.questionId) || question.examVersionId !== version.id ||
        question.partId !== ref.partId || question.revision !== version.revision || !part ||
        (manifest.contentHashVersion === 2 && (part.contentMode !== "STRUCTURED" || question.versionPartId !== part.id)) || !versionPartIds.includes(ref.partId);
    }) || manifest.contentHashVersion === 2 && versionPartIds.some((partId) => {
      const part = partById.get(partId);
      const count = questionMap.filter((ref) => ref.partId === partId).length;
      return !part || (part.contentMode === "PDF" ? count !== 0 : count === 0);
    })) return null;

  if (manifest.contentHashVersion === 2 && pdfParts.some((part) => validatePdfVersionPart(part).length > 0)) return null;

  const review = version.reviews.find((row) => {
    const evidence = record(row.evidence);
    return row.decision.toLowerCase() === "approved" && evidence.manifestId === manifest.reviewManifestId &&
      (manifest.contentHashVersion !== 2 || evidence.manifestHash === version.manifestHash) && evidence.contentHash === version.contentHash;
  });
  const evidence = record(review?.evidence);
  const reviewedQuestionIdsFromEvidence = Array.isArray(evidence.reviewedQuestionIds)
    ? evidence.reviewedQuestionIds.filter((id): id is string => typeof id === "string") : [];
  const reviewItemIds = manifest.contentHashVersion === 2 ? buildExamVersionReviewItemIds(questionMap, pdfParts) : [...questionIds];
  if (requiresIndependentExamReview(manifest) && (manifest.contentHashVersion === 2 || version.reviews.length > 0) &&
    (!review || !hasCompleteExamVersionReviewCoverage(reviewItemIds, reviewedQuestionIdsFromEvidence))) return null;
  const reviewedQuestionIds = requiresIndependentExamReview(manifest) ? reviewedQuestionIdsFromEvidence : reviewItemIds;

  const keyRows = rows(record(version.publishedAnswerKeyRevision.answerKey).entries);
  const scoreRows = rows(record(version.publishedScoringRevision.rules).entries);
  const keysByQuestion = new Map(keyRows.map((row) => [String(row.questionId ?? ""), row]));
  const scoresByQuestion = new Map(scoreRows.map((row) => [String(row.questionId ?? ""), row]));
  if ((manifest.contentHashVersion === 2 && (keyRows.length !== questionMap.length || scoreRows.length !== questionMap.length)) ||
    questionMap.some((ref) => !keysByQuestion.has(ref.questionId) || !scoresByQuestion.has(ref.questionId))) return null;
  if (manifest.contentHashVersion === 2) {
    const [answerRevisionHash, scoringRevisionHash] = await Promise.all([
      computeExamVersionManifestHash({ entries: keyRows }),
      computeExamVersionManifestHash({ rules: record(version.publishedScoringRevision.rules), dynamicRules: version.publishedScoringRevision.dynamicRules ?? null }),
    ]);
    if (answerRevisionHash !== version.publishedAnswerKeyRevision.contentHash ||
      scoringRevisionHash !== version.publishedScoringRevision.contentHash) return null;
  }

  if (manifest.contentHashVersion === 2) {
    const artifactIssues = validatePdfVersionArtifactCoverage(
      versionPartIds,
      version.parts.map((part) => ({ id: part.id, partId: part.partId, contentMode: part.contentMode })),
      manifest.artifacts.map((artifact) => ({ id: artifact.id, partId: artifact.partId })),
      version.artifacts.map((artifact) => ({ artifactId: artifact.artifactId, partId: artifact.partId, versionPartId: artifact.versionPartId })),
    );
    if (artifactIssues.length || version.artifacts.some((artifact) => artifact.mediaType !== "application/pdf")) return null;
    const contentQuestions = questionMap.map((ref) => {
      const question = version.questions.find((row) => row.id === ref.questionId)!;
      return { questionId: question.id, partId: question.partId, ordinal: ref.ordinal, content: question.content };
    });
    const computedHash = await computePartAwareVersionContentHash({
      requiredPartIds: manifest.parts.map((part) => part.partId),
      questions: contentQuestions,
      answerEntries: keyRows,
      scoringEntries: scoreRows,
      ...(Array.isArray(version.publishedScoringRevision.dynamicRules) ? { tgat3Rules: version.publishedScoringRevision.dynamicRules } : {}),
      parts: version.parts,
    });
    if (computedHash !== version.contentHash) return null;
  }
  if (version.artifacts.length !== manifest.artifacts.length) return null;
  let storage: ReturnType<typeof createDevelopmentExamArtifactStorage> | undefined;
  for (const artifact of manifest.artifacts) {
    const saved = version.artifacts.find((row) => row.artifactId === artifact.id && row.sha256 === artifact.sha256);
    if (!saved || saved.objectKey !== artifact.objectKey || saved.objectVersion !== artifact.objectVersion) return null;
    if (!requiredPartIds.includes(artifact.partId)) continue;
    try { storage ??= createDevelopmentExamArtifactStorage(); } catch { return null; }
    const bytes = await storage.read({ ...artifact, objectKey: saved.objectKey, objectVersion: saved.objectVersion });
    if (!bytes || BigInt(bytes.size) !== saved.byteLength) return null;
  }
  return { manifest, review, questionMap, keysByQuestion, scoresByQuestion, reviewedQuestionIds, reviewItemIds };
}

type CatalogDb = Pick<Prisma.TransactionClient, "webbOffer" | "webbSystemSetting" | "webbResultRegrade">;

export async function readWebbCatalog(
  db: CatalogDb = webbPrisma,
  disabledPartIds?: ReadonlySet<string>,
  options: { adminOfferIds?: ReadonlySet<string> } = {},
) {
  const storedOffers = await db.webbOffer.findMany({
    where: { product: { isTrial: false } },
    include: {
      product: true,
      examSets: {
        include: {
          examSet: {
            include: {
              parts: { select: { id: true, code: true, title: true, position: true } },
              family: { select: { visibility: true, code: true } },
              subject: {
                select: {
                  id: true,
                  subjectGroupId: true,
                  visibility: true,
                  family: { select: { visibility: true, code: true } },
                  subjectGroup: { select: { visibility: true } },
                },
              },
            },
          },
          examVersion: {
            include: {
              publishedAnswerKeyRevision: true,
              publishedScoringRevision: true,
              parts: { include: { answerSlots: true } },
              questions: true,
              reviews: true,
              artifacts: true,
            },
          },
        },
      },
    },
    orderBy: [{ product: { name: "asc" } }, { name: "asc" }],
  });
  const demoExamSetId = readWebbPublicDemoExamSetId(process.env);
  const salesEnabledOnServer = process.env.WEBB_GLOBAL_SALES_OPEN === "true" || demoExamSetId !== null;
  const [disabled, durationSettings, salesSetting] = await Promise.all([
    disabledPartIds ?? readDisabledExamPartIds(db),
    readPaidDurationSettings(db, storedOffers.flatMap((offer) => offer.examSets.map(({ examSet }) => examSet))),
    salesEnabledOnServer
      ? db.webbSystemSetting.findUnique({ where: { settingKey: "sales" }, select: { value: true } })
      : null,
  ]);
  const offers = storedOffers.filter((offer) => !/(^|[-_])(test|fixture|closeout|demo)([-_]|$)/i.test(offer.product.code));
  const regradedVersions = await readWebbActiveRegradeVersionIds(db, offers.flatMap(({ examSets }) =>
    examSets.flatMap(({ examVersionId }) => examVersionId ? [examVersionId] : [])));
  const bindingsBySet = new Map<string, Array<{
    offerId: string;
    setCount: number;
    status: string;
    requiredParts: unknown;
    boundToVersion: boolean;
  }>>();
  for (const offer of offers) {
    for (const binding of offer.examSets) {
      if (readOfferPartScope(offer.requiredParts, binding.examSet.parts, disabled).allDisabled) continue;
      const bindings = bindingsBySet.get(binding.examSetId) ?? [];
      bindings.push({
        offerId: offer.id,
        setCount: offer.examSets.length,
        status: offer.status,
        requiredParts: offer.requiredParts,
        boundToVersion: binding.versionBindingStatus === "KNOWN" && !!binding.examVersionId,
      });
      bindingsBySet.set(binding.examSetId, bindings);
    }
  }
  const globalSalesOpen = resolveWebbGlobalSalesOpen(salesEnabledOnServer, salesSetting?.value);
  const diagnostic = options.adminOfferIds !== undefined;
  const projectedOffers = diagnostic ? offers.filter((offer) => options.adminOfferIds?.has(offer.id)) : offers;
  const projected = await Promise.all(projectedOffers.flatMap((offer) => offer.examSets.map(async (binding) => {
    const scope = readOfferPartScope(offer.requiredParts, binding.examSet.parts, disabled);
    if (scope.allDisabled && !diagnostic) return null;
    const requiredParts = scope.available;
    const primary = selectPrimarySetOffer(bindingsBySet.get(binding.examSetId) ?? [], binding.examSet.parts);
    const demoScopeMismatch = demoExamSetId !== null && (binding.examSetId !== demoExamSetId ||
      binding.examSet.family?.code.toUpperCase() !== "TGAT" || primary.state !== "selected" || primary.offerId !== offer.id);
    const superseded = offer.examSets.length === 1 && primary.state === "selected" && primary.offerId !== offer.id;
    // Keep a previously bound product identifiable when its existing checkout is reopened.
    if (!diagnostic && superseded && (binding.versionBindingStatus !== "KNOWN" || !binding.examVersionId)) return null;
    const version = binding.examVersion;
    const familyVisibility = binding.examSet.family?.visibility ?? binding.examSet.subject?.family.visibility ?? null;
    const subjectVisibility = binding.examSet.subject?.visibility ?? null;
    const groupVisibility = binding.examSet.subject?.subjectGroup?.visibility ?? null;
    const publicCandidate = {
      productActive: offer.product.isActive && offer.product.isPublished,
      offerStatus: offer.status,
      examSetActive: binding.examSet.isActive,
      familyVisibility,
      subjectVisibility,
      groupVisibility,
    };
    const visibility = publicCatalogVisibilityStatus(publicCandidate);
    if (!visibility && !diagnostic) return null;
    const readyVersion = version && !scope.allDisabled ? await versionReady(version, requiredParts) : null;
    const isPublishedVersion = Boolean(version && version.status === "PUBLISHED" && readyVersion);
    const effectiveVisibility = isPublishedVersion && !superseded && visibility ? visibility : "COMING_SOON";
    const content = readyVersion;
    const readinessParts = requiredParts.map((partId) => {
      const refs = content?.questionMap.filter((row) => row.partId === partId) ?? [];
      const part = version?.parts.find((row) => row.partId === partId);
      const pdfReadiness = content && part?.contentMode === "PDF"
        ? projectPdfVersionPartReadiness(part, content.reviewedQuestionIds)
        : null;
      return {
        id: partId,
        published: pdfReadiness?.published ?? Boolean(content && isStudentRuntimePartReady(part?.contentMode ?? "", refs.length)),
        questionCount: pdfReadiness?.questionCount ?? refs.length,
        examQuestionCount: pdfReadiness?.examQuestionCount ?? refs.filter((ref) => version?.questions.some((question) => question.id === ref.questionId && question.partId === partId)).length,
        answerKeys: pdfReadiness?.answerKeys ?? refs.map((ref) => {
          const row = content?.keysByQuestion.get(ref.questionId);
          const value = row?.value;
          return { value: typeof value === "string" ? value : "", valid: typeof value === "string" && value.trim().length > 0 };
        }),
        scoringRules: pdfReadiness?.scoringRules ?? refs.map((ref) => {
          const row = content?.scoresByQuestion.get(ref.questionId);
          const maxScore = row?.maxScore;
          const partialScore = row?.partialScore;
          return { valid: typeof maxScore === "number" && Number.isFinite(maxScore) && maxScore > 0 &&
            typeof partialScore === "number" && Number.isFinite(partialScore) && partialScore >= 0 && partialScore <= maxScore };
        }),
        answerKeyReviewed: pdfReadiness?.answerKeyReviewed ?? Boolean(
          (content?.review && refs.every((ref) =>
            Array.isArray(record(content?.review?.evidence).reviewedQuestionIds) &&
            (record(content?.review?.evidence).reviewedQuestionIds as unknown[]).includes(ref.questionId)))
          || (isPublishedVersion && refs.length > 0)
        ),
      };
    });
    const price = Number(offer.price);
    const storedPayPrice = offer.payPrice === null ? null : Number(offer.payPrice);
    const payPrice = resolveSetOfferPayPrice(price, storedPayPrice);
    const priceBlocker = !Number.isFinite(payPrice) || payPrice <= 0 ? ["ราคาที่เรียกเก็บไม่ถูกต้อง"] : [];
    const readiness = evaluateOfferReadiness({
      productSaleOpen: offer.product.isActive && offer.product.isPublished && offer.product.isOnSale,
      offerSaleOpen: offer.status === "ACTIVE",
      globalSalesOpen,
      productPublished: Boolean(readyVersion),
      examSetAvailable: binding.examSet.isActive && Boolean(version && binding.examVersionId === version.id && binding.versionBindingStatus === "KNOWN"),
      version: readyVersion?.manifest.examVersionId ?? "",
      price,
      requiredParts: readinessParts,
      additionalBlockers: [
        ...(!visibility && binding.examSet.isActive ? ["หมวดวิชายังไม่เผยแพร่"] : []),
        ...(binding.examSet.isActive ? [] : ["ชุดข้อสอบถูกปิดใช้งาน"]),
        ...(scope.allDisabled ? ["ปิดทุกพาร์ทในแพ็กเกจ"] : []),
        ...(demoScopeMismatch ? ["ชุดนี้ไม่อยู่ในรายการซื้อสำหรับ Demo"] : []),
        ...(isPublishedVersion ? [] : ["ชุดข้อสอบยังไม่มีเวอร์ชันที่เผยแพร่"]),
        ...(superseded ? ["รายการนี้หยุดรับคำสั่งซื้อใหม่"] : []),
        ...(version && regradedVersions.has(version.id) ? [historicalRegradeClosedMessage] : []),
        ...offerBundleSaleBlockers(offer.examSets.length),
        ...publicCatalogVisibilityBlockers(publicCandidate),
        ...priceBlocker,
      ],
      hasSuppliedExam: Boolean(readyVersion && requiredParts.length > 0 && requiredParts.every((partId) =>
        isStudentRuntimePartReady(version?.parts.find((part) => part.partId === partId)?.contentMode ?? "", readinessParts.find((part) => part.id === partId)?.questionCount ?? 0))),
    });
    return {
      product: { id: offer.product.id, code: offer.product.code, name: offer.product.name, description: offer.product.description },
      offer: {
        id: offer.id, code: offer.code, name: offer.name, description: offer.description, price, payPrice, requiredParts,
        quote: readyVersion ? offerPartQuote(readyVersion.manifest.manifestHash, requiredParts, price, payPrice) : null,
        hasClosedParts: requiredParts.length !== scope.configured.length,
        ...(primary.state === "selected" ? { isPrimary: primary.offerId === offer.id } : {}),
      },
      examSet: {
        id: binding.examSet.id,
        code: binding.examSet.code,
        name: binding.examSet.name,
        familyCode: binding.examSet.family?.code ?? binding.examSet.subject?.family?.code ?? null,
        position: binding.examSet.position,
        durationMinutes: resolvePaidDurationMinutes(binding.examSet, durationSettings),
        questionCount: readyVersion ? readinessParts.reduce((total, part) => total + part.questionCount, 0) : null,
        parts: binding.examSet.parts.filter((part) => !disabled.has(part.id))
          .sort((left, right) => left.position - right.position)
          .map((part) => ({
            id: part.id,
            title: part.title,
          })),
      },
      examVersion: readyVersion ? { id: readyVersion.manifest.examVersionId, revision: version?.revision, manifestHash: version?.manifestHash } : null,
      visibility: effectiveVisibility,
      readiness,
    };
  })));
  return { ok: true, data: projected.filter((entry) => entry !== null), globalSalesOpen };
}
