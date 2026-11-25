import { z } from "zod";
import { isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { passwordResetAccountWhere, passwordResetCodeMatches, passwordResetMaxAttempts } from "@/server/webb/student-password-reset";

const schema = z.object({ email: z.email().trim().max(254), code: z.string().regex(/^\d{6}$/) });

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "OTP ไม่ถูกต้องหรือหมดอายุ" }, { status: 400 });
  const email = parsed.data.email.trim().toLowerCase();
  const accountWhere = passwordResetAccountWhere(email);
  const account = await webbPrisma.webbStudentAccount.findFirst({ where: accountWhere, select: { id: true, updatedAt: true } }).catch(() => null);
  if (!account) {
    return Response.json({ ok: false, error: "OTP ไม่ถูกต้องหรือหมดอายุ" }, { status: 400 });
  }
  try {
    const challenge = await webbPrisma.webbStudentPasswordReset.findUnique({ where: { accountId: account.id } });
    if (!challenge || challenge.expiresAt <= new Date() || challenge.attempts >= passwordResetMaxAttempts()) {
      return Response.json({ ok: false, error: "OTP ไม่ถูกต้องหรือหมดอายุ" }, { status: 400 });
    }
    const currentChallenge = {
      id: challenge.id, otpHash: challenge.otpHash, attempts: { lt: passwordResetMaxAttempts() },
      expiresAt: { gt: new Date() }, account: {
        ...accountWhere, ...(!challenge.otpHash.startsWith("v2:") ? { updatedAt: account.updatedAt } : {}),
      },
    };
    if (!passwordResetCodeMatches(account, email, parsed.data.code, challenge)) {
      await webbPrisma.webbStudentPasswordReset.updateMany({
        where: currentChallenge,
        data: { attempts: { increment: 1 }, verifiedAt: null },
      });
      return Response.json({ ok: false, error: "OTP ไม่ถูกต้องหรือหมดอายุ" }, { status: 400 });
    }
    const verified = await webbPrisma.webbStudentPasswordReset.updateMany({
      where: currentChallenge,
      data: { verifiedAt: new Date() },
    });
    if (verified.count !== 1) return Response.json({ ok: false, error: "OTP ไม่ถูกต้องหรือหมดอายุ" }, { status: 400 });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ตรวจสอบ OTP ไม่สำเร็จ" }, { status: 503 });
  }
}
