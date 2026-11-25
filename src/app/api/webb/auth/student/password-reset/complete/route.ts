import { Prisma } from "@prisma/client";
import { z } from "zod";
import { clearStudentSessionCookie, hashStudentPassword, isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { passwordResetAccountWhere, passwordResetCodeMatches, passwordResetMaxAttempts } from "@/server/webb/student-password-reset";

const schema = z.object({
  email: z.email().trim().max(254),
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลตั้งรหัสผ่านไม่ถูกต้อง" }, { status: 400 });
  const email = parsed.data.email.trim().toLowerCase();
  try {
    const accountWhere = passwordResetAccountWhere(email);
    const account = await webbPrisma.webbStudentAccount.findFirst({
      where: accountWhere,
      select: { id: true, studentId: true, updatedAt: true },
    });
    if (!account) return Response.json({ ok: false, error: "OTP ไม่ถูกต้องหรือหมดอายุ" }, { status: 400 });
    const challenge = await webbPrisma.webbStudentPasswordReset.findUnique({ where: { accountId: account.id } });
    const now = new Date();
    if (!challenge || !challenge.verifiedAt || challenge.expiresAt <= now || challenge.attempts >= passwordResetMaxAttempts() ||
      !passwordResetCodeMatches(account, email, parsed.data.code, challenge)) {
      return Response.json({ ok: false, error: "กรุณายืนยัน OTP ใหม่ เนื่องจากรหัสไม่ถูกต้องหรือหมดอายุ" }, { status: 400 });
    }
    const passwordHash = await hashStudentPassword(parsed.data.password);
    const commitPasswordReset = () => webbPrisma.$transaction(async (tx) => {
      const validChallenge = await tx.webbStudentPasswordReset.findFirst({
        where: { id: challenge.id, accountId: account.id, otpHash: challenge.otpHash, verifiedAt: { not: null }, expiresAt: { gt: new Date() }, attempts: { lt: passwordResetMaxAttempts() } },
        select: { id: true },
      });
      if (!validChallenge) throw new Error("WEBB_PASSWORD_RESET_EXPIRED");
      const changed = await tx.webbStudentAccount.updateMany({
        where: { id: account.id, ...accountWhere, ...(!challenge.otpHash.startsWith("v2:") ? { updatedAt: account.updatedAt } : {}) },
        data: { passwordHash },
      });
      if (changed.count !== 1) throw new Error("WEBB_PASSWORD_RESET_ACCOUNT_CHANGED");
      await tx.webbStudentPasswordReset.delete({ where: { id: validChallenge.id } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: account.studentId, action: "ตั้งรหัสผ่านผู้เรียนใหม่ด้วย OTP", target: account.studentId } });
    }, { isolationLevel: "Serializable" });
    await commitPasswordReset().catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        // Recheck whether the challenge was consumed after the conflicting transaction commits.
        return commitPasswordReset();
      }
      throw error;
    });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store", "Set-Cookie": clearStudentSessionCookie(request) } });
  } catch (error) {
    if (error instanceof Error && ["WEBB_PASSWORD_RESET_EXPIRED", "WEBB_PASSWORD_RESET_ACCOUNT_CHANGED"].includes(error.message)) {
      return Response.json({ ok: false, error: "กรุณายืนยัน OTP ใหม่ เนื่องจากรหัสไม่ถูกต้องหรือหมดอายุ" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ตั้งรหัสผ่านใหม่ไม่สำเร็จ" }, { status: 503 });
  }
}
