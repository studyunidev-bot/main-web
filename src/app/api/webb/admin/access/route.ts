import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { z } from "zod";

const resources = new Set(["overview", "exams", "students", "finance", "results"]);
const actions = new Set(["view", "add", "edit", "approve", "review", "publish"]);
const permissionsSchema = z.record(z.string(), z.record(z.string(), z.boolean())).superRefine((value, context) => {
  for (const [resource, grants] of Object.entries(value)) {
    if (!resources.has(resource)) context.addIssue({ code: "custom", message: "Unknown resource" });
    for (const action of Object.keys(grants)) {
      if (!actions.has(action)) context.addIssue({ code: "custom", message: "Unknown permission action" });
      if (["review", "publish"].includes(action) && resource !== "exams") {
        context.addIssue({ code: "custom", message: "Review and publish permissions are available only for exams" });
      }
    }
  }
});
const roleCreate = z.object({ kind: z.literal("role"), key: z.string().regex(/^[a-z][a-z0-9-]{2,39}$/),
  name: z.string().trim().min(1).max(100), permissions: permissionsSchema }).strict();
const membershipCreate = z.object({ kind: z.literal("membership"), userId: z.uuid(), roleId: z.uuid() }).strict();
const rolePatch = z.object({ kind: z.literal("role"), roleId: z.uuid(),
  name: z.string().trim().min(1).max(100).optional(), permissions: permissionsSchema.optional(),
  isActive: z.boolean().optional() }).strict().refine((value) => value.name !== undefined || value.permissions !== undefined || value.isActive !== undefined);
const membershipPatch = z.object({ kind: z.literal("membership"), membershipId: z.uuid(), isActive: z.boolean() }).strict();

async function authorizeAccess() {
  const access = await authorizeWebbAdmin("dashboard.read");
  if (!access.ok) return access;
  try {
    const membership = await webbPrisma.webbAdminMembership.findFirst({
      where: { userId: access.userId, isActive: true, user: { isActive: true, deletedAt: null },
        role: { key: "super-admin", isActive: true } },
      select: { id: true },
    });
    return membership ? access : { ok: false as const, status: 403 as const, error: "WebB Super Admin permission required" };
  } catch {
    return { ok: false as const, status: 503 as const, error: "WebB authorization store unavailable" };
  }
}

export async function GET(request: Request) {
  const access = await authorizeAccess();
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") || "").trim();
  const roleId = params.get("roleId") || "";
  if (query && query.length < 2) return Response.json({ ok: false, error: "Search needs at least 2 characters" }, { status: 400 });
  if (query.length > 120 || (roleId && !z.uuid().safeParse(roleId).success)) return Response.json({ ok: false, error: "Invalid WebB account search" }, { status: 400 });
  try {
    const [roles, memberships] = await Promise.all([
      webbPrisma.webbAdminRole.findMany({ select: { id: true, key: true, name: true, permissions: true, isActive: true }, orderBy: { name: "asc" } }),
      webbPrisma.webbAdminMembership.findMany({ select: { id: true, userId: true, roleId: true, isActive: true,
        user: { select: { email: true, fullName: true, isActive: true, deletedAt: true } } }, orderBy: { createdAt: "desc" } }),
    ]);
    let availableUsers: { id: string; email: string; fullName: string | null }[] = [];
    if (query.length >= 2 && roleId && roles.some((role) => role.id === roleId && role.isActive)) {
      const assigned = await webbPrisma.webbAdminMembership.findMany({
        where: { roleId, isActive: true }, select: { userId: true },
      });
      availableUsers = await webbPrisma.user.findMany({
        where: {
          isActive: true, deletedAt: null,
          id: { notIn: assigned.map((membership) => membership.userId) },
          OR: [
            { email: { contains: query, mode: "insensitive" } },
            { fullName: { contains: query, mode: "insensitive" } },
          ],
        },
        select: { id: true, email: true, fullName: true },
        orderBy: { email: "asc" },
        take: 20,
      });
    }
    return Response.json({ ok: true, data: { roles, memberships }, availableUsers }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB access store unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeAccess();
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null);
  const role = roleCreate.safeParse(body);
  const membership = membershipCreate.safeParse(body);
  if (!role.success && !membership.success) return Response.json({ ok: false, error: "Invalid WebB access request" }, { status: 400 });
  try {
    if (role.success) {
      if (role.data.key === "super-admin") return Response.json({ ok: false, error: "Reserved WebB role" }, { status: 409 });
      const result = await webbPrisma.$transaction(async (tx) => {
        const saved = await tx.webbAdminRole.create({ data: { key: role.data.key, name: role.data.name,
          permissions: role.data.permissions, isActive: true },
          select: { id: true, key: true, name: true, permissions: true, isActive: true } });
        await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId,
          action: "สร้างบทบาทผู้ดูแล WebB", target: saved.id } });
        return saved;
      });
      return Response.json({ ok: true, data: result }, { status: 201 });
    }
    if (!membership.success) return Response.json({ ok: false, error: "Invalid WebB access request" }, { status: 400 });
    const input = membership.data;
    const result = await webbPrisma.$transaction(async (tx) => {
      const [user, targetRole] = await Promise.all([
        tx.user.findUnique({ where: { id: input.userId }, select: { id: true, isActive: true, deletedAt: true } }),
        tx.webbAdminRole.findUnique({ where: { id: input.roleId }, select: { id: true, isActive: true } }),
      ]);
      if (!user || !user.isActive || user.deletedAt || !targetRole || !targetRole.isActive) throw new Error("ACCESS_TARGET_UNAVAILABLE");
      const saved = await tx.webbAdminMembership.upsert({
        where: { userId_roleId: { userId: input.userId, roleId: input.roleId } },
        create: { userId: input.userId, roleId: input.roleId, isActive: true },
        update: { isActive: true },
        select: { id: true, userId: true, roleId: true, isActive: true },
      });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId,
        action: "ให้สิทธิ์ผู้ดูแล WebB", target: saved.id } });
      return saved;
    });
    return Response.json({ ok: true, data: result }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCESS_TARGET_UNAVAILABLE") return Response.json({ ok: false, error: "Active user and role required" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "WebB role already exists" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to save WebB access" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeAccess();
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null);
  const role = rolePatch.safeParse(body);
  const membership = membershipPatch.safeParse(body);
  if (!role.success && !membership.success) return Response.json({ ok: false, error: "Invalid WebB access update" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('webb_admin_access_mutation'))`;
      if (role.success) {
        const existing = await tx.webbAdminRole.findUnique({ where: { id: role.data.roleId }, select: { id: true, key: true } });
        if (!existing) throw new Error("ACCESS_TARGET_NOT_FOUND");
        if (existing.key === "super-admin") throw new Error("ACCESS_SUPER_ADMIN_IMMUTABLE");
        const saved = await tx.webbAdminRole.update({ where: { id: existing.id },
          data: { name: role.data.name, permissions: role.data.permissions, isActive: role.data.isActive },
          select: { id: true, key: true, name: true, permissions: true, isActive: true } });
        await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId,
          action: "แก้ไขบทบาทผู้ดูแล WebB", target: saved.id } });
        return saved;
      }
      if (!membership.success) throw new Error("INVALID_ACCESS_UPDATE");
      const existing = await tx.webbAdminMembership.findUnique({ where: { id: membership.data.membershipId },
        select: { id: true, userId: true, role: { select: { key: true } } } });
      if (!existing) throw new Error("ACCESS_TARGET_NOT_FOUND");
      if (!membership.data.isActive && existing.role.key === "super-admin") {
        const count = await tx.webbAdminMembership.count({ where: { isActive: true,
          user: { isActive: true, deletedAt: null }, role: { key: "super-admin", isActive: true } } });
        if (count <= 1) throw new Error("ACCESS_LAST_SUPER_ADMIN");
      }
      const saved = await tx.webbAdminMembership.update({ where: { id: existing.id }, data: { isActive: membership.data.isActive },
        select: { id: true, userId: true, roleId: true, isActive: true } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId,
        action: saved.isActive ? "เปิดสิทธิ์ผู้ดูแล WebB" : "ปิดสิทธิ์ผู้ดูแล WebB", target: saved.id } });
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCESS_TARGET_NOT_FOUND") return Response.json({ ok: false, error: "WebB access target not found" }, { status: 404 });
    if (error instanceof Error && ["ACCESS_SUPER_ADMIN_IMMUTABLE", "ACCESS_LAST_SUPER_ADMIN"].includes(error.message)) return Response.json({ ok: false, error: "Protected WebB Super Admin access" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "WebB access changed concurrently; retry" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to update WebB access" }, { status: 503 });
  }
}
