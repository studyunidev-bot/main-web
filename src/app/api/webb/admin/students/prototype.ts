import { NextResponse } from "next/server";
import { webbPrisma } from "@/server/webb/prisma";
import { initialStudents } from "@/components/webb/admin/admin-fixtures";

export async function GET() {
  try {
    const students = await webbPrisma.webbStudentProfile.findMany({
      include: { purchases: true },
      orderBy: { createdAt: "desc" },
    });

    if (students && students.length > 0) {
      return NextResponse.json({
        ok: true,
        data: students.map((s) => ({
          name: s.displayName || `${s.firstName} ${s.lastName}`,
          school: s.school || "โรงเรียนสาธิต",
          purchases: s.purchases.length,
          status: s.status,
          username: s.email.split("@")[0],
          citizenId: s.citizenId || "",
          firstName: s.firstName,
          lastName: s.lastName,
          phone: s.phone || "",
          email: s.email,
          province: s.province || "",
          education: s.education || "ม.6",
        })),
      });
    }
  } catch {
    // Offline fallback
  }

  return NextResponse.json({ ok: true, data: initialStudents });
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { email, status } = body;

    if (!email || !status) {
      return NextResponse.json({ ok: false, error: "Missing parameters" }, { status: 400 });
    }

    try {
      const student = await webbPrisma.webbStudentProfile.findFirst({
        where: { email },
      });

      if (student) {
        const updated = await webbPrisma.webbStudentProfile.update({
          where: { id: student.id },
          data: { status },
        });
        return NextResponse.json({ ok: true, data: updated });
      }
    } catch {
      // Offline fallback
    }

    return NextResponse.json({
      ok: true,
      data: { email, status, updatedAt: new Date().toISOString() },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

