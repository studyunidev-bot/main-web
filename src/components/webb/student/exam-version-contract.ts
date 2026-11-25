export type ExamArtifactRef = Readonly<{
  id: string;
  partId: string;
  partCode?: string;
  objectKey: string;
  objectVersion: string;
  sha256: string;
}>;

export type ExamVersionQuestionRef = Readonly<{
  partId: string;
  questionId: string;
  ordinal: number;
}>;

export type ExamContentMode = "pdf" | "structured";

export type ExamVersionPartSnapshot = Readonly<{
  partId: string;
  partCode?: string;
  title: string;
  ordinal: number;
  contentMode: ExamContentMode;
}>;

export type ExamSetPartDefinition = Readonly<{
  partId: string;
  examSetId: string;
  partCode: string;
  title: string;
  ordinal: number;
}>;

export type ExamVersionManifest = Readonly<{
  schemaVersion: 1;
  canonicalizationAlgorithm?: "WEBB-CJSON-1";
  examVersionId: string;
  examSetId: string;
  versionLabel: string;
  status: "draft" | "review" | "published" | "retired";
  artifacts: readonly ExamArtifactRef[];
  questionMap: readonly ExamVersionQuestionRef[];
  /** Optional for schema v1 compatibility; absent parts remain legacy/unmodeled. */
  parts?: readonly ExamVersionPartSnapshot[];
  requiredPartIds?: readonly string[];
  answerKeyRevisionId: string;
  scoringRevisionId: string;
  reviewManifestId: string;
  manifestHash: string;
  /** SHA-256 of the version-scoped Answer Key, Scoring and Review snapshot. */
  contentHash?: string;
  /** Version 2 binds Part settings and PDF Answer Slots into contentHash. */
  contentHashVersion?: 2;
  /** An authorized Admin Save activated this immutable Version without a separate reviewer. */
  activationMode?: "admin-save";
  publishedAt?: string;
}>;

export type BoundVersionBinding = {
  examVersionId: string;
  examSetId: string;
  manifestHash: string;
  answerKeyRevisionId: string;
  scoringRevisionId: string;
  reviewManifestId: string;
};

export type ExamVersionPartBindingInput = {
  examSetId: string;
  requiredPartIds: readonly string[];
  definitions: readonly ExamSetPartDefinition[];
  parts: readonly ExamVersionPartSnapshot[];
  artifacts: readonly Pick<ExamArtifactRef, "partId">[];
  questionMap: readonly Pick<ExamVersionQuestionRef, "partId">[];
};

/** Pure relationship validation. It never creates parts, questions, or answer slots. */
export function validateExamVersionPartBindings(input: ExamVersionPartBindingInput): string[] {
  const issues: string[] = [];
  const definitionById = new Map(input.definitions.map((part) => [part.partId, part]));
  const partIds = new Set<string>();
  const ordinals = new Set<number>();
  for (const part of input.parts) {
    if (partIds.has(part.partId)) issues.push(`duplicate-part-id:${part.partId}`);
    if (ordinals.has(part.ordinal)) issues.push(`duplicate-part-ordinal:${part.ordinal}`);
    partIds.add(part.partId);
    ordinals.add(part.ordinal);
    const definition = definitionById.get(part.partId);
    if (!definition) issues.push(`unknown-part:${part.partId}`);
    else if (definition.examSetId !== input.examSetId) issues.push(`part-set-mismatch:${part.partId}`);
    else if (definition.partCode !== part.partCode) issues.push(`part-code-mismatch:${part.partId}`);
    else if (definition.ordinal !== part.ordinal) issues.push(`part-ordinal-mismatch:${part.partId}`);
  }
  for (const requiredPartId of input.requiredPartIds) {
    if (!partIds.has(requiredPartId)) issues.push(`required-part-missing:${requiredPartId}`);
  }
  for (const artifact of input.artifacts) {
    if (!partIds.has(artifact.partId)) issues.push(`unknown-artifact-part:${artifact.partId}`);
  }
  for (const question of input.questionMap) {
    if (!partIds.has(question.partId)) issues.push(`unknown-question-part:${question.partId}`);
  }
  for (const part of input.parts) {
    if (part.contentMode === "pdf" && !input.artifacts.some((artifact) => artifact.partId === part.partId)) {
      issues.push(`pdf-artifact-missing:${part.partId}`);
    }
    if (part.contentMode === "structured" && !input.questionMap.some((question) => question.partId === part.partId)) {
      issues.push(`structured-questions-missing:${part.partId}`);
    }
  }
  return issues;
}

export type PersistedExamQuestionBinding = Readonly<{
  id: string;
  examVersionId: string;
  partId: string;
  questionKey: string;
  revision: number;
  content: unknown;
}>;

/** Verifies authored rows; it deliberately never manufactures question rows from a Manifest/PDF. */
export function validatePersistedQuestionBindings(
  refs: readonly ExamVersionQuestionRef[],
  rows: readonly PersistedExamQuestionBinding[],
  examVersionId: string,
  revision: number,
): string[] {
  const issues: string[] = [];
  const rowsById = new Map(rows.map((row) => [row.id, row]));
  for (const ref of refs) {
    const row = rowsById.get(ref.questionId);
    if (!row) {
      issues.push(`question-not-persisted:${ref.questionId}`);
      continue;
    }
    if (row.examVersionId !== examVersionId) issues.push(`question-version-mismatch:${ref.questionId}`);
    if (row.partId !== ref.partId) issues.push(`question-part-mismatch:${ref.questionId}`);
    if (row.questionKey !== `${ref.partId}:${ref.ordinal}`) issues.push(`question-key-mismatch:${ref.questionId}`);
    if (row.revision !== revision) issues.push(`question-revision-mismatch:${ref.questionId}`);
    if (!isRecord(row.content) || Object.keys(row.content).length === 0) issues.push(`question-content-missing:${ref.questionId}`);
    else if (row.content.source === "versioned-pdf") issues.push(`question-is-pdf-slot:${ref.questionId}`);
  }
  if (rows.length !== refs.length) issues.push("question-row-count-mismatch");
  return issues;
}

export type LegacyVersionUnknownReason =
  | "missing-version-id"
  | "missing-exam-set-id"
  | "missing-manifest-hash"
  | "missing-revision-reference"
  | "legacy-label-only"
  | "legacy-snapshot-v1"
  | "invalid-binding";

export type VersionBinding =
  | ({ status: "bound" } & BoundVersionBinding)
  | { status: "legacy-unknown"; reason: LegacyVersionUnknownReason; legacyVersionLabel?: string }
  | { status: "mismatch"; fields: (keyof BoundVersionBinding)[] };

export type VersionBindingInput = {
  examVersionId?: unknown;
  examSetId?: unknown;
  manifestHash?: unknown;
  answerKeyRevisionId?: unknown;
  scoringRevisionId?: unknown;
  reviewManifestId?: unknown;
  version?: unknown;
  examSnapshot?: unknown;
};

export type VersionBindingComparison =
  | { status: "match"; binding: ({ status: "bound" } & BoundVersionBinding) }
  | { status: "mismatch"; fields: (keyof BoundVersionBinding)[] }
  | { status: "legacy-unknown"; reason: LegacyVersionUnknownReason; legacyVersionLabel?: string };

const bindingFields: (keyof BoundVersionBinding)[] = [
  "examVersionId",
  "examSetId",
  "manifestHash",
  "answerKeyRevisionId",
  "scoringRevisionId",
  "reviewManifestId",
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isSha256 = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f\d]{64}$/i.test(value);

function hasAnyBindingField(record: Record<string, unknown>): boolean {
  return bindingFields.some((field) => record[field] !== undefined);
}

function parseBindingIdentity(value: unknown): BoundVersionBinding | null {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.examVersionId) ||
    !isNonEmptyString(value.examSetId) ||
    !isSha256(value.manifestHash) ||
    !isNonEmptyString(value.answerKeyRevisionId) ||
    !isNonEmptyString(value.scoringRevisionId) ||
    !isNonEmptyString(value.reviewManifestId)
  ) return null;

  return {
    examVersionId: value.examVersionId,
    examSetId: value.examSetId,
    manifestHash: value.manifestHash,
    answerKeyRevisionId: value.answerKeyRevisionId,
    scoringRevisionId: value.scoringRevisionId,
    reviewManifestId: value.reviewManifestId,
  };
}

function unknownBindingReason(record: Record<string, unknown>): LegacyVersionUnknownReason {
  if (record.examVersionId !== undefined && !isNonEmptyString(record.examVersionId)) {
    return "invalid-binding";
  }
  if (!isNonEmptyString(record.examVersionId)) return "missing-version-id";
  if (record.examSetId !== undefined && !isNonEmptyString(record.examSetId)) {
    return "invalid-binding";
  }
  if (!isNonEmptyString(record.examSetId)) return "missing-exam-set-id";
  if (!isSha256(record.manifestHash)) {
    return record.manifestHash === undefined ? "missing-manifest-hash" : "invalid-binding";
  }
  if (bindingFields.slice(3).some((field) => !isNonEmptyString(record[field]))) {
    return "missing-revision-reference";
  }
  return "invalid-binding";
}

function bindingMismatch(left: BoundVersionBinding, right: BoundVersionBinding) {
  return bindingFields.filter((field) => left[field] !== right[field]);
}

export function parseExamVersionManifest(value: unknown): ExamVersionManifest | null {
  if (!isRecord(value) || value.schemaVersion !== 1) return null;
  if (
    !isNonEmptyString(value.examVersionId) ||
    !isNonEmptyString(value.examSetId) ||
    !isNonEmptyString(value.versionLabel) ||
    !["draft", "review", "published", "retired"].includes(String(value.status)) ||
    !isNonEmptyString(value.answerKeyRevisionId) ||
    !isNonEmptyString(value.scoringRevisionId) ||
    !isNonEmptyString(value.reviewManifestId) ||
    !isSha256(value.manifestHash) ||
    (value.contentHash !== undefined && !isSha256(value.contentHash)) ||
    (value.contentHashVersion !== undefined && value.contentHashVersion !== 2) ||
    (value.activationMode !== undefined && value.activationMode !== "admin-save") ||
    !Array.isArray(value.artifacts) ||
    !Array.isArray(value.questionMap)
  ) return null;

  const artifacts = value.artifacts;
  const questionMap = value.questionMap;
  if (!artifacts.every((artifact) =>
    isRecord(artifact) &&
    isNonEmptyString(artifact.id) &&
    isNonEmptyString(artifact.partId) &&
    isNonEmptyString(artifact.objectKey) &&
    isNonEmptyString(artifact.objectVersion) &&
    isSha256(artifact.sha256)
  )) return null;
  if (!questionMap.every((question) =>
    isRecord(question) &&
    isNonEmptyString(question.partId) &&
    isNonEmptyString(question.questionId) &&
    typeof question.ordinal === "number" && Number.isInteger(question.ordinal) && question.ordinal > 0
  )) return null;
  const parts = value.parts;
  const requiredPartIds = value.requiredPartIds;
  if (parts !== undefined && (!Array.isArray(parts) || !parts.every((part) =>
    isRecord(part) && isNonEmptyString(part.partId) &&
    (part.partCode === undefined || isNonEmptyString(part.partCode)) && isNonEmptyString(part.title) &&
    typeof part.ordinal === "number" && Number.isInteger(part.ordinal) && part.ordinal > 0 &&
    (part.contentMode === "pdf" || part.contentMode === "structured")
  ))) return null;
  if (requiredPartIds !== undefined && (!Array.isArray(requiredPartIds) || !requiredPartIds.every(isNonEmptyString))) return null;
  if (new Set(artifacts.map((artifact) => (artifact as Record<string, unknown>).id)).size !== artifacts.length) return null;
  const questionPositions = questionMap.map((question) => {
    const row = question as Record<string, unknown>;
    return `${String(row.partId)}:${String(row.ordinal)}`;
  });
  const questionIds = questionMap.map((question) => (question as Record<string, unknown>).questionId);
  if (new Set(questionPositions).size !== questionPositions.length || new Set(questionIds).size !== questionIds.length) return null;
  if (Array.isArray(parts)) {
    const partIds = parts.map((part) => (part as Record<string, unknown>).partId as string);
    const ordinals = parts.map((part) => (part as Record<string, unknown>).ordinal as number);
    if (new Set(partIds).size !== partIds.length || new Set(ordinals).size !== ordinals.length) return null;
    const partIdSet = new Set(partIds);
    if ([...artifacts, ...questionMap].some((item) => !partIdSet.has(String((item as Record<string, unknown>).partId)))) return null;
    if (Array.isArray(requiredPartIds) && requiredPartIds.some((partId) => !partIdSet.has(partId as string))) return null;
  }

  const status = value.status as ExamVersionManifest["status"];
  if (status === "published" && (
    (Array.isArray(parts)
      ? parts.length === 0 || parts.some((part) => {
        const row = part as Record<string, unknown>;
        return row.contentMode === "structured"
          ? !questionMap.some((question) => (question as Record<string, unknown>).partId === row.partId)
          : row.contentMode === "pdf" && !artifacts.some((artifact) => (artifact as Record<string, unknown>).partId === row.partId);
      })
      : artifacts.length === 0 || questionMap.length === 0) ||
    !isNonEmptyString(value.publishedAt) ||
    !Number.isFinite(Date.parse(String(value.publishedAt)))
  )) return null;

  const frozenArtifacts = Object.freeze(artifacts.map((artifact) => {
    const row = artifact as Record<string, unknown>;
    return Object.freeze({
      id: row.id as string,
      partId: row.partId as string,
      ...(isNonEmptyString(row.partCode) ? { partCode: row.partCode } : {}),
      objectKey: row.objectKey as string,
      objectVersion: row.objectVersion as string,
      sha256: row.sha256 as string,
    });
  })) as readonly ExamArtifactRef[];
  const frozenQuestionMap = Object.freeze(questionMap.map((question) => {
    const row = question as Record<string, unknown>;
    return Object.freeze({
      partId: row.partId as string,
      questionId: row.questionId as string,
      ordinal: row.ordinal as number,
    });
  })) as readonly ExamVersionQuestionRef[];
  const frozenParts = Array.isArray(parts) ? Object.freeze(parts.map((part) => {
    const row = part as Record<string, unknown>;
    return Object.freeze({
      partId: row.partId as string,
      ...(isNonEmptyString(row.partCode) ? { partCode: row.partCode } : {}),
      title: row.title as string,
      ordinal: row.ordinal as number,
      contentMode: row.contentMode as ExamContentMode,
    });
  })) as readonly ExamVersionPartSnapshot[] : undefined;

  return Object.freeze({
    schemaVersion: 1,
    ...(value.canonicalizationAlgorithm === "WEBB-CJSON-1" ? { canonicalizationAlgorithm: "WEBB-CJSON-1" as const } : {}),
    examVersionId: value.examVersionId,
    examSetId: value.examSetId,
    versionLabel: value.versionLabel,
    status,
    artifacts: frozenArtifacts,
    questionMap: frozenQuestionMap,
    ...(frozenParts ? { parts: frozenParts } : {}),
    ...(Array.isArray(requiredPartIds) ? { requiredPartIds: Object.freeze([...requiredPartIds]) as readonly string[] } : {}),
    answerKeyRevisionId: value.answerKeyRevisionId,
    scoringRevisionId: value.scoringRevisionId,
    reviewManifestId: value.reviewManifestId,
    manifestHash: value.manifestHash,
    ...(isSha256(value.contentHash) ? { contentHash: value.contentHash } : {}),
    ...(value.contentHashVersion === 2 ? { contentHashVersion: 2 as const } : {}),
    ...(value.activationMode === "admin-save" ? { activationMode: "admin-save" as const } : {}),
    ...(isNonEmptyString(value.publishedAt) ? { publishedAt: value.publishedAt } : {}),
  });
}

/** Restores fields omitted by older parsers from the immutable Version Part rows before checking their original hash. */
export function restoreLegacyExamVersionPartCodes(
  value: unknown,
  snapshots: readonly Readonly<{ partId: string; partCodeSnapshot: string }>[],
): unknown {
  if (!isRecord(value) || !Array.isArray(value.parts)) return value;
  const codeByPartId = new Map(snapshots.map((snapshot) => [snapshot.partId, snapshot.partCodeSnapshot]));
  let changed = false;
  const parts = value.parts.map((part) => {
    if (!isRecord(part) || part.partCode !== undefined || !isNonEmptyString(part.partId)) return part;
    const partCode = codeByPartId.get(part.partId);
    if (!partCode) return part;
    changed = true;
    return { ...part, partCode };
  });
  return changed ? { ...value, parts } : value;
}

function canonicalJson(value: unknown, stack = new Set<object>()): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Canonical JSON ไม่รองรับตัวเลขที่ไม่ finite");
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) {
    if (stack.has(value)) throw new TypeError("Canonical JSON ไม่รองรับข้อมูลวนซ้ำ");
    stack.add(value);
    const result = `[${value.map((item) => canonicalJson(item, stack)).join(",")}]`;
    stack.delete(value);
    return result;
  }
  if (isRecord(value)) {
    if (stack.has(value)) throw new TypeError("Canonical JSON ไม่รองรับข้อมูลวนซ้ำ");
    stack.add(value);
    const keys = Object.keys(value).sort();
    const result = `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key], stack)}`).join(",")}}`;
    stack.delete(value);
    return result;
  }
  throw new TypeError("Canonical JSON มีชนิดข้อมูลที่ไม่รองรับ");
}

export function canonicalExamVersionManifestBytes(value: unknown): Uint8Array {
  if (!isRecord(value)) throw new TypeError("Manifest ไม่ถูกต้อง");
  const { manifestHash: _manifestHash, ...payload } = value;
  return new TextEncoder().encode(canonicalJson(payload));
}

export async function computeExamVersionManifestHash(value: unknown): Promise<string> {
  const bytes = canonicalExamVersionManifestBytes(value);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes.slice().buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type ExamContentSnapshotInput = {
  requiredPartIds: readonly string[];
  questions: readonly { questionId: string; partId: string; ordinal: number; content: unknown }[];
  answerKey: { entries: readonly unknown[] };
  scoring: { entries: readonly unknown[] };
  tgat3Rules?: readonly unknown[];
  partSettings?: readonly {
    partId: string;
    contentMode: string;
    metadataSnapshot: unknown;
    answerSlots?: readonly { slotKey: string; ordinal: number; responseType: string }[];
  }[];
};

/** Hashes authored question bodies and version-bound scoring content, excluding review evidence to avoid a hash cycle. */
export async function computeExamVersionContentHash(input: ExamContentSnapshotInput): Promise<string> {
  return computeExamVersionManifestHash({
    contentSchema: "WEBB-CONTENT-1",
    requiredPartIds: [...input.requiredPartIds],
    questions: input.questions.map((question) => ({
      questionId: question.questionId,
      partId: question.partId,
      ordinal: question.ordinal,
      content: question.content,
    })),
    answerKey: { entries: [...input.answerKey.entries] },
    scoring: { entries: [...input.scoring.entries] },
    ...(input.tgat3Rules ? { tgat3Rules: [...input.tgat3Rules] } : {}),
    ...(input.partSettings ? { partSettings: input.partSettings.slice().sort((left, right) => left.partId.localeCompare(right.partId)).map((part) => ({
      partId: part.partId,
      contentMode: part.contentMode,
      metadataSnapshot: part.metadataSnapshot,
      answerSlots: (part.answerSlots || []).slice().sort((left, right) => left.ordinal - right.ordinal || left.slotKey.localeCompare(right.slotKey))
        .map((slot) => ({ slotKey: slot.slotKey, ordinal: slot.ordinal, responseType: slot.responseType })),
    })) } : {}),
  });
}

export async function verifyExamVersionManifestHash(value: unknown): Promise<boolean> {
  if (!isRecord(value) || value.canonicalizationAlgorithm !== "WEBB-CJSON-1" || !isSha256(value.manifestHash)) return false;
  return (await computeExamVersionManifestHash(value)) === value.manifestHash.toLowerCase();
}

export function resolveVersionBinding(recordValue: unknown): VersionBinding {
  if (!isRecord(recordValue)) return { status: "legacy-unknown", reason: "invalid-binding" };
  const record = recordValue;
  const directIdentity = parseBindingIdentity(record);
  const hasDirectFields = hasAnyBindingField(record);
  const snapshot = record.examSnapshot;

  if (isRecord(snapshot) && snapshot.schemaVersion === 1) {
    return {
      status: "legacy-unknown",
      reason: "legacy-snapshot-v1",
      ...(isNonEmptyString(snapshot.version) ? { legacyVersionLabel: snapshot.version } : {}),
    };
  }
  if (snapshot !== undefined && snapshot !== null && (!isRecord(snapshot) || (snapshot.schemaVersion !== 1 && snapshot.schemaVersion !== 2))) {
    return {
      status: "legacy-unknown",
      reason: "invalid-binding",
      ...(isRecord(snapshot) && isNonEmptyString(snapshot.version)
        ? { legacyVersionLabel: snapshot.version }
        : {}),
    };
  }

  if (hasDirectFields && !directIdentity) {
    return {
      status: "legacy-unknown",
      reason: unknownBindingReason(record),
      ...(isNonEmptyString(record.version) ? { legacyVersionLabel: record.version } : {}),
    };
  }

  const snapshotIdentity = isRecord(snapshot) && snapshot.schemaVersion === 2
    ? parseBindingIdentity(snapshot)
    : null;
  if (isRecord(snapshot) && snapshot.schemaVersion === 2 && !snapshotIdentity) {
    return { status: "legacy-unknown", reason: unknownBindingReason(snapshot) };
  }
  if (directIdentity && snapshotIdentity) {
    const fields = bindingMismatch(directIdentity, snapshotIdentity);
    if (fields.length) return { status: "mismatch", fields };
  }
  const identity = directIdentity || snapshotIdentity;
  if (identity) return { status: "bound", ...identity };

  if (snapshot !== undefined && snapshot !== null) {
    return {
      status: "legacy-unknown",
      reason: "invalid-binding",
      ...(isRecord(snapshot) && isNonEmptyString(snapshot.version)
        ? { legacyVersionLabel: snapshot.version }
        : {}),
    };
  }
  if (isNonEmptyString(record.version)) {
    return { status: "legacy-unknown", reason: "legacy-label-only", legacyVersionLabel: record.version };
  }
  return { status: "legacy-unknown", reason: unknownBindingReason(record) };
}

export function compareVersionBinding(
  expected: BoundVersionBinding,
  record: unknown,
): VersionBindingComparison {
  const resolved = resolveVersionBinding(record);
  if (resolved.status === "mismatch") return resolved;
  if (resolved.status === "legacy-unknown") return resolved;
  const fields = bindingMismatch(expected, resolved);
  return fields.length
    ? { status: "mismatch", fields }
    : { status: "match", binding: resolved };
}

export type ExamVersionPublicationIssueCode =
  | "invalid-manifest"
  | "manifest-hash-unverified"
  | "published-version-immutable"
  | "required-part-missing"
  | "question-content-missing"
  | "answer-key-revision-mismatch"
  | "answer-key-question-missing"
  | "scoring-revision-mismatch"
  | "scoring-question-missing"
  | "review-revision-mismatch"
  | "review-question-missing"
  | "artifact-source-hash-unverified";

export type ExamVersionPublicationIssue = Readonly<{
  code: ExamVersionPublicationIssueCode;
  subject?: string;
}>;

export type ExamVersionPublicationInput = Readonly<{
  requiredPartIds: readonly string[];
  manifest: unknown;
  answerKey: Readonly<{ revisionId: string; questionIds: readonly string[] }>;
  scoring: Readonly<{ revisionId: string; questionIds: readonly string[] }>;
  review: Readonly<{ manifestId: string; questionIds: readonly string[] }>;
  /** Stable review IDs include `pdf:<partId>:<ordinal>` for PDF-backed answer slots. */
  reviewItemIds?: readonly string[];
  /** Source files supplied by the authoring flow for byte-level verification. */
  artifactSources: readonly Readonly<{ artifactId: string; file: Blob }>[];
}>;

export type ExamVersionPublicationValidation = Readonly<{
  ready: boolean;
  issues: readonly ExamVersionPublicationIssue[];
  manifest?: ExamVersionManifest;
}>;

const sameMembers = (actual: readonly string[], expected: readonly string[]) =>
  actual.length === expected.length &&
  new Set(actual).size === actual.length &&
  expected.every((id) => actual.includes(id));

export async function validateExamVersionPublication(
  input: ExamVersionPublicationInput,
): Promise<ExamVersionPublicationValidation> {
  const manifest = parseExamVersionManifest(input.manifest);
  if (!manifest) {
    return { ready: false, issues: [{ code: "invalid-manifest" }] };
  }

  const issues: ExamVersionPublicationIssue[] = [];
  if (manifest.status === "published" || manifest.status === "retired") {
    issues.push({ code: "published-version-immutable", subject: manifest.examVersionId });
  }
  if (!await verifyExamVersionManifestHash(input.manifest)) {
    issues.push({ code: "manifest-hash-unverified", subject: manifest.examVersionId });
  }

  const artifactParts = new Set(manifest.artifacts.map((artifact) => artifact.partId));
  const versionParts = new Map((manifest.parts || []).map((part) => [part.partId, part]));
  for (const partId of input.requiredPartIds) {
    const part = versionParts.get(partId);
    if ((!part || part.contentMode === "pdf") && !artifactParts.has(partId)) issues.push({ code: "required-part-missing", subject: partId });
    if ((!part || part.contentMode === "structured") && !manifest.questionMap.some((question) => question.partId === partId)) {
      issues.push({ code: "question-content-missing", subject: partId });
    }
  }
  const questionIds = manifest.questionMap.map((question) => question.questionId);
  if (manifest.answerKeyRevisionId !== input.answerKey.revisionId) {
    issues.push({ code: "answer-key-revision-mismatch" });
  }
  if (!sameMembers(input.answerKey.questionIds, questionIds)) {
    issues.push({ code: "answer-key-question-missing" });
  }
  if (manifest.scoringRevisionId !== input.scoring.revisionId) {
    issues.push({ code: "scoring-revision-mismatch" });
  }
  if (!sameMembers(input.scoring.questionIds, questionIds)) {
    issues.push({ code: "scoring-question-missing" });
  }
  if (manifest.reviewManifestId !== input.review.manifestId) {
    issues.push({ code: "review-revision-mismatch" });
  }
  if (!sameMembers(input.review.questionIds, input.reviewItemIds ?? questionIds)) {
    issues.push({ code: "review-question-missing" });
  }
  for (const artifact of manifest.artifacts) {
    const source = input.artifactSources.find((item) => item.artifactId === artifact.id);
    if (!source) {
      issues.push({ code: "artifact-source-hash-unverified", subject: artifact.id });
      continue;
    }
    const digest = await globalThis.crypto.subtle.digest("SHA-256", await source.file.arrayBuffer());
    const sourceHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (sourceHash !== artifact.sha256.toLowerCase()) {
      issues.push({ code: "artifact-source-hash-unverified", subject: artifact.id });
    }
  }

  return issues.length
    ? { ready: false, issues: Object.freeze(issues), manifest }
    : { ready: true, issues: Object.freeze([]), manifest };
}
