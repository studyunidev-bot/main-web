import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbCsvCell } from "@/server/webb/csv-cell";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { hashStudentPassword, isWebbStudentSessionConfigured } from "@/server/webb/student-auth";

const profileSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  citizenId: z.string().trim().regex(/^\d{13}$/),
  firstName: z.string().trim().min(1).max(100).regex(/^[\p{L}\p{M}]+(?:[ '\-][\p{L}\p{M}]+)*$/u),
  lastName: z.string().trim().min(1).max(100).regex(/^[\p{L}\p{M}]+(?:[ '\-][\p{L}\p{M}]+)*$/u),
  email: z.email().trim().max(254),
  phone: z.string().trim().regex(/^\d{10}$/),
  province: z.string().trim().max(100),
  school: z.string().trim().max(200),
  education: z.string().trim().max(100),
  status: z.enum(["ใช้งาน", "ระงับ", "ลบข้อมูลแล้ว"]).optional(),
});
const initialPasswordSchema = z.string().min(8).max(128);
const escapeSearchTerm = (value: string) => value.replace(/[\\%_]/g, "\\$&");

const applicantSelect = {
  id: true,
  citizenId: true,
  firstName: true,
  lastName: true,
  displayName: true,
  email: true,
  education: true,
  status: true,
} as const;

const profileSelect = {
  ...applicantSelect,
  phone: true,
  province: true,
  school: true,
  createdAt: true,
  account: { select: { username: true } },
  purchases: { select: { examStatus: true } },
  orders: { select: { id: true }, take: 1 },
} as const;

function toApplicant(student: Prisma.WebbStudentProfileGetPayload<{ select: typeof applicantSelect }>) {
  return {
    id: student.id,
    name: student.displayName || `${student.firstName} ${student.lastName}`.trim(),
    citizenId: student.citizenId || "",
    email: student.email,
    grade: student.education || "—",
    status: student.status === "ระงับ" ? "ระงับ" as const : student.status === "ลบข้อมูลแล้ว" ? "ลบข้อมูลแล้ว" as const : "ใช้งาน" as const,
  };
}

function toAdminStudent(student: {
  id: string; citizenId: string | null; firstName: string; lastName: string; displayName: string | null;
  email: string; phone: string | null; province: string | null; school: string | null; education: string | null;
  status: string; createdAt: Date; account: { username: string } | null; purchases: { examStatus: string }[];
  orders?: { id: string }[];
}) {
  const hasOrders = (student.orders?.length ?? 0) > 0;
  const hasPurchases = (student.purchases?.length ?? 0) > 0;
  return {
    ...toApplicant(student),
    username: student.account?.username || "",
    firstName: student.firstName,
    lastName: student.lastName,
    phone: student.phone || "",
    province: student.province || "",
    school: student.school || "",
    education: student.education || "",
    joined: student.createdAt.toISOString(),
    entitlements: student.purchases.filter((purchase) => purchase.examStatus === "available").length,
    hasActivity: hasOrders || hasPurchases,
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
  const dashboard = params.get("scope") === "dashboard";
  const exportCsv = dashboard && params.get("format") === "csv";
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
  const searchTerm = dashboard ? escapeSearchTerm(q) : q;
  const contains = { contains: searchTerm, mode: "insensitive" as const };
  const inactiveStatuses = ["ระงับ", "ลบข้อมูลแล้ว"];
  const fallbackNames = dashboard ? Array.from(q.matchAll(/ /g), ({ index }) => ({
    OR: [{ displayName: null }, { displayName: "" }],
    firstName: { endsWith: escapeSearchTerm(q.slice(0, index)), mode: "insensitive" as const },
    lastName: { startsWith: escapeSearchTerm(q.slice(index + 1)), mode: "insensitive" as const },
  })) : [];
  const where: Prisma.WebbStudentProfileWhereInput = {
    ...(q ? { OR: [
      { id: contains }, { firstName: contains }, { lastName: contains }, { displayName: contains },
      { email: contains }, { citizenId: { contains: searchTerm } },
      ...(dashboard ? [
        ...fallbackNames,
        { education: contains },
        { status: { in: inactiveStatuses.filter((label) => label.includes(q)) } },
        ...("ใช้งาน".includes(q) ? [{ status: { notIn: inactiveStatuses } }] : []),
        ...("—".includes(q) ? [{ OR: [{ education: null }, { education: "" }] }] : []),
        ...("ไม่มีข้อมูลเลขบัตร".includes(q) ? [{ OR: [{ citizenId: null }, { citizenId: "" }] }] : []),
      ] : [{ school: contains }, { account: { is: { username: contains } } }]),
    ] } : {}),
    ...(education ? { education: { in: shortEducation ? [education, shortEducation] : [education] } } : {}),
    ...(status ? { status: status === "ใช้งาน" ? { in: ["ปกติ", "ใช้งาน"] } : status } : {}),
    ...(entitlement === "มีสิทธิ์สอบ" ? { purchases: { some: { examStatus: "available" } } }
      : entitlement === "ไม่มีสิทธิ์สอบ" ? { purchases: { none: { examStatus: "available" } } } : {}),
  };
  const orderBy: Prisma.WebbStudentProfileOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];
  try {
    if (exportCsv) {
      const students = await webbPrisma.webbStudentProfile.findMany({ where, select: applicantSelect, orderBy });
      const lines = [
        ["รหัสผู้สมัคร", "ชื่อผู้สมัคร", "เลขบัตรประชาชน", "อีเมล", "ระดับชั้น", "สถานะ"],
        ...students.map((student) => {
          const applicant = toApplicant(student);
          return [applicant.id, applicant.name, applicant.citizenId || "ไม่มีข้อมูลเลขบัตร", applicant.email, applicant.grade, applicant.status];
        }),
      ];
      return new Response("\uFEFF" + lines.map((line) => line.map(webbCsvCell).join(",")).join("\r\n"), {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Disposition": 'attachment; filename="webb-dashboard.csv"',
          "Content-Type": "text/csv; charset=utf-8",
        },
      });
    }
    const [students, total] = await webbPrisma.$transaction([
      webbPrisma.webbStudentProfile.findMany({
        where, select: profileSelect, orderBy,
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

  // Support both full profile update and partial status/field updates
  const rawProfile = body.profile && typeof body.profile === "object" ? body.profile : {};
  const statusInput = typeof rawProfile.status === "string" ? rawProfile.status : undefined;
  const isStatusOnly = Object.keys(rawProfile).length === 1 && statusInput;

  let validatedProfile: {
    username?: string;
    citizenId?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    province?: string;
    school?: string;
    education?: string;
    status?: "ใช้งาน" | "ระงับ" | "ลบข้อมูลแล้ว";
  } | null = null;

  if (isStatusOnly) {
    const statusParsed = z.enum(["ใช้งาน", "ระงับ", "ลบข้อมูลแล้ว"]).safeParse(statusInput);
    if (!statusParsed.success) return Response.json({ ok: false, error: "Invalid student status" }, { status: 400 });
    validatedProfile = { status: statusParsed.data };
  } else {
    const fullParsed = profileSchema.safeParse(rawProfile);
    if (fullParsed.success) {
      validatedProfile = fullParsed.data;
    } else {
      // If full parse failed, check if this was a partial update (e.g. status toggle with incomplete legacy profile)
      const partialParsed = profileSchema.partial().safeParse(rawProfile);
      if (partialParsed.success && (partialParsed.data.status || partialParsed.data.firstName || partialParsed.data.email)) {
        validatedProfile = partialParsed.data;
      } else {
        return Response.json({ ok: false, error: "Invalid student profile" }, { status: 400 });
      }
    }
  }

  const profile = validatedProfile;
  const email = profile.email ? profile.email.toLowerCase() : undefined;
  const username = profile.username ? profile.username.toLowerCase() : undefined;

  try {
    const student = await webbPrisma.$transaction(async (tx) => {
      const current = await tx.webbStudentProfile.findUnique({
        where: { id: body.id },
        select: { id: true, email: true, citizenId: true, account: { select: { id: true } } },
      });
      if (!current) return null;
      if (!current.account) throw new Error("WEBB_STUDENT_ACCOUNT_MISSING");

      // Check duplicate only if email or citizenId is actively being changed to another value
      const emailConflict = email && email !== current.email.toLowerCase() ? email : null;
      const citizenConflict = profile.citizenId && profile.citizenId !== current.citizenId ? profile.citizenId : null;
      if (emailConflict || citizenConflict) {
        const conflictConditions: Prisma.WebbStudentProfileWhereInput[] = [];
        if (emailConflict) conflictConditions.push({ email: emailConflict });
        if (citizenConflict) conflictConditions.push({ citizenId: citizenConflict });
        const duplicate = await tx.webbStudentProfile.findFirst({
          where: { id: { not: current.id }, OR: conflictConditions },
          select: { id: true },
        });
        if (duplicate) throw new Error("WEBB_STUDENT_IDENTITY_CONFLICT");
      }

      const updateData: Prisma.WebbStudentProfileUpdateInput = {
        ...(profile.status ? { status: profile.status === "ใช้งาน" ? "ปกติ" : profile.status } : {}),
      };
      if (profile.citizenId !== undefined) updateData.citizenId = profile.citizenId || null;
      if (profile.firstName !== undefined) updateData.firstName = profile.firstName;
      if (profile.lastName !== undefined) updateData.lastName = profile.lastName;
      if (profile.firstName !== undefined || profile.lastName !== undefined) {
        const f = profile.firstName ?? "";
        const l = profile.lastName ?? "";
        updateData.displayName = `${f} ${l}`.trim() || undefined;
      }
      if (email !== undefined) updateData.email = email;
      if (profile.phone !== undefined) updateData.phone = profile.phone || null;
      if (profile.province !== undefined) updateData.province = profile.province || null;
      if (profile.school !== undefined) updateData.school = profile.school || null;
      if (profile.education !== undefined) updateData.education = profile.education || null;

      await tx.webbStudentProfile.update({
        where: { id: current.id },
        data: updateData,
      });

      const accountUpdateData: Prisma.WebbStudentAccountUpdateInput = {
        ...(profile.status ? { isActive: profile.status === "ใช้งาน" } : {}),
      };
      if (username !== undefined && username.length > 0) accountUpdateData.username = username;
      if (email !== undefined) accountUpdateData.emailNormalized = email;

      await tx.webbStudentAccount.update({
        where: { id: current.account.id },
        data: accountUpdateData,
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

export async function DELETE(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("students.delete");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || typeof body.id !== "string") {
    return Response.json({ ok: false, error: "Student id is required" }, { status: 400 });
  }

  try {
    const deleted = await webbPrisma.$transaction(async (tx) => {
      const student = await tx.webbStudentProfile.findUnique({
        where: { id: body.id },
        include: {
          orders: { select: { id: true }, take: 1 },
          purchases: { select: { id: true }, take: 1 },
          requests: { select: { id: true }, take: 1 },
        },
      });
      if (!student) return null;
      if (student.orders.length > 0 || student.purchases.length > 0 || student.requests.length > 0) {
        throw new Error("WEBB_STUDENT_HAS_TRANSACTIONS");
      }
      await tx.webbStudentAccount.deleteMany({ where: { studentId: student.id } });
      await tx.webbStudentProfile.delete({ where: { id: student.id } });
      await tx.webbAuditLog.create({
        data: { time: new Date().toISOString(), actor: access.userId, action: "ลบข้อมูลผู้เรียนออกจากระบบ", target: student.id },
      });
      return student;
    });

    if (!deleted) return Response.json({ ok: false, error: "Student not found" }, { status: 404 });
    return Response.json({ ok: true, data: { id: body.id } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_STUDENT_HAS_TRANSACTIONS") {
      return Response.json({ ok: false, error: "ไม่สามารถลบผู้เรียนที่มีประวัติการทำรายการได้ กรุณาใช้การระงับบัญชีแทน" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "Unable to delete student" }, { status: 503 });
  }
}
