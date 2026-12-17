import { z } from "zod";
import { studentRegistrationSchema } from "@/server/webb/student-registration-schema";
import { hashStudentPassword, isSameOriginMutation, isWebbStudentSessionConfigured, setStudentSessionCookie } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";

const schema = studentRegistrationSchema.extend({ termsAccepted: z.literal(true) });

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  if (!isWebbStudentSessionConfigured()) return Response.json({ ok: false, error: "ระบบบัญชี WebB ยังไม่ได้ตั้งค่า session secret" }, { status: 503 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณาตรวจสอบข้อมูลที่กรอก" }, { status: 400 });
  const data = parsed.data;
  const username = data.username.toLowerCase();
  const email = data.email.trim().toLowerCase();
  try {
    const passwordHash = await hashStudentPassword(data.password);
    const created = await webbPrisma.$transaction(async (tx) => {
      const student = await tx.webbStudentProfile.create({
        data: {
          citizenId: data.citizenId,
          firstName: data.firstName,
          lastName: data.lastName,
          displayName: `${data.firstName} ${data.lastName}`,
          email,
          phone: data.phone || null,
          province: data.province || null,
          school: data.school || null,
          education: data.education || null,
          account: { create: {
            username, emailNormalized: email, passwordHash,
            registrationEmail: { create: { recipient: email } },
          } },
        },
        select: { id: true, account: { select: { id: true } } },
      });
      if (!student.account) throw new Error("STUDENT_ACCOUNT_CREATE_FAILED");
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: "WebB", action: "รอส่งอีเมลแจ้งสมัครสมาชิกสำเร็จ", target: student.id,
      } });
      return { studentId: student.id, accountId: student.account.id };
    });
    return Response.json({ ok: true }, { status: 201, headers: { "Set-Cookie": setStudentSessionCookie(created.accountId, created.studentId, passwordHash, request) } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return Response.json({ ok: false, error: "ชื่อผู้ใช้หรืออีเมลนี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบ หรือใช้ข้อมูลบัญชีอื่น" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ไม่สามารถสร้างบัญชีได้ในขณะนี้" }, { status: 503 });
  }
}
