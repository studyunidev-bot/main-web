import { createHmac, timingSafeEqual } from "node:crypto";

export type WebbStudentSessionClaims = {
  accountId: string;
  studentId: string;
  credentialVersion: string;
  issuedAt: number;
  expiresAt: number;
};

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export function studentCredentialVersion(passwordHash: string, secret: string): string {
  return createHmac("sha256", secret).update("studyunith:webb:credential-version:v1:").update(passwordHash).digest("base64url");
}

export function getWebbStudentSessionSecret(environment: Record<string, string | undefined>): string | null {
  const root = environment.WEBB_STUDENT_SESSION_SECRET;
  if (!root) return null;
  return createHmac("sha256", root).update("studyunith:webb:student-session:v1").digest("base64url");
}

export function createWebbStudentSessionToken(
  identity: { accountId: string; studentId: string; passwordHash: string },
  secret: string,
  now = Date.now(),
): string {
  if (!secret || !identity.accountId || !identity.studentId || !identity.passwordHash) throw new Error("WebB student session identity, credential and secret are required");
  const issuedAt = Math.floor(now / 1000);
  const payload = Buffer.from(JSON.stringify({
    version: 2,
    accountId: identity.accountId,
    studentId: identity.studentId,
    credentialVersion: studentCredentialVersion(identity.passwordHash, secret),
    issuedAt,
    expiresAt: issuedAt + SESSION_TTL_SECONDS,
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyWebbStudentSessionToken(token: string, secret: string, now = Date.now()): WebbStudentSessionClaims | null {
  if (!secret || token.length > 2048) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined || !/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]+$/.test(signature)) return null;

  const expected = createHmac("sha256", secret).update(payload).digest();
  let received: Buffer;
  try { received = Buffer.from(signature, "base64url"); } catch { return null; }
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    const nowSeconds = Math.floor(now / 1000);
    if (value.version !== 2 || typeof value.accountId !== "string" || !value.accountId
      || typeof value.studentId !== "string" || !value.studentId
      || typeof value.credentialVersion !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value.credentialVersion)
      || typeof value.issuedAt !== "number" || typeof value.expiresAt !== "number"
      || value.issuedAt > nowSeconds + 60 || value.expiresAt <= nowSeconds
      || value.expiresAt <= value.issuedAt || value.expiresAt - value.issuedAt > SESSION_TTL_SECONDS) return null;
    return {
      accountId: value.accountId,
      studentId: value.studentId,
      credentialVersion: value.credentialVersion,
      issuedAt: value.issuedAt,
      expiresAt: value.expiresAt,
    };
  } catch {
    return null;
  }
}
