import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { parseAdminCatalogWrite } from "@/server/webb/admin-catalog-contract";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import type { Prisma } from "@prisma/client";
import { z } from "zod";

const catalogQuerySchema = z.object({
  productId: z.string().trim().min(1).max(128).optional(),
  offerId: z.string().trim().min(1).max(128).optional(),
  examSetId: z.string().trim().min(1).max(128).optional(),
  subjectId: z.string().trim().min(1).max(128).optional(),
}).strict();

type CatalogFilters = z.infer<typeof catalogQuerySchema>;

const partLabel = (parts: unknown) =>
  (Array.isArray(parts) ? parts : [])
    .filter((part): part is string => typeof part === "string")
    .map((part) => part.toLocaleUpperCase())
    .join(" + ");

async function readCatalog(filters: CatalogFilters = {}) {
  const bindingWhere = filters.examSetId || filters.subjectId ? {
    ...(filters.examSetId ? { examSetId: filters.examSetId } : {}),
    ...(filters.subjectId ? { examSet: { is: { subjectId: filters.subjectId } } } : {}),
  } : undefined;
  const offerWhere = filters.offerId || bindingWhere ? {
    ...(filters.offerId ? { id: filters.offerId } : {}),
    ...(bindingWhere ? { examSets: { some: bindingWhere } } : {}),
  } : undefined;
  const products = await webbPrisma.webbProduct.findMany({
    where: {
      ...(filters.productId ? { id: filters.productId } : {}),
      ...(offerWhere ? { offers: { some: offerWhere } } : {}),
    },
    include: {
      offers: {
        ...(offerWhere ? { where: offerWhere } : {}),
        include: {
          examSets: {
            ...(bindingWhere ? { where: bindingWhere } : {}),
            include: {
              examSet: {
                include: {
                  parts: { orderBy: { position: "asc" } },
                  versions: {
                    orderBy: { revision: "desc" },
                    take: 1,
                    include: {
                      _count: { select: { questions: true } },
                      parts: { orderBy: { position: "asc" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const entries = products.flatMap((product) =>
    product.offers.flatMap((offer) => offer.examSets.map((binding) => {
      const version = binding.examSet.versions[0];
      const requiredParts = Array.isArray(offer.requiredParts)
        ? offer.requiredParts.filter((part): part is string => typeof part === "string")
        : [];
      const requiredPartIds = requiredParts.map((required) =>
        binding.examSet.parts.find((part) => part.id === required || part.code === required)?.id ?? required,
      );
      const contentStatus = version?.status === "PUBLISHED"
        ? "เผยแพร่"
        : version?.status === "IN_REVIEW" ? "รอตรวจ" : "Draft";
      return {
        product: {
          id: product.id,
          name: offer.name,
          parts: partLabel(requiredParts),
          price: Number(offer.price),
          ...(offer.payPrice === null ? {} : { payPrice: Number(offer.payPrice) }),
          status: product.isOnSale && offer.status === "ACTIVE" ? "เปิดขาย" as const : "ปิดขาย" as const,
          productOnSale: product.isOnSale,
          offerStatus: offer.status,
          version: version ? `Revision ${version.revision}` : binding.examSet.legacyVersionLabel ?? "Draft",
          trial: product.isTrial,
          contentStatus,
          sectionIds: requiredParts,
          requiredPartIds,
          offerPosition: binding.position,
          databaseProductId: product.id,
          offerId: offer.id,
          examSetId: binding.examSet.id,
          examSetName: binding.examSet.name,
        },
        examSet: {
          id: binding.examSet.id,
          productId: product.id,
          name: binding.examSet.name,
          familyId: binding.examSet.familyId,
          subjectId: binding.examSet.subjectId,
          position: binding.examSet.position,
          version: version ? `Revision ${version.revision}` : binding.examSet.legacyVersionLabel ?? "Draft",
          contentStatus,
          questionCount: version?._count.questions ?? 0,
          parts: binding.examSet.parts.map((part) => ({
            id: part.id,
            examSetId: part.examSetId,
            code: part.code,
            title: part.title,
            position: part.position,
            settings: version?.parts.find((versionPart) => versionPart.partId === part.id)?.metadataSnapshot ?? null,
          })),
        },
      };
    })),
  );
  const persistedSets = await webbPrisma.webbExamSet.findMany({
    where: {
      ...(filters.examSetId ? { id: filters.examSetId } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...(filters.productId || filters.offerId ? {
        offers: { some: { offer: { is: {
          ...(filters.productId ? { productId: filters.productId } : {}),
          ...(filters.offerId ? { id: filters.offerId } : {}),
        } } } },
      } : {}),
    },
    include: {
      parts: { orderBy: { position: "asc" } },
      versions: {
        orderBy: { revision: "desc" },
        take: 1,
        include: {
          _count: { select: { questions: true } },
          parts: { orderBy: { position: "asc" } },
        },
      },
      offers: {
        orderBy: { position: "asc" },
        select: { offer: { select: { productId: true } } },
      },
    },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
  const examSets = persistedSets.map((examSet) => {
    const version = examSet.versions[0];
    return {
      id: examSet.id,
      ...(examSet.offers[0]?.offer.productId ? { productId: examSet.offers[0].offer.productId } : {}),
      name: examSet.name,
      familyId: examSet.familyId,
      subjectId: examSet.subjectId,
      position: examSet.position,
      version: version ? `Revision ${version.revision}` : examSet.legacyVersionLabel ?? "Draft",
      contentStatus: version?.status === "PUBLISHED" ? "เผยแพร่" as const : version?.status === "IN_REVIEW" ? "รอตรวจ" as const : "Draft" as const,
      questionCount: version?._count.questions ?? 0,
      parts: examSet.parts.map((part) => ({
        id: part.id,
        examSetId: part.examSetId,
        code: part.code,
        title: part.title,
        position: part.position,
        settings: version?.parts.find((versionPart) => versionPart.partId === part.id)?.metadataSnapshot ?? null,
      })),
    };
  });
  return { products: entries.map((entry) => entry.product), examSets };
}

async function writeCatalogEntry(value: unknown, create: boolean) {
  const data = parseAdminCatalogWrite(value);
  return webbPrisma.$transaction(async (tx) => {
    const [existingProduct, existingOffer, existingSet, existingBinding] = await Promise.all([
      tx.webbProduct.findUnique({ where: { id: data.identity.productId }, select: { id: true } }),
      tx.webbOffer.findUnique({ where: { id: data.identity.offerId }, select: { id: true, productId: true } }),
      tx.webbExamSet.findUnique({ where: { id: data.identity.examSetId }, select: { id: true } }),
      tx.webbOfferSet.findUnique({ where: { offerId_examSetId: { offerId: data.identity.offerId, examSetId: data.identity.examSetId } }, select: { offerId: true } }),
    ]);
    if (create && (existingProduct || existingOffer || existingBinding)) throw new Error("WEBB_CATALOG_ENTRY_EXISTS");
    if (!create && (!existingProduct || !existingOffer || existingOffer.productId !== existingProduct.id || !existingSet || !existingBinding)) {
      throw new Error("WEBB_CATALOG_ENTRY_NOT_FOUND");
    }

    const family = data.examSet.familyId
      ? await tx.webbExamFamily.findUnique({ where: { id: data.examSet.familyId }, select: { id: true } })
      : null;
    const subject = data.examSet.subjectId
      ? await tx.webbSubject.findUnique({ where: { id: data.examSet.subjectId }, select: { id: true, familyId: true } })
      : null;
    if ((data.examSet.familyId && !family) || (data.examSet.subjectId && !subject)) throw new Error("WEBB_CATALOG_HIERARCHY_NOT_FOUND");
    const effectiveSet = existingSet;
    if (effectiveSet) {
      const parts = await tx.webbExamPart.findMany({ where: { examSetId: effectiveSet.id }, select: { id: true, code: true } });
      if (data.offer.requiredParts.some((required) => !parts.some((part) => part.id === required || part.code === required))) {
        throw new Error("WEBB_CATALOG_REQUIRED_PART_NOT_FOUND");
      }
    } else if (data.offer.requiredParts.length) {
      throw new Error("WEBB_CATALOG_REQUIRED_PART_NOT_FOUND");
    }

    if (existingOffer) {
      await tx.webbProduct.update({
        where: { id: data.identity.productId },
        data: { name: data.product.name, description: data.product.description, isTrial: data.product.isTrial, isOnSale: data.product.isOnSale },
      });
      await tx.webbOffer.update({
        where: { id: data.identity.offerId },
        data: {
          name: data.offer.name,
          description: data.offer.description,
          price: data.offer.price,
          payPrice: data.offer.payPrice,
          status: data.offer.status,
          requiredParts: data.offer.requiredParts as Prisma.InputJsonValue,
        },
      });
      await tx.webbExamSet.update({ where: { id: data.identity.examSetId }, data: {
        isActive: true,
        legacyVersionLabel: data.examSet.legacyVersionLabel,
        familyId: data.examSet.familyId,
        subjectId: data.examSet.subjectId,
        position: data.examSet.position,
      } });
      await tx.webbOfferSet.update({
        where: { offerId_examSetId: { offerId: data.identity.offerId, examSetId: data.identity.examSetId } },
        data: { position: data.binding.position },
      });
    } else {
      await tx.webbProduct.create({ data: { id: data.identity.productId, ...data.product, isActive: true, isPublished: false } });
      await tx.webbOffer.create({
        data: {
          id: data.identity.offerId,
          productId: data.identity.productId,
          ...data.offer,
          requiredParts: data.offer.requiredParts as Prisma.InputJsonValue,
        },
      });
      if (!existingSet) await tx.webbExamSet.create({
        data: { id: data.identity.examSetId, ...data.examSet, isActive: true },
      });
      await tx.webbOfferSet.create({
        data: {
          offerId: data.identity.offerId,
          examSetId: data.identity.examSetId,
          examVersionId: data.binding.examVersionId,
          versionBindingStatus: data.binding.versionBindingStatus,
          position: data.binding.position,
        },
      });
    }
    return {
      ok: true,
      data: {
        products: [{
          id: data.identity.productId,
          name: data.offer.name,
          parts: partLabel(data.offer.requiredParts),
          price: data.offer.price,
          payPrice: data.offer.payPrice,
          status: data.product.isOnSale && data.offer.status === "ACTIVE" ? "เปิดขาย" as const : "ปิดขาย" as const,
          version: data.examSet.legacyVersionLabel,
          trial: data.product.isTrial,
          contentStatus: "Draft" as const,
          sectionIds: data.offer.requiredParts,
          offerId: data.identity.offerId,
          examSetId: data.identity.examSetId,
          examSetName: data.examSet.name,
        }],
        examSets: [{
          id: data.identity.examSetId,
          productId: data.identity.productId,
          name: data.examSet.name,
          version: data.examSet.legacyVersionLabel,
          contentStatus: "Draft" as const,
          questionCount: 0,
        }],
      },
    };
  }, { isolationLevel: "Serializable" });
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const parsed = catalogQuerySchema.safeParse({
    productId: params.get("productId") ?? undefined,
    offerId: params.get("offerId") ?? undefined,
    examSetId: params.get("examSetId") ?? undefined,
    subjectId: params.get("subjectId") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid catalog filters" }, { status: 400 });
  try {
    return Response.json({ ok: true, data: await readCatalog(parsed.data) });
  } catch {
    return Response.json({ ok: false, error: "WebB catalog store unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.create");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const body = await request.json();
    const result = await writeCatalogEntry(body, true);
    return Response.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof Error && error.message === "WEBB_CATALOG_ENTRY_EXISTS") return Response.json({ ok: false, error: "Catalog identity already exists" }, { status: 409 });
    if (error instanceof Error && error.message === "WEBB_CATALOG_HIERARCHY_NOT_FOUND") return Response.json({ ok: false, error: "Catalog family or subject does not exist" }, { status: 422 });
    if (error instanceof Error && error.message === "WEBB_CATALOG_REQUIRED_PART_NOT_FOUND") return Response.json({ ok: false, error: "Required part does not belong to this Exam Set" }, { status: 422 });
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) return Response.json({ ok: false, error: "Catalog identity conflicts with an existing record; reload and retry" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to create WebB catalog entry" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const body = await request.json();
    const result = await writeCatalogEntry(body, false);
    return Response.json(result);
  } catch (error) {
    if (error instanceof SyntaxError) return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof Error && error.message === "WEBB_CATALOG_ENTRY_NOT_FOUND") return Response.json({ ok: false, error: "Catalog entry does not exist" }, { status: 404 });
    if (error instanceof Error && error.message === "WEBB_CATALOG_HIERARCHY_NOT_FOUND") return Response.json({ ok: false, error: "Catalog family or subject does not exist" }, { status: 422 });
    if (error instanceof Error && error.message === "WEBB_CATALOG_REQUIRED_PART_NOT_FOUND") return Response.json({ ok: false, error: "Required part does not belong to this Exam Set" }, { status: 422 });
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) return Response.json({ ok: false, error: "Catalog identity conflicts with an existing record; reload and retry" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to update WebB catalog entry" }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = z.object({
    productId: z.string().trim().min(1).max(128),
    offerId: z.string().trim().min(1).max(128),
    examSetId: z.string().trim().min(1).max(128),
  }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูลแพ็กเกตที่ต้องการลบไม่ถูกต้อง" }, { status: 400 });
  const { productId, offerId, examSetId } = parsed.data;

  try {
    await webbPrisma.$transaction(async (tx) => {
      const binding = await tx.webbOfferSet.findUnique({
        where: { offerId_examSetId: { offerId, examSetId } },
        select: { offer: { select: { id: true, productId: true } } },
      });
      if (!binding || binding.offer.productId !== productId) throw new Error("WEBB_CATALOG_ENTRY_NOT_FOUND");

      const [purchaseCount, orderItemCount, bundleCount] = await Promise.all([
        tx.webbPurchase.count({ where: { OR: [{ offerId }, { productId }] } }),
        tx.webbOrderItem.count({ where: { OR: [{ offerId }, { productId }] } }),
        tx.webbOrderBundle.count({ where: { offerId } }),
      ]);
      if (purchaseCount + orderItemCount + bundleCount > 0) throw new Error("WEBB_CATALOG_ENTRY_HAS_SALE_HISTORY");

      const remainingBindings = await tx.webbOfferSet.count({ where: { offerId, examSetId: { not: examSetId } } });
      await tx.webbOfferSet.delete({ where: { offerId_examSetId: { offerId, examSetId } } });
      if (remainingBindings === 0) {
        await tx.webbOffer.delete({ where: { id: offerId } });
        const remainingOffers = await tx.webbOffer.count({ where: { productId } });
        if (remainingOffers === 0) await tx.webbProduct.delete({ where: { id: productId } });
      }
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Deleted WebB Catalog Offer", target: `${offerId}:${examSetId}`,
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { productId, offerId, examSetId } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_CATALOG_ENTRY_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบแพ็กเกตในชุดสอบนี้" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_CATALOG_ENTRY_HAS_SALE_HISTORY") {
      return Response.json({ ok: false, error: "ลบแพ็กเกตไม่ได้ เพราะมี Order, Purchase หรือ Bundle อ้างอิงอยู่ กรุณาไปที่คำสั่งซื้อและชำระเงินเพื่อตรวจรายการ และปิดการขายแพ็กเกตแทนการลบประวัติ" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2003" || error.code === "P2025" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ลบแพ็กเกตไม่ได้ เพราะยังมีข้อมูลอ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > สินค้าและแพ็กเกตหรือคำสั่งซื้อและชำระเงินเพื่อตรวจรายการก่อน แล้วปิดการขายแทนการลบ" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบแพ็กเกตไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
