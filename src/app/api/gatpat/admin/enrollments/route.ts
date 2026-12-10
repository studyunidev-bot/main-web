import { NextResponse } from "next/server";
import { EnrollmentStatus, Prisma } from "@prisma/client";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";
import { readWebAPagination, webAPageMeta } from "@/server/gatpat/admin-pagination";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const principal = await requireGatpatPrincipal(["STAFF", "ADMIN", "SUPERADMIN"]);
    const params = new URL(request.url).searchParams;
    const { page, pageSize, skip, take } = readWebAPagination(params, { maxPageSize: 100 });
    const q = params.get("q")?.trim();
    const year = params.get("academicYear");
    const status = params.get("status");
    if ((year && !/^\d{4}$/.test(year)) || (status && !Object.hasOwn(EnrollmentStatus, status))) {
      return NextResponse.json({ message: "ตัวกรองใบสมัครไม่ถูกต้อง" }, { status: 400 });
    }
    const where: Prisma.EnrollmentWhereInput = {
      siteId: principal.siteId,
      deletedAt: null,
      ...(year ? { academicYear: Number(year) } : {}),
      ...(status ? { status: status as EnrollmentStatus } : {}),
      ...(q ? { OR: [
        { barcode: { contains: q } },
        { student: { nationalId: { contains: q } } },
        { student: { firstNameTh: { contains: q, mode: "insensitive" as const } } },
        { student: { lastNameTh: { contains: q, mode: "insensitive" as const } } },
      ] } : {}),
    };
    const [items, total] = await Promise.all([gatpatPrisma.enrollment.findMany({
      where,
      select: {
        id: true, academicYear: true, examRound: true, importedExamRoundLabel: true, status: true,
        barcode: true, sourceType: true, updatedAt: true,
        student: { select: { nationalId: true, firstNameTh: true, lastNameTh: true } },
        examLocation: { select: { name: true, province: true } },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip,
      take,
    }), gatpatPrisma.enrollment.count({ where })]);
    return NextResponse.json({ items: items.map((item) => ({
      id: item.id,
      academicYear: item.academicYear,
      examRound: item.importedExamRoundLabel || item.examRound,
      status: item.status,
      barcode: item.barcode,
      eventName: item.sourceType === "ONSITE_EXCEL" ? "ติวเก็งข้อสอบ (ON-SITE)" : "สอบจำลองเสมือนจริง",
      nationalId: item.student.nationalId,
      studentName: `${item.student.firstNameTh} ${item.student.lastNameTh}`.trim(),
      location: item.examLocation?.name ?? "",
      province: item.examLocation?.province ?? "",
      updatedAt: item.updatedAt,
    })), meta: webAPageMeta(page, pageSize, total) });
  } catch (error) {
    return gatpatApiError(error);
  }
}
