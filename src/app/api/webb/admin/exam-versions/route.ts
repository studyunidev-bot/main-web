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

export const runtime = "nodejs";

const versionInclude = {
  questions: true,
  parts: true,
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

async function assertProductSet(tx: Prisma.TransactionClient, productId: string, examSetId: string) {
  const binding = await tx.webbOfferSet.findFirst({
    where: { examSetId, offer: { productId } },
    select: { examSetId: true, offer: { select: { requiredParts: true } } },
  });
  if (!binding) throw new Error("WebB Product and Exam Set relationship was not found");
  if (!Array.isArray(binding.offer.requiredParts) || !binding.offer.requiredParts.every((part) => typeof part === "string" && part.trim())) {
    throw new Error("WebB Offer required Parts are invalid");
  }
  const requiredParts = binding.offer.requiredParts as string[];
  const definitions = await tx.webbExamPart.findMany({ where: { examSetId }, select: { id: true, code: true } });
  const requiredPartIds = requiredParts.map((required) =>
    definitions.find((part) => part.id === required || part.code === required)?.id,
  );
  if (new Set(requiredParts).size !== requiredParts.length || requiredPartIds.some((id) => !id) ||
    new Set(requiredPartIds).size !== requiredPartIds.length) {
    throw new Error("WebB Offer required Parts do not match the Exam Set");
  }
  return requiredPartIds as string[];
}

function parseStoredVersionManifest(version: Pick<VersionRow, "manifest" | "parts">) {
  return parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
}

async function toStoredVersion(version: VersionRow, productId: string) {
  const manifest = parseStoredVersionManifest(version);
  if (!manifest || manifest.examVersionId !== version.id || manifest.examSetId !== version.examSetId ||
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
          maxScore: row.maxScore, ...(row.config !== undefined ? { config: row.config } : {}) }]
        : ["single", "multiple", "linked"].includes(String(row.responseType)) && typeof row.partialScore === "number"
          ? [{ questionId: row.questionId, responseType: row.responseType as "single" | "multiple" | "linked",
            maxScore: row.maxScore, partialScore: row.partialScore }]
          : []);
  const requiredPartIds = manifest.parts?.map((part) => part.partId) ?? [...new Set(manifest.questionMap.map((question) => question.partId))];
  const snapshotParts = manifest.parts ?? [];
  if (version.parts.length !== snapshotParts.length || snapshotParts.some((part) => {
    const stored = version.parts.find((row) => row.partId === part.partId);
    return !stored || (part.partCode !== undefined && stored.partCodeSnapshot !== part.partCode) || stored.titleSnapshot !== part.title ||
      stored.position !== part.ordinal || stored.contentMode.toLowerCase() !== part.contentMode;
  })) throw new Error("Exam Version Part snapshots failed integrity verification");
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
    ...(Array.isArray(scoringRevision.dynamicRules) ? { tgat3Rules: scoringRevision.dynamicRules as never } : {}),
    ...(matchingReview ? { review: {
      manifestId: manifest.reviewManifestId,
      reviewerId: matchingReview.reviewerId,
      reviewedQuestionIds: reviewIds,
      reviewedAt: typeof evidence.reviewedAt === "string" ? evidence.reviewedAt : matchingReview.createdAt.toISOString(),
    } } : {}),
  } : undefined;
  if (content && manifest.contentHash && await computeExamVersionContentHash(content) !== manifest.contentHash) {
    throw new Error("Version-scoped Answer Key/Scoring/Review hash failed verification");
  }
  return {
    manifest,
    productId,
    revision: version.revision,
    contentAuthorIds: version.contentAuthorIds,
    ...(version.parentVersionId ? { parentVersionId: version.parentVersionId } : {}),
    createdAt: version.createdAt.toISOString(),
    updatedAt: version.updatedAt.toISOString(),
    ...(content ? { content } : {}),
  };
}

async function storedRows(examSetId: string, productId: string) {
  const requiredPartIds = await assertProductSet(webbPrisma, productId, examSetId);
  const rows = await webbPrisma.webbExamVersion.findMany({
    where: { examSetId }, include: versionInclude, orderBy: { revision: "asc" },
  });
  const required = new Set(requiredPartIds);
  const productRows = rows.filter((row) => {
    const versionParts = row.parts.map((part) => part.partId);
    const snapshot = parseExamVersionManifest(row.manifest);
    const partIds = versionParts.length ? versionParts : snapshot?.parts?.map((part) => part.partId) ?? [];
    return partIds.length === required.size && partIds.every((partId) => required.has(partId));
  });
  return Promise.all(productRows.map((row) => toStoredVersion(row, productId)));
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const query = new URL(request.url).searchParams;
  const examSetId = query.get("examSetId") || "";
  const productId = query.get("productId") || "";
  if (!examSetId || !productId) return Response.json({ ok: false, error: "Product and Exam Set IDs are required" }, { status: 400 });
  try { return Response.json({ ok: true, data: await storedRows(examSetId, productId), currentUserId: access.userId }); }
  catch (error) {
    console.error("[WebB Exam Version] Read failed", error);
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
  const sourceVersionId = typeof body.sourceVersionId === "string" ? body.sourceVersionId : undefined;
  try {
    assertText(productId, "Product ID"); assertText(examSetId, "Exam Set ID"); assertText(versionLabel, "Version label");
    const created = await webbPrisma.$transaction(async (tx) => {
      const productRequiredPartIds = await assertProductSet(tx, productId, examSetId);
      const parent = sourceVersionId ? await tx.webbExamVersion.findUnique({
        where: { id: sourceVersionId }, include: versionInclude,
      }) : null;
      if (sourceVersionId && (!parent || parent.status !== "PUBLISHED" || parent.examSetId !== examSetId)) {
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
      if (!parent && body.parts !== undefined && !isVersionPartSnapshots(body.parts)) {
        throw new TypeError("Version Parts are invalid");
      }
      const sourceParts = parent ? parentManifest?.parts : (body.parts as ExamVersionPartSnapshot[] | undefined);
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
          }) || requestedParts.length !== productRequiredPartIds.length ||
          requestedParts.some((part) => !productRequiredPartIds.includes(part.partId))) {
          throw new TypeError("Version Parts must match the Product's required Parts and reference existing Parts in this Exam Set");
        }
      } else if (productRequiredPartIds.length) {
        throw new TypeError("Version Parts are required for this Product");
      }
      const questionMap = parentManifest?.questionMap.map((question) => ({
        ...question, questionId: `${id}:${question.partId}:${question.ordinal}`,
      })) ?? [];
      let clonedContent: {
        requiredPartIds: string[];
        questions: { questionId: string; partId: string; ordinal: number; content: unknown }[];
        answerKey: { revisionId: string; entries: Row[] };
        scoring: { revisionId: string; entries: Row[] };
        tgat3Rules?: unknown[];
      } | undefined;
      let parentAnswerKey: VersionRow["answerKeyRevisions"][number] | undefined;
      let parentScoring: VersionRow["scoringRevisions"][number] | undefined;
      if (parent && parentManifest) {
        parentAnswerKey = parent.answerKeyRevisions.find((row) => row.id === parentManifest.answerKeyRevisionId);
        parentScoring = parent.scoringRevisions.find((row) => row.id === parentManifest.scoringRevisionId);
        if (!parentAnswerKey || !parentScoring || parentAnswerKey.examVersionId !== parent.id || parentScoring.examVersionId !== parent.id) {
          throw new Error("Published parent Answer Key or Scoring Revision is incomplete");
        }
        const questionIdMap = new Map(parentManifest.questionMap.map((question, index) => [question.questionId, questionMap[index]?.questionId]));
        const parentQuestionById = new Map(parent.questions.map((question) => [question.id, question]));
        const clonedQuestions = parentManifest.questionMap.map((question, index) => {
          const existing = parentQuestionById.get(question.questionId);
          const next = questionMap[index];
          if (!existing || !next || existing.examVersionId !== parent.id || existing.partId !== question.partId || existing.revision !== parent.revision) {
            throw new Error("Published parent Question snapshot is incomplete");
          }
          return { questionId: next.questionId, partId: next.partId, ordinal: next.ordinal, content: existing.content };
        });
        const remapEntries = (entries: Row[], label: string): Row[] => entries.map((entry): Row => {
          const nextQuestionId = typeof entry.questionId === "string" ? questionIdMap.get(entry.questionId) : undefined;
          if (!nextQuestionId) throw new Error(`Published parent ${label} Question snapshot is incomplete`);
          return { ...entry, questionId: nextQuestionId };
        });
        const answerEntries = remapEntries(records(record(parentAnswerKey.answerKey).entries), "Answer Key");
        const scoringEntries = remapEntries(records(record(parentScoring.rules).entries), "Scoring");
        const questionCount = parentManifest.questionMap.length;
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
          requiredPartIds: [...new Set(parentManifest.questionMap.map((question) => question.partId))],
          questions: clonedQuestions,
          answerKey: { revisionId: `key:${id}`, entries: answerEntries },
          scoring: { revisionId: `scoring:${id}`, entries: scoringEntries },
          ...(Array.isArray(parentScoring.dynamicRules) ? { tgat3Rules: parentScoring.dynamicRules as unknown[] } : {}),
        };
      }
      const payload = {
        schemaVersion: 1 as const,
        canonicalizationAlgorithm: "WEBB-CJSON-1" as const,
        examVersionId: id,
        examSetId,
        versionLabel: String(versionLabel).trim(),
        status: "draft" as const,
        artifacts: parentManifest?.artifacts ?? [],
        questionMap,
        ...(requestedParts ? { parts: requestedParts } : {}),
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
        contentAuthorIds: parent?.contentAuthorIds ?? [],
        manifest: manifest as unknown as Prisma.InputJsonObject, manifestHash,
        contentHash, canonicalization: "WEBB-CJSON-1",
      } });
      const versionPartIdByPartId = new Map<string, string>();
      if (requestedParts?.length) {
        const settings = await Promise.all(requestedParts.map(async (part) => {
          const stored = await tx.webbSystemSetting.findUnique({
            where: { settingKey: adminExamPartSettingsKey(examSetId, part.partId) },
            select: { value: true },
          });
          if (!stored) return parent?.parts.find((row) => row.partId === part.partId)?.metadataSnapshot ?? null;
          const parsed = validateAdminExamPartSettings(stored.value);
          if (!parsed) throw new TypeError(`Invalid saved settings for Version Part ${part.partId}`);
          return parsed;
        }));
        const versionParts = requestedParts.map((part, index) => {
          const id = randomUUID();
          versionPartIdByPartId.set(part.partId, id);
          return {
            id, examVersionId: saved.id, partId: part.partId, partCodeSnapshot: part.partCode!,
            titleSnapshot: part.title, position: part.ordinal,
            contentMode: part.contentMode === "pdf" ? "PDF" as const : "STRUCTURED" as const,
            metadataSnapshot: (settings[index] ?? undefined) as Prisma.InputJsonValue | undefined,
          };
        });
        await tx.webbExamVersionPart.createMany({ data: versionParts });
      }
      if (parent) {
        const artifacts = parent.artifacts.filter((artifact) => manifest.artifacts.some((ref) => ref.id === artifact.artifactId));
        if (artifacts.length !== manifest.artifacts.length) throw new Error("Published parent Artifact reference is incomplete");
        if (artifacts.length) await tx.webbExamVersionArtifact.createMany({ data: artifacts.map((artifact) => ({
          examVersionId: id, artifactId: artifact.artifactId, partId: artifact.partId,
          versionPartId: artifact.partId ? versionPartIdByPartId.get(artifact.partId) ?? null : null,
          objectKey: artifact.objectKey, objectVersion: artifact.objectVersion,
          sha256: artifact.sha256, byteLength: artifact.byteLength, mediaType: artifact.mediaType,
        })) });
        const questionById = new Map(parent.questions.map((question) => [question.id, question]));
        const questionRows = parentManifest!.questionMap.map((oldQuestion, index) => {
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
    if (error instanceof Error && /Revision source|parent Manifest|parent Artifact|parent Question|parent Answer Key|parent Scoring|Product and Exam Set/.test(error.message)) {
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
    const requiredPartIds = contentInput.requiredPartIds;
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
    const content = {
      requiredPartIds,
      questions,
      answerKey: { revisionId: manifest.answerKeyRevisionId, entries: answerEntries },
      scoring: { revisionId: manifest.scoringRevisionId, entries: scoringEntries },
      ...(Array.isArray(contentInput.tgat3Rules) ? { tgat3Rules: contentInput.tgat3Rules } : {}),
    };
    const contentHash = await computeExamVersionContentHash(content);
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
      validateDraftScoringEntries(currentQuestions.map((question) => ({
        id: question.questionId, partId: question.partId, ordinal: question.ordinal, content: question.content,
      })), answerEntries, scoringEntries);
      const currentContentHash = await computeExamVersionContentHash({
        requiredPartIds,
        questions: currentQuestions,
        answerKey: { entries: answerEntries },
        scoring: { entries: scoringEntries },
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
