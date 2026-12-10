import { NextResponse } from "next/server";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";
import { readWebAPagination, webAPageMeta } from "@/server/gatpat/admin-pagination";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const principal = await requireGatpatPrincipal(["STAFF", "ADMIN", "SUPERADMIN"]);
    const { page, pageSize, skip, take } = readWebAPagination(new URL(request.url).searchParams);
    const where = { siteId: principal.siteId };
    const [items, total] = await Promise.all([
      gatpatPrisma.importFile.findMany({
        where,
        orderBy: [{ uploadedAt: "desc" }, { id: "desc" }],
        skip,
        take,
        select: { id: true, originalName: true, sourceType: true, academicYear: true, uploadedAt: true, rowCount: true, successCount: true, failedCount: true, rolledBackAt: true },
      }),
      gatpatPrisma.importFile.count({ where }),
    ]);
    const counts = items.length ? await gatpatPrisma.importMutation.groupBy({
      by: ["importFileId"],
      where: { siteId: principal.siteId, importFileId: { in: items.map(({ id }) => id) } },
      _count: { _all: true },
    }) : [];
    const countByFile = new Map(counts.map(({ importFileId, _count }) => [importFileId, _count._all]));
    const details = items.map((item) => ({
      ...item,
      changeCount: countByFile.get(item.id) ?? 0,
    }));
    return NextResponse.json({ items: details, meta: webAPageMeta(page, pageSize, total) });
  } catch (error) {
    return gatpatApiError(error);
  }
}
