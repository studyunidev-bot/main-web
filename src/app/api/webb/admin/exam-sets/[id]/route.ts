import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;

  try {
    await webbPrisma.$transaction(async (tx) => {
      const examSet = await tx.webbExamSet.findUnique({ where: { id: examSetId }, select: { id: true } });
      if (!examSet) throw new Error("WEBB_EXAM_SET_NOT_FOUND");

      const [bindings, parts, versions, purchases, orderItems] = await Promise.all([
        tx.webbOfferSet.count({ where: { examSetId } }),
        tx.webbExamPart.count({ where: { examSetId } }),
        tx.webbExamVersion.count({ where: { examSetId } }),
        tx.webbPurchase.count({ where: { examSetId } }),
        tx.webbOrderItem.count({ where: { examSetId } }),
      ]);
      if (bindings + parts + versions + purchases + orderItems > 0) {
        throw new Error("WEBB_EXAM_SET_HAS_REFERENCES");
      }

      await tx.webbExamSet.delete({ where: { id: examSetId } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Deleted WebB Exam Set", target: examSetId,
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { id: examSetId } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบชุดสอบ" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_HAS_REFERENCES") {
      return Response.json({ ok: false, error: "ลบชุดสอบไม่ได้ เพราะมีแพ็กเกต, Part, Version หรือ Order/Purchase อ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > สินค้าและแพ็กเกตเพื่อตรวจรายการและปิดขายก่อน หากมี Version หรือประวัติซื้อขายแล้วให้เก็บชุดสอบนี้ไว้" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2003" || error.code === "P2025" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ลบชุดสอบไม่ได้ เพราะยังมีข้อมูลอ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > สินค้าและแพ็กเกตและจัดการ Draft Version ก่อน แล้วกลับมาตรวจชุดสอบอีกครั้ง" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบชุดสอบไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
