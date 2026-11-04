import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;

  try {
    await webbPrisma.$transaction(async (tx) => {
      const version = await tx.webbExamVersion.findUnique({
        where: { id },
        select: { id: true, status: true, publishedAt: true, answerKeyRevisionId: true, scoringRevisionId: true },
      });
      if (!version) throw new Error("WEBB_EXAM_VERSION_NOT_FOUND");
      if (version.status !== "DRAFT" || version.publishedAt !== null) throw new Error("WEBB_EXAM_VERSION_NOT_DRAFT");

      const [questions, artifacts, slots, reviews, solutions, attempts, results, purchases, orderItems, offerSets, childVersions] = await Promise.all([
        tx.webbExamQuestion.count({ where: { examVersionId: id } }),
        tx.webbExamVersionArtifact.count({ where: { examVersionId: id } }),
        tx.webbExamAnswerSlot.count({ where: { examVersionId: id } }),
        tx.webbReviewRecord.count({ where: { examVersionId: id } }),
        tx.webbExamSolution.count({ where: { examVersionId: id } }),
        tx.webbAttempt.count({ where: { examVersionId: id } }),
        tx.webbExamResult.count({ where: { examVersionId: id } }),
        tx.webbPurchase.count({ where: { examVersionId: id } }),
        tx.webbOrderItem.count({ where: { examVersionId: id } }),
        tx.webbOfferSet.count({ where: { examVersionId: id } }),
        tx.webbExamVersion.count({ where: { parentVersionId: id } }),
      ]);
      if (questions + artifacts + slots + reviews + solutions + attempts + results + purchases + orderItems + offerSets + childVersions > 0) {
        throw new Error("WEBB_EXAM_VERSION_HAS_REFERENCES");
      }

      await tx.webbExamVersion.update({ where: { id }, data: { answerKeyRevisionId: null, scoringRevisionId: null } });
      await tx.webbAnswerKeyRevision.deleteMany({ where: { examVersionId: id } });
      await tx.webbScoringRevision.deleteMany({ where: { examVersionId: id } });
      await tx.webbExamVersionPart.deleteMany({ where: { examVersionId: id } });
      await tx.webbExamVersion.delete({ where: { id } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Deleted empty WebB Exam Version Draft", target: id,
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { id } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_VERSION_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบ Draft Version นี้" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_VERSION_NOT_DRAFT") {
      return Response.json({ ok: false, error: "ลบได้เฉพาะ Draft ที่ยังไม่เผยแพร่; Published Version และประวัติเดิมเก็บไว้เสมอ" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_VERSION_HAS_REFERENCES") {
      return Response.json({ ok: false, error: "ลบ Draft Version ไม่ได้ เพราะมีข้อสอบ, PDF, Answer Slot, Review หรือข้อมูลใช้งานอ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > จัดการ Version/ข้อสอบ และคำสั่งซื้อและชำระเงินเพื่อตรวจรายการก่อน" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2003" || error.code === "P2025" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ลบ Draft Version ไม่ได้ เพราะมีข้อมูลอ้างอิง กรุณาไปตรวจคลังข้อสอบและประวัติผู้เรียนก่อน" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบ Draft Version ไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
