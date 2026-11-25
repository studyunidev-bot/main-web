import { Prisma } from "@prisma/client";

export function currentAdminResults() {
  return Prisma.sql`
    SELECT DISTINCT ON (r."purchaseId") r.id, r."isPublished", r."totalScore", r."maxScore",
           COALESCE(a."submittedAt", r."createdAt") AS "submittedAt"
    FROM webb_exam_results r
    JOIN webb_attempts a ON a.id = r."attemptId" AND a."purchaseId" = r."purchaseId"
    JOIN webb_purchases p ON p.id = r."purchaseId"
    JOIN webb_orders o ON o.id = p."orderId"
    WHERE a.status = 'submitted' AND o.status = 'PAID'
      AND NOT EXISTS (SELECT 1 FROM webb_purchase_revocations v WHERE v."purchaseId" = p.id)
    ORDER BY r."purchaseId", COALESCE(a."submittedAt", r."createdAt") DESC, r."createdAt" DESC, r.id DESC
  `;
}

export type AdminResultHistoryReason = "CANCELLED" | "REFUNDED" | "REVOKED" | "SUPERSEDED" | "INELIGIBLE";

type ResultReportFilters = {
  scope: "current" | "history";
  page: number;
  limit: number;
  q?: string;
  from?: Date;
  toExclusive?: Date;
  education?: string;
  province?: string;
  productId?: string;
  examSetId?: string;
  examVersionId?: string;
  versionBindingStatus?: "KNOWN" | "LEGACY_UNKNOWN";
  isPublished?: boolean;
};

type ResultVersionBucket = {
  examVersionId: string | null;
  versionBindingStatus: string;
  isPublished: boolean;
  count: number;
  totalScore: number;
  averageScore: number;
  averageMaxScore: number;
};

export type AdminResultReport = {
  rows: { id: string; historyReason: AdminResultHistoryReason | null }[];
  count: number;
  submittedCount: number;
  totalScore: number;
  highestScore: number | null;
  averageScore: number | null;
  averageMaxScore: number | null;
  scales: ResultScoreScale[];
  byVersionAndPublication: ResultVersionBucket[];
};

export function adminResultReportQuery({
  scope, page, limit, q, from, toExclusive, education, province, productId, examSetId,
  examVersionId, versionBindingStatus, isPublished,
}: ResultReportFilters) {
  const scopeFilter = scope === "history" ? Prisma.sql`current.id IS NULL` : Prisma.sql`current.id IS NOT NULL`;
  const historyReason = scope === "history" ? Prisma.sql`CASE
    WHEN o.status IN ('CANCELLED', 'REFUNDED') THEN o.status::text
    WHEN v.id IS NOT NULL THEN 'REVOKED'
    WHEN o.status = 'PAID' AND a.status = 'submitted' THEN 'SUPERSEDED'
    ELSE 'INELIGIBLE'
  END` : Prisma.sql`NULL::text`;
  return Prisma.sql`
    WITH current AS (${currentAdminResults()}), filtered AS (
      SELECT r.id, r."createdAt", r."totalScore", r."maxScore", r."examVersionId",
             r."versionBindingStatus", r."isPublished", a.status,
             COALESCE(a."submittedAt", r."createdAt") AS "submittedAt", ${historyReason} AS "historyReason"
      FROM webb_exam_results r
      JOIN webb_attempts a ON a.id = r."attemptId" AND a."purchaseId" = r."purchaseId"
      JOIN webb_purchases p ON p.id = r."purchaseId"
      JOIN webb_orders o ON o.id = p."orderId"
      JOIN webb_student_profiles s ON s.id = p."studentId"
      LEFT JOIN webb_purchase_revocations v ON v."purchaseId" = p.id
      LEFT JOIN current ON current.id = r.id
      WHERE ${scopeFilter}
      ${q ? Prisma.sql`AND EXISTS (
        SELECT 1 FROM unnest(ARRAY[r.id, a."attemptRef", p."subjectTitle", p."setName",
          s."displayName", s."firstName", s."lastName"]) AS searchable(value)
        WHERE strpos(lower(searchable.value), lower(${q})) > 0
      )` : Prisma.empty}
      ${from ? Prisma.sql`AND COALESCE(a."submittedAt", r."createdAt") >= ${from}` : Prisma.empty}
      ${toExclusive ? Prisma.sql`AND COALESCE(a."submittedAt", r."createdAt") < ${toExclusive}` : Prisma.empty}
      ${education ? Prisma.sql`AND s.education = ${education}` : Prisma.empty}
      ${province ? Prisma.sql`AND s.province = ${province}` : Prisma.empty}
      ${productId ? Prisma.sql`AND p."productId" = ${productId}` : Prisma.empty}
      ${examSetId ? Prisma.sql`AND p."examSetId" = ${examSetId}` : Prisma.empty}
      ${examVersionId ? Prisma.sql`AND r."examVersionId" = ${examVersionId}` : Prisma.empty}
      ${versionBindingStatus ? Prisma.sql`AND r."versionBindingStatus"::text = ${versionBindingStatus}` : Prisma.empty}
      ${isPublished !== undefined ? Prisma.sql`AND r."isPublished" = ${isPublished}` : Prisma.empty}
    ), page_rows AS (
      SELECT id, "historyReason", "submittedAt", "createdAt" FROM filtered
      ORDER BY "submittedAt" DESC, "createdAt" DESC, id DESC
      LIMIT ${limit} OFFSET ${(page - 1) * limit}
    ), version_buckets AS (
      SELECT "examVersionId", "versionBindingStatus", "isPublished", COUNT(*)::int AS count,
             SUM("totalScore") AS "totalScore", AVG("totalScore") AS "averageScore", AVG("maxScore") AS "averageMaxScore"
      FROM filtered GROUP BY "examVersionId", "versionBindingStatus", "isPublished"
    ), score_scales AS (
      SELECT "maxScore", jsonb_build_object('_all', COUNT(*)) AS "_count",
             jsonb_build_object('totalScore', AVG("totalScore")) AS "_avg",
             jsonb_build_object('totalScore', MAX("totalScore")) AS "_max"
      FROM filtered GROUP BY "maxScore"
    )
    SELECT COUNT(*)::int AS count, COUNT(*) FILTER (WHERE status = 'submitted')::int AS "submittedCount",
           COALESCE(SUM("totalScore"), 0)::float8 AS "totalScore", MAX("totalScore") AS "highestScore",
           AVG("totalScore") AS "averageScore", AVG("maxScore") AS "averageMaxScore",
           (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'historyReason', "historyReason")
             ORDER BY "submittedAt" DESC, "createdAt" DESC, id DESC), '[]'::jsonb) FROM page_rows) AS rows,
           (SELECT COALESCE(jsonb_agg(version_buckets ORDER BY "examVersionId",
             "versionBindingStatus", "isPublished"), '[]'::jsonb) FROM version_buckets) AS "byVersionAndPublication",
           (SELECT COALESCE(jsonb_agg(score_scales), '[]'::jsonb) FROM score_scales) AS scales
    FROM filtered
  `;
}

type ResultScoreScale = {
  maxScore: number;
  _count: { _all: number };
  _avg: { totalScore: number | null };
  _max: { totalScore: number | null };
};

export function summarizeResultScorePercent(scales: readonly ResultScoreScale[]) {
  let scoreCount = 0;
  let sumPercent = 0;
  let highestScorePercent: number | null = null;
  for (const { maxScore, _count, _avg, _max } of scales) {
    if (!Number.isFinite(maxScore) || maxScore <= 0 || _avg.totalScore === null || _max.totalScore === null) continue;
    const highestOnScale = _max.totalScore / maxScore * 100;
    sumPercent += _avg.totalScore / maxScore * 100 * _count._all;
    scoreCount += _count._all;
    highestScorePercent = highestScorePercent === null
      ? highestOnScale
      : Math.max(highestScorePercent, highestOnScale);
  }
  return { averageScorePercent: scoreCount ? sumPercent / scoreCount : null, highestScorePercent };
}
