import { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("results.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const examVersionId = new URL(request.url).searchParams.get("examVersionId")?.trim();
  if (!examVersionId || examVersionId.length > 128) {
    return Response.json({ ok: false, error: "Exam Version ID is required" }, { status: 400 });
  }
  try {
    const rows = await webbPrisma.$queryRaw<Array<{
      studentId: string; name: string; education: string | null; province: string | null;
      score: number; rankPosition: bigint; rankTotal: bigint;
    }>>(Prisma.sql`
      WITH eligible AS (
        SELECT DISTINCT ON (p."studentId") p."studentId" AS "studentId",
          COALESCE(NULLIF(s."displayName", ''), CONCAT_WS(' ', s."firstName", s."lastName")) AS "name",
          s."education", s."province",
          (r."totalScore" / NULLIF(r."maxScore", 0))::double precision AS "score"
        FROM "webb_exam_results" r
        JOIN "webb_attempts" a ON a."id" = r."attemptId" AND a."purchaseId" = r."purchaseId"
        JOIN "webb_purchases" p ON p."id" = r."purchaseId"
        JOIN "webb_orders" o ON o."id" = p."orderId"
        JOIN "webb_student_profiles" s ON s."id" = p."studentId"
        JOIN "webb_exam_versions" v ON v."id" = r."examVersionId"
        WHERE v."id" = ${examVersionId} AND v."status" = 'PUBLISHED' AND v."publishedAt" IS NOT NULL
          AND r."isPublished" = TRUE AND r."versionBindingStatus" = 'KNOWN'
          AND r."manifestHash" = v."manifestHash"
          AND a."status" = 'submitted' AND a."versionBindingStatus" = 'KNOWN'
          AND a."examVersionId" = v."id" AND a."manifestHash" = v."manifestHash"
          AND p."versionBindingStatus" = 'KNOWN' AND p."examVersionId" = v."id"
          AND p."manifestHash" = v."manifestHash" AND o."status" = 'PAID'
          AND s."status" IN ('ปกติ', 'ใช้งาน')
          AND r."maxScore" > 0 AND r."totalScore" >= 0 AND r."totalScore" <= r."maxScore"
        ORDER BY p."studentId", "score" DESC
      ), ranked AS (
        SELECT *, RANK() OVER (ORDER BY "score" DESC) AS "rankPosition",
          COUNT(*) OVER () AS "rankTotal" FROM eligible
      )
      SELECT * FROM ranked ORDER BY "rankPosition", "studentId"
    `);
    // The student ranking contract suppresses cohorts smaller than ten. Keep the
    // same threshold for this projection so no caller can infer a small cohort.
    const suppressed = rows.length < 10;
    return Response.json({ ok: true, data: suppressed ? [] : rows.map((row) => ({
      studentId: row.studentId, name: row.name, education: row.education,
      province: row.province, score: row.score,
      rankPosition: Number(row.rankPosition), rankTotal: Number(row.rankTotal),
    })), suppressed }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "Unable to calculate Ranking" }, { status: 503 });
  }
}
