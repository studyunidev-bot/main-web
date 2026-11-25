type JsonRecord = Record<string, unknown>;

export function isStudentResultVersionBound(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const result = value as JsonRecord;
  const purchase = result.purchase;
  const attempt = result.attempt;
  const version = result.examVersion;
  if (!purchase || typeof purchase !== "object" || Array.isArray(purchase) ||
    !attempt || typeof attempt !== "object" || Array.isArray(attempt) ||
    !version || typeof version !== "object" || Array.isArray(version)) return false;
  const purchaseRow = purchase as JsonRecord;
  const attemptRow = attempt as JsonRecord;
  const versionRow = version as JsonRecord;
  const versionId = result.examVersionId;
  const manifestHash = result.manifestHash;
  return typeof result.purchaseId === "string" && result.purchaseId === purchaseRow.id &&
    typeof result.attemptId === "string" && result.attemptId === attemptRow.id && attemptRow.purchaseId === purchaseRow.id &&
    typeof versionId === "string" && versionId === purchaseRow.examVersionId && versionId === attemptRow.examVersionId && versionId === versionRow.id &&
    typeof manifestHash === "string" && manifestHash === purchaseRow.manifestHash && manifestHash === attemptRow.manifestHash && manifestHash === versionRow.manifestHash &&
    result.versionBindingStatus === "KNOWN" && purchaseRow.versionBindingStatus === "KNOWN" && attemptRow.versionBindingStatus === "KNOWN" &&
    attemptRow.status === "submitted";
}

export function selectReadableStudentPaidResults<T extends { id: string; purchaseId: string; partsJson: unknown }>(
  rows: readonly T[],
  resultId?: string | null,
): { results: T[]; invalidRequested: boolean } {
  const isReadable = (row: T) => {
    if (!isStudentResultVersionBound(row)) return false;
    try {
      projectStudentResultParts(row.partsJson);
      return true;
    } catch {
      return false;
    }
  };
  if (resultId) {
    const requested = rows.find((row) => row.id === resultId);
    return { results: requested && isReadable(requested) ? [requested] : [], invalidRequested: Boolean(requested && !isReadable(requested)) };
  }
  const latestByPurchase = new Map<string, T>();
  for (const row of rows) {
    if (isReadable(row) && !latestByPurchase.has(row.purchaseId)) latestByPurchase.set(row.purchaseId, row);
  }
  return { results: [...latestByPurchase.values()], invalidRequested: false };
}

export function projectStudentResultParts(value: unknown) {
  if (!Array.isArray(value)) throw new Error("STUDENT_RESULT_INVALID");
  return value.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("STUDENT_RESULT_INVALID");
    const part = entry as JsonRecord;
    if (typeof part.partId !== "string" || typeof part.score !== "number" || !Number.isFinite(part.score) ||
      typeof part.maxScore !== "number" || !Number.isFinite(part.maxScore)) throw new Error("STUDENT_RESULT_INVALID");
    return {
      partId: part.partId,
      title: typeof part.title === "string" ? part.title : part.partId,
      score: part.score,
      maxScore: part.maxScore,
      ...(part.categoryScoring === true ? { categoryScoring: true as const } : {}),
      questions: Array.isArray(part.questions) ? part.questions : undefined,
      categories: Array.isArray(part.categories) ? part.categories : undefined,
    };
  });
}

export function projectStudentExamResult(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("STUDENT_RESULT_INVALID");
  const result = value as JsonRecord;
  const createdAt = result.createdAt instanceof Date
    ? result.createdAt.toISOString()
    : typeof result.createdAt === "string" ? result.createdAt : null;
  if (typeof result.id !== "string" || typeof result.totalScore !== "number" || !Number.isFinite(result.totalScore) ||
    typeof result.maxScore !== "number" || !Number.isFinite(result.maxScore) || !createdAt ||
    typeof result.examVersionId !== "string" || typeof result.manifestHash !== "string" ||
    typeof result.versionBindingStatus !== "string" || !Array.isArray(result.partsJson)) {
    throw new Error("STUDENT_RESULT_INVALID");
  }
  const parts = projectStudentResultParts(result.partsJson);
  return {
    id: result.id,
    totalScore: result.totalScore,
    maxScore: result.maxScore,
    parts,
    createdAt,
    examVersionId: result.examVersionId,
    manifestHash: result.manifestHash,
    versionBindingStatus: result.versionBindingStatus,
  };
}
