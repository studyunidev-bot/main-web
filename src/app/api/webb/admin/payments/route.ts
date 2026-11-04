import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(100).optional(),
  status: z.enum(["PENDING", "PAID", "EXPIRED", "FAILED", "CANCELLED", "REFUNDED"]).optional(),
  from: date.optional(),
  to: date.optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("orders.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    page: params.get("page") ?? undefined, limit: params.get("limit") ?? undefined,
    q: params.get("q") ?? undefined, status: params.get("status") ?? undefined,
    from: params.get("from") ?? undefined, to: params.get("to") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid payment filters or pagination" }, { status: 400 });
  try {
    const { page, limit, q, status, from, to } = parsed.data;
    const where = {
      ...(status ? { status } : {}),
      ...(from || to ? { day: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      ...(q ? { OR: [
        { orderRef: { contains: q, mode: "insensitive" as const } },
        { student: { is: { displayName: { contains: q, mode: "insensitive" as const } } } },
        { student: { is: { email: { contains: q, mode: "insensitive" as const } } } },
      ] } : {}),
    };
    const [orders, total] = await webbPrisma.$transaction([
      webbPrisma.webbOrder.findMany({
        where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
        select: {
          id: true, orderRef: true, day: true, createdAt: true, status: true,
          baseAmount: true, chargedAmount: true, paymentMethod: true, paidAt: true,
          student: { select: { id: true, displayName: true, firstName: true, lastName: true, email: true } },
          items: { select: { id: true, title: true, price: true, productId: true } },
          purchases: { select: { id: true, examStatus: true } },
        },
      }),
      webbPrisma.webbOrder.count({ where }),
    ]);
    return Response.json({ ok: true, data: orders.map((order) => ({
      id: order.id, orderRef: order.orderRef, day: order.day, createdAt: order.createdAt.toISOString(),
      currentOrderStatus: order.status, baseAmount: order.baseAmount, chargedAmount: order.chargedAmount,
      paymentMethod: order.paymentMethod, paidAt: order.paidAt?.toISOString() ?? null,
      student: { id: order.student.id, name: order.student.displayName || `${order.student.firstName} ${order.student.lastName}`.trim(), email: order.student.email },
      items: order.items, purchases: order.purchases,
    })), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    definition: "Current persisted order status and linked purchases only; provider settlement is not represented." },
    { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB payment history unavailable" }, { status: 503 });
  }
}
