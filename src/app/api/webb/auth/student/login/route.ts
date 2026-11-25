import { z } from "zod";
import { isSameOriginMutation, isWebbStudentSessionConfigured, setStudentSessionCookie, verifyStudentPassword } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";

const schema = z.object({ identifier: z.string().trim().min(1).max(254), password: z.string().min(1).max(128) });

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  if (!isWebbStudentSessionConfigured()) return Response.json({ ok: false, error: "ระบบบัญชี WebB ยังไม่ได้ตั้งค่า session secret" }, { status: 503 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }, { status: 400 });
  const identifier = parsed.data.identifier.toLowerCase();
  try {
    const account = await webbPrisma.webbStudentAccount.findFirst({
      where: { isActive: true, OR: [{ username: identifier }, { emailNormalized: identifier }], student: { status: { not: "ระงับ" } } },
      select: { id: true, studentId: true, passwordHash: true },
    });
    if (!account || !(await verifyStudentPassword(parsed.data.password, account.passwordHash))) {
      return Response.json({ ok: false, error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }, { status: 401 });
    }
    await webbPrisma.webbStudentAccount.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
    return Response.json({ ok: true }, { headers: { "Set-Cookie": setStudentSessionCookie(account.id, account.studentId, account.passwordHash, request) } });
  } catch {
    return Response.json({ ok: false, error: "ระบบเข้าสู่ระบบไม่พร้อมใช้งาน" }, { status: 503 });
  }
}
