import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";
const schema = z.object({ name: z.string().trim().min(1).max(120) }).strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ offerId: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรอกชื่อชุดทดลอง 1–120 ตัวอักษร" }, { status: 400 });
  const { offerId } = await params;
  const { name } = parsed.data;

  try {
    const data = await webbPrisma.$transaction(async (tx) => {
      const offer = await tx.webbOffer.findFirst({
        where: {
          id: offerId,
          status: { not: "RETIRED" },
          product: { isTrial: true },
          examSets: { some: {} },
        },
        select: { id: true, name: true },
      });
      if (!offer || offer.name === name) return offer;

      const saved = await tx.webbOffer.update({ where: { id: offer.id }, data: { name }, select: { id: true, name: true } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Renamed WebB Trial Exam", target: offer.id,
      } });
      return saved;
    }, { isolationLevel: "Serializable" });
    if (!data) return Response.json({ ok: false, error: "ไม่พบชุดทดลองนี้" }, { status: 404 });
    return Response.json({ ok: true, data });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "ข้อมูลชุดทดลองมีการแก้ไขพร้อมกัน กรุณาลองใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "บันทึกชื่อชุดทดลองไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
