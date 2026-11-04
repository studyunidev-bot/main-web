import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { dashboardDateRangeUtc, dashboardPeriodMetrics } from "@/server/webb/dashboard-reporting";
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});
const rangeSchema = z.object({
  from: date.optional(), to: date.optional(), compareFrom: date.optional(), compareTo: date.optional(),
}).refine(({ from, to }) => !from || !to || from <= to)
  .refine(({ compareFrom, compareTo }) => Boolean(compareFrom) === Boolean(compareTo))
  .refine(({ compareFrom, compareTo }) => !compareFrom || !compareTo || compareFrom <= compareTo);

type DashboardPeriodRow = {
  kind: "bucket" | "summary";
  day: string | null;
  status: string | null;
  count: number;
  chargedAmount: number | null;
  baseAmount: number | null;
  paidCount: number;
  paidChargedAmount: number | null;
  skuCount: number;
};

async function dashboardPeriodReport(from?: string, to?: string) {
  const { from: fromInstant, toExclusive } = dashboardDateRangeUtc(from, to);
  const rows = await webbPrisma.$queryRaw<DashboardPeriodRow[]>`
    WITH per_order AS (
      SELECT o."id",
             to_char((o."createdAt" AT TIME ZONE 'Asia/Bangkok')::date, 'YYYY-MM-DD') AS day,
             o."status"::text AS status,
             o."chargedAmount" AS "chargedAmount",
             o."baseAmount" AS "baseAmount",
             COALESCE((SELECT string_agg(item."title", ', ' ORDER BY item."id")
                       FROM "webb_order_items" AS item WHERE item."orderId" = o."id"), '—') AS product
      FROM "webb_orders" AS o
      WHERE (${fromInstant ?? null}::timestamptz IS NULL OR o."createdAt" >= ${fromInstant ?? null})
        AND (${toExclusive ?? null}::timestamptz IS NULL OR o."createdAt" < ${toExclusive ?? null})
    )
    SELECT 'bucket'::text AS kind, day, status,
           COUNT(*)::int AS count,
           COALESCE(SUM("chargedAmount"), 0)::float8 AS "chargedAmount",
           COALESCE(SUM("baseAmount"), 0)::float8 AS "baseAmount",
           COUNT(*) FILTER (WHERE status = 'PAID')::int AS "paidCount",
           COALESCE(SUM("chargedAmount") FILTER (WHERE status = 'PAID'), 0)::float8 AS "paidChargedAmount",
           COUNT(DISTINCT product) FILTER (WHERE status = 'PAID')::int AS "skuCount"
    FROM per_order
    GROUP BY day, status
    UNION ALL
    SELECT 'summary'::text AS kind, NULL::text AS day, NULL::text AS status,
           COUNT(*)::int AS count,
           COALESCE(SUM("chargedAmount"), 0)::float8 AS "chargedAmount",
           COALESCE(SUM("baseAmount"), 0)::float8 AS "baseAmount",
           COUNT(*) FILTER (WHERE status = 'PAID')::int AS "paidCount",
           COALESCE(SUM("chargedAmount") FILTER (WHERE status = 'PAID'), 0)::float8 AS "paidChargedAmount",
           COUNT(DISTINCT product) FILTER (WHERE status = 'PAID')::int AS "skuCount"
    FROM per_order
    ORDER BY kind ASC, day ASC NULLS LAST, status ASC NULLS LAST
  `;
  const summary = rows.find((row) => row.kind === "summary");
  if (!summary) throw new Error("WebB dashboard report summary missing");
  const daily = new Map<string, DashboardPeriodRow[]>();
  for (const row of rows) {
    if (row.kind !== "bucket" || !row.day) continue;
    daily.set(row.day, [...(daily.get(row.day) ?? []), row]);
  }
  return {
    metrics: dashboardPeriodMetrics({ orderCount: summary.count, paidCount: summary.paidCount,
      paidChargedAmount: summary.paidChargedAmount ?? 0, distinctSkuCount: summary.skuCount }),
    trendBuckets: rows.filter((row) => row.kind === "bucket").map((row) => ({
      day: row.day!, status: row.status!, count: row.count,
      chargedAmount: row.chargedAmount ?? 0, baseAmount: row.baseAmount ?? 0,
    })),
    buckets: [...daily.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, dayRows]) => ({
      day,
      ...dashboardPeriodMetrics({
        orderCount: dayRows.reduce((sum, row) => sum + row.count, 0),
        paidCount: dayRows.reduce((sum, row) => sum + row.paidCount, 0),
        paidChargedAmount: dayRows.reduce((sum, row) => sum + (row.paidChargedAmount ?? 0), 0),
        distinctSkuCount: dayRows.reduce((sum, row) => sum + row.skuCount, 0),
      }),
    })),
  };
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("dashboard.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const params = new URL(request.url).searchParams;
  const parsed = rangeSchema.safeParse({
    from: params.get("from") ?? undefined, to: params.get("to") ?? undefined,
    compareFrom: params.get("compareFrom") ?? undefined, compareTo: params.get("compareTo") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid dashboard date range" }, { status: 400 });

  try {
    const { from, to, compareFrom, compareTo } = parsed.data;
    const { from: fromInstant, toExclusive } = dashboardDateRangeUtc(from, to);
    const createdAtFilter = fromInstant || toExclusive ? { createdAt: {
      ...(fromInstant ? { gte: fromInstant } : {}),
      ...(toExclusive ? { lt: toExclusive } : {}),
    } } : undefined;
    const [students, orders, paidOrders, pendingOrders, purchases, attempts, interruptedAttempts,
      results, heldResults, pendingTickets, onSaleProducts, orderStatuses,
      attemptStatuses, resultPublication, ticketStatuses, currentReport, comparisonReport] = await Promise.all([
      webbPrisma.webbStudentProfile.count(),
      webbPrisma.webbOrder.count(),
      webbPrisma.webbOrder.count({ where: { status: "PAID" } }),
      webbPrisma.webbOrder.count({ where: { status: "PENDING" } }),
      webbPrisma.webbPurchase.count(),
      webbPrisma.webbAttempt.count(),
      webbPrisma.webbAttempt.count({ where: { status: "interrupted" } }),
      webbPrisma.webbExamResult.count(),
      webbPrisma.webbExamResult.count({ where: { isPublished: false } }),
      webbPrisma.webbTicket.count({ where: { status: "รอพิจารณา" } }),
      webbPrisma.webbProduct.count({ where: { isOnSale: true } }),
      webbPrisma.webbOrder.groupBy({
        by: ["status"], where: createdAtFilter, orderBy: { status: "asc" },
        _count: { _all: true }, _sum: { chargedAmount: true, baseAmount: true },
      }),
      webbPrisma.webbAttempt.groupBy({
        by: ["status"], where: createdAtFilter, orderBy: { status: "asc" }, _count: { _all: true },
      }),
      webbPrisma.webbExamResult.groupBy({
        by: ["isPublished"], where: createdAtFilter, orderBy: { isPublished: "asc" },
        _count: { _all: true }, _sum: { totalScore: true }, _avg: { totalScore: true, maxScore: true },
      }),
      webbPrisma.webbTicket.groupBy({
        by: ["status"], where: createdAtFilter, orderBy: { status: "asc" }, _count: { _all: true },
      }),
      dashboardPeriodReport(from, to),
      compareFrom && compareTo ? dashboardPeriodReport(compareFrom, compareTo) : Promise.resolve(null),
    ]);
    return Response.json({ ok: true, data: {
      students, orders, paidOrders, pendingOrders, purchases, attempts,
      interruptedAttempts, results, heldResults, pendingTickets, onSaleProducts,
      trend: { from: from ?? null, to: to ?? null, buckets: currentReport.trendBuckets },
      report: {
        current: { from: from ?? null, to: to ?? null, metrics: currentReport.metrics, buckets: currentReport.buckets },
        comparison: comparisonReport && compareFrom && compareTo
          ? { from: compareFrom, to: compareTo, metrics: comparisonReport.metrics, buckets: comparisonReport.buckets }
          : null,
      },
      period: {
        from: from ?? null, to: to ?? null,
        breakdowns: {
          ordersByStatus: orderStatuses.map((row) => ({ status: row.status, count: row._count._all,
            chargedAmount: row._sum.chargedAmount ?? 0, baseAmount: row._sum.baseAmount ?? 0 })),
          attemptsByStatus: attemptStatuses.map((row) => ({ status: row.status, count: row._count._all })),
          resultsByPublication: resultPublication.map((row) => ({ isPublished: row.isPublished,
            count: row._count._all, totalScore: row._sum.totalScore ?? 0,
            averageScore: row._avg.totalScore, averageMaxScore: row._avg.maxScore })),
          ticketsByStatus: ticketStatuses.map((row) => ({ status: row.status, count: row._count._all })),
        },
      },
    } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB dashboard store unavailable" }, { status: 503 });
  }
}
