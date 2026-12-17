import { webbPrisma } from "./prisma";

const MINUTE = 60_000;
// Resend remembers an idempotency key for 24 hours. Leave a margin for clock skew.
const SAFE_RETRY_WINDOW = 23 * 60 * MINUTE;

function getMailSettings() {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!key || !from) return null;
  const site = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://www.studyunith.com";
  if (!URL.canParse(site) || !["http:", "https:"].includes(new URL(site).protocol)) return null;
  return { key, sender: `${process.env.RESEND_FROM_NAME || "เรียนต่อมหาลัย"} <${from}>`, login: new URL("/webb/login", site).href };
}

async function sendWelcomeEmail(accountId: string, recipient: string, settings: NonNullable<ReturnType<typeof getMailSettings>>, send: typeof fetch) {
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `webb-registration/${accountId}`,
      },
      body: JSON.stringify({
        from: settings.sender, to: [recipient],
        subject: "สมัครสมาชิก STUDYUNI MOCK EXAM สำเร็จแล้ว",
        text: `บัญชี STUDYUNI MOCK EXAM ของคุณพร้อมใช้งานแล้ว\n\nเข้าสู่ระบบเพื่อเลือกชุดสอบและดูข้อมูลสมาชิกได้ที่ ${settings.login}\n\nขอบคุณที่สมัครสมาชิก\nทีมเรียนต่อมหาลัย`,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return { error: `RESEND_HTTP_${response.status}` } as const;
    const data = await response.json();
    if (typeof data?.id === "string" && data.id) return { id: data.id } as const;
    return { error: "RESEND_INVALID_RESPONSE" } as const;
  } catch {
    return { error: "RESEND_CONNECTION_ERROR" } as const;
  }
}

export async function processRegistrationEmails(send: typeof fetch = fetch) {
  const due = await webbPrisma.webbRegistrationEmail.findMany({
    where: { nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: "asc" }, take: 10,
    include: { account: { select: { studentId: true } } },
  });
  for (const job of due) {
    const now = new Date();
    const settings = getMailSettings();
    const expired = job.firstAttemptAt !== null && now.getTime() - job.firstAttemptAt.getTime() >= SAFE_RETRY_WINDOW;
    const attempts = job.attempts + 1;
    // Claim before contacting the provider. A crashed worker's lease expires automatically.
    const claim = await webbPrisma.webbRegistrationEmail.updateMany({
      where: { accountId: job.accountId, attempts: job.attempts, nextAttemptAt: { lte: now } },
      data: { attempts, firstAttemptAt: job.firstAttemptAt ?? (settings ? now : null), nextAttemptAt: new Date(now.getTime() + MINUTE) },
    });
    if (!claim.count) continue;

    const result = expired ? { error: "RETRY_WINDOW_ENDED" } :
      settings ? await sendWelcomeEmail(job.accountId, job.recipient, settings, send) : { error: "EMAIL_PROVIDER_NOT_CONFIGURED" };
    const providerId = "id" in result ? result.id : undefined;
    const error = result.error ?? null;
    const nextAttemptAt = providerId || expired ? null :
      new Date(Date.now() + MINUTE * Math.min(60, 2 ** Math.min(attempts - 1, 6)));

    await webbPrisma.$transaction(async (tx) => {
      const saved = await tx.webbRegistrationEmail.updateMany({
        where: { accountId: job.accountId, attempts },
        data: { nextAttemptAt, lastError: error, providerId, acceptedAt: providerId ? new Date() : null },
      });
      if (saved.count && (providerId || job.lastError !== error)) {
        const action = providerId ? "Resend รับอีเมลแจ้งสมัครสมาชิกแล้ว" :
          expired ? "หยุดส่งอีเมลสมัครสมาชิกซ้ำ กรุณาตรวจประวัติที่ Resend" : `รอส่งอีเมลสมัครสมาชิกอีกครั้ง (${error})`;
        const target = providerId ? `${job.account.studentId} · Resend ${providerId}` : job.account.studentId;
        await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: "WebB", action, target } });
      }
    });
  }
}

export function startRegistrationEmailWorker() {
  const state = globalThis as typeof globalThis & { webbRegistrationEmailTimer?: NodeJS.Timeout };
  if (state.webbRegistrationEmailTimer) return;
  let running = false;
  state.webbRegistrationEmailTimer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await processRegistrationEmails();
    } catch {
      console.error("[WebB] Registration email queue could not be processed");
    } finally {
      running = false;
    }
  }, 10_000);
  state.webbRegistrationEmailTimer.unref();
}
