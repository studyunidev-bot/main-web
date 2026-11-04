import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { projectFinanceByDay } from "@/server/webb/finance-projection";
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});
const querySchema = z.object({ from: date.optional(), to: date.optional() }).refine(
  ({ from, to }) => !from || !to || from <= to,
);

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("orders.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({ from: params.get("from") ?? undefined, to: params.get("to") ?? undefined });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid finance date range" }, { status: 400 });

  try {
    const { from, to } = parsed.data;
    const where = from || to ? { day: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : undefined;
    const [groups, dayGroups] = await webbPrisma.$transaction([
      webbPrisma.webbOrder.groupBy({
        by: ["status"], where,
        orderBy: { status: "asc" },
        _count: { _all: true }, _sum: { chargedAmount: true, baseAmount: true },
      }),
      webbPrisma.webbOrder.groupBy({
        by: ["day", "status"], where,
        orderBy: [{ day: "asc" }, { status: "asc" }],
        _count: { _all: true }, _sum: { chargedAmount: true, baseAmount: true },
      }),
    ]);
    const states = Object.fromEntries(groups.map((group) => [group.status, {
      count: group._count && group._count !== true ? group._count._all ?? 0 : 0,
      chargedAmount: group._sum?.chargedAmount ?? 0,
      baseAmount: group._sum?.baseAmount ?? 0,
    }]));
    return Response.json({
      ok: true,
      data: {
        from: from ?? null,
        to: to ?? null,
        states,
        byDay: projectFinanceByDay(dayGroups),
        definition: "Counts and amounts are grouped by persisted WebB Order day and current status; this is an operational projection, not settlement or reconciliation.",
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB finance store unavailable" }, { status: 503 });
  }
}
