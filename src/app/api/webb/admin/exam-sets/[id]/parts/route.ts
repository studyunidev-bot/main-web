import type { Prisma } from "@prisma/client";
import { draftExamPdfKey } from "@/server/webb/exam-draft-pdf";
import { randomUUID } from "node:crypto";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { examPartDisabledKey, readDisabledExamPartIds } from "@/server/webb/exam-part-availability";
import { resolveOfferPartIds, sameExamSetParts } from "@/server/webb/exam-set-binding-parts";
import { z } from "zod";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
type PartInput = { productId?: unknown; code?: unknown; title?: unknown };
const text = (value: unknown): value is string => typeof value === "string" && !!value.trim();

class PartDeletionBlocked extends Error {}

function readPartOfferBindings(db: Prisma.TransactionClient, examSetId: string) {
  return db.webbOfferSet.findMany({ where: { examSetId }, select: { offer: { select: {
    id: true,
    name: true,
    productId: true,
    requiredParts: true,
    _count: { select: { examSets: true } },
    product: { select: { isOnSale: true, isTrial: true } },
  } } } });
}

function partDependentOffers(partId: string, parts: { id: string; code: string }[], bindings: Awaited<ReturnType<typeof readPartOfferBindings>>) {
  return bindings.flatMap(({ offer }) => {
    const required = resolveOfferPartIds(offer.requiredParts, parts);
    return required.includes(partId) || (offer.product.isTrial && required.length === 0) ? [{ id: offer.id, name: offer.name }] : [];
  });
}

async function readPartDeletionChecks(db: Prisma.TransactionClient, examSetId: string, parts: { id: string; code: string }[]) {
  const partIds = parts.map((part) => part.id);
  const [versionParts, questions, artifacts, solutions, bindings] = await Promise.all([
    db.webbExamVersionPart.groupBy({ by: ["partId", "examVersionId"], where: { partId: { in: partIds } } }),
    db.webbExamQuestion.groupBy({ by: ["partId", "examVersionId"], where: { partId: { in: partIds } } }),
    db.webbExamVersionArtifact.groupBy({ by: ["partId", "examVersionId"], where: { partId: { in: partIds }, examVersion: { examSetId } } }),
    db.webbExamSolution.groupBy({ by: ["partId", "examVersionId"], where: { partId: { in: partIds }, examVersion: { examSetId } } }),
    readPartOfferBindings(db, examSetId),
  ]);
  // Even a Draft snapshot can already be in use by a trial attempt.
  const versionReferences = [...versionParts, ...questions, ...artifacts, ...solutions];
  const versionedPartIds = new Set(versionReferences.map((row) => row.partId));
  const referencedVersionIds = [...new Set(versionReferences.map((row) => row.examVersionId))];
  const offers = bindings.flatMap(({ offer }) => {
    const requiredParts = offer.requiredParts;
    return Array.isArray(requiredParts) && requiredParts.every((value): value is string => typeof value === "string")
      ? [{ ...offer, requiredParts }] : [];
  });
  const invalidOfferParts = offers.length !== bindings.length;
  const unversionedPartKeys = new Set(parts.filter((part) => !versionedPartIds.has(part.id)).flatMap((part) => [part.id, part.code]));
  const offerIds = offers.filter((offer) => offer._count.examSets === 1 && offer.requiredParts.some((key) => unversionedPartKeys.has(key)))
    .map((offer) => offer.id);
  // Version-pinned history is covered above. Look for legacy commerce against these offers.
  const legacyWhere = { offerId: { in: offerIds }, examVersionId: null, OR: [{ examSetId }, { examSetId: null }] };
  const checkSales = !invalidOfferParts && offerIds.length > 0;
  const [purchases, orders, retainedVersions] = await Promise.all([
    checkSales ? db.webbPurchase.groupBy({ by: ["offerId"], where: legacyWhere }) : [],
    checkSales ? db.webbOrderItem.groupBy({ by: ["offerId"], where: legacyWhere }) : [],
    referencedVersionIds.length ? db.webbExamVersion.findMany({
      where: { id: { in: referencedVersionIds }, OR: [{ status: { in: ["PUBLISHED", "RETIRED"] } }, { publishedAt: { not: null } }] },
      select: { id: true },
    }) : [],
  ]);
  const offersWithSales = new Set([...purchases, ...orders].map((row) => row.offerId));
  const retainedVersionIds = new Set(retainedVersions.map((version) => version.id));
  const retainedPartIds = new Set(versionReferences.filter((row) => retainedVersionIds.has(row.examVersionId)).map((row) => row.partId));

  return parts.map((part) => {
    const affectedOffers = offers.filter((offer) => offer.requiredParts.includes(part.id) || offer.requiredParts.includes(part.code));
    let deletionBlockedReason: string | null = null;
    if (retainedPartIds.has(part.id)) {
      deletionBlockedReason = "มีเวอร์ชันข้อสอบอ้างอิงพาร์ทนี้ซึ่งต้องเก็บไว้เป็นประวัติ หากต้องการเปลี่ยนพาร์ทสำหรับการสอบใหม่ ให้สร้างชุดใหม่ที่มีเฉพาะพาร์ทที่ต้องการ";
    } else if (versionedPartIds.has(part.id)) {
      deletionBlockedReason = "มีเวอร์ชันข้อสอบอ้างอิงพาร์ทนี้อยู่ ให้ผู้ดูแลตรวจว่าเวอร์ชันที่อ้างอิงเป็นฉบับร่างว่างและยังไม่เคยใช้ทั้งหมดหรือไม่ ระบบอนุญาตให้ลบได้เฉพาะฉบับร่างที่เข้าเงื่อนไขนี้";
    } else if (invalidOfferParts) {
      deletionBlockedReason = "ข้อมูลพาร์ทในแพ็กเกจไม่ถูกต้อง ให้ตรวจและแก้รายการพาร์ทที่แท็บรูปแบบการเปิดใช้ก่อน";
    } else if (affectedOffers.some((offer) => offer._count.examSets > 1)) {
      deletionBlockedReason = "พาร์ทนี้อยู่ในแพ็กเกจที่ใช้ร่วมกันหลายชุด ให้ตรวจแพ็กเกจที่แท็บรูปแบบการเปิดใช้และแยกแพ็กเกจตามชุดก่อน";
    } else if (affectedOffers.some((offer) => offersWithSales.has(offer.id))) {
      deletionBlockedReason = "แพ็กเกจที่มีพาร์ทนี้มีประวัติคำสั่งซื้อหรือสิทธิ์สอบแล้ว ให้เก็บพาร์ทเดิมไว้ หากต้องการเปลี่ยนชุดที่เปิดให้ซื้อใหม่ ให้สร้างชุดใหม่และจัดการการขายที่แท็บรูปแบบการเปิดใช้";
    }
    return { partId: part.id, deletionBlockedReason, affectedOffers, dependentOffers: partDependentOffers(part.id, parts, bindings) };
  });
}

export async function GET(request: Request, { params }: Context) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;
  try {
    const examSet = await webbPrisma.webbExamSet.findUnique({ where: { id: examSetId }, select: { id: true } });
    if (!examSet) return Response.json({ ok: false, error: "ไม่พบ Exam Set" }, { status: 404 });
    const parts = await webbPrisma.webbExamPart.findMany({ where: { examSetId }, orderBy: { position: "asc" } });
    if (new URL(request.url).searchParams.get("deletion") === "1") {
      const [checks, disabled] = await Promise.all([
        parts.length ? readPartDeletionChecks(webbPrisma, examSetId, parts) : [],
        readDisabledExamPartIds(webbPrisma, parts.map((part) => part.id)),
      ]);
      return Response.json({ ok: true, data: checks.map(({ partId, deletionBlockedReason, dependentOffers }) => ({
        partId, deletionBlockedReason, dependentOffers, enabled: !disabled.has(partId),
      })) });
    }
    return Response.json({ ok: true, data: parts });
  } catch {
    return Response.json({ ok: false, error: "ยังไม่พร้อมอ่าน Parts จากฐานข้อมูล WebB กรุณาตรวจ Migration และลองใหม่" }, { status: 503 });
  }
}

const partAvailabilitySchema = z.object({
  partId: z.string().trim().min(1).max(128),
  enabled: z.boolean(),
  expectedOfferIds: z.array(z.string().min(1).max(128)),
}).strict();

async function setPartAvailability(examSetId: string, body: unknown, actorId: string) {
  const parsed = partAvailabilitySchema.safeParse(body);
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลสถานะเปิด–ปิดพาร์ทไม่ถูกต้อง" }, { status: 400 });
  const { partId, enabled, expectedOfferIds } = parsed.data;
  try {
    await webbPrisma.$transaction(async (tx) => {
      const parts = await tx.webbExamPart.findMany({ where: { examSetId }, select: { id: true, code: true } });
      if (!parts.some((part) => part.id === partId)) throw new Error("WEBB_EXAM_PART_NOT_FOUND");
      const settingKey = examPartDisabledKey(partId);
      if (!enabled) {
        const linked = partDependentOffers(partId, parts, await readPartOfferBindings(tx, examSetId));
        if (!sameExamSetParts(expectedOfferIds, linked.map(({ id }) => id))) throw new Error("WEBB_PART_OFFERS_CHANGED");
      }
      const changed = enabled
        ? await tx.webbSystemSetting.deleteMany({ where: { settingKey } })
        : await tx.webbSystemSetting.createMany({ data: [{ settingKey, value: true, updatedById: actorId }], skipDuplicates: true });
      if (changed.count) await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: actorId,
        action: enabled ? "Enabled WebB Exam Part" : "Disabled WebB Exam Part",
        target: `${examSetId}:${partId}`,
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { partId, enabled } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบพาร์ทในชุดข้อสอบนี้" }, { status: 404 });
    }
    if ((error instanceof Error && error.message === "WEBB_PART_OFFERS_CHANGED") ||
      (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")) {
      return Response.json({ ok: false, error: "ข้อมูลพาร์ทหรือแพ็กเกจเปลี่ยนแล้ว กรุณาตรวจรายการล่าสุดและลองอีกครั้ง" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "เปลี่ยนสถานะพาร์ทไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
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
  if (body && typeof body === "object" && "enabled" in body) return setPartAvailability(examSetId, body, access.userId);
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
      const candidates = await tx.webbExamPart.findMany({
        where: { examSetId, OR: [{ id: partId }, { code: partId }, { title: partId }] },
      });
      const part = candidates.find((candidate) => candidate.id === partId)
        ?? candidates.find((candidate) => candidate.code === partId)
        ?? (candidates.length === 1 ? candidates[0] : null);
      if (!part) throw new Error("WEBB_EXAM_PART_NOT_FOUND");

      const [{ deletionBlockedReason, affectedOffers }] = await readPartDeletionChecks(tx, examSetId, [part]);
      if (deletionBlockedReason) throw new PartDeletionBlocked(deletionBlockedReason);

      // Deactivate offers that would have no remaining parts.
      for (const offer of affectedOffers) {
        const remainingParts = offer.requiredParts.filter((value) => value !== part.id && value !== part.code);
        if (remainingParts.length === 0) {
          await tx.webbOffer.update({
            where: { id: offer.id },
            data: {
              status: "INACTIVE",
              requiredParts: [],
            },
          });
          // If the product is on sale, take it off sale
          if (offer.product?.isOnSale) {
            await tx.webbProduct.update({
              where: { id: offer.productId },
              data: { isOnSale: false },
            });
          }
        } else {
          await tx.webbOffer.update({
            where: { id: offer.id },
            data: { requiredParts: remainingParts },
          });
        }
      }

      // Clean up part settings from webbSystemSetting
      await tx.webbSystemSetting.deleteMany({
        where: {
          OR: [
            { settingKey: `exam-part-settings:${examSetId}:${part.id}` },
            { settingKey: `exam-part-draft:${examSetId}:${part.id}` },
            { settingKey: draftExamPdfKey(examSetId, part.id) },
            { settingKey: examPartDisabledKey(part.id) },
            { settingKey: `exam-part-settings:${examSetId}:${part.code}` },
            { settingKey: `exam-part-settings:${examSetId}:${part.code.toLowerCase()}-part` },
          ],
        },
      });

      await tx.webbExamPart.delete({ where: { id: part.id } });

      await tx.webbAuditLog.create({
        data: {
          time: new Date().toISOString(),
          actor: access.userId,
          action: "Deleted WebB Exam Part",
          target: `${examSetId}:${part.id}`,
        },
      });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { id: partId } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบ Part ในชุดสอบนี้" }, { status: 404 });
    }
    if (error instanceof PartDeletionBlocked) {
      return Response.json({ ok: false, error: error.message }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2003" || error.code === "P2025" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ข้อมูลพาร์ทหรือรายการอ้างอิงเปลี่ยนแล้ว กรุณาโหลดหน้าคลังข้อสอบใหม่และตรวจสถานะล่าสุด" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบ Part ไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
