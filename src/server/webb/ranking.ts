import { Prisma } from "@prisma/client";
import { webbPrisma } from "./prisma";

type RankingOptions = {
  examVersionIds: readonly string[];
  studentId?: string;
  partScope?: readonly string[];
  resultIds?: readonly string[];
  grade?: string;
  province?: string;
  from?: Date | null;
  scoreOverrides?: readonly { resultId: string; totalScore: number; maxScore: number }[];
};

type RankingRow = {
  resultId: string;
  studentId: string;
  name: string;
  education: string | null;
  province: string | null;
  score: number;
  rankPosition: bigint;
  rankTotal: bigint;
};

const minimumRankCohortSize = 10;

function eligibleRankingResults({ examVersionIds, grade, province, from, scoreOverrides = [] }: RankingOptions) {
  return Prisma.sql`
    WITH score_overrides AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(scoreOverrides)}::jsonb)
        AS item("resultId" text, "totalScore" double precision, "maxScore" double precision)
    ), eligible AS (
      SELECT DISTINCT ON (v.id, p."studentId", "partScope")
        v.id AS "examVersionId", r.id AS "resultId", p."studentId",
        COALESCE(NULLIF(s."displayName", ''), CONCAT_WS(' ', s."firstName", s."lastName")) AS "name",
        s."education", s."province",
        CASE WHEN cardinality(scope.ids) < cardinality(version_parts.ids)
          THEN scope.ids ELSE ARRAY[]::text[] END AS "partScope",
        (result_score.total / NULLIF(result_score.maximum, 0))::double precision AS "score"
      FROM "webb_exam_results" r
      JOIN "webb_attempts" a ON a.id = r."attemptId" AND a."purchaseId" = r."purchaseId"
      JOIN "webb_purchases" p ON p.id = r."purchaseId"
      JOIN "webb_orders" o ON o.id = p."orderId"
      LEFT JOIN "webb_purchase_revocations" rev ON rev."purchaseId" = p.id
      JOIN "webb_student_profiles" s ON s.id = p."studentId"
      JOIN "webb_exam_versions" v ON v.id = r."examVersionId"
      LEFT JOIN score_overrides override ON override."resultId" = r.id
      CROSS JOIN LATERAL (
        SELECT COALESCE(override."totalScore", r."totalScore") AS total,
          COALESCE(override."maxScore", r."maxScore") AS maximum
      ) result_score
      CROSS JOIN LATERAL (
        SELECT ARRAY(SELECT vp."partId" FROM "webb_exam_version_parts" vp WHERE vp."examVersionId" = v.id) AS ids
      ) version_parts
      CROSS JOIN LATERAL (
        SELECT ARRAY(SELECT DISTINCT id FROM unnest(p."requiredPartIds") AS part(id) ORDER BY id) AS ids
      ) scope
      WHERE v.id IN (${Prisma.join(examVersionIds)}) AND v."status" = 'PUBLISHED' AND v."publishedAt" IS NOT NULL
        AND r."isPublished" = TRUE AND r."versionBindingStatus" = 'KNOWN' AND r."manifestHash" = v."manifestHash"
        AND a."status" = 'submitted' AND a."versionBindingStatus" = 'KNOWN'
        AND a."examVersionId" = v.id AND a."manifestHash" = v."manifestHash"
        AND p."versionBindingStatus" = 'KNOWN' AND p."examVersionId" = v.id AND p."manifestHash" = v."manifestHash"
        AND o."status" = 'PAID' AND rev.id IS NULL AND s."status" IN ('ปกติ', 'ใช้งาน')
        AND scope.ids <@ version_parts.ids AND cardinality(scope.ids) = cardinality(p."requiredPartIds")
        AND result_score.maximum > 0 AND result_score.maximum < 'Infinity'::double precision
        AND result_score.total >= 0 AND result_score.total <= result_score.maximum
        ${grade ? Prisma.sql`AND s."education" = ${grade}` : Prisma.empty}
        ${province ? Prisma.sql`AND s."province" = ${province}` : Prisma.empty}
        ${from ? Prisma.sql`AND a."submittedAt" >= ${from}` : Prisma.empty}
      ORDER BY v.id, p."studentId", "partScope", a."startedAt" DESC, r."createdAt" DESC, r.id DESC
    )
  `;
}

export async function getPreferredWebbRankingVersion(
  examVersionIds: readonly string[],
  db: Prisma.TransactionClient = webbPrisma,
) {
  if (examVersionIds.length < 2) return examVersionIds[0] ?? null;
  const [eligible] = await db.$queryRaw<{ examVersionId: string }[]>(Prisma.sql`
    ${eligibleRankingResults({ examVersionIds })}
    SELECT "examVersionId" FROM eligible
    GROUP BY "examVersionId", "partScope"
    HAVING COUNT(*) >= ${minimumRankCohortSize}
    ORDER BY array_position(ARRAY[${Prisma.join(examVersionIds)}]::text[], "examVersionId")
    LIMIT 1
  `);
  return eligible?.examVersionId ?? examVersionIds[0];
}

export async function getWebbRankedResults(
  options: RankingOptions,
  db: Prisma.TransactionClient = webbPrisma,
) {
  const { examVersionIds, studentId, partScope, resultIds } = options;
  if (!examVersionIds.length || (resultIds && !resultIds.length)) return [];
  const scope = partScope?.length ? Prisma.sql`ARRAY[${Prisma.join(partScope)}]::text[]` : Prisma.sql`ARRAY[]::text[]`;
  const rows = await db.$queryRaw<RankingRow[]>(Prisma.sql`
    ${eligibleRankingResults(options)}, ranked AS (
      SELECT *, RANK() OVER (PARTITION BY "examVersionId", "partScope" ORDER BY "score" DESC) AS "rankPosition",
        COUNT(*) OVER (PARTITION BY "examVersionId", "partScope") AS "rankTotal"
      FROM eligible
      ${partScope ? Prisma.sql`WHERE "partScope" = ${scope}` : Prisma.empty}
    )
    SELECT "resultId", "studentId", "name", "education", "province", "score", "rankPosition", "rankTotal"
    FROM ranked
    WHERE "rankTotal" >= ${minimumRankCohortSize}
      ${studentId ? Prisma.sql`AND "studentId" = ${studentId}` : Prisma.empty}
      ${resultIds ? Prisma.sql`AND "resultId" IN (${Prisma.join(resultIds)})` : Prisma.empty}
    ORDER BY "rankPosition", "studentId", "resultId"
  `);
  return rows.map((row) => ({ ...row, rankPosition: Number(row.rankPosition), rankTotal: Number(row.rankTotal) }));
}

export async function getWebbResultRanks(results: readonly { id: string; examVersionId: string | null }[]) {
  const examVersionIds = [...new Set(results.flatMap(({ examVersionId }) => examVersionId ? [examVersionId] : []))];
  const ranks = new Map<string, { rankPosition: number; rankTotal: number }>();
  try {
    const rows = await getWebbRankedResults({ examVersionIds, resultIds: results.map(({ id }) => id) });
    for (const { resultId, rankPosition, rankTotal } of rows) ranks.set(resultId, { rankPosition, rankTotal });
  } catch (error) {
    console.error("Unable to load WebB Ranking for result reports", error instanceof Error ? error.name : "Unknown error");
  }
  return ranks;
}
