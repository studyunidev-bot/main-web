import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { Prisma } from "@prisma/client";
import { webbPrisma } from "@/server/webb/prisma";
import { getWebbStudentSessionSecret } from "./student-session-core";

const RESET_TTL_MS = 10 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const REQUEST_WINDOW_SECONDS = 15 * 60;
const localRequestWindows = new Map<string, { hits: number; expiresAt: number }>();
const MAX_LOCAL_BUCKETS = 8192;

function resetSecret() {
  const secret = getWebbStudentSessionSecret(process.env);
  if (!secret) throw new Error("WebB student session secret is not configured");
  return secret;
}

export function createPasswordResetCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashPasswordResetCode(accountId: string, email: string, code: string) {
  const hash = createHmac("sha256", resetSecret())
    .update(`studyunith:webb:password-reset:v2:${accountId}\0${email}\0${code}`)
    .digest("hex");
  return `v2:${hash}`;
}

export function passwordResetCodeMatches(
  account: { id: string; updatedAt: Date }, email: string, code: string,
  challenge: { otpHash: string; resendAfter: Date },
) {
  const legacy = !challenge.otpHash.startsWith("v2:");
  // Older codes remain usable until expiry as long as the account has not changed.
  if (legacy && account.updatedAt.getTime() > challenge.resendAfter.getTime() - RESEND_DELAY_MS) return false;
  const candidate = legacy
    ? createHmac("sha256", resetSecret()).update(`studyunith:webb:password-reset:v1:${account.id}:${code}`).digest("hex")
    : hashPasswordResetCode(account.id, email, code);
  const expected = Buffer.from(challenge.otpHash);
  const actual = Buffer.from(candidate);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function passwordResetAccountWhere(email: string): Prisma.WebbStudentAccountWhereInput {
  return { emailNormalized: email, isActive: true, student: { email: { equals: email, mode: "insensitive" }, status: { not: "ระงับ" } } };
}

export function passwordResetExpiry(now = Date.now()) {
  return new Date(now + RESET_TTL_MS);
}

export function passwordResetResendAt(now = Date.now()) {
  return new Date(now + RESEND_DELAY_MS);
}

export function passwordResetMaxAttempts() {
  return MAX_ATTEMPTS;
}

export async function consumePasswordResetRequestLimit(request: Request, email: string) {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientAddress = [request.headers.get("x-real-ip")?.trim(), forwardedFor].find((address) => address && isIP(address)) ?? "unknown";
  const secret = resetSecret();
  const key = (kind: string, value: string) => createHmac("sha256", secret).update(`password-reset:${kind}:`).update(value).digest("hex");
  const buckets = [
    { id: key("ip", clientAddress), limit: 20 },
    { id: key("email", email), limit: 5 },
  ];

  try {
    return await consumeSharedRequestLimit(buckets);
  } catch (error) {
    const [store] = await webbPrisma.$queryRaw<{ ready: boolean }[]>`
      SELECT to_regclass('webb_auth_rate_limit_buckets') IS NOT NULL AS ready
    `.catch(() => []);
    if (store?.ready !== false) throw error;

    // Keep password reset available before the shared counter migration is rolled out.
    const now = Date.now();
    let retryAfterSeconds = 0;
    for (const bucket of buckets) {
      let window = localRequestWindows.get(bucket.id);
      if (!window || window.expiresAt <= now) {
        window = { hits: 0, expiresAt: now + REQUEST_WINDOW_SECONDS * 1000 };
        localRequestWindows.set(bucket.id, window);
      }
      window.hits = Math.min(window.hits + 1, bucket.limit + 1);
      if (window.hits > bucket.limit) retryAfterSeconds = Math.max(retryAfterSeconds, Math.ceil((window.expiresAt - now) / 1000));
    }
    while (localRequestWindows.size > MAX_LOCAL_BUCKETS) {
      const oldest = localRequestWindows.keys().next().value;
      if (!oldest) break;
      localRequestWindows.delete(oldest);
    }
    return { allowed: retryAfterSeconds === 0, retryAfterSeconds };
  }
}

async function consumeSharedRequestLimit(buckets: readonly { id: string; limit: number }[]) {
  for (const bucket of buckets) {
    const [row] = await webbPrisma.$queryRaw<{ hits: number; retryAfterSeconds: number }[]>`
      INSERT INTO "webb_auth_rate_limit_buckets" AS bucket ("bucketKey", "hits", "windowEndsAt")
      VALUES (${bucket.id}, 1, statement_timestamp() + (${REQUEST_WINDOW_SECONDS} * INTERVAL '1 second'))
      ON CONFLICT ("bucketKey") DO UPDATE SET
        "hits" = CASE WHEN bucket."windowEndsAt" <= statement_timestamp() THEN 1
          ELSE LEAST(bucket."hits" + 1, ${bucket.limit + 1}) END,
        "windowEndsAt" = CASE WHEN bucket."windowEndsAt" <= statement_timestamp() THEN EXCLUDED."windowEndsAt"
          ELSE bucket."windowEndsAt" END
      RETURNING "hits", CEIL(EXTRACT(EPOCH FROM ("windowEndsAt" - statement_timestamp())))::integer AS "retryAfterSeconds"
    `;
    if (!row) throw new Error("Password reset rate-limit update returned no row");
    if (row.hits > bucket.limit) {
      return { allowed: false as const, retryAfterSeconds: Math.max(1, row.retryAfterSeconds) };
    }
  }

  // Bound cleanup work without running it for every request or blocking concurrent counters.
  if (randomInt(64) === 0) {
    await webbPrisma.$executeRaw`
      DELETE FROM "webb_auth_rate_limit_buckets" WHERE "bucketKey" IN (
        SELECT "bucketKey" FROM "webb_auth_rate_limit_buckets"
        WHERE "windowEndsAt" <= statement_timestamp() ORDER BY "windowEndsAt"
        LIMIT 256 FOR UPDATE SKIP LOCKED
      )
    `.catch((error: unknown) => console.error("WebB rate-limit cleanup failed", { code: error && typeof error === "object" && "code" in error ? error.code : undefined }));
  }

  return { allowed: true as const, retryAfterSeconds: 0 };
}

export function isPasswordResetStorageUnavailable(error: unknown) {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (typeof current === "object" && "code" in current && (current.code === "P2021" || current.code === "42P01")) return true;
    const message = current instanceof Error ? current.message : String(current);
    if (message.includes("webb_student_password_resets") || message.includes("webb_auth_rate_limit_buckets")) return true;
    current = typeof current === "object" && "cause" in current ? current.cause : null;
  }
  return false;
}

export class PasswordResetDeliveryError extends Error {
  constructor(readonly status: number) {
    super("Student password reset email delivery failed");
    this.name = "PasswordResetDeliveryError";
  }
}

export async function sendStudentPasswordResetCode(email: string, code: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !fromEmail) throw new Error("Student password reset email is not configured");
  const fromName = process.env.RESEND_FROM_NAME || "เรียนต่อมหาลัย";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${fromName} <${fromEmail}>`,
      to: [email],
      subject: "รหัสยืนยันสำหรับตั้งรหัสผ่านใหม่",
      text: `รหัส OTP ของคุณคือ ${code} ใช้ได้ภายใน 10 นาที หากคุณไม่ได้ร้องขอ สามารถเพิกเฉยต่ออีเมลนี้ได้`,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new PasswordResetDeliveryError(response.status);
}
