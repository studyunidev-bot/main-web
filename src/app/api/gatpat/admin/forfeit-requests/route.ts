import { ForfeitRequestStatus, Prisma, type EnrollmentSourceType, type ExamRound } from "@prisma/client";
import { NextResponse } from "next/server";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";
import { readWebAPagination, webAPageMeta } from "@/server/gatpat/admin-pagination";

export const dynamic = "force-dynamic";

type ForfeitRow = {
  id: string;
  enrollmentId: string;
  status: ForfeitRequestStatus;
  reason: string;
  fullName: string;
  address: string;
  phone: string;
  submittedAt: Date;
  processedAt: Date | null;
  academicYear: number;
  examRound: ExamRound;
  barcode: string;
  sourceType: EnrollmentSourceType;
  nationalId: string;
  studentName: string;
  location: string;
  province: string;
};

export async function GET(request: Request) {
  try {
    const principal = await requireGatpatPrincipal(["STAFF", "ADMIN", "SUPERADMIN"]);
    const params = new URL(request.url).searchParams;
    const pagination = params.has("page") || params.has("pageSize") ? readWebAPagination(params) : null;
    const status = params.get("status");
    const category = params.get("category");
    const search = params.get("q")?.trim();
    if (status && !Object.values(ForfeitRequestStatus).some((value) => value === status)) {
      return NextResponse.json({ message: "สถานะคำขอไม่ถูกต้อง" }, { status: 400 });
    }
    const categorySource = category === "onsite-review" ? "ONSITE_EXCEL" : category === "simulated-exam" ? "SIMULATED_EXCEL" : null;
    if (category && !categorySource && category !== "other") {
      return NextResponse.json({ message: "หมวดหมู่ไม่ถูกต้อง" }, { status: 400 });
    }

    // Match the same joined, literal search text for the table and the filtered export.
    const studentName = Prisma.sql`btrim(concat(s."firstNameTh", ' ', s."lastNameTh"))`;
    const filtered = Prisma.sql`
      FROM "ForfeitRequest" r
      JOIN "Enrollment" e ON e."id" = r."enrollmentId" AND e."siteId" = r."siteId"
      JOIN "Student" s ON s."id" = e."studentId" AND s."siteId" = r."siteId"
      LEFT JOIN "ExamLocation" l ON l."id" = e."examLocationId" AND l."siteId" = r."siteId"
      WHERE r."siteId" = ${principal.siteId}
      ${status ? Prisma.sql`AND r."status" = ${status}::"ForfeitRequestStatus"` : Prisma.empty}
      ${categorySource ? Prisma.sql`AND e."sourceType" = ${categorySource}::"EnrollmentSourceType"` : Prisma.empty}
      ${category === "other" ? Prisma.sql`AND e."sourceType" NOT IN ('ONSITE_EXCEL', 'SIMULATED_EXCEL')` : Prisma.empty}
      ${search ? Prisma.sql`AND strpos(lower(concat_ws(' ', ${studentName}, s."nationalId", e."barcode", r."fullName", r."phone", r."reason", coalesce(l."name", ''))), lower(${search})) > 0` : Prisma.empty}
    `;
    const [items, totals] = await Promise.all([
      gatpatPrisma.$queryRaw<ForfeitRow[]>(Prisma.sql`
        SELECT r."id", r."enrollmentId", r."status", r."reason", r."fullName", r."address", r."phone", r."submittedAt", r."processedAt",
          e."academicYear", e."examRound", e."barcode", e."sourceType", s."nationalId", ${studentName} AS "studentName",
          coalesce(l."name", '') AS "location", coalesce(l."province", '') AS "province"
        ${filtered}
        ORDER BY r."submittedAt" DESC, r."id" DESC
        ${pagination ? Prisma.sql`LIMIT ${pagination.take} OFFSET ${pagination.skip}` : Prisma.empty}
      `),
      pagination ? gatpatPrisma.$queryRaw<{ total: bigint }[]>(Prisma.sql`SELECT count(*) AS "total" ${filtered}`) : Promise.resolve([]),
    ]);
    return NextResponse.json(pagination ? { items, meta: webAPageMeta(pagination.page, pagination.pageSize, Number(totals[0]?.total ?? 0)) } : items);
  } catch (error) {
    return gatpatApiError(error);
  }
}
