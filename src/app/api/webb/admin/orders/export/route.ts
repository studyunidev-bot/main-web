import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { orderStatusForFilter, orderStatusLabel } from "@/server/webb/order-contract";
import { webbPrisma } from "@/server/webb/prisma";
import { webbCsvCell } from "@/server/webb/csv-cell";
import { webbOrderFamilyWhere, type WebbOrderFamily } from "@/server/webb/order-family-filter";

export const runtime = "nodejs";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});
const querySchema = z.object({
  q: z.string().trim().max(100).optional(),
  family: z.enum(["TGAT", "TPAT", "A-Level", "NETSAT", "OTHER"]).optional(),
  from: date.optional(),
  to: date.optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("orders.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    q: params.get("q") ?? undefined, from: params.get("from") ?? undefined, to: params.get("to") ?? undefined,
    family: params.get("family") ?? undefined,
  });
  const status = orderStatusForFilter(params.get("status") ?? "");
  if (!parsed.success || status === null) return Response.json({ ok: false, error: "Invalid order export filters" }, { status: 400 });

  const { q, from, to, family } = parsed.data;
  const where = {
    ...webbOrderFamilyWhere(family as WebbOrderFamily | undefined),
    ...(status ? { status } : {}),
    ...(from || to ? { day: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    ...(q ? { OR: [
      { orderRef: { contains: q, mode: "insensitive" as const } },
      { student: { is: { displayName: { contains: q, mode: "insensitive" as const } } } },
      { student: { is: { firstName: { contains: q, mode: "insensitive" as const } } } },
      { student: { is: { lastName: { contains: q, mode: "insensitive" as const } } } },
      { student: { is: { email: { contains: q, mode: "insensitive" as const } } } },
      { paymentMethod: { contains: q, mode: "insensitive" as const } },
      { items: { some: { title: { contains: q, mode: "insensitive" as const } } } },
    ] } : {}),
  };
  try {
    const lines = [["เลขคำสั่งซื้อ", "ผู้เรียน", "สินค้า", "ราคาสินค้า", "ยอดเรียกเก็บ", "วิธีชำระ", "วันที่", "สถานะ"].map(webbCsvCell).join(",")];
    let cursor: string | undefined;
    for (;;) {
      const orders = await webbPrisma.webbOrder.findMany({
        where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 500,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, orderRef: true, baseAmount: true, chargedAmount: true,
          paymentMethod: true, day: true, status: true,
          student: { select: { displayName: true, firstName: true, lastName: true } },
          items: { select: { title: true } } },
      });
      for (const order of orders) lines.push([
        order.orderRef,
        order.student.displayName || `${order.student.firstName} ${order.student.lastName}`.trim(),
        order.items.map((item) => item.title).join(", ") || "—",
        Number(order.baseAmount), Number(order.chargedAmount), order.paymentMethod, order.day,
        orderStatusLabel(order.status),
      ].map(webbCsvCell).join(","));
      if (orders.length < 500) break;
      cursor = orders[orders.length - 1].id;
    }
    return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=webb-orders.csv",
      "Cache-Control": "private, no-store",
    } });
  } catch {
    return Response.json({ ok: false, error: "WebB order export unavailable" }, { status: 503 });
  }
}
