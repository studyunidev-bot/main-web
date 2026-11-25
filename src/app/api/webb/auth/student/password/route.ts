import { z } from "zod";
import { getWebbStudentIdentity, hashStudentPassword, isSameOriginMutation, setStudentSessionCookie, verifyStudentPassword } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";

const schema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(8).max(128) });

export async function PATCH(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.currentPassword === parsed.data.newPassword) {
    return Response.json({ ok: false, error: "รหัสผ่านใหม่ไม่ถูกต้องหรือซ้ำกับรหัสผ่านเดิม" }, { status: 400 });
  }
  try {
    const account = await webbPrisma.webbStudentAccount.findUnique({ where: { id: identity.accountId }, select: { passwordHash: true } });
    if (!account || !(await verifyStudentPassword(parsed.data.currentPassword, account.passwordHash))) {
      return Response.json({ ok: false, error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" }, { status: 401 });
    }
    const passwordHash = await hashStudentPassword(parsed.data.newPassword);
    await webbPrisma.$transaction(async (tx) => {
      const updated = await tx.webbStudentAccount.updateMany({
        where: { id: identity.accountId, passwordHash: account.passwordHash, isActive: true },
        data: { passwordHash },
      });
      if (updated.count !== 1) throw new Error("WEBB_PASSWORD_CONFLICT");
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: identity.student.id, action: "เปลี่ยนรหัสผ่านผู้เรียน WebB", target: identity.student.id } });
    });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store", "Set-Cookie": setStudentSessionCookie(identity.accountId, identity.student.id, passwordHash, request) } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_PASSWORD_CONFLICT") return Response.json({ ok: false, error: "บัญชีมีการเปลี่ยนแปลง กรุณาลองใหม่" }, { status: 409 });
    return Response.json({ ok: false, error: "เปลี่ยนรหัสผ่านไม่สำเร็จ" }, { status: 503 });
  }
}
