import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  describeCategoryScoringIssue, validateAdminExamPartSettings,
} from "@/components/webb/admin/admin-exam-part-settings-contract";
import type {
  WebbResultRegradeBlocker, WebbResultRegradePreview, WebbResultRegradeRequest, WebbResultRegradeSettings,
} from "@/components/webb/admin/result-regrade-contract";
import {
  canonicalExamVersionManifestBytes, computeExamVersionManifestHash, parseExamVersionManifest,
  verifyExamVersionManifestHash,
} from "@/components/webb/student/exam-version-contract";
import { gradeWebbPinnedAnswers, webbAttemptScoringInclude } from "./finalize-attempt";
import { webbPaymentDeadline } from "./payment-simulator-policy";
import { webbPrisma } from "./prisma";
import { getWebbRankedResults } from "./ranking";
import { computePartAwareVersionContentHash } from "./version-part-settings";
import { attachScoringCategorySnapshot, type ScoringCategorySnapshot } from "./versioned-scoring";

type Db = Prisma.TransactionClient;
type ChangeRequest = Extract<WebbResultRegradeRequest, { action: "apply" | "undo" }>;
type Intent = { reason: string; categoryWeights: Record<string, Record<string, number>> } | { reason: string; regradeId: string };
const versionInclude = {
  examSet: { select: { name: true } },
  ...webbAttemptScoringInclude.examVersion.include,
} satisfies Prisma.WebbExamVersionInclude;
type Version = Prisma.WebbExamVersionGetPayload<{ include: typeof versionInclude }>;
const partScoreSchema = z.object({ partId: z.string(), score: z.number().nonnegative(), maxScore: z.number().positive() }).passthrough();
const partsSchema = z.array(partScoreSchema).min(1);
const storedScoreSchema = z.object({
  totalScore: z.number().nonnegative(),
  maxScore: z.number().positive(),
  partsJson: partsSchema,
});
type StoredScore = z.infer<typeof storedScoreSchema>;
type Rank = { rankPosition: number | null; rankTotal: number | null };
const unranked: Rank = { rankPosition: null, rankTotal: null };
const scoreSnapshot = ({ totalScore, maxScore, partsJson }: StoredScore) => ({ totalScore, maxScore, partsJson });
const record = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const sameJson = (left: unknown, right: unknown) =>
  Buffer.from(canonicalExamVersionManifestBytes({ value: left })).equals(canonicalExamVersionManifestBytes({ value: right }));

export class WebbRegradeError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const transactionOptions = { timeout: 30_000 } as const;

const paidResults = { purchase: { order: { status: "PAID" } } } satisfies Prisma.WebbExamResultWhereInput;
const cohort = (versionId: string): Prisma.WebbExamResultWhereInput => ({
  ...paidResults,
  OR: [{ examVersionId: versionId }, { purchase: { examVersionId: versionId } }, { attempt: { examVersionId: versionId } }],
});

const latestRegrade = (db: Db, examVersionId: string) => db.webbResultRegrade.findFirst({
  where: { examVersionId, undoesId: null, undoneBy: null },
  orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  select: { id: true, createdAt: true, reason: true },
});

async function activeCategoryWeights(db: Db, examVersionId: string) {
  const rows = await db.webbResultRegrade.findMany({
    where: { examVersionId, undoesId: null, undoneBy: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { categoryWeights: true },
  });
  return Object.fromEntries(rows.flatMap(({ categoryWeights }) => Object.entries(record(categoryWeights) ?? {}))) as
    Record<string, Record<string, number>>;
}

export async function listWebbRegradeVersions() {
  const versions = await webbPrisma.webbExamVersion.findMany({
    where: {
      publishedAt: { not: null },
      OR: [{ results: { some: paidResults } }, { attempts: { some: { result: { is: paidResults } } } },
        { purchases: { some: { order: { status: "PAID" }, results: { some: {} } } } }],
    },
    select: { id: true, revision: true, manifest: true, examSet: { select: { name: true } } },
    orderBy: [{ examSet: { name: "asc" } }, { revision: "desc" }],
  });
  return versions.map(({ id, revision, manifest, examSet }) => ({
    id, label: `${examSet.name} · Revision ${revision} · ${parseExamVersionManifest(manifest)?.versionLabel ?? id}`,
  }));
}

function categorySettings(version: Version) {
  return version.parts.slice().sort((a, b) => a.position - b.position).flatMap((part) => {
    const settings = validateAdminExamPartSettings(part.metadataSnapshot);
    const assigned = new Set(settings?.answers?.map(({ categoryId }) => categoryId));
    const categories = settings?.categories?.filter(({ id }) => assigned.has(id)) ?? [];
    return settings && categories.length ? [{
      partId: part.partId, title: part.titleSnapshot, maxScore: settings.scoreMaximum, settings,
      categories: categories.map(({ id, name, maxScore }) => ({ id, title: name, ...(maxScore !== undefined ? { maxScore } : {}) })),
    }] : [];
  });
}

async function versionScoringEvidence(version: Version) {
  const manifest = parseExamVersionManifest(version.manifest);
  const key = version.publishedAnswerKeyRevision;
  const scoring = version.publishedScoringRevision;
  const answerEntries = record(key?.answerKey)?.entries;
  const scoringEntries = record(scoring?.rules)?.entries;
  if (version.status !== "PUBLISHED" || !version.publishedAt || manifest?.status !== "published" ||
    manifest.contentHashVersion !== 2 || !manifest.parts || manifest.examVersionId !== version.id ||
    manifest.examSetId !== version.examSetId || manifest.manifestHash !== version.manifestHash ||
    manifest.contentHash !== version.contentHash || !key || !scoring || key.examVersionId !== version.id ||
    scoring.examVersionId !== version.id || key.id !== manifest.answerKeyRevisionId || scoring.id !== manifest.scoringRevisionId ||
    !Array.isArray(answerEntries) || !Array.isArray(scoringEntries) || !(await verifyExamVersionManifestHash(manifest))) return null;
  const requiredPartIds = [...(manifest.requiredPartIds ?? manifest.parts.map(({ partId }) => partId))];
  const questionsById = new Map(version.questions.map((question) => [question.id, question]));
  const questions = manifest.questionMap.flatMap((reference) => {
    const question = questionsById.get(reference.questionId);
    return question ? [{ ...reference, content: question.content }] : [];
  });
  if (questions.length !== manifest.questionMap.length) return null;
  const artifactsById = new Map(version.artifacts.map((artifact) => [artifact.artifactId, artifact]));
  if (manifest.artifacts.length !== version.artifacts.length || manifest.artifacts.some((artifact) => {
    const saved = artifactsById.get(artifact.id);
    return !saved || saved.partId !== artifact.partId || saved.sha256 !== artifact.sha256 ||
      saved.objectKey !== artifact.objectKey || saved.objectVersion !== artifact.objectVersion ||
      saved.mediaType !== "application/pdf" || saved.byteLength <= 0n;
  })) return null;
  const [keyHash, scoringHash, contentHash] = await Promise.all([
    computeExamVersionManifestHash({ entries: answerEntries }),
    computeExamVersionManifestHash({ rules: scoring.rules, dynamicRules: scoring.dynamicRules ?? null }),
    computePartAwareVersionContentHash({
      requiredPartIds, questions, answerEntries, scoringEntries,
      ...(Array.isArray(scoring.dynamicRules) ? { tgat3Rules: scoring.dynamicRules } : {}), parts: version.parts,
    }),
  ]);
  if (keyHash !== key.contentHash || scoringHash !== scoring.contentHash || contentHash !== version.contentHash) return null;
  const categories: ScoringCategorySnapshot = { categoriesByPart: {}, assignmentsByPart: {} };
  for (const part of version.parts) {
    const settings = validateAdminExamPartSettings(part.metadataSnapshot);
    categories.categoriesByPart[part.partId] = settings?.categories ?? [];
    const answers = settings?.answers;
    if (answers?.length === settings?.questionCount && answers?.some((answer) => answer.categoryId)) {
      categories.assignmentsByPart[part.partId] = Object.fromEntries(answers.map((answer, index) => [String(index + 1), answer.categoryId ?? null]));
    }
  }
  return { key, scoring, scoringSnapshot: attachScoringCategorySnapshot(scoring.rules, categories) };
}

async function collectBlockers(db: Db, version: Version): Promise<WebbResultRegradeBlocker[]> {
  const blockers: WebbResultRegradeBlocker[] = [];
  const paidPurchase = { order: { status: "PAID" }, revocation: { is: null } } as const;
  const [onSale, unstarted, inProgress, pendingOrders, pendingRetries, ambiguous] = await Promise.all([
    db.webbOfferSet.count({ where: { examVersionId: version.id, versionBindingStatus: "KNOWN", examSet: { isActive: true },
      offer: { status: "ACTIVE", product: { isTrial: false, isActive: true, isPublished: true, isOnSale: true } } } }),
    db.webbPurchase.count({ where: { ...paidPurchase, examVersionId: version.id, versionBindingStatus: "KNOWN", manifestHash: version.manifestHash,
      examStatus: "available", attemptsUsed: { lt: db.webbPurchase.fields.attemptsLimit } } }),
    db.webbAttempt.count({ where: { status: "in_progress", purchase: paidPurchase,
      OR: [{ examVersionId: version.id }, { purchase: { examVersionId: version.id } }] } }),
    db.webbOrderItem.findMany({ where: { examVersionId: version.id, order: { status: "PENDING" } },
      select: { order: { select: { createdAt: true } } } }),
    db.webbStudentRequest.count({ where: { type: "RETRY", status: "PENDING", purchase: { ...paidPurchase, examVersionId: version.id } } }),
    db.webbExamResult.count({ where: { ...paidResults, examVersionId: null, attempt: { examVersionId: null },
      purchase: { examVersionId: null, examSetId: version.examSetId } } }),
  ]);
  if (onSale) blockers.push({ message: "ยังมีข้อเสนอขายที่ผูกกับ Version นี้" });
  if (unstarted) blockers.push({ message: `ยังมีสิทธิ์สอบที่เริ่มได้ ${unstarted} รายการ` });
  if (inProgress) blockers.push({ message: `ยังมีรอบสอบที่กำลังดำเนินการ ${inProgress} รายการ` });
  if (pendingOrders.some(({ order }) => webbPaymentDeadline(order.createdAt) > new Date())) blockers.push({ message: "ยังมีคำสั่งซื้อที่ชำระได้และผูกกับ Version นี้" });
  if (pendingRetries) blockers.push({ message: `ยังมีคำขอสอบใหม่ที่รอพิจารณา ${pendingRetries} รายการ` });
  if (ambiguous) blockers.push({ message: `พบผลสอบในชุดนี้ที่ไม่มีหลักฐานระบุ Version ${ambiguous} รายการ` });
  return blockers;
}

async function findVersion(db: Db, id: string) {
  const version = await db.webbExamVersion.findUnique({ where: { id }, include: versionInclude });
  if (!version) throw new WebbRegradeError(404, "ไม่พบ Version ที่เลือก");
  return version;
}

export async function getWebbRegradeSettings(id: string): Promise<WebbResultRegradeSettings> {
  return webbPrisma.$transaction(async (db) => {
    const version = await findVersion(db, id);
    const [blockers, latest, evidence, weights] = await Promise.all([
      collectBlockers(db, version), latestRegrade(db, id), versionScoringEvidence(version), activeCategoryWeights(db, id),
    ]);
    if (!evidence) blockers.unshift({ message: "Version นี้ไม่มีหลักฐานคะแนนต้นฉบับที่ตรวจสอบได้ครบ" });
    return {
      blockers, latestRegrade: latest ? { ...latest, createdAt: latest.createdAt.toISOString() } : null,
      parts: categorySettings(version).map(({ settings: _settings, ...part }) => ({
        ...part, categories: part.categories.map((category) => {
          const maxScore = weights[part.partId]?.[category.id];
          return maxScore === undefined ? category : { ...category, maxScore };
        }),
      })),
    };
  }, { isolationLevel: "RepeatableRead", ...transactionOptions });
}

function validateWeights(version: Version, weights: Record<string, Record<string, number>>) {
  const parts = new Map(categorySettings(version).map((part) => [part.partId, part]));
  if (!Object.keys(weights).length) return "กรุณาเลือกพาร์ทที่ต้องการคำนวณคะแนนใหม่";
  for (const [partId, values] of Object.entries(weights)) {
    const part = parts.get(partId);
    if (!part || Object.keys(values).length !== part.categories.length ||
      part.categories.some(({ id }) => !Object.hasOwn(values, id))) return "กรุณาระบุคะแนนเต็มของทุกหมวดในพาร์ทที่เลือก";
    const issue = describeCategoryScoringIssue({ ...part.settings, categoryScoring: true,
      categories: part.settings.categories?.map((category) => ({ ...category, maxScore: values[category.id] })) });
    if (issue) return `${part.title} · ${issue}`;
  }
  return null;
}

function sameScope(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && new Set(left).size === left.length && left.every((id) => right.includes(id));
}

type Revision = {
  resultId: string;
  attemptRef: string;
  before: StoredScore & Rank;
  after: StoredScore & Rank;
};
type Prepared = { preview: WebbResultRegradePreview; revisions: Revision[] };

async function prepare(db: Db, version: Version, intent: Intent, actorId: string): Promise<Prepared> {
  const blocked = (blockers: WebbResultRegradeBlocker[]): Prepared => ({
    preview: { blockers, previewHash: null, updated: 0, rows: [] }, revisions: [],
  });
  const [blockers, evidence, latest] = await Promise.all([collectBlockers(db, version), versionScoringEvidence(version), latestRegrade(db, version.id)]);
  if (!evidence) return blocked([{ message: "Version นี้ไม่มีหลักฐานคะแนนต้นฉบับที่ตรวจสอบได้ครบ" }, ...blockers]);
  if (blockers.length) return blocked(blockers);
  const weights = "categoryWeights" in intent ? intent.categoryWeights : null;
  if (weights) {
    const issue = validateWeights(version, weights);
    if (issue) return blocked([{ message: issue }]);
  }
  const undoId = "regradeId" in intent ? intent.regradeId : null;
  if (undoId && latest?.id !== undoId) return blocked([{ message: "รายการนี้ไม่ใช่การคำนวณคะแนนใหม่ล่าสุดที่ยังย้อนกลับได้" }]);
  const rows = await db.webbExamResult.findMany({
    where: cohort(version.id), orderBy: { id: "asc" },
    include: { attempt: { include: { purchase: webbAttemptScoringInclude.purchase } } },
  });
  if (!rows.length) return blocked([{ message: "ไม่พบผลสอบแบบชำระเงินสำหรับ Version นี้" }]);
  const orderIds = [...new Set(rows.filter((row) => !row.attempt.purchase.requiredPartIds.length).map((row) => row.attempt.purchase.orderId))];
  const [orderItems, undoRevisions, activeWeights] = await Promise.all([
    orderIds.length ? db.webbOrderItem.findMany({ where: { orderId: { in: orderIds }, examVersionId: version.id,
      examSetId: version.examSetId, manifestHash: version.manifestHash }, select: { orderId: true, offerId: true, requiredPartIds: true } }) : [],
    undoId ? db.webbResultScoreRevision.findMany({ where: { regradeId: undoId } }) : [],
    weights ? activeCategoryWeights(db, version.id) : {},
  ]);
  const effectiveWeights = weights ? { ...activeWeights, ...weights } : undefined;
  const undoById = new Map(undoRevisions.map((row) => [row.resultId, row] as const));
  const possible = new Map<string, { before: StoredScore; after: StoredScore; attemptRef: string }>();
  const provenance: { resultId: string; answers: unknown; scope: string[]; published: boolean }[] = [];
  for (const row of rows) {
    const { attempt } = row;
    const original = storedScoreSchema.safeParse(row);
    const answers = record(attempt.answersJson);
    const originalPartIds = original.success ? original.data.partsJson.map(({ partId }) => partId) : [];
    const orderScope = orderItems.filter((item) => item.orderId === attempt.purchase.orderId &&
      item.offerId === attempt.purchase.offerId && item.requiredPartIds.length);
    const scope = attempt.purchase.requiredPartIds.length ? attempt.purchase.requiredPartIds
      : orderScope.length === 1 ? orderScope[0].requiredPartIds
      : version.parts.length === 1 ? [version.parts[0].partId] : [];
    if (!original.success || original.data.totalScore > original.data.maxScore || !answers || !attempt.submittedAt ||
      row.purchaseId !== attempt.purchaseId || attempt.status !== "submitted" || attempt.purchase.examSetId !== version.examSetId ||
      row.examVersionId !== version.id || row.versionBindingStatus !== "KNOWN" || row.manifestHash !== version.manifestHash ||
      attempt.examVersionId !== version.id || attempt.versionBindingStatus !== "KNOWN" || attempt.manifestHash !== version.manifestHash ||
      attempt.purchase.examVersionId !== version.id || attempt.purchase.versionBindingStatus !== "KNOWN" ||
      attempt.purchase.manifestHash !== version.manifestHash || row.answerKeyRevisionId !== evidence.key.id ||
      row.scoringRevisionId !== evidence.scoring.id || attempt.answerKeyRevisionId !== evidence.key.id ||
      attempt.scoringRevisionId !== evidence.scoring.id || !sameJson(row.answerKeySnapshot, evidence.key.answerKey) ||
      !sameJson(row.scoringSnapshot, attempt.scoringSnapshot) ||
      !(sameJson(attempt.scoringSnapshot, evidence.scoringSnapshot) || sameJson(attempt.scoringSnapshot, evidence.scoring.rules)) ||
      !scope.length || !sameScope(scope, originalPartIds) || scope.some((id) => !version.parts.some((part) => part.partId === id))) {
      blockers.push({ resultId: row.id, attemptRef: attempt.attemptRef, message: "ตรวจสอบคำตอบ สิทธิ์สอบ หรือหลักฐานคะแนนต้นฉบับของรอบนี้ได้ไม่ครบ" });
      continue;
    }
    const before = scoreSnapshot(original.data);
    let after = before;
    try {
      if (weights && scope.some((id) => Object.hasOwn(weights, id))) {
        const { score } = await gradeWebbPinnedAnswers(db, {
          ...attempt, purchase: { ...attempt.purchase, requiredPartIds: scope },
          result: row, examVersion: version, answerKeyRevision: evidence.key, scoringRevision: evidence.scoring,
        }, answers, effectiveWeights);
        const verified = storedScoreSchema.parse({ ...score, partsJson: score.parts });
        if (verified.totalScore > verified.maxScore || !sameScope(scope, verified.partsJson.map(({ partId }) => partId))) throw new Error("Invalid scoring scope");
        after = verified;
      }
      const prior = undoById.get(row.id);
      if (prior) {
        if (!sameJson(storedScoreSchema.parse(prior.after), before)) throw new Error("Score changed since recalculation");
        after = storedScoreSchema.parse(prior.before);
        undoById.delete(row.id);
      }
    } catch {
      blockers.push({ resultId: row.id, attemptRef: attempt.attemptRef, message: "ไม่สามารถยืนยันคะแนนใหม่หรือคืนคะแนนเดิมของรอบนี้ได้" });
      continue;
    }
    possible.set(row.id, { before, after, attemptRef: attempt.attemptRef });
    provenance.push({ resultId: row.id, answers, scope, published: row.isPublished });
  }
  if (undoById.size) blockers.push({ message: "ผลสอบในรายการเดิมไม่ครบ กรุณาตรวจสถานะของรอบสอบและคำสั่งซื้อ" });
  if (blockers.length) return blocked(blockers);
  const overrides = [...possible].flatMap(([resultId, { before, after }]) => sameJson(before, after)
    ? [] : [{ resultId, totalScore: after.totalScore, maxScore: after.maxScore }]);
  if (!overrides.length) return blocked([{ message: "คะแนนทุกผลสอบตรงกับคะแนนปัจจุบัน" }]);
  const [beforeRanks, afterRanks] = await Promise.all([
    getWebbRankedResults({ examVersionIds: [version.id] }, db),
    getWebbRankedResults({ examVersionIds: [version.id], scoreOverrides: overrides }, db),
  ]);
  const ranks = (rows: typeof beforeRanks) => new Map(rows.map(({ resultId, rankPosition, rankTotal }) => [resultId, { rankPosition, rankTotal }]));
  const oldRanks = ranks(beforeRanks);
  const newRanks = ranks(afterRanks);
  const compared = [...possible].map(([resultId, { attemptRef, before, after }]) => ({
    resultId, attemptRef, before: { ...before, ...(oldRanks.get(resultId) ?? unranked) },
    after: { ...after, ...(newRanks.get(resultId) ?? unranked) },
  }));
  const revisions = compared.filter(({ before, after }) => !sameJson(before, after));
  const previewHash = await computeExamVersionManifestHash({
    version: version.id, pinnedManifestHash: version.manifestHash, intent, actorId, latestId: latest?.id ?? null,
    compared, provenance,
  });
  const summary = (score: StoredScore & Rank) => ({
    totalScore: score.totalScore, maxScore: score.maxScore, rankPosition: score.rankPosition, rankTotal: score.rankTotal,
  });
  return { revisions, preview: {
    blockers: [], previewHash, updated: overrides.length,
    rows: compared.map(({ resultId, attemptRef, before, after }) => ({
      resultId, attemptRef, before: summary(before), after: summary(after),
    })),
  } };
}

export async function previewWebbResultRegrade(examVersionId: string, intent: Intent, actorId: string) {
  return webbPrisma.$transaction(async (db) => {
    const version = await findVersion(db, examVersionId);
    return (await prepare(db, version, intent, actorId)).preview;
  }, { isolationLevel: "RepeatableRead", ...transactionOptions });
}

export async function applyWebbResultRegrade(request: ChangeRequest, actorId: string) {
  const { examVersionId, operationId, previewHash, reason } = request;
  const intent = request.action === "apply" ? { reason, categoryWeights: request.categoryWeights } : { reason, regradeId: request.regradeId };
  return webbPrisma.$transaction(async (db) => {
    const existing = await db.webbResultRegrade.findUnique({ where: { id: operationId }, include: { revisions: true } });
    if (existing) {
      if (existing.actorId !== actorId || existing.examVersionId !== examVersionId ||
        existing.previewHash !== previewHash || existing.reason !== reason ||
        (request.action === "apply" ? existing.undoesId !== null || !sameJson(existing.categoryWeights, request.categoryWeights)
          : existing.undoesId !== request.regradeId)) {
        throw new WebbRegradeError(409, "รหัสยืนยันนี้ถูกใช้กับรายการอื่นแล้ว");
      }
      const updated = existing.revisions.filter(({ before, after }) =>
        !sameJson(storedScoreSchema.parse(before), storedScoreSchema.parse(after))).length;
      return { id: existing.id, updated, replayed: true };
    }
    const version = await findVersion(db, examVersionId);
    const prepared = await prepare(db, version, intent, actorId);
    if (prepared.preview.previewHash !== previewHash) throw new WebbRegradeError(409,
      prepared.preview.blockers[0]?.message ?? "ข้อมูลผลสอบเปลี่ยนแล้ว กรุณาตรวจผลจำลองใหม่");
    const now = new Date();
    await db.webbResultRegrade.create({ data: {
      id: operationId, examVersionId, previewHash, actorId, reason, createdAt: now,
      ...(request.action === "apply" ? { categoryWeights: request.categoryWeights } : { undoesId: request.regradeId }),
    } });
    await db.webbResultScoreRevision.createMany({ data: prepared.revisions.map(({ resultId, before, after }) => ({
      regradeId: operationId, resultId, before: before as Prisma.InputJsonObject, after: after as Prisma.InputJsonObject,
    })) });
    const updates = prepared.revisions.flatMap(({ resultId, before, after }) =>
      sameJson(scoreSnapshot(before), scoreSnapshot(after)) ? [] : [{ resultId, ...scoreSnapshot(after) }]);
    const updated = await db.$executeRaw`
      UPDATE "webb_exam_results" AS result
      SET "totalScore" = score."totalScore", "maxScore" = score."maxScore", "partsJson" = score."partsJson", "updatedAt" = ${now}
      FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb)
        AS score("resultId" text, "totalScore" double precision, "maxScore" double precision, "partsJson" jsonb)
      WHERE result.id = score."resultId"`;
    if (updated !== updates.length) throw new WebbRegradeError(409, "ข้อมูลผลสอบเปลี่ยนแล้ว กรุณาตรวจผลจำลองใหม่");
    await db.webbAuditLog.create({ data: {
      time: now.toISOString(), actor: actorId, action: request.action === "apply" ? "คำนวณคะแนนสอบย้อนหลัง WebB" : "ย้อนคืนคะแนนสอบย้อนหลัง WebB",
      target: `${examVersionId} · ${operationId} · ${reason}`,
    } });
    return { id: operationId, updated: prepared.preview.updated, replayed: false };
  }, { isolationLevel: "Serializable", ...transactionOptions });
}
