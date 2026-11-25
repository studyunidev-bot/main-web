import { studentRegistrationSchema } from "@/server/webb/student-registration-schema";
import { isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const parsed = studentRegistrationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณาตรวจสอบข้อมูลที่กรอก" }, { status: 400 });
  try {
    const account = await webbPrisma.webbStudentAccount.findFirst({
      where: { OR: [{ username: parsed.data.username.toLowerCase() }, { emailNormalized: parsed.data.email.toLowerCase() }] },
      select: { id: true },
    });
    if (account) return Response.json({ ok: false, error: "ชื่อผู้ใช้หรืออีเมลนี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบ หรือใช้ข้อมูลบัญชีอื่น" }, { status: 409 });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถตรวจสอบข้อมูลได้ กรุณาลองอีกครั้ง" }, { status: 503 });
  }
}
