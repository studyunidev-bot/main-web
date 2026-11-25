import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  computeExamVersionManifestHash,
  computeExamVersionContentHash,
  parseExamVersionManifest,
  restoreLegacyExamVersionPartCodes,
  verifyExamVersionManifestHash,
  validatePersistedQuestionBindings,
  type ExamVersionPartSnapshot,
} from "@/components/webb/student/exam-version-contract";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { validateDraftScoringEntries } from "@/server/webb/draft-scoring-validation";
import { appendDraftContentAuthor } from "@/server/webb/draft-content-authorship";
import { adminExamPartSettingsKey, validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { computePartAwareVersionContentHash, projectExamVersionPartsForContentHash, resolvePdfDraftSourceVersionId, shouldAutoSeedPdfDraft, validatePdfVersionPart } from "@/server/webb/version-part-settings";
import { resolveOfferPartIds } from "@/server/webb/exam-set-binding-parts";

export const runtime = "nodejs";

const versionInclude = {
  questions: true,
  parts: { include: { answerSlots: true } },
  artifacts: true,
  answerKeyRevisions: true,
  scoringRevisions: true,
  reviews: { orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }] },
} satisfies Prisma.WebbExamVersionInclude;
type VersionRow = Prisma.WebbExamVersionGetPayload<{ include: typeof versionInclude }>;
type Row = Record<string, unknown>;
const record = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const records = (value: unknown): Row[] => Array.isArray(value) ? value.map(record) : [];
const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const isVersionPartSnapshots = (value: unknown): value is ExamVersionPartSnapshot[] => Array.isArray(value) && value.every((item) => {
  const part = record(item);
  return typeof part.partId === "string" && !!part.partId.trim() &&
    typeof part.partCode === "string" && !!part.partCode.trim() &&
    typeof part.title === "string" && !!part.title.trim() &&
    typeof part.ordinal === "number" && Number.isInteger(part.ordinal) && part.ordinal > 0 &&
    (part.contentMode === "pdf" || part.contentMode === "structured");
});

function assertText(value: unknown, label: string): asserts value is string {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(`${label} is required`);
}

async function readProductSet(tx: Prisma.TransactionClient, productId: string, examSetId: string) {
  const bindings = await tx.webbOfferSet.findMany({
    where: { examSetId, offer: { productId } },
    select: {
      examVersionId: true, versionBindingStatus: true,
      offer: { select: { requiredParts: true, status: true, product: { select: { isTrial: true } } } },
    },
  });
  if (!bindings.length) throw new Error("WebB Product and Exam Set relationship was not found");
  const definitions = await tx.webbExamPart.findMany({ where: { examSetId }, select: { id: true, code: true } });
  const validPartIds = new Set(definitions.map((part) => part.id));
  const requiredPartSets = bindings.flatMap(({ offer }) => {
    if (!Array.isArray(offer.requiredParts)) return [];
    const partIds = resolveOfferPartIds(offer.requiredParts, definitions);
    return partIds.length > 0 && new Set(partIds).size === partIds.length && partIds.every((id) => validPartIds.has(id))
      ? [partIds]
      : [];
  });
  if (!requiredPartSets.length) {
    throw new Error("WebB Offer required Parts do not match the Exam Set");
  }
  return { requiredPartSets, bindings };
}

async function assertProductSet(tx: Prisma.TransactionClient, productId: string, examSetId: string) {
  return (await readProductSet(tx, productId, examSetId)).requiredPartSets;
}

function parseStoredVersionManifest(version: Pick<VersionRow, "manifest" | "parts">) {
  return parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
}

async function toStoredVersion(version: VersionRow, productId: string) {
  const manifest = parseStoredVersionManifest(version);
  if (!manifest) {
    const raw = record(version.manifest);
    const pdfParts = records(raw.parts).filter((part) => part.contentMode === "pdf");
    const artifacts = records(raw.artifacts);
    if (raw.status === "published" && raw.examVersionId === version.id && raw.examSetId === version.examSetId &&
      raw.manifestHash === version.manifestHash && await verifyExamVersionManifestHash(raw)) {
      const missingPdf = pdfParts.filter((part) => !artifacts.some((artifact) => artifact.partId === part.partId));
      if (missingPdf.length) throw new Error(`Published Version ไม่มี PDF ที่อ้างอิงสำหรับ ${missingPdf.map((part) => part.title || part.partId).join(", ")}`);
    }
    throw new Error("Exam Version Manifest failed integrity verification");
  }
  if (manifest.examVersionId !== version.id || manifest.examSetId !== version.examSetId ||
    manifest.manifestHash !== version.manifestHash || !(await verifyExamVersionManifestHash(manifest))) {
    throw new Error("Exam Version Manifest failed integrity verification");
  }
  const answerRevision = version.answerKeyRevisions.find((row) => row.id === manifest.answerKeyRevisionId);
  const scoringRevision = version.scoringRevisions.find((row) => row.id === manifest.scoringRevisionId);
  const keyEntries = records(record(answerRevision?.answerKey).entries).flatMap((row) =>
    typeof row.questionId === "string" && row.value !== undefined ? [{ questionId: row.questionId, value: row.value }] : []);
  const scoringEntries = records(record(scoringRevision?.rules).entries).flatMap((row): Row[] =>
    typeof row.questionId !== "string" || typeof row.maxScore !== "number" ? []
      : typeof row.algorithm === "string" && typeof row.algorithmVersion === "number"
        ? [{ questionId: row.questionId, algorithm: row.algorithm, algorithmVersion: row.algorithmVersion,
          maxScore: row.maxScore, ...(row.config !== undefined ? { config: row.config } : {}),
          ...(typeof row.categoryId === "string" ? { categoryId: row.categoryId } : {}) }]
        : ["single", "multiple", "linked"].includes(String(row.responseType)) && typeof row.partialScore === "number"
          ? [{ questionId: row.questionId, responseType: row.responseType as "single" | "multiple" | "linked",
            maxScore: row.maxScore, partialScore: row.partialScore,
            ...(typeof row.categoryId === "string" ? { categoryId: row.categoryId } : {}) }]
          : []);
  const requiredPartIds = manifest.parts?.map((part) => part.partId) ?? [...new Set(manifest.questionMap.map((question) => question.partId))];
  const snapshotParts = manifest.parts ?? [];
  if (version.parts.length !== snapshotParts.length || snapshotParts.some((part) => {
    const stored = version.parts.find((row) => row.partId === part.partId);
    return !stored || (part.partCode !== undefined && stored.partCodeSnapshot !== part.partCode) || stored.titleSnapshot !== part.title ||
      stored.position !== part.ordinal || stored.contentMode.toLowerCase() !== part.contentMode;
  })) {
    if (version.status !== "DRAFT") {
      throw new Error("Exam Version Part snapshots failed integrity verification");
    }
  }
  const latestReview = version.reviews[0];
  const evidence = record(latestReview?.evidence);
  const matchingReview = latestReview?.decision.toUpperCase() === "APPROVED" &&
    evidence.manifestId === manifest.reviewManifestId && (manifest.status === "published" || evidence.manifestHash === version.manifestHash) &&
    evidence.contentHash === version.contentHash ? latestReview : undefined;
  const reviewIds = isStringList(evidence.reviewedQuestionIds) ? evidence.reviewedQuestionIds : [];
  const contentQuestions = manifest.questionMap.map((reference) => {
    const row = version.questions.find((question) => question.id === reference.questionId);
    if (!row || row.examVersionId !== version.id || row.partId !== reference.partId || row.revision !== version.revision) {
      throw new Error("Version content Question snapshot failed verification");
    }
    return { questionId: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content };
  });
  const content = answerRevision && scoringRevision ? {
    requiredPartIds,
    questions: contentQuestions,
    answerKey: { revisionId: answerRevision.id, entries: keyEntries },
    scoring: { revisionId: scoringRevision.id, entries: scoringEntries },
    ...(Array.isArray(scoringRevision.dynamicRules) ? { tgat3Rules: scoringRevision.dynamicRules as unknown[] } : {}),
    ...(manifest.contentHashVersion === 2 ? { partSettings: projectExamVersionPartsForContentHash(version.parts) } : {}),
    ...(matchingReview ? { review: {
      manifestId: manifest.reviewManifestId,
      reviewerId: matchingReview.reviewerId,
      reviewedQuestionIds: reviewIds,
      reviewedAt: typeof evidence.reviewedAt === "string" ? evidence.reviewedAt : matchingReview.createdAt.toISOString(),
    } } : {}),
  } : undefined;
  if (content && manifest.contentHash) {
    let computedContentHash = await computeExamVersionContentHash(content);
    // Older admin-save PDF Versions omitted an empty dynamicRules field when saving,
    // while the read projection includes the persisted empty array. Accept that
    // canonical legacy shape without relaxing checks for non-empty scoring rules.
    if (computedContentHash !== manifest.contentHash && Array.isArray(content.tgat3Rules) && content.tgat3Rules.length === 0) {
      const { tgat3Rules: _emptyRules, ...legacyContent } = content;
      computedContentHash = await computeExamVersionContentHash(legacyContent);
    }
    if (computedContentHash !== manifest.contentHash) {
      throw new Error("Version-scoped Answer Key/Scoring/Review hash failed verification");
    }
  }
  return {
    manifest,
    productId,
    revision: version.revision,
    contentAuthorIds: version.contentAuthorIds,
    ...(version.parentVersionId ? { parentVersionId: version.parentVersionId } : {}),
    createdAt: version.createdAt.toISOString(),
    updatedAt: version.updatedAt.toISOString(),
    partCategories: Object.fromEntries(version.parts.map((part) => {
      const settings = validateAdminExamPartSettings(part.metadataSnapshot);
      return [part.partId, settings?.categories || []];
    })),
    ...(content ? { content } : {}),
  };
}

async function storedRows(examSetId: string, productId: string, expectedVersionId?: string) {
  const { bindings, requiredPartSets } = await readProductSet(webbPrisma, productId, examSetId);
  const rows = await webbPrisma.webbExamVersion.findMany({
    where: { examSetId }, include: versionInclude, orderBy: { revision: "asc" },
  });
  if (expectedVersionId && !rows.some((row) => row.id === expectedVersionId)) {
    throw new Error(`Saved Exam Version ${expectedVersionId} was not found in Exam Set ${examSetId}`);
  }
  const activeBindings = bindings.filter((binding) => binding.offer.status === "ACTIVE");
  const activeVersionIds = new Set<string>();
  const currentTrial = activeBindings.some((binding) => binding.offer.product.isTrial)
    ? rows.findLast((row) => row.status === "DRAFT" || row.status === "PUBLISHED")
    : undefined;
  if (currentTrial) activeVersionIds.add(currentTrial.id);
  for (const binding of activeBindings) {
    if ((!binding.offer.product.isTrial || !currentTrial) && binding.examVersionId && binding.versionBindingStatus === "KNOWN") {
      activeVersionIds.add(binding.examVersionId);
    }
  }
  const coversProduct = (row: VersionRow) => {
    const versionParts = row.parts.map((part) => part.partId);
    const snapshot = parseExamVersionManifest(row.manifest);
    const partIds = versionParts.length ? versionParts : snapshot?.parts?.map((part) => part.partId) ?? [];
    return requiredPartSets.some((requiredPartIds) => requiredPartIds.every((partId) => partIds.includes(partId)));
  };
  const productRows = rows.filter((row) => coversProduct(row) || activeVersionIds.has(row.id));
  if (expectedVersionId && !rows.some((row) => row.id === expectedVersionId && coversProduct(row))) {
    throw new Error(`Saved Exam Version ${expectedVersionId} does not cover Product ${productId}'s required Parts`);
  }
  const settled = await Promise.allSettled(productRows.map(async (row) => {
    if (!coversProduct(row)) throw new Error("เวอร์ชันมีพาร์ทไม่ครบตามที่กำหนดไว้");
    return toStoredVersion(row, productId);
  }));
  if (expectedVersionId) {
    const index = productRows.findIndex((row) => row.id === expectedVersionId);
    const result = settled[index];
    if (result?.status === "rejected") {
      const reason = result.reason instanceof Error ? result.reason.message : "unknown integrity error";
      throw new Error(`Saved Exam Version ${expectedVersionId} failed read-back verification: ${reason}`);
    }
  }
  const invalidVersions = settled.flatMap((res, i) => {
    if (res.status === "fulfilled") return [];
    console.warn(`[WebB Exam Version] Skipping unverified version ${productRows[i]?.id}:`, res.reason);
    return [{ id: productRows[i].id, revision: productRows[i].revision, isActive: activeVersionIds.has(productRows[i].id),
      reason: res.reason instanceof Error ? res.reason.message : "Integrity verification failed" }];
  });
  return { versions: settled.flatMap((res) => res.status === "fulfilled" ? [res.value] : []), invalidVersions };
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const query = new URL(request.url).searchParams;
  const examSetId = query.get("examSetId") || "";
  const productId = query.get("productId") || "";
  const expectedVersionId = query.get("versionId") || undefined;
  if (!examSetId || !productId) return Response.json({ ok: false, error: "Product and Exam Set IDs are required" }, { status: 400 });
  try {
    const { versions, invalidVersions } = await storedRows(examSetId, productId, expectedVersionId);
    return Response.json({ ok: true, data: versions, invalidVersions, currentUserId: access.userId });
  }
  catch (error) {
    console.error("[WebB Exam Version] Read failed", error);
    if (error instanceof Error && error.message === "WebB Product and Exam Set relationship was not found") {
      return Response.json({ ok: false, error: "Product and Exam Set are not linked in the WebB catalog" }, { status: 409 });
    }
    if (error instanceof Error && /required Parts/.test(error.message)) {
      return Response.json({ ok: false, error: "The Product required Parts do not match its Exam Set" }, { status: 422 });
    }
    const diagnostic = process.env.NODE_ENV === "production" || !(error instanceof Error)
      ? ""
      : `: ${error.message}`;
    return Response.json({ ok: false, error: `Unable to load WebB Exam Versions${diagnostic}` }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = record(await request.json().catch(() => null));
  const productId = body.productId;
  const examSetId = body.examSetId;
  const versionLabel = body.versionLabel;
  const sourceVersionId = typeof body.sourceVersionId === "string" ? body.sourceVersionId.trim() || undefined : undefined;
  try {
    assertText(productId, "Product ID"); assertText(examSetId, "Exam Set ID"); assertText(versionLabel, "Version label");
    const created = await webbPrisma.$transaction(async (tx) => {
      const productRequiredPartSets = await assertProductSet(tx, productId, examSetId);
      const suppliedParts = body.parts === undefined ? undefined : isVersionPartSnapshots(body.parts) ? body.parts : null;
      if (body.parts !== undefined && !suppliedParts) throw new TypeError("Version Parts are invalid");
      const autoSeedPdf = productRequiredPartSets.some((requiredPartIds) => shouldAutoSeedPdfDraft({
        sourceVersionId, requiredPartIds, parts: suppliedParts ?? undefined,
      }));
      const currentBindings = autoSeedPdf ? await tx.webbOfferSet.findMany({
        where: { examSetId, offer: { productId } },
        select: { examVersionId: true, versionBindingStatus: true, examVersion: { select: { status: true } } },
      }) : null;
      const autoSeedSourceVersionId = resolvePdfDraftSourceVersionId(autoSeedPdf, currentBindings?.map((binding) => ({
        examVersionId: binding.examVersionId,
        versionBindingStatus: binding.versionBindingStatus,
        examVersionStatus: binding.examVersion?.status ?? null,
      })));
      const parentSourceVersionId = sourceVersionId ?? autoSeedSourceVersionId;
      const parent = parentSourceVersionId ? await tx.webbExamVersion.findUnique({
        where: { id: parentSourceVersionId }, include: versionInclude,
      }) : null;
      if (parentSourceVersionId && (!parent || parent.status !== "PUBLISHED" || parent.examSetId !== examSetId)) {
        throw new Error("Revision source must be a Published Version of the same Exam Set");
      }
      if (parent) {
        const parentManifest = parseStoredVersionManifest(parent);
        if (!parentManifest || parentManifest.status !== "published" || parentManifest.examVersionId !== parent.id ||
          parentManifest.examSetId !== parent.examSetId || parentManifest.manifestHash !== parent.manifestHash ||
          parent.answerKeyRevisionId !== parentManifest.answerKeyRevisionId || parent.scoringRevisionId !== parentManifest.scoringRevisionId ||
          !(await verifyExamVersionManifestHash(parentManifest))) throw new Error("Published parent Manifest failed integrity verification");
        if (validatePersistedQuestionBindings(parentManifest.questionMap, parent.questions, parent.id, parent.revision).length) {
          throw new Error("Published parent Question snapshot is incomplete");
        }
      }
      const last = await tx.webbExamVersion.findFirst({ where: { examSetId }, orderBy: { revision: "desc" }, select: { revision: true } });
      const revision = (last?.revision ?? 0) + 1;
      const id = randomUUID();
      const parentManifest = parent ? parseStoredVersionManifest(parent) : null;
      const sourceParts = autoSeedPdf ? suppliedParts ?? undefined : parent ? parentManifest?.parts : suppliedParts ?? undefined;
      const partDefinitions = sourceParts?.length ? await tx.webbExamPart.findMany({
        where: { examSetId, id: { in: [...new Set(sourceParts.map((part) => part.partId))] } },
      }) : [];
      const requestedParts: ExamVersionPartSnapshot[] | undefined = sourceParts?.map((part) => {
        const partCode = part.partCode ?? partDefinitions.find((definition) => definition.id === part.partId)?.code;
        if (!partCode) throw new TypeError(`Version Part ${part.partId} is missing its Part Code`);
        return { ...part, partCode };
      });
      if (requestedParts) {
        if (partDefinitions.length !== requestedParts.length || new Set(requestedParts.map((part) => part.partId)).size !== requestedParts.length ||
          requestedParts.some((part) => {
            const definition = partDefinitions.find((candidate) => candidate.id === part.partId);
            return !definition || definition.code !== part.partCode || definition.position !== part.ordinal;
          }) || !productRequiredPartSets.some((requiredPartIds) => requestedParts.length === requiredPartIds.length &&
            requestedParts.every((part) => requiredPartIds.includes(part.partId)))) {
          throw new TypeError("Version Parts must match the Product's required Parts and reference existing Parts in this Exam Set");
        }
      } else if (productRequiredPartSets.some((requiredPartIds) => requiredPartIds.length > 0)) {
        throw new TypeError("Version Parts are required for this Product");
      }
      const partSettings = await Promise.all((requestedParts || []).map(async (part) => {
        const stored = await tx.webbSystemSetting.findUnique({
          where: { settingKey: adminExamPartSettingsKey(examSetId, part.partId) },
          select: { value: true },
        });
        if (!stored) {
          if (autoSeedPdf) throw new TypeError(`Saved settings are required for PDF Version Part ${part.partId}`);
          return parent?.parts.find((row) => row.partId === part.partId)?.metadataSnapshot ?? null;
        }
        const parsed = validateAdminExamPartSettings(stored.value);
        if (!parsed) throw new TypeError(`Invalid saved settings for Version Part ${part.partId}`);
        return parsed;
      }));
      const slotsByPart = (requestedParts || []).map((part, index) => {
        const settings = partSettings[index] && validateAdminExamPartSettings(partSettings[index]);
        if (!autoSeedPdf || part.contentMode !== "pdf" || !settings) return [];
        return (settings.answers || []).map((answer, answerIndex) => ({
          slotKey: `${part.partId}:slot-${answerIndex + 1}`,
          ordinal: answerIndex + 1,
          responseType: answer.type || settings.responseMode,
        }));
      });
      if (autoSeedPdf) {
        for (const [index, part] of (requestedParts || []).entries()) {
          const issues = validatePdfVersionPart({
            partId: part.partId,
            contentMode: "PDF",
            metadataSnapshot: partSettings[index],
            answerSlots: slotsByPart[index],
          });
          if (issues.length) throw new TypeError(`PDF Version Part ${part.partId} is incomplete: ${issues.join(", ")}`);
        }
      }
      const partSettingsForHash = (requestedParts || []).map((part, index) => ({
        partId: part.partId,
        contentMode: part.contentMode.toUpperCase(),
        metadataSnapshot: partSettings[index],
        answerSlots: slotsByPart[index],
      }));
      const sourceQuestionRefs = autoSeedPdf ? [] : parentManifest?.questionMap ?? [];
      const questionMap = sourceQuestionRefs.map((question) => ({
        ...question, questionId: `${id}:${question.partId}:${question.ordinal}`,
      }));
      let clonedContent: {
        requiredPartIds: string[];
        questions: { questionId: string; partId: string; ordinal: number; content: unknown }[];
        answerKey: { revisionId: string; entries: Row[] };
        scoring: { revisionId: string; entries: Row[] };
        tgat3Rules?: unknown[];
        partSettings?: typeof partSettingsForHash;
      } | undefined;
      let parentAnswerKey: VersionRow["answerKeyRevisions"][number] | undefined;
      let parentScoring: VersionRow["scoringRevisions"][number] | undefined;
      if (parent && parentManifest) {
        parentAnswerKey = parent.answerKeyRevisions.find((row) => row.id === parentManifest.answerKeyRevisionId);
        parentScoring = parent.scoringRevisions.find((row) => row.id === parentManifest.scoringRevisionId);
        if (!parentAnswerKey || !parentScoring || parentAnswerKey.examVersionId !== parent.id || parentScoring.examVersionId !== parent.id) {
          throw new Error("Published parent Answer Key or Scoring Revision is incomplete");
        }
        const questionIdMap = new Map(sourceQuestionRefs.map((question, index) => [question.questionId, questionMap[index]?.questionId]));
        const parentQuestionById = new Map(parent.questions.map((question) => [question.id, question]));
        const clonedQuestions = sourceQuestionRefs.map((question, index) => {
          const existing = parentQuestionById.get(question.questionId);
          const next = questionMap[index];
          if (!existing || !next || existing.examVersionId !== parent.id || existing.partId !== question.partId || existing.revision !== parent.revision) {
            throw new Error("Published parent Question snapshot is incomplete");
          }
          return { questionId: next.questionId, partId: next.partId, ordinal: next.ordinal, content: existing.content };
        });
        const sourceQuestionIds = new Set(sourceQuestionRefs.map((question) => question.questionId));
        const remapEntries = (entries: Row[], label: string): Row[] => entries
          .filter((entry) => typeof entry.questionId === "string" && sourceQuestionIds.has(entry.questionId))
          .map((entry): Row => {
          const nextQuestionId = typeof entry.questionId === "string" ? questionIdMap.get(entry.questionId) : undefined;
          if (!nextQuestionId) throw new Error(`Published parent ${label} Question snapshot is incomplete`);
          return { ...entry, questionId: nextQuestionId };
        });
        const answerEntries = remapEntries(records(record(parentAnswerKey.answerKey).entries), "Answer Key");
        const scoringEntries = remapEntries(records(record(parentScoring.rules).entries), "Scoring");
        const questionCount = sourceQuestionRefs.length;
        if (answerEntries.length !== questionCount || new Set(answerEntries.map((entry) => entry.questionId)).size !== questionCount ||
          answerEntries.some((entry) => entry.value === undefined || (typeof entry.value === "string" && !entry.value.trim())) ||
          scoringEntries.length !== questionCount || new Set(scoringEntries.map((entry) => entry.questionId)).size !== questionCount ||
          scoringEntries.some((entry) => typeof entry.maxScore !== "number" || entry.maxScore <= 0 ||
            !(typeof entry.algorithm === "string" && entry.algorithmVersion === 1 ||
              typeof entry.partialScore === "number" && entry.partialScore >= 0 && entry.partialScore <= entry.maxScore))) {
          throw new Error("Published parent Answer Key or Scoring snapshot is incomplete");
        }
        validateDraftScoringEntries(clonedQuestions.map((question) => ({
          id: question.questionId, partId: question.partId, ordinal: question.ordinal, content: question.content,
        })), answerEntries, scoringEntries);
        clonedContent = {
          requiredPartIds: autoSeedPdf ? requestedParts?.map((part) => part.partId) ?? [] : [...new Set(sourceQuestionRefs.map((question) => question.partId))],
          questions: clonedQuestions,
          answerKey: { revisionId: `key:${id}`, entries: answerEntries },
          scoring: { revisionId: `scoring:${id}`, entries: scoringEntries },
          ...(autoSeedPdf ? { tgat3Rules: [] } : Array.isArray(parentScoring.dynamicRules) ? { tgat3Rules: parentScoring.dynamicRules as unknown[] } : {}),
          ...(autoSeedPdf ? { partSettings: partSettingsForHash } : {}),
        };
      }
      const payload = {
        schemaVersion: 1 as const,
        canonicalizationAlgorithm: "WEBB-CJSON-1" as const,
        examVersionId: id,
        examSetId,
        versionLabel: String(versionLabel).trim(),
        status: "draft" as const,
        artifacts: autoSeedPdf ? [] : parentManifest?.artifacts ?? [],
        questionMap,
        ...(requestedParts ? { parts: requestedParts } : {}),
        ...(autoSeedPdf ? { contentHashVersion: 2 as const } : {}),
        answerKeyRevisionId: `key:${id}`,
        scoringRevisionId: `scoring:${id}`,
        reviewManifestId: `review:${id}`,
        ...(clonedContent ? { contentHash: await computeExamVersionContentHash(clonedContent) } : {}),
      };
      const manifestHash = await computeExamVersionManifestHash(payload);
      const manifest = parseExamVersionManifest({ ...payload, manifestHash });
      if (!manifest) throw new Error("Unable to create a valid Draft Manifest");
      const contentHash = clonedContent ? manifest.contentHash! : await computeExamVersionManifestHash({
        requiredPartIds: [],
        answerKey: { revisionId: manifest.answerKeyRevisionId, entries: [] },
        scoring: { revisionId: manifest.scoringRevisionId, entries: [] },
      });
      const saved = await tx.webbExamVersion.create({ data: {
        id, examSetId, revision, status: "DRAFT", parentVersionId: parent?.id,
        contentAuthorIds: autoSeedPdf ? [...new Set([...(parent?.contentAuthorIds ?? []), access.userId])] : parent?.contentAuthorIds ?? [],
        manifest: manifest as unknown as Prisma.InputJsonObject, manifestHash,
        contentHash, canonicalization: "WEBB-CJSON-1",
      } });
      const versionPartIdByPartId = new Map<string, string>();
      if (requestedParts?.length) {
        const versionParts = requestedParts.map((part, index) => {
          const id = randomUUID();
          versionPartIdByPartId.set(part.partId, id);
          return {
            id, examVersionId: saved.id, partId: part.partId, partCodeSnapshot: part.partCode!,
            titleSnapshot: part.title, position: part.ordinal,
            contentMode: part.contentMode === "pdf" ? "PDF" as const : "STRUCTURED" as const,
            metadataSnapshot: (partSettings[index] ?? undefined) as Prisma.InputJsonValue | undefined,
          };
        });
        await tx.webbExamVersionPart.createMany({ data: versionParts });
        const answerSlots = requestedParts.flatMap((part, index) => slotsByPart[index].map((slot) => ({
          id: randomUUID(), examVersionId: saved.id, partId: part.partId,
          slotKey: slot.slotKey, ordinal: slot.ordinal, responseType: slot.responseType,
        })));
        if (answerSlots.length) await tx.webbExamAnswerSlot.createMany({ data: answerSlots });
      }
      if (parent) {
        if (!autoSeedPdf) {
          const artifacts = parent.artifacts.filter((artifact) => manifest.artifacts.some((ref) => ref.id === artifact.artifactId));
          if (artifacts.length !== manifest.artifacts.length) throw new Error("Published parent Artifact reference is incomplete");
          if (artifacts.length) await tx.webbExamVersionArtifact.createMany({ data: artifacts.map((artifact) => ({
            examVersionId: id, artifactId: artifact.artifactId, partId: artifact.partId,
            versionPartId: artifact.partId ? versionPartIdByPartId.get(artifact.partId) ?? null : null,
            objectKey: artifact.objectKey, objectVersion: artifact.objectVersion,
            sha256: artifact.sha256, byteLength: artifact.byteLength, mediaType: artifact.mediaType,
          })) });
        }
        const questionById = new Map(parent.questions.map((question) => [question.id, question]));
        const questionRows = sourceQuestionRefs.map((oldQuestion, index) => {
          const old = questionById.get(oldQuestion.questionId);
          const next = questionMap[index];
          if (!old || old.examVersionId !== parent.id || old.partId !== oldQuestion.partId || old.revision !== parent.revision || !next) {
            throw new Error("Published parent Question snapshot is incomplete");
          }
          return { id: next.questionId, examVersionId: id, partId: next.partId,
            versionPartId: versionPartIdByPartId.get(next.partId) ?? null,
            questionKey: `${next.partId}:${next.ordinal}`, revision, content: old.content as Prisma.InputJsonValue };
        });
        if (questionRows.length) await tx.webbExamQuestion.createMany({ data: questionRows });
        const answerKey = { entries: clonedContent!.answerKey.entries } as Prisma.InputJsonObject;
        const scoringRules = { entries: clonedContent!.scoring.entries } as Prisma.InputJsonObject;
        await tx.webbAnswerKeyRevision.create({ data: {
          id: manifest.answerKeyRevisionId, examVersionId: id, revision,
          answerKey, contentHash: await computeExamVersionManifestHash(answerKey),
        } });
        await tx.webbScoringRevision.create({ data: {
          id: manifest.scoringRevisionId, examVersionId: id, revision,
          rules: scoringRules,
          ...(clonedContent!.tgat3Rules ? { dynamicRules: clonedContent!.tgat3Rules as Prisma.InputJsonValue } : {}),
          contentHash: await computeExamVersionManifestHash({ rules: scoringRules, dynamicRules: clonedContent!.tgat3Rules ?? null }),
        } });
        await tx.webbExamVersion.update({ where: { id }, data: {
          answerKeyRevisionId: manifest.answerKeyRevisionId, scoringRevisionId: manifest.scoringRevisionId,
        } });
      }
      return tx.webbExamVersion.findUniqueOrThrow({ where: { id: saved.id }, include: versionInclude });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: await toStoredVersion(created, productId) }, { status: 201 });
  } catch (error) {
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof Error && /Revision source|verified current Published Version binding|parent Manifest|parent Artifact|parent Question|parent Answer Key|parent Scoring|Product and Exam Set/.test(error.message)) {
      return Response.json({ ok: false, error: error.message }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "Exam Version revision conflict; reload and retry" }, { status: 409 });
    }
    console.error("[WebB Exam Version] Draft creation failed", error);
    const diagnostic = process.env.NODE_ENV === "production" || !(error instanceof Error)
      ? ""
      : `: ${error.message}`;
    return Response.json({ ok: false, error: `Unable to create WebB Exam Version${diagnostic}` }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const body = record(await request.json().catch(() => null));
  const action = body.action;
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  try {
    if (action === "rename") {
      const examVersionId = body.examVersionId;
      const productId = body.productId;
      const versionLabel = body.versionLabel;
      assertText(examVersionId, "Exam Version ID"); assertText(productId, "Product ID"); assertText(versionLabel, "Version label");
      const updated = await webbPrisma.$transaction(async (tx) => {
        const current = await tx.webbExamVersion.findUnique({ where: { id: examVersionId }, include: versionInclude });
        if (!current) throw new Error("Exam Version was not found");
        if (current.status !== "DRAFT") throw new Error("Published Version cannot be edited in place");
        await assertProductSet(tx, productId, current.examSetId);
        const currentManifest = parseStoredVersionManifest(current);
        if (!currentManifest || !(await verifyExamVersionManifestHash(currentManifest))) throw new Error("Draft Manifest Hash verification failed");
        const candidate = { ...currentManifest, versionLabel: String(versionLabel).trim() };
        const manifestHash = await computeExamVersionManifestHash(candidate);
        const manifest = parseExamVersionManifest({ ...candidate, manifestHash });
        if (!manifest) throw new Error("Draft Manifest is invalid");
        await tx.webbExamVersion.update({ where: { id: current.id }, data: {
          manifest: manifest as unknown as Prisma.InputJsonObject, manifestHash,
        } });
        return tx.webbExamVersion.findUniqueOrThrow({ where: { id: current.id }, include: versionInclude });
      }, { isolationLevel: "Serializable" });
      return Response.json({ ok: true, data: await toStoredVersion(updated, String(productId)) });
    }

    if (action !== "save-content") return Response.json({ ok: false, error: "Unsupported Exam Version action" }, { status: 400 });
    const submitted = record(body.record);
    const manifest = parseExamVersionManifest(submitted.manifest);
    const productId = submitted.productId;
    const contentInput = record(submitted.content);
    assertText(productId, "Product ID");
    if (!manifest || !await verifyExamVersionManifestHash(manifest)) throw new TypeError("Manifest Hash verification failed");
    const requiredPartIds = manifest.contentHashVersion === 2
      ? manifest.parts?.map((part) => part.partId)
      : contentInput.requiredPartIds;
    const answerKeyInput = record(contentInput.answerKey);
    const scoringInput = record(contentInput.scoring);
    const answerEntries = records(answerKeyInput.entries);
    const scoringEntries = records(scoringInput.entries);
    if (contentInput.review !== undefined) throw new TypeError("Review decisions must use the WebB Review Lifecycle API");
    const questionIds = new Set(manifest.questionMap.map((question) => question.questionId));
    const checkEntries = (entries: Row[], field: string) => {
      const ids = entries.map((entry) => entry.questionId);
      if (ids.some((id) => typeof id !== "string" || !questionIds.has(id)) || new Set(ids).size !== ids.length) {
        throw new TypeError(`${field} Question IDs do not match the Version`);
      }
    };
    if (!isStringList(requiredPartIds) || new Set(requiredPartIds).size !== requiredPartIds.length ||
      requiredPartIds.some((part) => !part.trim()) || manifest.questionMap.some((question) => !requiredPartIds.includes(question.partId))) {
      throw new TypeError("Required Parts are invalid or do not match the Question Map");
    }
    checkEntries(answerEntries, "Answer Key"); checkEntries(scoringEntries, "Scoring");
    if (answerKeyInput.revisionId !== manifest.answerKeyRevisionId || scoringInput.revisionId !== manifest.scoringRevisionId) {
      throw new TypeError("Answer Key or Scoring Revision does not match the Manifest");
    }
    if (!Number.isInteger(submitted.revision) || (submitted.revision as number) < 1) throw new TypeError("Draft Version revision is invalid");
    const persistedQuestions = await webbPrisma.webbExamQuestion.findMany({ where: { examVersionId: manifest.examVersionId } });
    const questionBindingIssues = validatePersistedQuestionBindings(manifest.questionMap, persistedQuestions, manifest.examVersionId, submitted.revision as number);
    if (questionBindingIssues.length) throw new TypeError(`Persisted authored Question records are required: ${questionBindingIssues.join(", ")}`);
    const questions = manifest.questionMap.map((reference) => {
      const row = persistedQuestions.find((question) => question.id === reference.questionId)!;
      return { questionId: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content };
    });
    const partSettingsForContent = manifest.contentHashVersion === 2
      ? projectExamVersionPartsForContentHash(await webbPrisma.webbExamVersionPart.findMany({
        where: { examVersionId: manifest.examVersionId }, include: { answerSlots: true },
      }))
      : undefined;
    if (manifest.contentHashVersion === 2 && (!manifest.parts || partSettingsForContent?.length !== manifest.parts.length)) {
      throw new TypeError("Part-aware content snapshots do not match the Version Parts");
    }
    const content = {
      requiredPartIds,
      questions,
      answerKey: { revisionId: manifest.answerKeyRevisionId, entries: answerEntries },
      scoring: { revisionId: manifest.scoringRevisionId, entries: scoringEntries },
      ...(Array.isArray(contentInput.tgat3Rules) ? { tgat3Rules: contentInput.tgat3Rules } : {}),
    };
    const contentHash = manifest.contentHashVersion === 2
      ? await computePartAwareVersionContentHash({
        requiredPartIds: requiredPartIds as string[], questions,
        answerEntries, scoringEntries,
        ...(Array.isArray(contentInput.tgat3Rules) ? { tgat3Rules: contentInput.tgat3Rules } : {}),
        parts: partSettingsForContent || [],
      })
      : await computeExamVersionContentHash(content);
    const manifestPayload = { ...manifest, contentHash };
    const finalManifestHash = await computeExamVersionManifestHash(manifestPayload);
    const finalManifest = parseExamVersionManifest({ ...manifestPayload, manifestHash: finalManifestHash });
    if (!finalManifest) throw new TypeError("Version Manifest failed Contract validation");
    const storage = createDevelopmentExamArtifactStorage();
    const storedArtifacts = await Promise.all(finalManifest.artifacts.map(async (artifact) => {
      const file = await storage.read(artifact);
      if (!file) throw new TypeError(`Artifact ${artifact.id} is missing or failed SHA-256 verification`);
      return { artifact, byteLength: BigInt(file.size) };
    }));

    const updated = await webbPrisma.$transaction(async (tx) => {
      await assertProductSet(tx, String(productId), finalManifest.examSetId);
      const current = await tx.webbExamVersion.findUnique({ where: { id: finalManifest.examVersionId }, include: versionInclude });
      if (!current) throw new Error("Exam Version was not found");
      const latestReview = current.reviews[0];
      const latestReviewEvidence = record(latestReview?.evidence);
      const currentHasApproval = current.status === "IN_REVIEW" && latestReview?.decision.toUpperCase() === "APPROVED" &&
        latestReviewEvidence.manifestId === finalManifest.reviewManifestId &&
        latestReviewEvidence.manifestHash === current.manifestHash && latestReviewEvidence.contentHash === current.contentHash;
      if (current.status !== "DRAFT" && !currentHasApproval) throw new Error("Submitted Version content cannot be edited during Review");
      if (current.examSetId !== finalManifest.examSetId || current.revision !== submitted.revision || current.parentVersionId !== (submitted.parentVersionId || null)) {
        throw new Error("Draft identity, revision, or parent Version changed");
      }
      const questionBindingIssues = validatePersistedQuestionBindings(
        finalManifest.questionMap,
        current.questions,
        current.id,
        current.revision,
      );
      if (questionBindingIssues.length) {
        throw new TypeError(`Persisted authored Question records are required: ${questionBindingIssues.join(", ")}`);
      }
      const currentQuestions = finalManifest.questionMap.map((reference) => {
        const row = current.questions.find((question) => question.id === reference.questionId)!;
        return { questionId: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content };
      });
      const scoringByQuestion = new Map(scoringEntries.map((entry) => [String(entry.questionId), entry]));
      for (const question of currentQuestions) {
        const part = current.parts.find((candidate) => candidate.partId === question.partId);
        const categories = validateAdminExamPartSettings(part?.metadataSnapshot)?.categories || [];
        const categoryId = scoringByQuestion.get(question.questionId)?.categoryId;
        if (categories.length && (typeof categoryId !== "string" || !categories.some((category) => category.id === categoryId))) {
          throw new TypeError(`Question ${question.questionId} must be assigned to a valid scoring category`);
        }
        if (!categories.length && categoryId !== undefined) {
          throw new TypeError(`Question ${question.questionId} references a category that is not configured for its Part`);
        }
      }
      validateDraftScoringEntries(currentQuestions.map((question) => ({
        id: question.questionId, partId: question.partId, ordinal: question.ordinal, content: question.content,
      })), answerEntries, scoringEntries);
      const currentContentHash = record(current.manifest).contentHashVersion === 2
        ? await computePartAwareVersionContentHash({
          requiredPartIds: (finalManifest.parts || []).map((part) => part.partId),
          questions: currentQuestions,
          answerEntries,
          scoringEntries,
          ...(Array.isArray(contentInput.tgat3Rules) ? { tgat3Rules: contentInput.tgat3Rules } : {}),
          parts: current.parts,
        })
        : await computeExamVersionContentHash({
          requiredPartIds: requiredPartIds as string[], questions: currentQuestions,
          answerKey: { entries: answerEntries }, scoring: { entries: scoringEntries },
          ...(Array.isArray(contentInput.tgat3Rules) ? { tgat3Rules: contentInput.tgat3Rules } : {}),
        });
      if (currentContentHash !== contentHash) throw new Error("Draft Question snapshot changed during save");
      if (current.answerKeyRevisionId && current.answerKeyRevisionId !== finalManifest.answerKeyRevisionId) throw new TypeError("Answer Key Revision is immutable for this Draft");
      if (current.scoringRevisionId && current.scoringRevisionId !== finalManifest.scoringRevisionId) throw new TypeError("Scoring Revision is immutable for this Draft");

      const manifestParts = finalManifest.parts ?? [];
      if (current.parts.length !== manifestParts.length || manifestParts.some((part) => {
        const stored = current.parts.find((row) => row.partId === part.partId);
        return !stored || stored.partCodeSnapshot !== part.partCode || stored.titleSnapshot !== part.title ||
          stored.position !== part.ordinal || stored.contentMode.toLowerCase() !== part.contentMode;
      })) throw new TypeError("Version Part snapshots are immutable for this Draft; create a new Draft revision");

      if (current.contentHash !== contentHash) await appendDraftContentAuthor(tx, current.id, access.userId);

      const invalidatesApproval = currentHasApproval &&
        (current.manifestHash !== finalManifest.manifestHash || current.contentHash !== contentHash);

      await tx.webbExamVersionArtifact.deleteMany({ where: { examVersionId: current.id } });
      if (storedArtifacts.length) await tx.webbExamVersionArtifact.createMany({ data: storedArtifacts.map(({ artifact, byteLength }) => ({
        examVersionId: current.id, artifactId: artifact.id, partId: artifact.partId,
        versionPartId: current.parts.find((part) => part.partId === artifact.partId)?.id ?? null,
        objectKey: artifact.objectKey, objectVersion: artifact.objectVersion, sha256: artifact.sha256,
        byteLength, mediaType: "application/pdf",
      })) });

      const answerKey = { entries: answerEntries } as Prisma.InputJsonObject;
      const scoringRules = { entries: scoringEntries } as Prisma.InputJsonObject;
      const answerHash = await computeExamVersionManifestHash(answerKey);
      const scoringHash = await computeExamVersionManifestHash({ rules: scoringRules, dynamicRules: content.tgat3Rules ?? null });
      await tx.webbAnswerKeyRevision.upsert({
        where: { examVersionId_revision: { examVersionId: current.id, revision: current.revision } },
        create: { id: finalManifest.answerKeyRevisionId, examVersionId: current.id, revision: current.revision, answerKey, contentHash: answerHash },
        update: { answerKey, contentHash: answerHash },
      });
      await tx.webbScoringRevision.upsert({
        where: { examVersionId_revision: { examVersionId: current.id, revision: current.revision } },
        create: { id: finalManifest.scoringRevisionId, examVersionId: current.id, revision: current.revision,
          rules: scoringRules, dynamicRules: content.tgat3Rules as Prisma.InputJsonValue | undefined, contentHash: scoringHash },
        update: { rules: scoringRules, dynamicRules: content.tgat3Rules as Prisma.InputJsonValue | undefined, contentHash: scoringHash },
      });
      await tx.webbExamVersion.update({ where: { id: current.id }, data: {
        manifest: finalManifest as unknown as Prisma.InputJsonObject,
        manifestHash: finalManifest.manifestHash,
        contentHash,
        ...(invalidatesApproval ? { status: "DRAFT" } : {}),
        canonicalization: finalManifest.canonicalizationAlgorithm ?? "WEBB-CJSON-1",
        answerKeyRevisionId: finalManifest.answerKeyRevisionId,
        scoringRevisionId: finalManifest.scoringRevisionId,
      } });
      if (invalidatesApproval) await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "WEBB_EXAM_REVIEW_APPROVAL_INVALIDATED", target: current.id,
      } });
      return tx.webbExamVersion.findUniqueOrThrow({ where: { id: current.id }, include: versionInclude });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: await toStoredVersion(updated, String(productId)) });
  } catch (error) {
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof Error && /not found|cannot be edited in place|Submitted Version content cannot be edited during Review|identity, revision, or parent/.test(error.message)) {
      return Response.json({ ok: false, error: error.message }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "Draft Version revision conflict; reload and retry" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "Unable to persist WebB Exam Version" }, { status: 503 });
  }
}
