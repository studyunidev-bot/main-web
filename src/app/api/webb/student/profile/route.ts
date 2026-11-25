import { getWebbStudentIdentity, isSameOriginMutation, publicStudentProfile } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { z } from "zod";

const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  email: z.string().email().trim().max(254).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  province: z.string().trim().max(100).optional().nullable(),
  school: z.string().trim().max(200).optional().nullable(),
  education: z.string().trim().max(100).optional().nullable(),
  avatar: z.string().trim().max(5000000).optional().nullable(),
}).strict();

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  return Response.json({ ok: true, data: publicStudentProfile(identity.student) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid student profile" }, { status: 400 });

  const { firstName, lastName, email, phone, province, school, education, avatar } = parsed.data;
  const targetFirstName = firstName !== undefined ? firstName : identity.student.firstName;
  const targetLastName = lastName !== undefined ? lastName : identity.student.lastName;
  const targetEmail = (email !== undefined ? email : identity.student.email).toLowerCase();

  try {
    const student = await webbPrisma.$transaction(async (tx) => {
      const account = await tx.webbStudentAccount.findFirst({
        where: { id: identity.accountId, studentId: identity.student.id, isActive: true },
        select: { id: true },
      });
      if (!account) throw new Error("STUDENT_ACCOUNT_UNAVAILABLE");
      const saved = await tx.webbStudentProfile.update({
        where: { id: identity.student.id },
        data: {
          firstName: targetFirstName,
          lastName: targetLastName,
          displayName: `${targetFirstName} ${targetLastName}`.trim(),
          email: targetEmail,
          phone: phone !== undefined ? (phone || null) : identity.student.phone,
          province: province !== undefined ? (province || null) : identity.student.province,
          school: school !== undefined ? (school || null) : identity.student.school,
          education: education !== undefined ? (education || null) : identity.student.education,
          ...(avatar !== undefined ? { avatar: avatar || null } : {}),
        },
        select: {
          id: true,
          displayName: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          province: true,
          school: true,
          education: true,
          status: true,
          citizenId: true,
          avatar: true,
        },
      });
      if (email !== undefined) {
        await tx.webbStudentAccount.update({ where: { id: account.id }, data: { emailNormalized: targetEmail } });
      }
      await tx.webbAuditLog.create({
        data: {
          time: new Date().toISOString(),
          actor: identity.student.id,
          action: "แก้ไขข้อมูลผู้เรียน WebB",
          target: identity.student.id,
        },
      });
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: publicStudentProfile(student) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "STUDENT_ACCOUNT_UNAVAILABLE") return Response.json({ ok: false, error: "Student account unavailable" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return Response.json({ ok: false, error: "Email is already in use" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Profile changed concurrently; retry" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to save student profile" }, { status: 503 });
  }
}
