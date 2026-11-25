import { createHash, randomBytes } from "node:crypto";

export const TRIAL_GUEST_SESSION_COOKIE = "webb_trial_guest_session";
const TRIAL_GUEST_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type TrialAttemptOwner =
  | { studentId: string; guestSessionHash: null }
  | { studentId: null; guestSessionHash: string };

function isSecureCookie(request: Request) {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  return new URL(request.url).protocol === "https:";
}

export function createTrialGuestSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function getTrialGuestSessionHash(token: string) {
  if (!TOKEN_PATTERN.test(token)) throw new TypeError("Invalid trial guest session token");
  return createHash("sha256").update("studyunith:webb:trial-guest-session:v1:").update(token).digest("hex");
}

export function readTrialGuestSessionToken(request: Request) {
  const cookies = request.headers.get("cookie")?.split(";").map((part) => part.trim()) ?? [];
  const cookie = cookies.find((part) => part.startsWith(`${TRIAL_GUEST_SESSION_COOKIE}=`));
  const token = cookie?.slice(TRIAL_GUEST_SESSION_COOKIE.length + 1) ?? "";
  return TOKEN_PATTERN.test(token) ? token : null;
}

export function buildTrialGuestSessionCookie(token: string, request: Request) {
  if (!TOKEN_PATTERN.test(token)) throw new TypeError("Invalid trial guest session token");
  const secure = isSecureCookie(request) ? "; Secure" : "";
  return `${TRIAL_GUEST_SESSION_COOKIE}=${token}; Path=/api/webb/exam/trial; Max-Age=${TRIAL_GUEST_SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure}`;
}

export function resolveTrialAttemptOwner(request: Request, studentId?: string | null, createGuestSession = false) {
  if (studentId) {
    return {
      owner: { studentId, guestSessionHash: null } satisfies TrialAttemptOwner,
      sessionToken: null,
      setCookie: null,
    };
  }

  let sessionToken = readTrialGuestSessionToken(request);
  const shouldSetCookie = !sessionToken && createGuestSession;
  if (shouldSetCookie) sessionToken = createTrialGuestSessionToken();
  if (!sessionToken) return { owner: null, sessionToken: null, setCookie: null };

  return {
    owner: { studentId: null, guestSessionHash: getTrialGuestSessionHash(sessionToken) } satisfies TrialAttemptOwner,
    sessionToken,
    setCookie: shouldSetCookie ? buildTrialGuestSessionCookie(sessionToken, request) : null,
  };
}

export function createGuestTrialActiveKey(guestSessionHash: string, productCode: string, setName: string) {
  return `guest:${guestSessionHash}:${productCode}:${setName}`;
}
