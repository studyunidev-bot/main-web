import { NextResponse } from "next/server";
import { webbPrisma } from "@/server/webb/prisma";
import { initialAttempts } from "@/components/webb/admin/admin-domain-fixtures";

export async function GET() {
  try {
    const attempts = await webbPrisma.webbAttempt.findMany({
      include: {
        purchase: {
          include: { student: true },
        },
        result: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (attempts && attempts.length > 0) {
      return NextResponse.json({
        ok: true,
        data: attempts.map((a) => ({
          id: a.attemptRef,
          student: a.purchase?.student?.displayName || "วริศรา รุ่งเรือง",
          username: a.purchase?.student?.email?.split("@")[0] || "varisara",
          product: a.purchase?.subjectTitle || "Full TGAT · ชุด A",
          status: a.status === "in_progress" ? "กำลังสอบ" : a.status === "interrupted" ? "ผิดปกติ" : "ส่งแล้ว",
          score: a.result ? `${a.result.totalScore}/100` : "—",
        })),
      });
    }
  } catch {
    // Offline fallback
  }

  return NextResponse.json({ ok: true, data: initialAttempts });
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { attemptId, status } = body;

    if (!attemptId || !status) {
      return NextResponse.json({ ok: false, error: "Missing parameters" }, { status: 400 });
    }

    try {
      const attempt = await webbPrisma.webbAttempt.findFirst({
        where: { attemptRef: attemptId },
      });

      if (attempt) {
        const updated = await webbPrisma.webbAttempt.update({
          where: { id: attempt.id },
          data: { status },
        });
        return NextResponse.json({ ok: true, data: updated });
      }
    } catch {
      // Offline fallback
    }

    return NextResponse.json({
      ok: true,
      data: { attemptId, status, updatedAt: new Date().toISOString() },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
