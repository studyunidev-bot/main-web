import "server-only";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import {
  createWebbStudentSessionToken,
  getWebbStudentSessionSecret,
  studentCredentialVersion,
  verifyWebbStudentSessionToken,
} from "@/server/webb/student-session-core";

const scrypt = promisify(scryptCallback);
export const WEBB_STUDENT_COOKIE = "webb_student_session";
const COOKIE_TTL = 60 * 60 * 24 * 7;

function sessionSecret() {
  return getWebbStudentSessionSecret(process.env);
}

export function isWebbStudentSessionConfigured() {
  return Boolean(sessionSecret());
}

export function isSameOriginMutation(request: Request) {
  return hasWebbSameOrigin(request);
}

export async function hashStudentPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const result = await scrypt(password, salt, 64) as Buffer;
  return `${salt}:${result.toString("hex")}`;
}

export async function verifyStudentPassword(password: string, stored: string) {
  const [salt, hash, extra] = stored.split(":");
  if (!salt || !hash || extra || !/^[a-f0-9]{32}$/i.test(salt) || !/^[a-f0-9]{128}$/i.test(hash)) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = await scrypt(password, salt, expected.length) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function isSecureCookie(request?: Request): boolean {
  if (request) {
    const proto = request.headers.get("x-forwarded-proto");
    if (proto) return proto.toLowerCase().includes("https");
    try {
      const url = new URL(request.url);
      if (url.protocol === "https:") return true;
      if (url.protocol === "http:") return false;
    } catch {
      // ignore invalid URLs
    }
  }

  const siteUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl?.startsWith("http://")) return false;
  if (siteUrl?.startsWith("https://")) return true;

  return process.env.NODE_ENV === "production";
}

export function setStudentSessionCookie(accountId: string, studentId: string, passwordHash: string, request?: Request) {
  const secret = sessionSecret();
  if (!secret) throw new Error("WebB student session secret is not configured");
  const token = createWebbStudentSessionToken({ accountId, studentId, passwordHash }, secret);
  const secure = isSecureCookie(request) ? "; Secure" : "";
  return `${WEBB_STUDENT_COOKIE}=${token}; Path=/; Max-Age=${COOKIE_TTL}; HttpOnly; SameSite=Lax${secure}`;
}

export function clearStudentSessionCookie(request?: Request) {
  const secure = isSecureCookie(request) ? "; Secure" : "";
  return `${WEBB_STUDENT_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`;
}

function readCookie(request: Request, name: string) {
  const value = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return value?.slice(name.length + 1) ?? "";
}

export async function getWebbStudentIdentity(request: Request) {
  const secret = sessionSecret();
  if (!secret) return null;
  const claims = verifyWebbStudentSessionToken(readCookie(request, WEBB_STUDENT_COOKIE), secret);
  if (!claims) return null;
  try {
    const account = await webbPrisma.webbStudentAccount.findFirst({
      where: { id: claims.accountId, studentId: claims.studentId, isActive: true, student: { status: { not: "ระงับ" } } },
      select: {
        id: true,
        passwordHash: true,
        student: { select: { id: true, displayName: true, firstName: true, lastName: true, email: true, phone: true, province: true, school: true, education: true, status: true, citizenId: true, avatar: true } },
      },
    });
    if (!account || claims.credentialVersion !== studentCredentialVersion(account.passwordHash, secret)) return null;
    return { accountId: account.id, student: account.student };
  } catch {
    return null;
  }
}

export function publicStudentProfile(student: {
  id: string; displayName: string | null; firstName: string; lastName: string; email: string;
  phone: string | null; province: string | null; school: string | null; education: string | null; status: string;
  citizenId?: string | null;
  avatar?: string | null;
}) {
  return {
    id: student.id,
    displayName: student.displayName || `${student.firstName} ${student.lastName}`.trim(),
    firstName: student.firstName,
    lastName: student.lastName,
    email: student.email,
    phone: student.phone,
    province: student.province,
    school: student.school,
    education: student.education,
    status: student.status,
    citizenId: student.citizenId || null,
    avatar: student.avatar || null,
  };
}

