import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { readWebbCatalog } from "@/server/webb/catalog-service";
import { isSerializationConflict } from "@/server/webb/order-idempotency-core";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { historicalRegradeClosedMessage, readWebbActiveRegradeVersionIds } from "@/server/webb/active-regrade";
import { selectPrimarySetOffer } from "@/server/webb/primary-set-offer";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

class OfferSaleError extends Error {
  constructor(readonly status: number, readonly reasons: string[]) {
    super(reasons.join(" · "));
  }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || (body.status !== "ACTIVE" && body.status !== "INACTIVE")) {
    return Response.json({ ok: false, error: "สถานะการขายไม่ถูกต้อง" }, { status: 400 });
  }
  const status: "ACTIVE" | "INACTIVE" = body.status;
  const opening = status === "ACTIVE";
  const setName = typeof body.setName === "string" ? body.setName.trim() : undefined;
  if (body.setName !== undefined && (!setName || setName.length > 120)) {
    return Response.json({ ok: false, error: "ชื่อชุดสอบต้องมีความยาว 1–120 ตัวอักษร" }, { status: 400 });
  }
  const publishAccess = opening ? await authorizeWebbAdmin("exam.publish") : null;

  try {
    const offer = await webbPrisma.$transaction(async (tx) => {
      const existing = await tx.webbOffer.findUnique({ where: { id }, select: {
        id: true, productId: true, status: true,
        product: { select: { isTrial: true, isActive: true, isPublished: true, isOnSale: true } },
        examSets: { select: {
          examVersionId: true, versionBindingStatus: true,
          examSet: { select: {
            id: true, name: true, isActive: true,
            family: { select: { id: true, code: true, visibility: true } },
          } },
        } },
      } });
      if (!existing || existing.status === "RETIRED") return null;
      if (existing.product.isTrial) throw new OfferSaleError(409, ["เปลี่ยนสถานะชุดทดลองจากเมนูจัดการทดลองสอบ"]);
      const tgat = !existing.product.isTrial
        && existing.examSets.find(({ examSet }) => examSet.family?.code.toUpperCase() === "TGAT");
      if (setName !== undefined && !tgat) {
        throw new OfferSaleError(400, ["แก้ชื่อชุดสอบจากหน้าจัดการชุดสอบ"]);
      }
      if (tgat && existing.examSets.length !== 1) {
        throw new OfferSaleError(409, ["เปิดหรือพักขาย TGAT จากแพ็กเกจหลักของชุดสอบเดียว"]);
      }
      if (opening && tgat && !publishAccess?.ok) {
        throw new OfferSaleError(publishAccess?.status ?? 403, ["ต้องมีสิทธิ์เผยแพร่ข้อสอบเพื่อเปิดขายชุด TGAT"]);
      }
      if (opening && (await readWebbActiveRegradeVersionIds(tx,
        existing.examSets.flatMap(({ examVersionId }) => examVersionId ? [examVersionId] : []))).size) {
        throw new OfferSaleError(409, [historicalRegradeClosedMessage]);
      }

      const set = tgat ? tgat.examSet : null;
      const family = set?.family;
      if (set) {
        const [parts, bindings] = await Promise.all([
          tx.webbExamPart.findMany({ where: { examSetId: set.id }, select: { id: true, code: true } }),
          tx.webbOfferSet.findMany({
            where: { examSetId: set.id, offer: { product: { isTrial: false } } },
            select: { offerId: true, examVersionId: true, versionBindingStatus: true, offer: {
              select: { status: true, requiredParts: true, _count: { select: { examSets: true } } },
            } },
          }),
        ]);
        const primary = selectPrimarySetOffer(bindings.map((binding) => ({
          offerId: binding.offerId,
          status: binding.offer.status,
          setCount: binding.offer._count.examSets,
          requiredParts: binding.offer.requiredParts,
          boundToVersion: binding.versionBindingStatus === "KNOWN" && !!binding.examVersionId,
        })), parts);
        if (primary.state !== "selected" || primary.offerId !== id) {
          throw new OfferSaleError(409, ["ไม่พบแพ็กเกจหลักที่ชัดเจนสำหรับชุดสอบนี้"]);
        }
      }

      const publishFamily = opening && family && ["DRAFT", "COMING_SOON"].includes(family.visibility);
      const publishProduct = opening && !!set && !existing.product.isPublished;
      const activateSet = opening && !!set && !set.isActive;
      const renameSet = setName !== undefined && !!set && set.name !== setName;
      if (opening && tgat && (!existing.product.isActive || !family || ["HIDDEN", "RETIRED"].includes(family.visibility))) {
        throw new OfferSaleError(409, ["หมวดวิชาหรือสินค้าไม่อยู่ในสถานะที่อนุญาตให้เปิดขาย"]);
      }
      if (renameSet && family) {
        const namesake = await tx.webbExamSet.findFirst({
          where: { familyId: family.id, name: { equals: setName, mode: "insensitive" }, id: { not: set.id } },
          select: { id: true },
        });
        if (namesake) throw new OfferSaleError(409, [`ชื่อชุดสอบ "${setName}" มีอยู่แล้วในหมวดนี้`]);
      }
      const sharedOffers = publishFamily || publishProduct || (opening && !!set && !existing.product.isOnSale)
        ? await tx.webbOffer.findMany({
          where: { id: { not: id }, status: "ACTIVE", product: { isTrial: false }, OR: [
            { productId: existing.productId },
            ...(publishFamily ? [{ examSets: { some: { examSet: {
              OR: [{ familyId: family.id }, { subject: { familyId: family.id } }],
            } } } }] : []),
          ] },
          select: { id: true },
        }) : [];
      const eligibleBefore = new Set<string>();
      if (sharedOffers.length) {
        const catalog = await readWebbCatalog(tx, undefined, { adminOfferIds: new Set(sharedOffers.map(({ id }) => id)) });
        for (const row of catalog.data) {
          if (row.readiness.purchasable) eligibleBefore.add(JSON.stringify([row.offer.id, row.examSet.id]));
        }
      }

      if (publishFamily) await tx.webbExamFamily.update({ where: { id: family.id }, data: { visibility: "AVAILABLE" } });
      if (set && (activateSet || renameSet)) {
        await tx.webbExamSet.update({ where: { id: set.id }, data: {
          ...(activateSet ? { isActive: true } : {}),
          ...(renameSet ? { name: setName } : {}),
        } });
      }
      const changeStatus = existing.status !== status;
      if (changeStatus) await tx.webbOffer.update({ where: { id }, data: { status } });
      const isOnSale = opening || await tx.webbOffer.count({ where: { productId: existing.productId, status: "ACTIVE" } }) > 0;
      const changeProduct = publishProduct || existing.product.isOnSale !== isOnSale;
      if (changeProduct) {
        await tx.webbProduct.update({ where: { id: existing.productId }, data: {
          isOnSale, ...(publishProduct ? { isPublished: true } : {}),
        } });
      }

      if (opening && set) {
        const catalog = await readWebbCatalog(tx, undefined, { adminOfferIds: new Set([id, ...sharedOffers.map(({ id }) => id)]) });
        const row = catalog.data.find((item) => item.offer.id === id && item.examSet.id === set.id);
        if (!row?.readiness.purchasable) {
          throw new OfferSaleError(409, row?.readiness.reasons ?? ["ยังไม่พบแพ็กเกจที่พร้อมขายบนหน้าบ้าน"]);
        }
        if (catalog.data.some((item) => item.offer.id !== id && item.readiness.purchasable &&
          !eligibleBefore.has(JSON.stringify([item.offer.id, item.examSet.id])))) {
          throw new OfferSaleError(409, ["การเผยแพร่หมวดหรือสินค้าไปด้วยจะเปิดขายชุดสอบอื่น"]);
        }
      }
      if (changeStatus || changeProduct || publishFamily || activateSet || renameSet) {
        await tx.webbAuditLog.create({ data: {
          time: new Date().toISOString(), actor: access.userId,
          action: opening ? "Opened WebB Offer Sale" : "Paused WebB Offer Sale",
          target: id,
        } });
      }
      return { id, status };
    }, { isolationLevel: "Serializable" });
    if (!offer) return Response.json({ ok: false, error: "ไม่พบแพ็กเกตที่แก้ไขได้" }, { status: 404 });
    return Response.json({ ok: true, data: { id: offer.id, status: offer.status } });
  } catch (error) {
    if (error instanceof OfferSaleError) {
      return Response.json({ ok: false, error: error.message, reasons: error.reasons }, { status: error.status });
    }
    if (isSerializationConflict(error)) {
      return Response.json({ ok: false, error: "ข้อมูลเปิดขายเปลี่ยนแปลง กรุณาลองใหม่" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return Response.json({ ok: false, error: "ชื่อชุดสอบซ้ำกับรายการอื่นในระบบ" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "เปลี่ยนสถานะการขายไม่สำเร็จ" }, { status: 503 });
  }
}
