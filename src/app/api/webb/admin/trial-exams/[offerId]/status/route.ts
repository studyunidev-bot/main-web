import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";
const schema = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).strict();

export async function PATCH(request: Request, context: { params: Promise<{ offerId: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "สถานะชุดทดลองไม่ถูกต้อง" }, { status: 400 });
  const { offerId } = await context.params;

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const binding = await tx.webbOfferSet.findFirst({
        where: { offerId, offer: { product: { isTrial: true } } },
        include: {
          offer: { include: { product: true } },
          examSet: { include: { parts: true } },
        },
      });
      if (!binding || binding.offer.status === "RETIRED") throw new Error("TRIAL_OFFER_NOT_FOUND");
      const saved = await tx.webbOffer.update({ where: { id: offerId }, data: { status: parsed.data.status }, select: { id: true, status: true } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: parsed.data.status === "ACTIVE" ? "Activated WebB Trial Exam" : "Deactivated WebB Trial Exam",
        target: offerId,
      } });
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result });
  } catch (error) {
    if (error instanceof Error && error.message === "TRIAL_OFFER_NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบชุดทดลองนี้" }, { status: 404 });
    return Response.json({ ok: false, error: "เปลี่ยนสถานะชุดทดลองไม่สำเร็จ" }, { status: 503 });
  }
}
