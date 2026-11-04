import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

const bodySchema = z.object({
  examSetId: z.string().trim().min(1).max(128),
  examVersionId: z.string().trim().min(1).max(128),
}).strict();

export async function POST(request: Request, context: { params: Promise<{ offerId: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid Bundle member" }, { status: 400 });
  const { offerId } = await context.params;
  if (!offerId || offerId.trim() !== offerId || offerId.length > 128) {
    return Response.json({ ok: false, error: "Invalid Bundle Offer ID" }, { status: 400 });
  }

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const offer = await tx.webbOffer.findUnique({
        where: { id: offerId },
        select: {
          id: true,
          status: true,
          product: { select: { isOnSale: true } },
          examSets: { select: { examSetId: true, position: true, examVersionId: true, versionBindingStatus: true } },
        },
      });
      if (!offer) throw new Error("BUNDLE_NOT_FOUND");
      if (offer.status !== "DRAFT" || offer.product.isOnSale) throw new Error("BUNDLE_NOT_EDITABLE");

      const examSet = await tx.webbExamSet.findUnique({ where: { id: parsed.data.examSetId }, select: { id: true, isActive: true } });
      if (!examSet || !examSet.isActive) throw new Error("BUNDLE_SET_NOT_AVAILABLE");
      const version = await tx.webbExamVersion.findUnique({
        where: { id: parsed.data.examVersionId },
        select: { id: true, examSetId: true, status: true, manifestHash: true },
      });
      if (!version || version.examSetId !== examSet.id || version.status !== "PUBLISHED" || !version.manifestHash) {
        throw new Error("BUNDLE_VERSION_NOT_AVAILABLE");
      }

      const existing = offer.examSets.find((member) => member.examSetId === examSet.id);
      if (existing) {
        if (existing.examVersionId !== version.id || existing.versionBindingStatus !== "KNOWN") {
          throw new Error("BUNDLE_MEMBER_ALREADY_BOUND");
        }
        return { data: { offerId: offer.id, examSetId: examSet.id, position: existing.position,
          examVersionId: version.id, manifestHash: version.manifestHash, versionBindingStatus: "KNOWN" as const }, replayed: true };
      }

      const position = offer.examSets.reduce((max, member) => Math.max(max, member.position), -1) + 1;
      const member = await tx.webbOfferSet.create({ data: {
        offerId: offer.id,
        examSetId: examSet.id,
        examVersionId: version.id,
        versionBindingStatus: "KNOWN",
        position,
      } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(),
        actor: access.userId,
        action: "เพิ่ม Set ใน Bundle Draft",
        target: `${offer.id}:${examSet.id}`,
      } });
      return { data: { offerId: member.offerId, examSetId: member.examSetId, position: member.position,
        examVersionId: version.id, manifestHash: version.manifestHash, versionBindingStatus: "KNOWN" as const }, replayed: false };
    }, { isolationLevel: "Serializable" });

    return Response.json({ ok: true, data: result.data, replayed: result.replayed }, {
      status: result.replayed ? 200 : 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      BUNDLE_NOT_FOUND: [404, "Bundle Offer not found"],
      BUNDLE_NOT_EDITABLE: [409, "Only an off-sale Draft Offer can change Bundle composition"],
      BUNDLE_SET_NOT_AVAILABLE: [409, "Bundle member Set is not active"],
      BUNDLE_VERSION_NOT_AVAILABLE: [409, "Bundle member requires an exact Published Version for its Set"],
      BUNDLE_MEMBER_ALREADY_BOUND: [409, "This Bundle member already has a different Version binding"],
    };
    if (error instanceof Error && errors[error.message]) {
      const [status, message] = errors[error.message];
      return Response.json({ ok: false, error: message }, { status });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "Bundle changed concurrently; reload and retry" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return Response.json({ ok: false, error: "Bundle member already exists; reload and retry" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "Unable to persist Bundle composition" }, { status: 503 });
  }
}
