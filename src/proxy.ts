import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

const locales = ["th", "en", "ja", "zh"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET,
  });
  const isSiteAdmin = pathname.startsWith("/gatpat/admin") || pathname.startsWith("/webb/admin");
  const isAdmin = isSiteAdmin || pathname.startsWith("/admins") || pathname.startsWith("/api/admin");

  if (isAdmin && !token) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/auth/sign-in";
    const callbackPath = isSiteAdmin ? `${pathname}${request.nextUrl.search}` : pathname;
    url.searchParams.set("callbackUrl", callbackPath);
    return NextResponse.redirect(url);
  }
  if (token && pathname === "/auth/sign-in") {
    // The sign-in page resolves the destination from the actual shared session and
    // memberships. Proxy must not route a signed-in but unauthorized user back into
    // a protected layout, which would create a sign-in/dashboard redirect loop.
    return NextResponse.next();
  }
  if (locales.some((locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`))) {
    return NextResponse.next();
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/webb/admin/solutions/[^/]+/video$).*)"],
};
