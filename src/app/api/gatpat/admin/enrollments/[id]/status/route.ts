import { NextResponse } from "next/server";
import { EnrollmentStatus, ForfeitRequestStatus } from "@prisma/client";
import { z } from "zod";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";
import { lockActiveEnrollment } from "@/server/gatpat/enrollment-eligibility";

const schema = z.object({ status: z.nativeEnum(EnrollmentStatus) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requireGatpatPrincipal(["STAFF", "ADMIN", "SUPERADMIN"]);
    const { status } = schema.parse(await request.json());
    const { id } = await context.params;
    const { siteId } = principal;

    return await gatpatPrisma.$transaction(async (tx) => {
      const enrollmentId = await lockActiveEnrollment(tx, siteId, { id });
      const current = enrollmentId && await tx.enrollment.findFirst({
        where: { id: enrollmentId, siteId, student: { siteId, deletedAt: null } },
        select: { status: true, forfeitRequest: { where: { siteId }, select: { status: true } } },
      });
      if (!current) return NextResponse.json({ message: "ไม่พบใบสมัคร" }, { status: 404 });
      if (current.forfeitRequest?.status === ForfeitRequestStatus.COMPLETED && status !== EnrollmentStatus.CANCELLED) {
        return NextResponse.json({ message: "ใบสมัครนี้สละสิทธิ์เรียบร้อยแล้วและต้องมีสถานะยกเลิก" }, { status: 409 });
      }
      if (current.status !== status) {
        await tx.enrollment.update({ where: { id, siteId }, data: { status } });
      }
      return NextResponse.json({ success: true, id, status });
    });
  } catch (error) {
    return gatpatApiError(error);
  }
}
