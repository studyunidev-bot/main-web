import { getWebbAdminSessionAccess } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { projectWebbAdminRoles } from "@/server/webb/permission-rules";

const superAdminPermissions = Object.fromEntries(
  ["overview", "exams", "students", "finance", "results"].map((resource) => [resource, {
    view: true, add: true, edit: true, approve: true,
    ...(resource === "exams" ? { review: true, publish: true } : {}),
  }]),
);

export async function GET() {
  const session = await getWebbAdminSessionAccess();
  if (!session.ok) return Response.json({ ok: false, error: session.error }, { status: session.status });
  const userId = session.userId;
  try {
    const memberships = await webbPrisma.webbAdminMembership.findMany({
      where: { userId, isActive: true, role: { isActive: true } },
      select: { role: { select: { key: true, name: true, permissions: true } } },
    });
    const projected = projectWebbAdminRoles(memberships.map(({ role }) => role));
    if (projected) return Response.json({ ok: true, ...projected, canBootstrap: false });
    const membershipsCount = await webbPrisma.webbAdminMembership.count({ where: { isActive: true, role: { isActive: true } } });
    const canBootstrap = session.sharedRole === "SUPERADMIN" && membershipsCount === 0;
    return Response.json({ ok: true, role: null, permissions: null, canBootstrap });
  } catch {
    return Response.json({ ok: false, error: "WebB administrator store unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== new URL(request.url).host) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const session = await getWebbAdminSessionAccess();
  if (!session.ok) return Response.json({ ok: false, error: session.error }, { status: session.status });
  const userId = session.userId;
  if (session.sharedRole !== "SUPERADMIN") return Response.json({ ok: false, error: "Shared Super Admin login required for initial setup" }, { status: 403 });
  try {
    await webbPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('webb_admin_initial_bootstrap'))`;
      const count = await tx.webbAdminMembership.count({ where: { isActive: true, role: { isActive: true } } });
      if (count !== 0) throw new Error("WEBB_ADMIN_BOOTSTRAP_CLOSED");
      const existingRole = await tx.webbAdminRole.findUnique({ where: { key: "super-admin" }, select: { id: true, isActive: true } });
      if (existingRole && !existingRole.isActive) throw new Error("WEBB_ADMIN_ROLE_INACTIVE");
      const role = existingRole ?? await tx.webbAdminRole.create({
        data: { key: "super-admin", name: "Super Admin", permissions: superAdminPermissions, isActive: true },
        select: { id: true },
      });
      await tx.webbAdminMembership.upsert({
        where: { userId_roleId: { userId, roleId: role.id } },
        create: { userId, roleId: role.id, isActive: true },
        update: { isActive: true },
      });
    });
    return Response.json({ ok: true, role: "Super Admin", roleKey: "super-admin", permissions: superAdminPermissions }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_ADMIN_BOOTSTRAP_CLOSED") {
      return Response.json({ ok: false, error: "WebB administrator setup is already complete" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_ADMIN_ROLE_INACTIVE") {
      return Response.json({ ok: false, error: "WebB Super Admin role is inactive; administrator review is required" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "Unable to initialize WebB administrator" }, { status: 503 });
  }
}
