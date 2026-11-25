import { z } from "zod";
import { parseWebBSocialSettings } from "@/components/webb/webb-social-settings-contract";
import { getWebbStudentIdentity, isSameOriginMutation } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

const feedbackSchema = z.object({
  submissionId: z.string().uuid(),
  kind: z.enum(["มีบางอย่างไม่ทำงาน", "ข้อเสนอแนะ", "อื่นๆ"]),
  message: z.string().trim().min(1).max(4000),
  pageUrl: z.string().url().max(2048),
  userAgent: z.string().max(512),
}).strict();

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const parsed = feedbackSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลความคิดเห็นไม่ถูกต้อง" }, { status: 400 });

  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !fromEmail) {
    return Response.json({ ok: false, error: "ระบบอีเมลยังไม่พร้อม กรุณาลองอีกครั้งภายหลัง", diagnosticCode: "EMAIL_PROVIDER_NOT_CONFIGURED" }, { status: 503 });
  }

  try {
    const setting = await webbPrisma.webbSystemSetting.findUnique({
      where: { settingKey: "social" },
      select: { value: true },
    });
    const recipient = parseWebBSocialSettings(setting?.value)?.supportEmail;
    if (!recipient) {
      return Response.json({ ok: false, error: "ยังไม่ได้ตั้งค่าอีเมลบริษัท กรุณาติดต่อผู้ดูแลระบบ", diagnosticCode: "SUPPORT_EMAIL_NOT_CONFIGURED" }, { status: 503 });
    }

    const studentName = identity.student.displayName || `${identity.student.firstName} ${identity.student.lastName}`.trim();
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `${process.env.RESEND_FROM_NAME || "เรียนต่อมหาลัย"} <${fromEmail}>`,
        to: [recipient],
        subject: `[ความคิดเห็น Web B] ${parsed.data.kind}`,
        text: [
          parsed.data.message,
          "",
          `ผู้เรียน: ${studentName}`,
          `อีเมลผู้เรียน: ${identity.student.email}`,
          `หน้าที่ส่ง: ${parsed.data.pageUrl}`,
          `อุปกรณ์/เบราว์เซอร์: ${parsed.data.userAgent}`,
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(8_000),
    });

    if (!emailResponse.ok) {
      const providerPayload = await emailResponse.json().catch(() => null) as Record<string, unknown> | null;
      const nestedError = providerPayload?.error && typeof providerPayload.error === "object" && !Array.isArray(providerPayload.error)
        ? providerPayload.error as Record<string, unknown>
        : null;
      const providerError = typeof providerPayload?.error === "string" ? providerPayload.error : "";
      const providerName = [providerPayload?.name, providerPayload?.code, providerPayload?.type,
        nestedError?.name, nestedError?.code, nestedError?.type,
        /^[a-z0-9_]+$/i.test(providerError) ? providerError : undefined]
        .find((value): value is string => typeof value === "string") || "provider_error";
      const providerMessage = [providerPayload?.message, providerPayload?.detail, providerPayload?.description,
        nestedError?.message, nestedError?.error, !/^[a-z0-9_]+$/i.test(providerError) ? providerError : undefined]
        .find((value): value is string => typeof value === "string") || "";
      const field = ["from", "to", "reply_to", "subject", "text"].find((candidate) =>
        new RegExp(`\\b${candidate}\\b`, "i").test(providerMessage));
      const safeProviderMessage = providerMessage
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
        .slice(0, 240);
      console.error(`WebB feedback email provider rejected request ${JSON.stringify({
        status: emailResponse.status, providerName, field, providerMessage: safeProviderMessage,
      })}`);
      const senderDomainNotVerified = /domain.{0,80}(not verified|unverified)|(?:not verified|unverified).{0,80}domain/i.test(providerMessage);
      const userFacingProviderError = senderDomainNotVerified
        ? "โดเมนผู้ส่งที่ผูกกับ Resend API key ยังไม่ยืนยัน กรุณายืนยันโดเมนใน Resend หรือใช้ API key ที่ผูกกับโดเมนซึ่งยืนยันแล้ว"
        : emailResponse.status === 401 || emailResponse.status === 403
        ? "การยืนยันตัวตนผู้ส่งอีเมลไม่ผ่าน กรุณาตรวจการตั้งค่า Resend"
        : emailResponse.status === 422
          ? "ผู้ให้บริการอีเมลปฏิเสธที่อยู่ผู้ส่งหรือผู้รับ กรุณาตรวจการตั้งค่าอีเมล"
          : field
            ? `Resend ปฏิเสธข้อมูลช่อง ${field} กรุณาตรวจการตั้งค่าอีเมล`
            : providerMessage
              ? providerMessage.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[อีเมล]").slice(0, 240)
            : "Resend ปฏิเสธข้อมูลคำขอ กรุณาตรวจการตั้งค่าอีเมล";
      const fieldCode = field ? `_${field.toUpperCase()}` : "";
      const diagnosticCode = senderDomainNotVerified
        ? "RESEND_SENDER_DOMAIN_NOT_VERIFIED"
        : `RESEND_HTTP_${emailResponse.status}_${providerName.toUpperCase()}${fieldCode}`;
      return Response.json({ ok: false, error: userFacingProviderError, diagnosticCode }, { status: 503 });
    }

    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("WebB feedback email delivery failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return Response.json({ ok: false, error: "ส่งความคิดเห็นไม่สำเร็จ กรุณาลองอีกครั้ง", diagnosticCode: "EMAIL_DELIVERY_FAILED" }, { status: 503 });
  }
}
