import { NextResponse } from "next/server";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";
import { readWebAPagination, webAPageMeta } from "@/server/gatpat/admin-pagination";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requireGatpatPrincipal(["STAFF", "ADMIN", "SUPERADMIN"]);
    const { id } = await context.params;
    const preview = await gatpatPrisma.importPreview.findFirst({ where: { id, siteId: principal.siteId }, select: { id: true, createdById: true, status: true, expiresAt: true } });
    if (!preview || (preview.createdById !== principal.userId && principal.role !== "SUPERADMIN")) return NextResponse.json({ message: "ไม่พบ Preview" }, { status: 404 });
    const { page, pageSize, skip, take } = readWebAPagination(new URL(request.url).searchParams);
    const where = { siteId: principal.siteId, previewId: id };
    const [items, total] = await Promise.all([
      gatpatPrisma.importMutation.findMany({ where, orderBy: [{ sequence: "asc" }, { id: "asc" }], skip, take }),
      gatpatPrisma.importMutation.count({ where }),
    ]);
    return NextResponse.json({ preview, items, meta: webAPageMeta(page, pageSize, total) });
  } catch (error) {
    return gatpatApiError(error);
  }
}
