import { NextResponse } from "next/server";
import { webbPrisma } from "@/server/webb/prisma";
import { initialTickets } from "@/components/webb/admin/admin-domain-fixtures";

export async function GET() {
  try {
    const tickets = await webbPrisma.webbTicket.findMany({
      orderBy: { createdAt: "desc" },
    });

    if (tickets && tickets.length > 0) {
      return NextResponse.json({
        ok: true,
        data: tickets.map((t) => ({
          id: t.ticketRef,
          student: t.studentName,
          product: t.product,
          attempt: t.attemptRef || "ATT-005",
          reason: t.reason,
          status: t.status,
          date: t.createdAt.toISOString().split("T")[0],
        })),
      });
    }
  } catch {
    // Offline fallback
  }

  return NextResponse.json({ ok: true, data: initialTickets });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ticketId, action } = body; // action: "อนุมัติ" | "ปฏิเสธ"

    if (!ticketId || !action) {
      return NextResponse.json({ ok: false, error: "Missing parameters" }, { status: 400 });
    }

    const nextStatus = action === "อนุมัติ" ? "อนุมัติแล้ว" : "ปฏิเสธ";

    try {
      const ticket = await webbPrisma.webbTicket.findFirst({
        where: { ticketRef: ticketId },
      });

      if (ticket) {
        const updated = await webbPrisma.webbTicket.update({
          where: { id: ticket.id },
          data: { status: nextStatus },
        });
        return NextResponse.json({ ok: true, data: updated });
      }
    } catch {
      // Offline fallback
    }

    return NextResponse.json({
      ok: true,
      data: { ticketId, status: nextStatus, updatedAt: new Date().toISOString() },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
