import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SigninWithPassword from "@/components/Auth/SigninWithPassword";
import { getAppSession } from "@/server/auth-options";
import { hasSignInCallback, resolveSignInCallbackUrl, resolveSignedInDestination } from "@/lib/auth-redirect";
import { formatWebbTitle } from "@/lib/webb-title";
import { webbPrisma } from "@/server/webb/prisma";
import { gatpatPrisma } from "@/server/gatpat/prisma";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}): Promise<Metadata> {
  const { callbackUrl } = await searchParams;
  const callback = resolveSignInCallbackUrl(typeof callbackUrl === "string" ? callbackUrl : undefined);
  if (callback.startsWith("/webb/")) {
    return { title: formatWebbTitle(callback.startsWith("/webb/admin/") ? "เข้าสู่ระบบหลังบ้าน" : "เข้าสู่ระบบผู้เรียน") };
  }
  return { title: "เข้าสู่ระบบ" };
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const params = await searchParams;
  let session: Awaited<ReturnType<typeof getAppSession>> = null;
  try {
    session = await getAppSession();
  } catch {
    // Keep the sign-in form available if the shared session store is temporarily unavailable.
  }
  let hasWebbAdmin = false;
  let hasGatpatAdmin = false;
  if (session?.user?.id) {
    try {
      const membership = await webbPrisma.webbAdminMembership.findFirst({
        where: { userId: session.user.id, isActive: true, role: { isActive: true } },
        select: { id: true },
      });
      hasWebbAdmin = Boolean(membership);
    } catch {
      // Unavailable permission data is treated as no permission; never route into an admin area.
    }
    try {
      const membership = await gatpatPrisma.siteMembership.findFirst({
        where: {
          userId: session.user.id,
          isActive: true,
          role: { in: ["CHECKIN", "STAFF", "VIEWER", "ADMIN", "SUPERADMIN"] as never[] },
          site: { key: "gatpat-a", isActive: true },
          user: { isActive: true, deletedAt: null },
        },
        select: { id: true },
      });
      hasGatpatAdmin = Boolean(membership);
    } catch {
      // Unavailable permission data is treated as no permission; never route into an admin area.
    }
  }
  const appAdmin = ["STAFF", "CHECKIN", "VIEWER", "ADMIN", "SUPERADMIN"].includes(session?.user?.role ?? "");
  const destination = resolveSignedInDestination(params.callbackUrl, {
    siteKey: session?.user?.siteKey,
    role: session?.user?.role,
    webbAdmin: hasWebbAdmin,
    gatpatAdmin: hasGatpatAdmin,
    appAdmin,
  });
  if (session?.user?.id) redirect(destination);
  return <SigninWithPassword callbackUrl={hasSignInCallback(params.callbackUrl) ? resolveSignInCallbackUrl(params.callbackUrl) : resolveSignInCallbackUrl(undefined)} />;
}
