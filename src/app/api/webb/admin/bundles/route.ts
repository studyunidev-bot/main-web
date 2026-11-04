import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { projectAdminBundleOffer } from "@/server/webb/bundle-admin-projection";

export async function GET() {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const offers = await webbPrisma.webbOffer.findMany({
      include: {
        product: { select: { id: true, code: true, name: true, isActive: true, isPublished: true, isOnSale: true } },
        examSets: {
          include: {
            examSet: { select: { id: true, name: true, isActive: true } },
            examVersion: { select: { id: true, examSetId: true, revision: true, status: true, manifestHash: true } },
          },
          orderBy: [{ position: "asc" }, { examSetId: "asc" }],
        },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const data = offers.flatMap((offer) => {
      const projected = projectAdminBundleOffer(offer);
      return projected ? [projected] : [];
    });
    return Response.json({ ok: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB Bundle catalog unavailable" }, { status: 503 });
  }
}
