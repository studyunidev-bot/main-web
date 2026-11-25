type RankingRow = {
  studentId?: unknown;
  totalScore?: unknown;
  maxScore?: unknown;
  isPublished?: unknown;
  examVersionId?: unknown;
  manifestHash?: unknown;
  versionBindingStatus?: unknown;
  attempt?: { status?: unknown; examVersionId?: unknown; manifestHash?: unknown; versionBindingStatus?: unknown } | null;
  purchase?: { examVersionId?: unknown; manifestHash?: unknown; versionBindingStatus?: unknown; order?: { status?: unknown } | null } | null;
};

const MINIMUM_COHORT_SIZE = 10;

export function getWebbRankingPeriodStart(period: "week" | "month" | null, now = new Date()): Date | null {
  if (!period) return null;
  const bangkokOffsetMs = 7 * 60 * 60 * 1000;
  const local = new Date(now.getTime() + bangkokOffsetMs);
  const day = period === "month" ? 1 : local.getUTCDate() - (local.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), day) - bangkokOffsetMs);
}

function normalizedScore(row: RankingRow): number | null {
  const score = row.totalScore;
  const maxScore = row.maxScore;
  if (typeof score !== "number" || !Number.isFinite(score) || typeof maxScore !== "number" ||
    !Number.isFinite(maxScore) || maxScore <= 0 || score < 0 || score > maxScore) return null;
  return score / maxScore;
}

function isEligible(row: RankingRow, examVersionId: string): boolean {
  const attempt = row.attempt;
  const purchase = row.purchase;
  return typeof row.studentId === "string" && row.studentId.length > 0 && row.isPublished === true &&
    row.examVersionId === examVersionId && typeof row.manifestHash === "string" && row.manifestHash.length > 0 &&
    row.versionBindingStatus === "KNOWN" && attempt?.status === "submitted" &&
    attempt.examVersionId === examVersionId && attempt.manifestHash === row.manifestHash && attempt.versionBindingStatus === "KNOWN" &&
    purchase?.order?.status === "PAID" && purchase.examVersionId === examVersionId &&
    purchase.manifestHash === row.manifestHash && purchase.versionBindingStatus === "KNOWN";
}

export function projectWebbStudentCohortRank(rows: readonly RankingRow[], studentId: string, examVersionId: string) {
  const bestByStudent = new Map<string, number>();
  for (const row of rows) {
    if (!isEligible(row, examVersionId)) continue;
    const score = normalizedScore(row);
    if (score === null) continue;
    const id = row.studentId as string;
    const current = bestByStudent.get(id);
    if (current === undefined || score > current) bestByStudent.set(id, score);
  }

  return projectWebbStudentRankFromScores([...bestByStudent].map(([id, score]) => ({ studentId: id, score })), studentId);
}

export function projectWebbStudentRankFromScores(scores: readonly { studentId: string; score: number }[], studentId: string) {
  const bestByStudent = new Map<string, number>();
  for (const row of scores) {
    if (!row.studentId || !Number.isFinite(row.score) || row.score < 0 || row.score > 1) continue;
    const current = bestByStudent.get(row.studentId);
    if (current === undefined || row.score > current) bestByStudent.set(row.studentId, row.score);
  }
  if (bestByStudent.size < MINIMUM_COHORT_SIZE || !bestByStudent.has(studentId)) {
    return { available: false, rankPosition: null, rankTotal: null };
  }
  const orderedScores = [...bestByStudent.values()].sort((left, right) => right - left);
  const ownScore = bestByStudent.get(studentId)!;
  const rankPosition = orderedScores.findIndex((score) => score === ownScore) + 1;
  return { available: true, rankPosition, rankTotal: bestByStudent.size };
}
