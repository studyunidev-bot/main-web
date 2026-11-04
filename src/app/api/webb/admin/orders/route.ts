import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { orderStatusForFilter, orderStatusLabel } from "@/server/webb/order-contract";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(100).optional(),
  from: date.optional(),
  to: date.optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("orders.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    page: params.get("page") ?? undefined, limit: params.get("limit") ?? undefined,
    q: params.get("q") ?? undefined, from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid order filters or pagination" }, { status: 400 });
  const label = params.get("status") ?? "";
  const status = orderStatusForFilter(label);
  if (status === null) return Response.json({ ok: false, error: "Invalid order status filter" }, { status: 400 });

  try {
    const { page, limit, q, from, to } = parsed.data;
    const where = {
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
    const [orders, total] = await webbPrisma.$transaction([
      webbPrisma.webbOrder.findMany({
        where, select: { id: true, orderRef: true, baseAmount: true, chargedAmount: true,
          paymentMethod: true, day: true, status: true,
          student: { select: { displayName: true, firstName: true, lastName: true } },
          items: { select: { title: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      }),
      webbPrisma.webbOrder.count({ where }),
    ]);
    return Response.json({
      ok: true,
      data: orders.map((order) => ({
        canonicalId: order.id,
        ref: order.orderRef,
        student: order.student.displayName || `${order.student.firstName} ${order.student.lastName}`,
        product: order.items.map((item) => item.title).join(", ") || "—",
        base: order.baseAmount,
        charged: order.chargedAmount,
        method: order.paymentMethod,
        day: order.day,
        status: orderStatusLabel(order.status),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB order store unavailable" }, { status: 503 });
  }
}

const mutationSchema = z.object({
  orderId: z.string().trim().min(1).max(120),
  status: z.enum(["หมดอายุ", "ยกเลิก", "ไม่สำเร็จ"]),
}).strict();
const statusForAdminAction = { "หมดอายุ": "EXPIRED", "ยกเลิก": "CANCELLED", "ไม่สำเร็จ": "FAILED" } as const;

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("orders.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = mutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid order transition" }, { status: 400 });
  const nextStatus = statusForAdminAction[parsed.data.status];
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const order = await tx.webbOrder.findFirst({ where: { OR: [{ id: parsed.data.orderId }, { orderRef: parsed.data.orderId }] }, select: { id: true, orderRef: true, status: true } });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.status === nextStatus) return { order, replayed: true };
      if (order.status !== "PENDING") throw new Error("ORDER_NOT_PENDING");
      const updated = await tx.webbOrder.update({ where: { id: order.id }, data: { status: nextStatus }, select: { id: true, orderRef: true, status: true } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId, action: `เปลี่ยนสถานะคำสั่งซื้อเป็น${parsed.data.status}`, target: order.orderRef } });
      return { order: updated, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { canonicalId: result.order.id, ref: result.order.orderRef, status: orderStatusLabel(result.order.status), replayed: result.replayed } });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") return Response.json({ ok: false, error: "Order not found" }, { status: 404 });
    if (error instanceof Error && error.message === "ORDER_NOT_PENDING") return Response.json({ ok: false, error: "Only pending orders can be expired, cancelled or failed" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Order changed concurrently; reload and retry" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to persist WebB order transition" }, { status: 503 });
  }
}
