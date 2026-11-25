import { safeInternalRedirect } from "./safe-redirect.ts";

const DEFAULT_SIGN_IN_DESTINATION = "/gatpat/admin/dashboard";
const ACCESS_DENIED_DESTINATION = "/auth/access-denied";

export function resolveSignInCallbackUrl(raw: string | null | undefined) {
  const candidate = safeInternalRedirect(raw, "");
  if (candidate.startsWith("/gatpat/") || candidate.startsWith("/webb/") || candidate === "/admins" || candidate.startsWith("/admins/")) return candidate;
  return DEFAULT_SIGN_IN_DESTINATION;
}

export function hasSignInCallback(raw: string | null | undefined) {
  return resolveSignInCallbackUrl(raw) !== DEFAULT_SIGN_IN_DESTINATION || raw === DEFAULT_SIGN_IN_DESTINATION;
}

export function resolvePostSignInDestination(
  callbackUrl: string,
  context: { role?: string | null; siteKey?: string | null },
) {
  if (callbackUrl.startsWith("/webb/admin/")) return callbackUrl;
  if (context.siteKey === "webb") {
    return callbackUrl === "/webb" || callbackUrl.startsWith("/webb/")
      ? callbackUrl
      : "/webb/admin/students";
  }
  if (context.role === "CHECKIN" || context.role === "STAFF") return "/gatpat/admin/checkin";
  if (callbackUrl.startsWith("/gatpat/")) return callbackUrl;
  return DEFAULT_SIGN_IN_DESTINATION;
}

export function resolveSignedInDestination(
  callbackUrl: string | null | undefined,
  context: {
    siteKey?: string | null;
    role?: string | null;
    webbAdmin?: boolean;
    gatpatAdmin?: boolean;
    appAdmin?: boolean;
  },
) {
  const hasGatpat = Boolean(context.gatpatAdmin);
  const hasWebb = Boolean(context.webbAdmin);
  const hasAppAdmin = Boolean(context.appAdmin);
  if (hasSignInCallback(callbackUrl)) {
    const destination = resolveSignInCallbackUrl(callbackUrl);
    if (destination.startsWith("/webb/admin/") && !hasWebb) return ACCESS_DENIED_DESTINATION;
    if (destination.startsWith("/gatpat/admin/") && !hasGatpat) {
      if (hasWebb) return "/webb/admin/students";
      if (context.siteKey === "webb") return "/webb/student";
      return ACCESS_DENIED_DESTINATION;
    }
    if (destination === "/admins" || destination.startsWith("/admins/")) {
      return hasAppAdmin ? destination : ACCESS_DENIED_DESTINATION;
    }
    if (destination.startsWith("/gatpat/admin/") && ["STAFF", "CHECKIN"].includes(context.role ?? "")) {
      return "/gatpat/admin/checkin";
    }
    return destination;
  }
  if (hasWebb) return "/webb/admin/students";
  if (context.siteKey === "webb") return "/webb/student";
  if (hasGatpat) return ["STAFF", "CHECKIN"].includes(context.role ?? "")
    ? "/gatpat/admin/checkin"
    : DEFAULT_SIGN_IN_DESTINATION;
  if (hasAppAdmin) return "/admins";
  return ACCESS_DENIED_DESTINATION;
}
