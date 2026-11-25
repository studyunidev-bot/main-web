import { writeMockValue } from "../mock-storage";
import {
  computeExamVersionManifestHash,
  parseExamVersionManifest,
  verifyExamVersionManifestHash,
  validateExamVersionPublication,
  type ExamVersionManifest,
  type ExamArtifactRef,
  type ExamVersionPartSnapshot,
  type ExamVersionQuestionRef,
} from "../student/exam-version-contract";
import { safeRandomUUID } from "@/lib/safe-uuid";
import type { ExamArtifactStorage } from "../exam-artifact-storage";
import { isValidTgat3ScoringRule, type TGAT3AnswerRule } from "../tgat3-scoring";
import { withMockBusinessLock } from "../mock-business-lock";
import { isLiveWebbAdmin, webbAdminRequest } from "./webb-admin-api";

const STORAGE_KEY = "webb-admin:exam-versions-v1";
let liveRows: StoredExamVersion[] = [];
let liveAdminUserId = "";
export type ExamVersionWarning = Readonly<{ id: string; revision: number; reason: string; isActive: boolean }>;

export type StoredExamVersion = Readonly<{
  manifest: ExamVersionManifest;
  productId: string;
  revision: number;
  contentAuthorIds?: readonly string[];
  parentVersionId?: string;
  createdAt: string;
  updatedAt: string;
  partCategories?: Readonly<Record<string, readonly { id: string; name: string; position: number }[]>>;
  content?: VersionedExamContent;
}>;

export function getLiveAdminUserId() {
  return liveAdminUserId;
}

export type VersionedExamContent = Readonly<{
  requiredPartIds: readonly string[];
  answerKey: Readonly<{ revisionId: string; entries: readonly Readonly<{ questionId: string; value: unknown }>[] }>;
  scoring: Readonly<{ revisionId: string; entries: readonly Readonly<{
    questionId: string; maxScore: number; responseType?: "single" | "multiple" | "linked"; partialScore?: number;
    algorithm?: string; algorithmVersion?: number; config?: unknown;
    categoryId?: string;
  }>[] }>;
  review?: Readonly<{ manifestId: string; reviewerId: string; reviewedQuestionIds: readonly string[]; reviewedAt: string }>;
  tgat3Rules?: readonly TGAT3AnswerRule[];
}>;

export type DraftContentInput = Readonly<{
  requiredPartIds: readonly string[];
  questionMap: readonly ExamVersionQuestionRef[];
  artifacts: readonly ExamArtifactRef[];
  answerKey: readonly Readonly<{ questionId: string; value: unknown }>[];
  scoring: readonly Readonly<{
    questionId: string; maxScore: number; responseType?: "single" | "multiple" | "linked"; partialScore?: number;
    algorithm?: string; algorithmVersion?: number; config?: unknown;
    categoryId?: string;
  }>[];
  review?: Readonly<{ reviewerId: string; reviewedQuestionIds: readonly string[]; reviewedAt: string }>;
  tgat3Rules?: readonly TGAT3AnswerRule[];
}>;

function readRows(): StoredExamVersion[] {
  if (isLiveWebbAdmin()) return liveRows;
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every((row) =>
    !!row && typeof row === "object" &&
    typeof row.productId === "string" &&
    Number.isInteger(row.revision) && row.revision > 0 &&
    parseExamVersionManifest(row.manifest) !== null,
  )) throw new Error("Exam Version Store มีข้อมูลไม่ถูกต้อง ต้องตรวจสอบก่อนบันทึก");
  const ids = value.map((row) => row.manifest.examVersionId);
  if (new Set(ids).size !== ids.length) throw new Error("Exam Version ID ซ้ำใน Store");
  return value as StoredExamVersion[];
}

function saveRows(rows: StoredExamVersion[]) {
  if (isLiveWebbAdmin()) throw new Error("Live Exam Versions must be persisted through the Admin API");
  writeMockValue(STORAGE_KEY, rows);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("webb-admin-mock-updated"));
}

function cacheLiveVersion(row: StoredExamVersion) {
  liveRows = [...liveRows.filter((item) => item.manifest.examVersionId !== row.manifest.examVersionId), row];
}

export async function refreshExamVersionList(examSetId: string, productId: string, versionId?: string) {
  if (!isLiveWebbAdmin()) return { versions: listExamVersions(examSetId).filter((row) => row.productId === productId), invalidVersions: [] as ExamVersionWarning[] };
  const query = new URLSearchParams({ examSetId, productId });
  if (versionId) query.set("versionId", versionId);
  const response = await webbAdminRequest<{ ok: true; data: StoredExamVersion[]; invalidVersions?: ExamVersionWarning[]; currentUserId: string }>(
    `/api/webb/admin/exam-versions?${query}`,
  );
  liveAdminUserId = response.currentUserId;
  liveRows = [
    ...liveRows.filter((row) => row.manifest.examSetId !== examSetId || row.productId !== productId),
    ...response.data,
  ];
  return { versions: response.data, invalidVersions: response.invalidVersions ?? [] };
}

export async function refreshExamVersions(examSetId: string, productId: string, versionId?: string): Promise<StoredExamVersion[]> {
  return (await refreshExamVersionList(examSetId, productId, versionId)).versions;
}

export function listExamVersions(examSetId: string): StoredExamVersion[] {
  return readRows().filter((row) => row.manifest.examSetId === examSetId);
}

export function getExamVersion(examVersionId: string): StoredExamVersion | null {
  return readRows().find((row) => row.manifest.examVersionId === examVersionId) || null;
}

export async function createExamVersionDraft(input: {
  productId: string;
  examSetId: string;
  versionLabel: string;
  sourceVersionId?: string;
  parts?: readonly ExamVersionPartSnapshot[];
}): Promise<StoredExamVersion> {
  if (isLiveWebbAdmin()) {
    const response = await webbAdminRequest<{ ok: true; data: StoredExamVersion }>("/api/webb/admin/exam-versions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    cacheLiveVersion(response.data);
    return response.data;
  }
  return withMockBusinessLock(async () => {
  const rows = readRows();
  const parent = input.sourceVersionId ? rows.find((row) => row.manifest.examVersionId === input.sourceVersionId) : null;
  if (input.sourceVersionId && (!parent || parent.manifest.status !== "published")) {
    throw new Error("สร้าง Revision ได้จาก Published Version เท่านั้น");
  }
  if (!input.productId.trim() || !input.examSetId.trim() || !input.versionLabel.trim()) {
    throw new Error("กรอก Product, Exam Set และ Version Label ให้ครบ");
  }
  if (parent && (parent.productId !== input.productId || parent.manifest.examSetId !== input.examSetId)) {
    throw new Error("Revision ต้องอยู่ใน Product และ Exam Set เดิม");
  }
  const now = new Date().toISOString();
  const id = safeRandomUUID();
  const base = parent?.manifest;
  const manifestWithoutHash = {
    schemaVersion: 1 as const,
    canonicalizationAlgorithm: "WEBB-CJSON-1" as const,
    examVersionId: id,
    examSetId: input.examSetId,
    versionLabel: input.versionLabel.trim(),
    status: "draft" as const,
    artifacts: base ? [...base.artifacts] : [],
    questionMap: base ? [...base.questionMap] : [],
    ...((base?.parts || input.parts) ? { parts: [...(base?.parts ?? input.parts ?? [])] } : {}),
    answerKeyRevisionId: `key:${id}`,
    scoringRevisionId: `scoring:${id}`,
    reviewManifestId: `review:${id}`,
  };
  const manifest = parseExamVersionManifest({
    ...manifestWithoutHash,
    manifestHash: await computeExamVersionManifestHash(manifestWithoutHash),
  });
  if (!manifest) throw new Error("สร้าง Exam Version Draft ไม่สำเร็จ");
  const record: StoredExamVersion = Object.freeze({
    productId: input.productId,
    manifest,
    revision: parent ? parent.revision + 1 : 1,
    ...(parent ? { parentVersionId: parent.manifest.examVersionId } : {}),
    createdAt: now,
    updatedAt: now,
  });
  saveRows([...rows, record]);
  return record;
  });
}

export async function updateExamVersionDraft(
  examVersionId: string,
  update: (manifest: ExamVersionManifest) => Omit<ExamVersionManifest, "manifestHash">,
): Promise<StoredExamVersion> {
  if (isLiveWebbAdmin()) {
    const current = getExamVersion(examVersionId);
    if (!current) throw new Error("ไม่พบ Exam Version");
    if (current.manifest.status !== "draft") throw new Error("Published/Review Version แก้ไขโดยตรงไม่ได้");
    const candidate = update(current.manifest);
    if (candidate.examVersionId !== current.manifest.examVersionId || candidate.examSetId !== current.manifest.examSetId ||
      candidate.answerKeyRevisionId !== current.manifest.answerKeyRevisionId ||
      candidate.scoringRevisionId !== current.manifest.scoringRevisionId ||
      candidate.reviewManifestId !== current.manifest.reviewManifestId) throw new Error("Draft identity และ Revision ID เปลี่ยนไม่ได้");
    const response = await webbAdminRequest<{ ok: true; data: StoredExamVersion }>("/api/webb/admin/exam-versions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "rename", examVersionId, productId: current.productId, versionLabel: candidate.versionLabel }),
    });
    cacheLiveVersion(response.data);
    return response.data;
  }
  return withMockBusinessLock(async () => {
  const rows = readRows();
  const index = rows.findIndex((row) => row.manifest.examVersionId === examVersionId);
  if (index < 0) throw new Error("ไม่พบ Exam Version");
  const current = rows[index];
  if (current.manifest.status !== "draft") throw new Error("Published/Review Version แก้ไขโดยตรงไม่ได้");
  const candidate = update(current.manifest);
  if (candidate.examVersionId !== current.manifest.examVersionId || candidate.examSetId !== current.manifest.examSetId ||
    candidate.answerKeyRevisionId !== current.manifest.answerKeyRevisionId ||
    candidate.scoringRevisionId !== current.manifest.scoringRevisionId ||
    candidate.reviewManifestId !== current.manifest.reviewManifestId) {
    throw new Error("Draft identity และ Revision ID เปลี่ยนไม่ได้");
  }
  const content: VersionedExamContent | undefined = current.content ? {
    requiredPartIds: current.content.requiredPartIds,
    answerKey: current.content.answerKey,
    scoring: current.content.scoring,
    ...(current.content.tgat3Rules ? { tgat3Rules: current.content.tgat3Rules } : {}),
  } : undefined;
  const payload = { ...candidate, status: "draft" as const,
    ...(content ? { contentHash: await computeExamVersionManifestHash(content) } : {}) };
  const manifest = parseExamVersionManifest({ ...payload, manifestHash: await computeExamVersionManifestHash(payload) });
  if (!manifest) throw new Error("ข้อมูล Draft ไม่ผ่าน Contract");
  const next = Object.freeze({ ...current, manifest,
    ...(content ? { content } : {}),
    updatedAt: new Date().toISOString() });
  rows[index] = next;
  saveRows(rows);
  return next;
  });
}

/** Saves a detached version-scoped copy; legacy Product/Set authoring keys remain unchanged. */
export async function saveExamVersionDraftContent(examVersionId: string, input: DraftContentInput): Promise<StoredExamVersion> {
  if (isLiveWebbAdmin()) {
    const current = getExamVersion(examVersionId);
    if (!current) throw new Error("ไม่พบ Exam Version");
    if (current.manifest.status !== "draft") throw new Error("Published Version แก้ไขโดยตรงไม่ได้");
    if (!await verifyExamVersionManifestHash(current.manifest)) throw new Error("Draft Manifest Hash ไม่ตรงกับข้อมูลที่บันทึก");
    const questionIds = new Set(input.questionMap.map((row) => row.questionId));
    const validRefs = (ids: readonly string[]) => ids.every((id) => questionIds.has(id)) && new Set(ids).size === ids.length;
    if (!validRefs(input.answerKey.map((row) => row.questionId)) ||
      !validRefs(input.scoring.map((row) => row.questionId)) ||
      !validRefs(input.review?.reviewedQuestionIds || [])) throw new Error("Question ID ของ Answer Key, Scoring หรือ Review ไม่ตรงกับ Version");
    if (new Set(input.requiredPartIds).size !== input.requiredPartIds.length || input.requiredPartIds.some((partId) => !partId.trim())) {
      throw new Error("Required Parts ไม่ถูกต้อง");
    }
    if (input.review && (!input.review.reviewerId.trim() || !Number.isFinite(Date.parse(input.review.reviewedAt)))) {
      throw new Error("Reviewer หรือเวลาตรวจไม่ถูกต้อง");
    }
    const content: VersionedExamContent = {
      requiredPartIds: [...input.requiredPartIds],
      answerKey: { revisionId: current.manifest.answerKeyRevisionId, entries: input.answerKey.map((row) => ({ ...row })) },
      scoring: { revisionId: current.manifest.scoringRevisionId, entries: input.scoring.map((row) => ({ ...row })) },
      ...(input.tgat3Rules ? { tgat3Rules: structuredClone(input.tgat3Rules) } : {}),
      ...(input.review ? { review: { manifestId: current.manifest.reviewManifestId, reviewerId: input.review.reviewerId,
        reviewedQuestionIds: [...input.review.reviewedQuestionIds], reviewedAt: input.review.reviewedAt } } : {}),
    };
    const payload = { ...current.manifest, artifacts: input.artifacts, questionMap: input.questionMap,
      contentHash: await computeExamVersionManifestHash(content) };
    const manifest = parseExamVersionManifest({ ...payload, manifestHash: await computeExamVersionManifestHash(payload) });
    if (!manifest) throw new Error("Manifest ของ Draft ไม่ผ่าน Contract");
    const record: StoredExamVersion = Object.freeze({ ...current, manifest, content, updatedAt: new Date().toISOString() });
    const response = await webbAdminRequest<{ ok: true; data: StoredExamVersion }>("/api/webb/admin/exam-versions", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save-content", record }),
    });
    cacheLiveVersion(response.data);
    return response.data;
  }
  return withMockBusinessLock(async () => {
  const rows = readRows();
  const index = rows.findIndex((row) => row.manifest.examVersionId === examVersionId);
  if (index < 0) throw new Error("ไม่พบ Exam Version");
  const current = rows[index];
  if (current.manifest.status !== "draft") throw new Error("Published Version แก้ไขโดยตรงไม่ได้");
  if (!await verifyExamVersionManifestHash(current.manifest)) throw new Error("Draft Manifest Hash ไม่ตรงกับข้อมูลที่บันทึก");
  const questionIds = new Set(input.questionMap.map((row) => row.questionId));
  const validRefs = (ids: readonly string[]) => ids.every((id) => questionIds.has(id)) && new Set(ids).size === ids.length;
  if (!validRefs(input.answerKey.map((row) => row.questionId)) ||
      !validRefs(input.scoring.map((row) => row.questionId)) ||
      !validRefs(input.review?.reviewedQuestionIds || [])) {
    throw new Error("Question ID ของ Answer Key, Scoring หรือ Review ไม่ตรงกับ Version");
  }
  if (new Set(input.requiredPartIds).size !== input.requiredPartIds.length ||
      input.requiredPartIds.some((partId) => !partId.trim())) throw new Error("Required Parts ไม่ถูกต้อง");
  if (input.review && (!input.review.reviewerId.trim() || !Number.isFinite(Date.parse(input.review.reviewedAt)))) {
    throw new Error("Reviewer หรือเวลาตรวจไม่ถูกต้อง");
  }
  const content: VersionedExamContent = {
    requiredPartIds: [...input.requiredPartIds],
    answerKey: { revisionId: current.manifest.answerKeyRevisionId, entries: input.answerKey.map((row) => ({ ...row })) },
    scoring: { revisionId: current.manifest.scoringRevisionId, entries: input.scoring.map((row) => ({ ...row })) },
    ...(input.tgat3Rules ? { tgat3Rules: structuredClone(input.tgat3Rules) } : {}),
    ...(input.review ? { review: { manifestId: current.manifest.reviewManifestId, reviewerId: input.review.reviewerId,
      reviewedQuestionIds: [...input.review.reviewedQuestionIds], reviewedAt: input.review.reviewedAt } } : {}),
  };
  const payload = { ...current.manifest, artifacts: input.artifacts, questionMap: input.questionMap,
    contentHash: await computeExamVersionManifestHash(content) };
  const manifest = parseExamVersionManifest({ ...payload, manifestHash: await computeExamVersionManifestHash(payload) });
  if (!manifest) throw new Error("Manifest ของ Draft ไม่ผ่าน Contract");
  const next = Object.freeze({ ...current, manifest, content, updatedAt: new Date().toISOString() });
  rows[index] = next;
  saveRows(rows);
  return next;
  });
}

export async function publishExamVersionRecord(
  examVersionId: string,
  artifactStorage: Pick<ExamArtifactStorage, "read">,
  expectedPartIds: readonly string[],
  publishedAt = new Date().toISOString(),
): Promise<StoredExamVersion> {
  if (isLiveWebbAdmin()) {
    const current = getExamVersion(examVersionId);
    if (!current) throw new Error("ไม่พบ Exam Version");
    if (current.manifest.status !== "draft") throw new Error("Version นี้ไม่ใช่ Draft ที่แก้ไขได้");
    const response = await webbAdminRequest<{ ok: true; data: StoredExamVersion }>(
      `/api/webb/admin/exam-versions/${encodeURIComponent(examVersionId)}/publish`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expectedPartIds }) },
    );
    cacheLiveVersion(response.data);
    return response.data;
  }
  return withMockBusinessLock(async () => {
  const rows = readRows();
  const index = rows.findIndex((row) => row.manifest.examVersionId === examVersionId);
  if (index < 0) throw new Error("ไม่พบ Exam Version");
  const current = rows[index];
  if (current.manifest.status !== "draft") throw new Error("Version นี้ไม่ใช่ Draft ที่แก้ไขได้");
  if (!await verifyExamVersionManifestHash(current.manifest)) throw new Error("Draft Manifest Hash ไม่ตรงกับข้อมูลที่บันทึก");
  const content = current.content;
  if (!content?.review?.reviewerId || !content.review.reviewedAt) throw new Error("ยังไม่มี Review Evidence และ Reviewer ของ Version นี้");
  if (!expectedPartIds.length || expectedPartIds.length !== content.requiredPartIds.length ||
      new Set(expectedPartIds).size !== expectedPartIds.length ||
      expectedPartIds.some((id) => !content.requiredPartIds.includes(id))) {
    throw new Error("Required Parts ของ Draft ไม่ตรงกับ Exam Set ปัจจุบัน");
  }
  if (!current.manifest.contentHash || await computeExamVersionManifestHash(content) !== current.manifest.contentHash) {
    throw new Error("Content Hash ไม่ตรงกับข้อมูล Version ที่บันทึก");
  }
  if (content.answerKey.entries.some((entry) => typeof entry.value !== "string" || !entry.value.trim()) ||
    content.scoring.entries.some((entry) => !Number.isFinite(entry.maxScore) || entry.maxScore <= 0 ||
      !Number.isFinite(entry.partialScore) || typeof entry.partialScore !== "number" || entry.partialScore < 0 || entry.partialScore > entry.maxScore)) {
    throw new Error("Answer Key หรือ Scoring Rules ของ Version ยังไม่ถูกต้อง");
  }
  if (expectedPartIds.includes("tgat3")) {
    const tgat3Questions = current.manifest.questionMap.filter((question) => question.partId === "tgat3");
    if (!content.tgat3Rules || content.tgat3Rules.length !== tgat3Questions.length ||
      content.tgat3Rules.some((rule, index) => !isValidTgat3ScoringRule(rule) || rule.isReviewed !== true ||
        rule.questionNumber !== tgat3Questions[index].ordinal)) {
      throw new Error("TGAT3 Dynamic Scoring Revision ยังไม่ครบหรือยังไม่ได้ Review");
    }
  }
  const artifactSources = (await Promise.all(current.manifest.artifacts.map(async (artifact) => ({
    artifactId: artifact.id,
    file: await artifactStorage.read(artifact),
  })))).filter((source): source is { artifactId: string; file: Blob } => source.file !== null);
  const validation = await validateExamVersionPublication({
    requiredPartIds: content.requiredPartIds,
    manifest: current.manifest,
    answerKey: { revisionId: content.answerKey.revisionId, questionIds: content.answerKey.entries.map((entry) => entry.questionId) },
    scoring: { revisionId: content.scoring.revisionId, questionIds: content.scoring.entries.map((entry) => entry.questionId) },
    review: { manifestId: content.review.manifestId, questionIds: content.review.reviewedQuestionIds },
    artifactSources,
  });
  if (!validation.ready) throw new Error(`เผยแพร่ไม่ได้: ${validation.issues.map((issue) => issue.subject ? `${issue.code} (${issue.subject})` : issue.code).join(", ")}`);
  const payload = { ...current.manifest, status: "published" as const, publishedAt };
  const manifest = parseExamVersionManifest({
    ...payload,
    manifestHash: await computeExamVersionManifestHash(payload),
  });
  if (!manifest) throw new Error("Manifest ไม่ผ่าน Contract");
  if (!await verifyExamVersionManifestHash(manifest)) throw new Error("Published Manifest Hash ไม่ถูกต้อง");
  const next = Object.freeze({ ...current, manifest, updatedAt: publishedAt });
  rows[index] = next;
  saveRows(rows);
  return next;
  });
}
