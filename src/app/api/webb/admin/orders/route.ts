import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { orderStatusForFilter, orderStatusLabel } from "@/server/webb/order-contract";
import { webbPrisma } from "@/server/webb/prisma";
import { webbOrderFamilyWhere, type WebbOrderFamily } from "@/server/webb/order-family-filter";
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
  family: z.enum(["TGAT", "TPAT", "A-Level", "NETSAT", "OTHER"]).optional(),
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
    to: params.get("to") ?? undefined, family: params.get("family") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid order filters or pagination" }, { status: 400 });
  const label = params.get("status") ?? "";
  const status = orderStatusForFilter(label);
  if (status === null) return Response.json({ ok: false, error: "Invalid order status filter" }, { status: 400 });

  try {
    const { page, limit, q, from, to, family } = parsed.data;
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
  status: z.enum(["หมดอายุ", "ยกเลิก", "ไม่สำเร็จ", "คืนเงินแล้ว"]),
}).strict();
const statusForAdminAction = { "หมดอายุ": "EXPIRED", "ยกเลิก": "CANCELLED", "ไม่สำเร็จ": "FAILED", "คืนเงินแล้ว": "REFUNDED" } as const;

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

      const actorUser = await tx.user.findUnique({
        where: { id: access.userId },
        select: { email: true, fullName: true },
      });
      const actorLabel = actorUser ? `${actorUser.fullName || actorUser.email} (${actorUser.email})` : access.userId;

      if (order.status === "PENDING") {
        if (!["EXPIRED", "CANCELLED", "FAILED"].includes(nextStatus)) throw new Error("INVALID_TRANSITION");
        const updated = await tx.webbOrder.update({ where: { id: order.id }, data: { status: nextStatus }, select: { id: true, orderRef: true, status: true } });
        await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: actorLabel, action: `เปลี่ยนสถานะคำสั่งซื้อเป็น${parsed.data.status}`, target: order.orderRef } });
        return { order: updated, replayed: false };
      }

      if (order.status === "PAID") {
        if (nextStatus !== "CANCELLED" && nextStatus !== "REFUNDED") throw new Error("ORDER_ALREADY_PAID");
        const activeAttempts = await tx.webbAttempt.findMany({
          where: { purchase: { orderId: order.id }, status: "in_progress" },
          select: { id: true, attemptRef: true },
        });
        if (activeAttempts.length > 0) {
          await tx.webbAttempt.updateMany({
            where: { id: { in: activeAttempts.map((a) => a.id) } },
            data: { status: "interrupted" },
          });
        }

        const purchases = await tx.webbPurchase.findMany({
          where: { orderId: order.id },
          include: { revocation: true },
        });
        const now = new Date();
        for (const p of purchases) {
          if (!p.revocation) {
            await tx.webbPurchaseRevocation.create({
              data: {
                purchaseId: p.id,
                revokedById: access.userId,
                reason: activeAttempts.length > 0
                  ? "ผู้ดูแลบังคับยกเลิกบิลคำสั่งซื้อขณะมีรอบสอบค้าง"
                  : "ผู้ดูแลยกเลิกบิลคำสั่งซื้อ",
                revokedAt: now,
              },
            });
          }
        }
        const updated = await tx.webbOrder.update({
          where: { id: order.id },
          data: { status: nextStatus },
          select: { id: true, orderRef: true, status: true },
        });

        const actionText = activeAttempts.length > 0
          ? `[อันตราย] บังคับยกเลิกบิลคำสั่งซื้อ ${order.orderRef} (ตัดสิทธิ์ขณะสอบค้าง ${activeAttempts.map((a) => a.attemptRef).join(", ")})`
          : `ยกเลิกบิลคำสั่งซื้อ ${order.orderRef} และถอนสิทธิ์สอบ`;

        await tx.webbAuditLog.create({
          data: {
            time: now.toISOString(),
            actor: actorLabel,
            action: actionText,
            target: order.orderRef,
          },
        });
        return { order: updated, replayed: false };
      }

      throw new Error("ORDER_NOT_MODIFIABLE");
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { canonicalId: result.order.id, ref: result.order.orderRef, status: orderStatusLabel(result.order.status), replayed: result.replayed } });
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") return Response.json({ ok: false, error: "Order not found" }, { status: 404 });
    if (error instanceof Error && error.message === "ACTIVE_ATTEMPT_IN_PROGRESS") return Response.json({ ok: false, error: "ไม่สามารถยกเลิกบิลได้ เนื่องจากนักเรียนกำลังทำข้อสอบอยู่ในขณะนี้" }, { status: 409 });
    if (error instanceof Error && error.message === "ORDER_ALREADY_PAID") return Response.json({ ok: false, error: "คำสั่งซื้อที่ชำระเงินแล้ว รองรับเฉพาะการยกเลิกบิลหรือคืนเงินเท่านั้น" }, { status: 409 });
    if (error instanceof Error && (error.message === "ORDER_NOT_PENDING" || error.message === "ORDER_NOT_MODIFIABLE" || error.message === "INVALID_TRANSITION")) return Response.json({ ok: false, error: "สถานะคำสั่งซื้อไม่สามารถดำเนินการได้" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Order changed concurrently; reload and retry" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to persist WebB order transition" }, { status: 503 });
  }
}
