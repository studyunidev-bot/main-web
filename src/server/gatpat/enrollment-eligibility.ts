import "server-only";
import { EnrollmentStatus, Prisma } from "@prisma/client";

export const admissionStatuses: EnrollmentStatus[] = [EnrollmentStatus.REGISTERED, EnrollmentStatus.PAID];

export async function lockActiveEnrollment(
  tx: Prisma.TransactionClient,
  siteId: string,
  identity: { id: string; studentId?: string } | { barcode: string },
) {
  const match = "id" in identity ? Prisma.sql`"id" = ${identity.id}` : Prisma.sql`"barcode" = ${identity.barcode}`;
  const owner = "studentId" in identity ? Prisma.sql`AND "studentId" = ${identity.studentId}` : Prisma.empty;
  // Status changes, forfeits and check-ins must agree on the order of writes to the same enrollment.
  const [enrollment] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Enrollment"
    WHERE "siteId" = ${siteId} AND ${match} AND "deletedAt" IS NULL ${owner}
    FOR NO KEY UPDATE
  `;
  return enrollment?.id;
}
