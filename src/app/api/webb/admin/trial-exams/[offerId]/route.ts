import { deleteUnusedTrialExam, readTrialExamDeletion } from "@/server/webb/admin-trial-exam-lifecycle";
import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { isSerializationConflict } from "@/server/webb/order-idempotency-core";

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
    if (isSerializationConflict(error)) {
      return Response.json({ ok: false, error: "ข้อมูลชุดทดลองมีการแก้ไขพร้อมกัน กรุณาลองใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "บันทึกชื่อชุดทดลองไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}


type Context = { params: Promise<{ offerId: string }> };
const setId = z.string().trim().min(1).max(128);

export async function GET(request: Request, { params }: Context) {
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = setId.safeParse(new URL(request.url).searchParams.get("examSetId"));
  if (!parsed.success) return Response.json({ ok: false, error: "ระบุชุดทดลองที่ต้องการจัดการ" }, { status: 400 });
  const { offerId } = await params;

  try {
    const policy = await readTrialExamDeletion(webbPrisma, offerId, parsed.data);
    if (!policy) return Response.json({ ok: false, error: "ไม่พบชุดทดลองนี้" }, { status: 404 });
    return Response.json({ ok: true, data: { action: policy.action, reason: policy.reason } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ตรวจเงื่อนไขการลบชุดทดลองไม่สำเร็จ" }, { status: 503 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = z.object({ examSetId: setId }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ระบุชุดทดลองที่ต้องการลบ" }, { status: 400 });
  const { offerId } = await params;
  const { examSetId } = parsed.data;

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const policy = await readTrialExamDeletion(tx, offerId, examSetId);
      if (!policy) {
        const deleted = await tx.webbAuditLog.findFirst({
          where: { action: "Deleted WebB Trial Exam Set", target: `${offerId}:${examSetId}` }, select: { id: true },
        });
        return deleted ? { ok: true as const } : null;
      }
      if (policy.action !== "delete") return { ok: false as const, error: policy.reason };
      await deleteUnusedTrialExam(tx, {
        offerId, examSetId, productId: policy.binding.offer.productId,
        partIds: policy.binding.examSet.parts.map(({ id }) => id),
        actor: access.userId,
      });
      return { ok: true as const };
    }, { isolationLevel: "Serializable" });
    if (!result) return Response.json({ ok: false, error: "ไม่พบชุดทดลองนี้" }, { status: 404 });
    if (!result.ok) return Response.json(result, { status: 409 });
    return Response.json({ ok: true, data: { offerId, examSetId } });
  } catch (error) {
    if (isSerializationConflict(error) || (typeof error === "object" && error !== null && "code" in error && ["P2003", "P2025"].includes(String(error.code)))) {
      return Response.json({ ok: false, error: "ชุดทดลองหรือข้อมูลอ้างอิงเปลี่ยนแล้ว กรุณาตรวจรายการล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบชุดทดลองไม่สำเร็จ" }, { status: 503 });
  }
}
