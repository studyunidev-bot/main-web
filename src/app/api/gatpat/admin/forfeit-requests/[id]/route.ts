import { NextResponse } from "next/server";
import { ForfeitRequestStatus, EnrollmentStatus } from "@prisma/client";
import { z } from "zod";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";
import { lockActiveEnrollment } from "@/server/gatpat/enrollment-eligibility";

const schema = z.object({ status: z.nativeEnum(ForfeitRequestStatus) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requireGatpatPrincipal(["STAFF", "ADMIN", "SUPERADMIN"]);
    const { status } = schema.parse(await request.json());
    const { id } = await context.params;
    const { siteId } = principal;
    const notFound = () => NextResponse.json({ message: "ไม่พบคำขอสละสิทธิ์" }, { status: 404 });

    return await gatpatPrisma.$transaction(async (tx) => {
      const request = await tx.forfeitRequest.findFirst({ where: { id, siteId }, select: { enrollmentId: true } });
      if (!request) return notFound();
      const enrollmentId = await lockActiveEnrollment(tx, siteId, { id: request.enrollmentId });
      if (!enrollmentId) return notFound();

      const current = await tx.forfeitRequest.findFirst({
        where: { id, siteId, enrollmentId, enrollment: { student: { siteId, deletedAt: null } } },
        select: { status: true, processedAt: true },
      });
      if (!current) return notFound();
      if (current.status === ForfeitRequestStatus.COMPLETED && status !== ForfeitRequestStatus.COMPLETED) {
        return NextResponse.json({ message: "คำขอสละสิทธิ์ที่ดำเนินการเสร็จแล้วไม่สามารถเปลี่ยนสถานะได้" }, { status: 409 });
      }

      let { processedAt } = current;
      if (status !== current.status) {
        processedAt = status === ForfeitRequestStatus.COMPLETED ? new Date() : null;
        await tx.forfeitRequest.update({
          where: { id, siteId },
          data: { status, processedAt, processedById: principal.userId },
        });
      }
      if (status === ForfeitRequestStatus.COMPLETED) {
        await tx.enrollment.updateMany({
          where: { id: enrollmentId, siteId, status: { not: EnrollmentStatus.CANCELLED } },
          data: { status: EnrollmentStatus.CANCELLED },
        });
      }
      return NextResponse.json({ success: true, id, status, processedAt });
    });
  } catch (error) {
    return gatpatApiError(error);
  }
}
