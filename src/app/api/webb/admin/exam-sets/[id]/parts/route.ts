import { randomUUID } from "node:crypto";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
type PartInput = { productId?: unknown; code?: unknown; title?: unknown };
const text = (value: unknown): value is string => typeof value === "string" && !!value.trim();

export async function GET(_request: Request, { params }: Context) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;
  try {
    const examSet = await webbPrisma.webbExamSet.findUnique({ where: { id: examSetId }, select: { id: true } });
    if (!examSet) return Response.json({ ok: false, error: "ไม่พบ Exam Set" }, { status: 404 });
    const parts = await webbPrisma.webbExamPart.findMany({ where: { examSetId }, orderBy: { position: "asc" } });
    return Response.json({ ok: true, data: parts });
  } catch {
    return Response.json({ ok: false, error: "ยังไม่พร้อมอ่าน Parts จากฐานข้อมูล WebB กรุณาตรวจ Migration และลองใหม่" }, { status: 503 });
  }
}

export async function POST(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;
  const body = await request.json().catch(() => null) as PartInput | null;
  if (!body || !text(body.productId) || !text(body.code) || !text(body.title) || body.code.trim().length > 64 || body.title.trim().length > 200) {
    return Response.json({ ok: false, error: "กรอก Product ID, Part Code และชื่อ Part ให้ถูกต้อง" }, { status: 400 });
  }
  const productId = body.productId;
  const code = body.code.trim();
  const title = body.title.trim();
  try {
    const part = await webbPrisma.$transaction(async (tx) => {
      const examSet = await tx.webbExamSet.findUnique({ where: { id: examSetId }, select: { id: true } });
      const binding = await tx.webbOfferSet.findFirst({ where: { examSetId, offer: { productId } }, select: { examSetId: true } });
      if (!examSet || !binding) throw new Error("WEBB_EXAM_SET_PRODUCT_MISMATCH");
      const last = await tx.webbExamPart.findFirst({ where: { examSetId }, orderBy: { position: "desc" }, select: { position: true } });
      const created = await tx.webbExamPart.create({ data: {
        id: randomUUID(), examSetId, code, title, position: (last?.position ?? 0) + 1,
      } });
      return created;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: part }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_PRODUCT_MISMATCH") {
      return Response.json({ ok: false, error: "Product และ Exam Set ไม่สัมพันธ์กัน" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "Part Code หรือลำดับซ้ำ กรุณาโหลดข้อมูลใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "บันทึก Part ไม่สำเร็จ กรุณาตรวจ Migration และลองใหม่" }, { status: 503 });
  }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;
  const body = await request.json().catch(() => null) as (PartInput & { partId?: unknown; position?: unknown }) | null;
  if (!body || !text(body.partId) || !text(body.productId) || !text(body.code) || !text(body.title) || body.code.trim().length > 64 || body.title.trim().length > 200) {
    return Response.json({ ok: false, error: "ข้อมูล Part ไม่ถูกต้อง" }, { status: 400 });
  }
  const requestedPosition = body.position;
  if (requestedPosition !== undefined && (typeof requestedPosition !== "number" || !Number.isInteger(requestedPosition) || requestedPosition < 1)) {
    return Response.json({ ok: false, error: "ลำดับ Part ต้องเป็นจำนวนเต็มบวก" }, { status: 400 });
  }
  const partId = body.partId;
  const productId = body.productId;
  const code = body.code.trim();
  const title = body.title.trim();
  try {
    const updated = await webbPrisma.$transaction(async (tx) => {
      const [part, binding] = await Promise.all([
        tx.webbExamPart.findFirst({ where: { id: partId, examSetId }, select: { id: true } }),
        tx.webbOfferSet.findFirst({ where: { examSetId, offer: { productId } }, select: { examSetId: true } }),
      ]);
      if (!part || !binding) throw new Error("WEBB_EXAM_PART_OWNERSHIP_MISMATCH");
      if (requestedPosition === undefined) return tx.webbExamPart.update({ where: { id: part.id }, data: { code, title } });
      const rows = await tx.webbExamPart.findMany({ where: { examSetId }, orderBy: { position: "asc" } });
      if (typeof requestedPosition !== "number") throw new TypeError("ลำดับ Part ไม่ถูกต้อง");
      if (requestedPosition > rows.length) throw new TypeError("ลำดับ Part เกินจำนวน Part ใน Exam Set");
      const reordered = [...rows];
      const currentIndex = reordered.findIndex((row) => row.id === part.id);
      const [moving] = reordered.splice(currentIndex, 1);
      reordered.splice(requestedPosition - 1, 0, moving);
      await Promise.all(reordered.map((row, index) => tx.webbExamPart.update({
        where: { id: row.id }, data: { position: -(index + 1) },
      })));
      await Promise.all(reordered.map((row, index) => tx.webbExamPart.update({
        where: { id: row.id }, data: { position: index + 1, ...(row.id === part.id ? { code, title } : {}) },
      })));
      return tx.webbExamPart.findUniqueOrThrow({ where: { id: part.id } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: updated });
  } catch (error) {
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_OWNERSHIP_MISMATCH") {
      return Response.json({ ok: false, error: "Part นี้ไม่ได้อยู่ใน Product และ Exam Set ที่เลือก" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "Part Code ซ้ำ กรุณาโหลดข้อมูลใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "แก้ไข Part ไม่สำเร็จ กรุณาตรวจ Migration และลองใหม่" }, { status: 503 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;
  const body = await request.json().catch(() => null) as { partId?: unknown } | null;
  if (!body || !text(body.partId)) return Response.json({ ok: false, error: "Part ID ไม่ถูกต้อง" }, { status: 400 });
  const partId = body.partId.trim();
  try {
    await webbPrisma.$transaction(async (tx) => {
      const part = await tx.webbExamPart.findFirst({ where: { id: partId, examSetId } });
      if (!part) throw new Error("WEBB_EXAM_PART_NOT_FOUND");

      const [versionPartCount, questionCount] = await Promise.all([
        tx.webbExamVersionPart.count({ where: { partId } }),
        tx.webbExamQuestion.count({ where: { partId } }),
      ]);
      if (versionPartCount > 0) throw new Error("WEBB_EXAM_PART_HAS_VERSION_HISTORY");
      if (questionCount > 0) throw new Error("WEBB_EXAM_PART_HAS_QUESTION_HISTORY");

      const bindings = await tx.webbOfferSet.findMany({
        where: { examSetId },
        select: { offer: { select: { id: true, productId: true, status: true, requiredParts: true } } },
      });
      const affectedOffers = bindings.flatMap(({ offer }) => {
        const requiredParts = offer.requiredParts;
        if (!Array.isArray(requiredParts) || requiredParts.some((value) => typeof value !== "string")) {
          throw new Error("WEBB_OFFER_REQUIRED_PARTS_INVALID");
        }
        const partIds = requiredParts as string[];
        return partIds.some((value) => value === part.id || value === part.code) ? [{ ...offer, requiredParts: partIds }] : [];
      });
      const offerIds = affectedOffers.map((offer) => offer.id);
      if (offerIds.length) {
        const productIds = [...new Set(affectedOffers.map((offer) => offer.productId))];
        if (affectedOffers.some((offer) => offer.status === "ACTIVE" && offer.requiredParts.length === 1)) {
          throw new Error("WEBB_EXAM_PART_LAST_ACTIVE_OFFER");
        }
        const [purchaseCount, orderItemCount, bundleCount] = await Promise.all([
          tx.webbPurchase.count({ where: { OR: [{ offerId: { in: offerIds } }, { productId: { in: productIds } }] } }),
          tx.webbOrderItem.count({ where: { OR: [{ offerId: { in: offerIds } }, { productId: { in: productIds } }] } }),
          tx.webbOrderBundle.count({ where: { offerId: { in: offerIds } } }),
        ]);
        if (purchaseCount + orderItemCount + bundleCount > 0) throw new Error("WEBB_EXAM_PART_HAS_SALE_HISTORY");
      }

      for (const offer of affectedOffers) {
        await tx.webbOffer.update({
          where: { id: offer.id },
          data: { requiredParts: offer.requiredParts.filter((value) => value !== part.id && value !== part.code) },
        });
      }
      await tx.webbExamPart.delete({ where: { id: part.id } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { id: partId } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบ Part ในชุดสอบนี้" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_HAS_VERSION_HISTORY") {
      return Response.json({ ok: false, error: "ลบ Part นี้ไม่ได้ เพราะมี Exam Version อ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > จัดการ > Draft Version เพื่อตรวจรายการก่อน; หากเป็น Version ที่มีประวัติแล้ว ให้เก็บ Part นี้ไว้" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_HAS_QUESTION_HISTORY") {
      return Response.json({ ok: false, error: "ลบ Part นี้ไม่ได้ เพราะมี Question อ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > จัดการ > Draft Version > ข้อสอบ เพื่อตรวจ Question ก่อน; ถ้ามีประวัติแล้วให้เก็บ Part นี้ไว้" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_HAS_SALE_HISTORY") {
      return Response.json({ ok: false, error: "ลบ Part นี้ไม่ได้ เพราะแพ็กเกตที่รวมอยู่มีประวัติ Order หรือ Purchase กรุณาไปที่คำสั่งซื้อและชำระเงินตรวจรายการ และปิดการขายแพ็กเกตจากคลังข้อสอบ > สินค้าและแพ็กเกตก่อน; ประวัติขายต้องเก็บไว้" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_LAST_ACTIVE_OFFER") {
      return Response.json({ ok: false, error: "ลบ Part นี้ไม่ได้ เพราะเป็นเนื้อหาเดียวของแพ็กเกตที่เปิดขายอยู่ กรุณาไปที่คลังข้อสอบ > สินค้าและแพ็กเกตเพื่อปิดการขายหรือเพิ่ม Part ทดแทนก่อน" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_OFFER_REQUIRED_PARTS_INVALID") {
      return Response.json({ ok: false, error: "ข้อมูลพาร์ทในแพ็กเกตไม่ถูกต้อง จึงลบ Part ไม่ได้" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2003" || error.code === "P2025" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ลบ Part ไม่ได้ เพราะยังมีข้อมูลอ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > จัดการ > Draft Version และสินค้าและแพ็กเกตเพื่อตรวจรายการก่อน" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบ Part ไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
