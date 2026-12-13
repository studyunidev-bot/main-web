import { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { dashboardDateRangeUtc, dashboardPeriodMetrics } from "@/server/webb/dashboard-reporting";
import { currentAdminResults } from "@/server/webb/admin-results-reporting";
import { WEBB_DEMO_PAYMENT_METHOD } from "@/server/webb/payment-simulator-policy";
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
  paidItemCount: number;
  paidChargedAmount: number | null;
  skuCount: number;
};

async function dashboardPeriodReport(from?: string, to?: string) {
  const rows = await webbPrisma.$queryRaw<DashboardPeriodRow[]>`
    WITH per_order AS (
      SELECT o."id",
             o.day,
             o."status"::text AS status,
             o."chargedAmount" AS "chargedAmount",
             o."baseAmount" AS "baseAmount",
             COALESCE((SELECT COUNT(*)::int
                       FROM "webb_order_items" AS item WHERE item."orderId" = o."id"), 0)::int AS "itemCount"
      FROM "webb_orders" AS o
      WHERE (${from ?? null}::text IS NULL OR o.day >= ${from ?? null}::text)
        AND (${to ?? null}::text IS NULL OR o.day <= ${to ?? null}::text)
        AND o."paymentMethod" <> ${WEBB_DEMO_PAYMENT_METHOD}
    ), paid_skus_by_day AS (
      SELECT orders.day, COUNT(DISTINCT (item."productId", item."setId"))::int AS "skuCount"
      FROM per_order AS orders
      JOIN "webb_order_items" AS item ON item."orderId" = orders.id
      WHERE orders.status = 'PAID'
      GROUP BY orders.day
    ), paid_skus_total AS (
      SELECT COUNT(DISTINCT (item."productId", item."setId"))::int AS "skuCount"
      FROM per_order AS orders
      JOIN "webb_order_items" AS item ON item."orderId" = orders.id
      WHERE orders.status = 'PAID'
    )
    SELECT 'bucket'::text AS kind, per_order.day, per_order.status,
           COUNT(*)::int AS count,
           COALESCE(SUM("chargedAmount"), 0)::float8 AS "chargedAmount",
           COALESCE(SUM("baseAmount"), 0)::float8 AS "baseAmount",
           COALESCE(SUM("itemCount") FILTER (WHERE status = 'PAID'), 0)::int AS "paidItemCount",
           COALESCE(SUM("chargedAmount") FILTER (WHERE status = 'PAID'), 0)::float8 AS "paidChargedAmount",
           CASE WHEN per_order.status = 'PAID' THEN MAX(COALESCE(paid_skus_by_day."skuCount", 0)) ELSE 0 END::int AS "skuCount"
    FROM per_order
    LEFT JOIN paid_skus_by_day USING (day)
    GROUP BY per_order.day, per_order.status
    UNION ALL
    SELECT 'summary'::text AS kind, NULL::text AS day, NULL::text AS status,
           COUNT(*)::int AS count,
           COALESCE(SUM("chargedAmount"), 0)::float8 AS "chargedAmount",
           COALESCE(SUM("baseAmount"), 0)::float8 AS "baseAmount",
           COALESCE(SUM("itemCount") FILTER (WHERE status = 'PAID'), 0)::int AS "paidItemCount",
           COALESCE(SUM("chargedAmount") FILTER (WHERE status = 'PAID'), 0)::float8 AS "paidChargedAmount",
           COALESCE(MAX(paid_skus_total."skuCount"), 0)::int AS "skuCount"
    FROM per_order
    CROSS JOIN paid_skus_total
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
    metrics: dashboardPeriodMetrics({ orderCount: summary.count, paidItemCount: summary.paidItemCount,
      paidChargedAmount: summary.paidChargedAmount ?? 0, distinctSkuCount: summary.skuCount }),
    trendBuckets: rows.filter((row) => row.kind === "bucket").map((row) => ({
      day: row.day!, status: row.status!, count: row.count,
      chargedAmount: row.chargedAmount ?? 0, baseAmount: row.baseAmount ?? 0,
    })),
    buckets: [...daily.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, dayRows]) => ({
      day,
      ...dashboardPeriodMetrics({
        orderCount: dayRows.reduce((sum, row) => sum + row.count, 0),
        paidItemCount: dayRows.reduce((sum, row) => sum + row.paidItemCount, 0),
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
    const orderDayFilter = {
      paymentMethod: { not: WEBB_DEMO_PAYMENT_METHOD },
      ...(from || to ? { day: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      } } : {}),
    };
    const [students, orders, paidOrders, pendingOrders, purchases, attempts, interruptedAttempts,
      resultMetrics, pendingTickets, onSaleProducts, orderStatuses,
      attemptStatuses, ticketStatuses, currentReport, comparisonReport] = await Promise.all([
      webbPrisma.webbStudentProfile.count(),
      webbPrisma.webbOrder.count(),
      webbPrisma.webbOrder.count({ where: { status: "PAID" } }),
      webbPrisma.webbOrder.count({ where: { status: "PENDING" } }),
      webbPrisma.webbPurchase.count(),
      webbPrisma.webbAttempt.count(),
      webbPrisma.webbAttempt.count({ where: { status: "interrupted" } }),
      webbPrisma.$queryRaw<{
        results: number; heldResults: number;
        publication: { isPublished: boolean; count: number; totalScore: number; averageScore: number; averageMaxScore: number }[];
      }[]>(Prisma.sql`
        WITH current AS (${currentAdminResults()}), publication AS (
          SELECT "isPublished", COUNT(*)::int AS count, SUM("totalScore") AS "totalScore",
                 AVG("totalScore") AS "averageScore", AVG("maxScore") AS "averageMaxScore"
          FROM current WHERE TRUE
          ${fromInstant ? Prisma.sql`AND "submittedAt" >= ${fromInstant}` : Prisma.empty}
          ${toExclusive ? Prisma.sql`AND "submittedAt" < ${toExclusive}` : Prisma.empty}
          GROUP BY "isPublished"
        )
        SELECT COUNT(*)::int AS results, COUNT(*) FILTER (WHERE NOT "isPublished")::int AS "heldResults",
               (SELECT COALESCE(jsonb_agg(publication ORDER BY "isPublished"), '[]'::jsonb) FROM publication) AS publication
        FROM current
      `),
      webbPrisma.webbStudentRequest.count({ where: { type: "RETRY", status: "PENDING" } }),
      webbPrisma.webbProduct.count({ where: { isOnSale: true } }),
      webbPrisma.webbOrder.groupBy({
        by: ["status"], where: orderDayFilter, orderBy: { status: "asc" },
        _count: { _all: true }, _sum: { chargedAmount: true, baseAmount: true },
      }),
      webbPrisma.webbAttempt.groupBy({
        by: ["status"], where: createdAtFilter, orderBy: { status: "asc" }, _count: { _all: true },
      }),
      webbPrisma.webbStudentRequest.groupBy({
        by: ["status"], where: { ...createdAtFilter, type: "RETRY" }, orderBy: { status: "asc" }, _count: { _all: true },
      }),
      dashboardPeriodReport(from, to),
      compareFrom && compareTo ? dashboardPeriodReport(compareFrom, compareTo) : Promise.resolve(null),
    ]);
    const [{ results, heldResults, publication }] = resultMetrics;
    const ticketStatusLabels = { PENDING: "รอพิจารณา", APPROVED: "อนุมัติแล้ว", REJECTED: "ปฏิเสธ" };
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
          resultsByPublication: publication,
          ticketsByStatus: ticketStatuses.map((row) => ({ status: ticketStatusLabels[row.status], count: row._count._all })),
        },
      },
    } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB dashboard store unavailable" }, { status: 503 });
  }
}
