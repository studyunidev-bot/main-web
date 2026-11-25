import { studentRegistrationSchema } from "@/server/webb/student-registration-schema";
import { isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const parsed = studentRegistrationSchema.pick({ username: true }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณาตรวจสอบชื่อผู้ใช้" }, { status: 400 });
  try {
    const account = await webbPrisma.webbStudentAccount.findUnique({
      where: { username: parsed.data.username.toLowerCase() },
      select: { id: true },
    });
    if (account) return Response.json({ ok: false, error: "ชื่อผู้ใช้นี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบ หรือใช้ชื่อผู้ใช้อื่น" }, { status: 409 });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถตรวจสอบชื่อผู้ใช้ได้ กรุณาลองอีกครั้ง" }, { status: 503 });
  }
}
