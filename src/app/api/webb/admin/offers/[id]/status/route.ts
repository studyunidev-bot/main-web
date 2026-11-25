import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { historicalRegradeClosedMessage, readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || (body.status !== "ACTIVE" && body.status !== "INACTIVE")) {
    return Response.json({ ok: false, error: "สถานะการขายไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    const offer = await webbPrisma.$transaction(async (tx) => {
      const existing = await tx.webbOffer.findUnique({ where: { id }, select: {
        id: true, productId: true, status: true, examSets: { select: { examVersionId: true } },
      } });
      if (!existing || existing.status === "RETIRED") return null;
      if (body.status === "ACTIVE" && (await readWebbActiveRegradeVersionIds(tx,
        existing.examSets.flatMap(({ examVersionId }) => examVersionId ? [examVersionId] : []))).size) {
        throw new Error("HISTORICAL_REGRADE_CLOSED");
      }
      const saved = await tx.webbOffer.update({ where: { id }, data: { status: body.status } });
      const activeOffers = await tx.webbOffer.count({ where: { productId: existing.productId, status: "ACTIVE" } });
      await tx.webbProduct.update({ where: { id: existing.productId }, data: { isOnSale: activeOffers > 0 } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: body.status === "ACTIVE" ? "Opened WebB Offer Sale" : "Paused WebB Offer Sale",
        target: id,
      } });
      return saved;
    }, { isolationLevel: "Serializable" });
    if (!offer) return Response.json({ ok: false, error: "ไม่พบแพ็กเกตที่แก้ไขได้" }, { status: 404 });
    return Response.json({ ok: true, data: { id: offer.id, status: offer.status } });
  } catch (error) {
    if (error instanceof Error && error.message === "HISTORICAL_REGRADE_CLOSED") {
      return Response.json({ ok: false, error: historicalRegradeClosedMessage }, { status: 409 });
    }
    return Response.json({ ok: false, error: "เปลี่ยนสถานะการขายไม่สำเร็จ" }, { status: 503 });
  }
}
