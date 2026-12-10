import { NextResponse } from "next/server";
import { EnrollmentSourceType } from "@prisma/client";
import { z } from "zod";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { GATPATA_SITE_ID, gatpatApiError } from "@/server/gatpat/access";
import { getPortalStudentId, portalIsOpen } from "@/server/gatpat/portal-security";
import { admissionStatuses, lockActiveEnrollment } from "@/server/gatpat/enrollment-eligibility";

export const runtime = "nodejs";

const schema = z.object({
  reason: z.string().trim().min(3).max(2000),
  fullName: z.string().trim().min(2).max(200),
  address: z.string().trim().min(5).max(1000),
  phone: z.string().trim().min(8).max(30),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await portalIsOpen())) return NextResponse.json({ message: "ขณะนี้ระบบปิดให้บริการ" }, { status: 403 });
  const studentId = await getPortalStudentId();
  if (!studentId) return NextResponse.json({ message: "กรุณาค้นหาข้อมูลก่อนส่งคำขอ" }, { status: 401 });
  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await request.json());
  } catch {
    return NextResponse.json({ message: "กรุณากรอกข้อมูลให้ครบและถูกต้อง" }, { status: 400 });
  }
  const { id } = await context.params;
  const siteId = GATPATA_SITE_ID;

  try {
    return await gatpatPrisma.$transaction(async (tx) => {
      const enrollmentId = await lockActiveEnrollment(tx, siteId, { id, studentId });
      const enrollment = enrollmentId && await tx.enrollment.findFirst({
        where: {
          id: enrollmentId, studentId, siteId,
          student: { siteId, deletedAt: null },
          status: { in: admissionStatuses },
          sourceType: { not: EnrollmentSourceType.ONSITE_EXCEL },
        },
        select: { id: true },
      });
      if (!enrollment) return NextResponse.json({ message: "ไม่พบใบสมัครที่สามารถสละสิทธิ์ได้" }, { status: 404 });

      await tx.forfeitRequest.create({ data: { siteId, enrollmentId: enrollment.id, ...body } });
      return NextResponse.json({ success: true, message: "ส่งคำขอสละสิทธิ์เรียบร้อยแล้ว" }, { status: 201 });
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ message: "ใบสมัครนี้มีคำขอสละสิทธิ์แล้ว" }, { status: 409 });
    }
    return gatpatApiError(error);
  }
}
