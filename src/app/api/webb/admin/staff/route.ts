import { hash } from "bcryptjs";
import { z } from "zod";
import { GATPATA_SITE_KEY } from "@/server/gatpat/access";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";

const createSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.email().trim().max(254),
  password: z.string().min(8).max(128),
  roleId: z.uuid(),
}).strict();
const updateSchema = z.object({
  membershipId: z.uuid(),
  fullName: z.string().trim().min(1).max(120),
  email: z.email().trim().max(254),
  roleId: z.uuid(),
}).strict();
const deleteSchema = z.object({ membershipId: z.uuid() }).strict();

async function authorizeStaffMutation(request: Request) {
  if (!hasWebbSameOrigin(request)) return { ok: false as const, error: "Invalid request origin", status: 403 };
  const access = await authorizeWebbAdmin("dashboard.read");
  if (!access.ok) return access;
  const superAdmin = await webbPrisma.webbAdminMembership.findFirst({ where: {
    userId: access.userId, isActive: true, user: { isActive: true, deletedAt: null },
    role: { key: "super-admin", isActive: true },
  }, select: { id: true } });
  return superAdmin ? access : { ok: false as const, error: "WebB Super Admin permission required", status: 403 };
}

export async function POST(request: Request) {
  const access = await authorizeStaffMutation(request);
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลบัญชีพนักงานไม่ถูกต้อง" }, { status: 400 });
  const { fullName, roleId, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  try {
    const passwordHash = await hash(password, 12);
    const saved = await webbPrisma.$transaction(async (tx) => {
      const role = await tx.webbAdminRole.findUnique({ where: { id: roleId }, select: { id: true, key: true, isActive: true } });
      if (!role?.isActive || role.key === "super-admin") throw new Error("ROLE_UNAVAILABLE");
      const user = await tx.user.create({ data: { email, fullName, password: passwordHash, role: "USER" }, select: { id: true } });
      const membership = await tx.webbAdminMembership.create({ data: { userId: user.id, roleId }, select: { id: true } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId, action: "สร้างบัญชีพนักงาน WebB", target: membership.id } });
      return membership;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: saved }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "ROLE_UNAVAILABLE") return Response.json({ ok: false, error: "เลือกบทบาทที่เปิดใช้งาน" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "อีเมลนี้มีบัญชีอยู่แล้ว ให้ค้นหาบัญชีเดิมเพื่อเพิ่มสิทธิ์" }, { status: 409 });
    return Response.json({ ok: false, error: "สร้างบัญชีพนักงานไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const access = await authorizeStaffMutation(request);
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลบัญชีพนักงานไม่ถูกต้อง" }, { status: 400 });
  const email = parsed.data.email.toLowerCase();
  try {
    const saved = await webbPrisma.$transaction(async (tx) => {
      const membership = await tx.webbAdminMembership.findUnique({ where: { id: parsed.data.membershipId }, select: {
        userId: true, role: { select: { key: true } }, user: { select: { email: true } },
      } });
      if (!membership) return null;
      if (membership.role.key === "super-admin") throw new Error("MEMBERSHIP_PROTECTED");
      const emailChange = email !== membership.user.email ? email : undefined;
      if (membership.userId !== access.userId && emailChange) {
        const site = { key: GATPATA_SITE_KEY };
        const target = await tx.siteMembership.findFirst({ where: {
          userId: membership.userId, site, role: { not: "USER" },
        }, select: { role: true } });
        if (target) {
          const actor = await tx.siteMembership.findFirst({ where: {
            userId: access.userId, site: { ...site, isActive: true }, isActive: true, user: { isActive: true, deletedAt: null },
            role: target.role === "SUPERADMIN" ? "SUPERADMIN" : { in: ["ADMIN", "SUPERADMIN"] },
          }, select: { id: true } });
          if (!actor) throw new Error("SHARED_CREDENTIALS_FORBIDDEN");
        }
      }
      const targetRole = await tx.webbAdminRole.findUnique({ where: { id: parsed.data.roleId }, select: { key: true, isActive: true } });
      if (!targetRole?.isActive || targetRole.key === "super-admin") throw new Error("ROLE_UNAVAILABLE");
      const user = await tx.user.update({ where: { id: membership.userId }, data: {
        fullName: parsed.data.fullName, email: emailChange,
      }, select: { id: true, fullName: true, email: true } });
      await tx.webbAdminMembership.update({ where: { id: parsed.data.membershipId }, data: { roleId: parsed.data.roleId } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId, action: "แก้ไขบัญชีพนักงาน WebB", target: parsed.data.membershipId } });
      return user;
    }, { isolationLevel: "Serializable" });
    if (!saved) return Response.json({ ok: false, error: "ไม่พบบัญชีพนักงาน" }, { status: 404 });
    return Response.json({ ok: true, data: saved });
  } catch (error) {
    if (error instanceof Error && error.message === "SHARED_CREDENTIALS_FORBIDDEN") return Response.json({ ok: false, error: "ไม่มีสิทธิ์แก้ข้อมูลเข้าสู่ระบบของบัญชีนี้" }, { status: 403 });
    if (error instanceof Error && error.message === "MEMBERSHIP_PROTECTED") return Response.json({ ok: false, error: "ไม่สามารถแก้ไขบัญชี Super Admin" }, { status: 409 });
    if (error instanceof Error && error.message === "ROLE_UNAVAILABLE") return Response.json({ ok: false, error: "เลือกบทบาทที่เปิดใช้งาน" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "อีเมลนี้มีบัญชีอยู่แล้ว" }, { status: 409 });
    return Response.json({ ok: false, error: "แก้ไขบัญชีพนักงานไม่สำเร็จ" }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const access = await authorizeStaffMutation(request);
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ไม่พบบัญชีพนักงาน" }, { status: 400 });
  try {
    await webbPrisma.$transaction(async (tx) => {
      const membership = await tx.webbAdminMembership.findUnique({ where: { id: parsed.data.membershipId }, select: { userId: true, role: { select: { key: true } } } });
      if (!membership) throw new Error("MEMBERSHIP_NOT_FOUND");
      if (membership.userId === access.userId || membership.role.key === "super-admin") throw new Error("MEMBERSHIP_PROTECTED");
      await tx.webbAdminMembership.delete({ where: { id: parsed.data.membershipId } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId, action: "ลบสิทธิ์บัญชีพนักงาน WebB", target: parsed.data.membershipId } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "MEMBERSHIP_NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบบัญชีพนักงาน" }, { status: 404 });
    if (error instanceof Error && error.message === "MEMBERSHIP_PROTECTED") return Response.json({ ok: false, error: "ไม่สามารถลบบัญชี Super Admin หรือบัญชีตนเอง" }, { status: 409 });
    return Response.json({ ok: false, error: "ลบสิทธิ์บัญชีพนักงานไม่สำเร็จ" }, { status: 503 });
  }
}
