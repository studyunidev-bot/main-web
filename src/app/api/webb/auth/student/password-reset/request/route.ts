import { z } from "zod";
import { isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import {
  createPasswordResetCode,
  consumePasswordResetRequestLimit,
  hashPasswordResetCode,
  isPasswordResetStorageUnavailable,
  PasswordResetDeliveryError,
  passwordResetAccountWhere,
  passwordResetExpiry,
  passwordResetResendAt,
  sendStudentPasswordResetCode,
} from "@/server/webb/student-password-reset";

const schema = z.object({ email: z.email().trim().max(254) });
const noStore = { "Cache-Control": "no-store" };
const emailMissing = "ไม่พบอีเมลนี้ในบัญชีนักเรียน กรุณาตรวจสอบอีเมลหรือสมัครบัญชีก่อน";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณากรอกอีเมลให้ถูกต้อง" }, { status: 400 });
  const email = parsed.data.email.trim().toLowerCase();
  try {
    const limit = await consumePasswordResetRequestLimit(request, email);
    if (!limit.allowed) {
      return Response.json({ ok: false, error: `ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ใน ${limit.retryAfterSeconds} วินาที` }, {
        status: 429,
        headers: { ...noStore, "Retry-After": String(limit.retryAfterSeconds) },
      });
    }
    const accountWhere = passwordResetAccountWhere(email);
    const account = await webbPrisma.webbStudentAccount.findFirst({ where: accountWhere, select: { id: true } });
    if (!account) {
      return Response.json({ ok: false, error: emailMissing }, { status: 404, headers: noStore });
    }
    const challenge = await webbPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'webb:password-reset:' + account.id}, 0))`;
      const active = await tx.webbStudentAccount.findFirst({ where: { id: account.id, ...accountWhere }, select: { id: true } });
      if (!active) return null;
      const now = new Date();
      const existing = await tx.webbStudentPasswordReset.findUnique({ where: { accountId: account.id } });
      if (existing && existing.resendAfter > now && existing.expiresAt > now) {
        return { retryAfterSeconds: Math.ceil((existing.resendAfter.getTime() - now.getTime()) / 1000) };
      }
      const code = createPasswordResetCode();
      const data = { otpHash: hashPasswordResetCode(account.id, email, code), expiresAt: passwordResetExpiry(now.getTime()), resendAfter: passwordResetResendAt(now.getTime()) };
      await tx.webbStudentPasswordReset.upsert({
        where: { accountId: account.id },
        create: { accountId: account.id, ...data },
        update: { ...data, verifiedAt: null, attempts: 0 },
      });
      return { code };
    });
    if (!challenge) return Response.json({ ok: false, error: emailMissing }, { status: 404, headers: noStore });
    if (challenge.retryAfterSeconds !== undefined) {
      const { retryAfterSeconds } = challenge;
      return Response.json({ ok: false, error: `กรุณารอ ${retryAfterSeconds} วินาทีก่อนขอ OTP ใหม่` }, {
        status: 429,
        headers: { ...noStore, "Retry-After": String(retryAfterSeconds) },
      });
    }
    await sendStudentPasswordResetCode(email, challenge.code);
    return Response.json({ ok: true, message: "ส่ง OTP ไปยังอีเมลที่ระบุแล้ว กรุณาตรวจกล่องจดหมายและ Spam/Junk" }, { headers: noStore });
  } catch (error) {
    if (isPasswordResetStorageUnavailable(error)) {
      return Response.json({ ok: false, error: "ระบบลืมรหัสผ่านยังติดตั้งตารางฐานข้อมูลไม่ครบ กรุณาแจ้งผู้ดูแลระบบ" }, { status: 503, headers: noStore });
    }
    if (error instanceof PasswordResetDeliveryError) {
      console.error("WebB password reset email provider rejected request", { status: error.status });
      return Response.json({ ok: false, error: "ระบบบันทึกคำขอแล้วแต่ผู้ให้บริการอีเมลส่งไม่สำเร็จ กรุณาลองใหม่ภายหลัง" }, { status: 502, headers: noStore });
    }
    return Response.json({ ok: false, error: "ส่ง OTP ไม่สำเร็จ กรุณาลองใหม่ภายหลัง" }, { status: 503, headers: noStore });
  }
}
