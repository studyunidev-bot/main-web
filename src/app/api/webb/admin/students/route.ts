import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { hashStudentPassword, isWebbStudentSessionConfigured } from "@/server/webb/student-auth";

const profileSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  citizenId: z.string().trim().regex(/^\d{13}$/),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.email().trim().max(254),
  phone: z.string().trim().max(40),
  province: z.string().trim().max(100),
  school: z.string().trim().max(200),
  education: z.string().trim().max(100),
  status: z.enum(["ใช้งาน", "ระงับ", "ลบข้อมูลแล้ว"]).optional(),
});
const initialPasswordSchema = z.string().min(8).max(128);

const profileSelect = {
  id: true,
  citizenId: true,
  firstName: true,
  lastName: true,
  displayName: true,
  email: true,
  phone: true,
  province: true,
  school: true,
  education: true,
  status: true,
  createdAt: true,
  account: { select: { username: true } },
  purchases: { select: { examStatus: true } },
} as const;

function toAdminStudent(student: {
  id: string; citizenId: string | null; firstName: string; lastName: string; displayName: string | null;
  email: string; phone: string | null; province: string | null; school: string | null; education: string | null;
  status: string; createdAt: Date; account: { username: string } | null; purchases: { examStatus: string }[];
}) {
  return {
    id: student.id,
    name: student.displayName || `${student.firstName} ${student.lastName}`.trim(),
    username: student.account?.username || "",
    citizenId: student.citizenId || "",
    firstName: student.firstName,
    lastName: student.lastName,
    email: student.email,
    phone: student.phone || "",
    province: student.province || "",
    school: student.school || "",
    education: student.education || "",
    grade: student.education || "—",
    joined: student.createdAt.toISOString(),
    status: student.status === "ระงับ" ? "ระงับ" as const : student.status === "ลบข้อมูลแล้ว" ? "ลบข้อมูลแล้ว" as const : "ใช้งาน" as const,
    entitlements: student.purchases.filter((purchase) => purchase.examStatus === "available").length,
  };
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("students.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const rawPage = params.get("page");
  const rawLimit = params.get("limit");
  const page = rawPage === null ? 1 : Number(rawPage);
  const limit = rawLimit === null ? 500 : Number(rawLimit);
  const q = (params.get("q") || "").trim().slice(0, 100);
  const education = params.get("education")?.trim() || "";
  const status = params.get("status") || "";
  const entitlement = params.get("entitlement") || "";
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 500) {
    return Response.json({ ok: false, error: "Invalid student pagination parameters" }, { status: 400 });
  }
  if (education.length > 100 || (status && !["ใช้งาน", "ระงับ", "ลบข้อมูลแล้ว"].includes(status)) ||
    (entitlement && !["มีสิทธิ์สอบ", "ไม่มีสิทธิ์สอบ"].includes(entitlement))) {
    return Response.json({ ok: false, error: "Invalid student filters" }, { status: 400 });
  }
  const shortEducation = education === "มัธยมศึกษาปีที่ 4" ? "ม.4"
    : education === "มัธยมศึกษาปีที่ 5" ? "ม.5"
      : education === "มัธยมศึกษาปีที่ 6" ? "ม.6" : "";
  const where: Prisma.WebbStudentProfileWhereInput = {
    ...(q ? { OR: [
      { id: { contains: q, mode: "insensitive" as const } },
      { firstName: { contains: q, mode: "insensitive" as const } },
      { lastName: { contains: q, mode: "insensitive" as const } },
      { displayName: { contains: q, mode: "insensitive" as const } },
      { email: { contains: q, mode: "insensitive" as const } },
      { school: { contains: q, mode: "insensitive" as const } },
      { citizenId: { contains: q } },
      { account: { is: { username: { contains: q, mode: "insensitive" as const } } } },
    ] } : {}),
    ...(education ? { education: { in: shortEducation ? [education, shortEducation] : [education] } } : {}),
    ...(status ? { status: status === "ใช้งาน" ? { in: ["ปกติ", "ใช้งาน"] } : status } : {}),
    ...(entitlement === "มีสิทธิ์สอบ" ? { purchases: { some: { examStatus: "available" } } }
      : entitlement === "ไม่มีสิทธิ์สอบ" ? { purchases: { none: { examStatus: "available" } } } : {}),
  };
  try {
    const [students, total] = await webbPrisma.$transaction([
      webbPrisma.webbStudentProfile.findMany({
        where, select: profileSelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit, take: limit,
      }),
      webbPrisma.webbStudentProfile.count({ where }),
    ]);
    return Response.json({ ok: true, data: students.map(toAdminStudent), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB student store unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("students.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  if (!isWebbStudentSessionConfigured()) return Response.json({ ok: false, error: "WebB student login is not configured" }, { status: 503 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ ok: false, error: "Student profile and initial password are required" }, { status: 400 });
  }
  const parsedProfile = profileSchema.safeParse(body.profile);
  const parsedPassword = initialPasswordSchema.safeParse(body.initialPassword);
  if (!parsedProfile.success || !parsedPassword.success) {
    return Response.json({ ok: false, error: "Invalid student profile or initial password" }, { status: 400 });
  }
  const profile = parsedProfile.data;
  const username = profile.username.toLowerCase();
  const email = profile.email.toLowerCase();

  try {
    const passwordHash = await hashStudentPassword(parsedPassword.data);
    const student = await webbPrisma.$transaction(async (tx) => {
      const duplicate = await tx.webbStudentProfile.findFirst({
        where: { OR: [{ email }, { citizenId: profile.citizenId }] },
        select: { id: true },
      });
      if (duplicate) throw new Error("WEBB_STUDENT_IDENTITY_CONFLICT");
      const created = await tx.webbStudentProfile.create({
        data: {
          citizenId: profile.citizenId,
          firstName: profile.firstName,
          lastName: profile.lastName,
          displayName: `${profile.firstName} ${profile.lastName}`,
          email,
          phone: profile.phone || null,
          province: profile.province || null,
          school: profile.school || null,
          education: profile.education || null,
          ...(profile.status ? { status: profile.status === "ใช้งาน" ? "ปกติ" : profile.status } : {}),
          account: { create: { username, emailNormalized: email, passwordHash, isActive: profile.status !== "ระงับ" && profile.status !== "ลบข้อมูลแล้ว" } },
        },
        select: profileSelect,
      });
      await tx.webbAuditLog.create({
        data: { time: new Date().toISOString(), actor: access.userId, action: "สร้างบัญชีผู้เรียน WebB", target: created.id },
      });
      return created;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: toAdminStudent(student) }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_STUDENT_IDENTITY_CONFLICT") return Response.json({ ok: false, error: "Email or citizen ID already exists" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "Username, email, or citizen ID already exists" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Student identity changed concurrently; reload and try again" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to create WebB student account" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("students.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.id !== "string") {
    return Response.json({ ok: false, error: "Student id and profile are required" }, { status: 400 });
  }
  const parsed = profileSchema.safeParse(body.profile);
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid student profile" }, { status: 400 });
  const profile = parsed.data;
  const email = profile.email.toLowerCase();
  const username = profile.username.toLowerCase();

  try {
    const student = await webbPrisma.$transaction(async (tx) => {
      const current = await tx.webbStudentProfile.findUnique({ where: { id: body.id }, select: { id: true, account: { select: { id: true } } } });
      if (!current) return null;
      if (!current.account) throw new Error("WEBB_STUDENT_ACCOUNT_MISSING");
      const duplicate = await tx.webbStudentProfile.findFirst({
        where: { id: { not: current.id }, OR: [{ email }, { citizenId: profile.citizenId }] },
        select: { id: true },
      });
      if (duplicate) throw new Error("WEBB_STUDENT_IDENTITY_CONFLICT");
      await tx.webbStudentProfile.update({
        where: { id: current.id },
        data: {
          citizenId: profile.citizenId,
          firstName: profile.firstName,
          lastName: profile.lastName,
          displayName: `${profile.firstName} ${profile.lastName}`,
          email,
          phone: profile.phone || null,
          province: profile.province || null,
          school: profile.school || null,
          education: profile.education || null,
          ...(profile.status ? { status: profile.status === "ใช้งาน" ? "ปกติ" : profile.status } : {}),
        },
      });
      await tx.webbStudentAccount.update({
        where: { id: current.account.id },
        data: {
          username,
          emailNormalized: email,
          ...(profile.status ? { isActive: profile.status === "ใช้งาน" } : {}),
        },
      });
      await tx.webbAuditLog.create({
        data: { time: new Date().toISOString(), actor: access.userId, action: "แก้ไขข้อมูล/สถานะผู้เรียน", target: current.id },
      });
      return tx.webbStudentProfile.findUnique({ where: { id: current.id }, select: profileSelect });
    }, { isolationLevel: "Serializable" });
    if (!student) return Response.json({ ok: false, error: "Student not found" }, { status: 404 });
    return Response.json({ ok: true, data: toAdminStudent(student) });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_STUDENT_ACCOUNT_MISSING") return Response.json({ ok: false, error: "Student has no WebB login account; profile identity cannot be changed" }, { status: 409 });
    if (error instanceof Error && error.message === "WEBB_STUDENT_IDENTITY_CONFLICT") return Response.json({ ok: false, error: "Email or citizen ID already exists" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "Username, email, or citizen ID already exists" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to update WebB student" }, { status: 503 });
  }
}
