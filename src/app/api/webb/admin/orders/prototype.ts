import { NextResponse } from "next/server";
import { webbPrisma } from "@/server/webb/prisma";
import { initialOrders } from "@/components/webb/admin/admin-fixtures";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");

  try {
    const orders = await webbPrisma.webbOrder.findMany({
      where: status && status !== "ทั้งหมด" ? { status: status as any } : undefined,
      include: { student: true, items: true },
      orderBy: { createdAt: "desc" },
    });

    if (orders && orders.length > 0) {
      return NextResponse.json({
        ok: true,
        data: orders.map((o) => ({
          ref: o.orderRef,
          student: o.student?.displayName || `${o.student?.firstName} ${o.student?.lastName}`,
          product: o.items[0]?.title || "Full TGAT",
          base: o.baseAmount,
          charged: o.chargedAmount,
          method: o.paymentMethod,
          day: o.day,
          status: o.status === "PAID" ? "สำเร็จ" : o.status === "REFUNDED" ? "คืนเงินแล้ว" : "รอชำระ",
        })),
      });
    }
  } catch {
    // If DB is offline, return normalized initial fixtures
  }

  return NextResponse.json({
    ok: true,
    data: initialOrders.filter((o) => !status || status === "ทั้งหมด" || o.status === status),
  });
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { orderRef, status, note } = body;

    if (!orderRef || !status) {
      return NextResponse.json({ ok: false, error: "Missing orderRef or status" }, { status: 400 });
    }

    try {
      const order = await webbPrisma.webbOrder.findFirst({
        where: { orderRef },
      });

      if (order) {
        const prismaStatus = status === "สำเร็จ" ? "PAID" : status === "คืนเงินแล้ว" ? "REFUNDED" : "PENDING";
        const updated = await webbPrisma.webbOrder.update({
          where: { id: order.id },
          data: {
            status: prismaStatus as any,
            note: note || undefined,
          },
        });
        return NextResponse.json({ ok: true, data: updated });
      }
    } catch {
      // Offline fallback
    }

    return NextResponse.json({
      ok: true,
      data: { orderRef, status, note, updatedAt: new Date().toISOString() },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

