import "server-only";
import { getAppSession } from "@/server/auth-options";
import { webbPrisma } from "@/server/webb/prisma";
import { hasAnyWebbRolePermission } from "@/server/webb/permission-rules";
import { canUseWebbAdminAuthBeforeRevocationMigration, isWebbAdminSessionRevoked } from "@/server/webb/admin-session-revocation";

export type WebbAdminAuthorization =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403 | 503; error: string };

export async function getWebbAdminSessionAccess() {
  const session = await getAppSession();
  const userId = session?.user?.id;
  if (!userId) return { ok: false as const, status: 401 as const, error: "Authentication required" };
  try {
    const revocation = await webbPrisma.webbAdminSessionRevocation.findUnique({ where: { userId }, select: { revokedBeforeEpochSeconds: true } });
    if (isWebbAdminSessionRevoked(session.user.authIssuedAt, revocation?.revokedBeforeEpochSeconds)) {
      return { ok: false as const, status: 401 as const, error: "WebB administrator session was revoked" };
    }
    return { ok: true as const, userId, sharedRole: session.user.role, authIssuedAt: session.user.authIssuedAt ?? null };
  } catch (error) {
    if (canUseWebbAdminAuthBeforeRevocationMigration(error, process.env.WEBB_ADMIN_SESSION_REVOCATION_ENABLED === "true")) {
      return { ok: true as const, userId, sharedRole: session.user.role, authIssuedAt: session.user.authIssuedAt ?? null };
    }
    return { ok: false as const, status: 503 as const, error: "WebB session revocation store unavailable" };
  }
}

export async function authorizeWebbAdmin(permission: string): Promise<WebbAdminAuthorization> {
  const sessionAccess = await getWebbAdminSessionAccess();
  if (!sessionAccess.ok) return sessionAccess;
  const userId = sessionAccess.userId;

  try {
    const memberships = await webbPrisma.webbAdminMembership.findMany({
      where: { userId, isActive: true, role: { isActive: true } },
      select: { role: { select: { key: true, permissions: true } } },
    });
    const authorized = hasAnyWebbRolePermission(memberships.map(({ role }) => role), permission);
    if (!authorized) {
      return { ok: false, status: 403, error: "WebB permission denied" };
    }
    return { ok: true, userId };
  } catch {
    return { ok: false, status: 503, error: "WebB authorization store unavailable" };
  }
}
