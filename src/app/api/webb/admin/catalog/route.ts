import { adminExamPartDraftKey, validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";
import { draftExamPdfKey, parseDraftExamPdf } from "@/server/webb/exam-draft-pdf";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { parseAdminCatalogWrite } from "@/server/webb/admin-catalog-contract";
import { projectPersistedCatalogAnswers } from "@/server/webb/admin-catalog-answer-projection";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { EXAM_SET_TIME_WARNING_SETTING_PREFIX, examSetTimeWarningSettingKey, resolveExamTimeWarningMinutes } from "@/server/webb/exam-duration-contract";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { projectAdminPartSummary } from "@/server/webb/admin-part-summary";
import { resolveSetOfferPayPrice, selectPrimarySetOffer } from "@/server/webb/primary-set-offer";
import { readWebbCatalog } from "@/server/webb/catalog-service";
import { readDisabledExamPartIds, readOfferPartScope } from "@/server/webb/exam-part-availability";
import { ALEVEL_DURATION_SETTING_KEY, examFamilyRelations, projectAdminExamSetTiming, SUBJECT_DURATION_SETTING_PREFIX, TGAT_DISPLAY_SETTING_KEY } from "@/server/webb/tgat-exam-settings";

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
  const [products, persistedSets, systemSettings, disabledParts] = await Promise.all([
    webbPrisma.webbProduct.findMany({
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
                      include: {
                        _count: { select: { questions: true } },
                        parts: { orderBy: { position: "asc" } },
                        artifacts: true,
                      },
                    },
                    _count: {
                      select: {
                        parts: true,
                        versions: true,
                        purchases: true,
                        orderItems: true,
                        offers: true,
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
    }),
    webbPrisma.webbExamSet.findMany({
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
        ...examFamilyRelations,
        parts: { orderBy: { position: "asc" } },
        versions: {
          orderBy: { revision: "desc" },
          include: {
            _count: { select: { questions: true } },
            parts: { orderBy: { position: "asc" } },
            artifacts: true,
          },
        },
        offers: {
          orderBy: { position: "asc" },
          select: {
            offerId: true,
            examVersionId: true,
            versionBindingStatus: true,
            offer: { select: {
              productId: true,
              requiredParts: true,
              status: true,
              product: { select: { isTrial: true } },
              _count: { select: { examSets: true } },
            } },
          },
        },
        _count: {
          select: {
            parts: true,
            versions: true,
            purchases: true,
            orderItems: true,
            offers: true,
          },
        },
      },
      orderBy: [{ position: "asc" }, { name: "asc" }],
    }),
    webbPrisma.webbSystemSetting.findMany({
      where: { OR: [
        { settingKey: { startsWith: "exam-part-settings:" } },
        { settingKey: { startsWith: "exam-part-draft:" } },
        { settingKey: { startsWith: "exam-part-draft-pdf:" } },
        { settingKey: { startsWith: EXAM_SET_TIME_WARNING_SETTING_PREFIX } },
        { settingKey: TGAT_DISPLAY_SETTING_KEY },
        { settingKey: ALEVEL_DURATION_SETTING_KEY },
        { settingKey: { startsWith: SUBJECT_DURATION_SETTING_PREFIX } },
      ] },
      select: { settingKey: true, value: true },
    }),
    readDisabledExamPartIds(webbPrisma),
  ]);

  const systemSettingsMap = new Map(
    systemSettings.map((item) => [item.settingKey, item.value as Record<string, unknown>]),
  );
  const setTimings = new Map(persistedSets.map((set) => [set.id, projectAdminExamSetTiming(set, systemSettingsMap)]));
  const summarizePart = (set: { id: string; versions: Parameters<typeof projectAdminPartSummary>[0] }, part: { id: string; code: string }) => {
    const summary = projectAdminPartSummary(set.versions, part);
    const draft = validateAdminExamPartSettings(systemSettingsMap.get(adminExamPartDraftKey(set.id, part.id)));
    if (!draft) return summary;
    const draftPdf = parseDraftExamPdf(systemSettingsMap.get(draftExamPdfKey(set.id, part.id)), part.id);
    return { ...summary, status: "Draft", questionCount: draft.questionCount, pdf: draftPdf ? "มี PDF" : summary.pdf };
  };
  const primaryOffers = new Map(persistedSets.map((set) => {
    const paidBindings = set.offers.filter((binding) => !binding.offer.product.isTrial);
    const primary = selectPrimarySetOffer(paidBindings.map((binding) => ({
      offerId: binding.offerId,
      setCount: binding.offer._count.examSets,
      status: binding.offer.status,
      requiredParts: binding.offer.requiredParts,
      boundToVersion: binding.versionBindingStatus === "KNOWN" && !!binding.examVersionId,
    })), set.parts);
    const trialOnly = primary.state === "missing" && set.offers.some((binding) => binding.offer.product.isTrial && binding.offer.status !== "RETIRED");
    return [set.id, trialOnly ? { state: "trial" as const } : primary] as const;
  }));

  const resolvePartSettings = (
    examSet: {
      id: string;
      versions: {
        id: string;
        parts: { id: string; partId: string; partCodeSnapshot: string; contentMode: string; metadataSnapshot: unknown }[];
        artifacts: { partId: string | null; versionPartId: string | null; artifactId: string }[];
      }[];
    },
    part: { id: string; code: string; title: string },
  ) => {
    const partVersion = examSet.versions.find((v) =>
      v.parts.some((p) => p.partId === part.id || p.partCodeSnapshot === part.code),
    );
    const versionPart = partVersion?.parts.find((p) => p.partId === part.id || p.partCodeSnapshot === part.code);
    const artifact = versionPart?.contentMode === "STRUCTURED"
      ? undefined
      : (partVersion?.artifacts ?? examSet.versions.flatMap((v) => v.artifacts))
          .find((a) => a.partId === part.id || (versionPart && a.versionPartId === versionPart.id));

    const stored = systemSettingsMap.get(`exam-part-settings:${examSet.id}:${part.id}`)
      || systemSettingsMap.get(`exam-part-settings:${examSet.id}:${part.code}`)
      || (part.code ? systemSettingsMap.get(`exam-part-settings:${examSet.id}:${part.code.toLowerCase()}-part`) : undefined);
    const raw = ((stored ?? (versionPart?.metadataSnapshot as Record<string, unknown> | null) ?? null)) as Record<string, unknown> | null;
    if (!raw && !artifact) return null;
    const versionSettings = validateAdminExamPartSettings(versionPart?.metadataSnapshot);

    const questionCount = typeof raw?.questionCount === "number" && raw.questionCount > 0
      ? raw.questionCount
      : (Array.isArray(raw?.answers) && raw.answers.length > 0 ? raw.answers.length : 60);
    const questionStart = typeof raw?.questionStart === "number" && raw.questionStart > 0 ? raw.questionStart : 1;
    const scoreMaximum = typeof raw?.scoreMaximum === "number" && raw.scoreMaximum > 0 ? raw.scoreMaximum : 100;
    const durationMinutes = typeof raw?.durationMinutes === "number" && raw.durationMinutes > 0 ? raw.durationMinutes : 60;
    const choiceCount = typeof raw?.choiceCount === "number" && raw.choiceCount >= 2 ? raw.choiceCount : 4;
    const responseMode = raw?.responseMode || "single";
    const examFileName = artifact ? `${part.code}.pdf` : (typeof raw?.examFileName === "string" ? raw.examFileName : "");
    const targetVersionId = (artifact as { examVersionId?: string } | undefined)?.examVersionId || partVersion?.id;
    const examPdfUrl = artifact && targetVersionId
      ? `/api/webb/exam/artifacts?examVersionId=${encodeURIComponent(targetVersionId)}&artifactId=${encodeURIComponent(artifact.artifactId)}`
      : "";
    const answers = projectPersistedCatalogAnswers(raw?.answers, questionCount);

    return {
      ...(raw ?? {}),
      hideMultipleAnswerLabels: versionPart?.contentMode === "PDF" && artifact && versionSettings?.hideMultipleAnswerLabels ? true : undefined,
      scoringProfile: versionSettings?.scoringProfile,
      categoryScoring: versionSettings?.categoryScoring,
      questionCount,
      questionStart,
      scoreMaximum,
      durationMinutes,
      choiceCount,
      responseMode,
      ...(examFileName ? { examFileName } : {}),
      ...(examPdfUrl ? { examPdfUrl } : {}),
      ...(answers.length > 0 ? { answers } : {}),
    };
  };

  const projectPublishedPreviewParts = (binding: {
    examVersionId: string | null;
    versionBindingStatus: string;
    examSet: {
      id: string;
      versions: (typeof persistedSets)[number]["versions"];
    };
  }) => {
    if (binding.versionBindingStatus !== "KNOWN" || !binding.examVersionId) return undefined;
    const version = binding.examSet.versions.find((row) => row.id === binding.examVersionId && row.status === "PUBLISHED");
    if (!version) return undefined;
    return version.parts.map((part) => {
      const settings = validateAdminExamPartSettings(part.metadataSnapshot);
      const artifact = version.artifacts.find((item) => item.versionPartId === part.id && item.partId === part.partId);
      const examPdfUrl = part.contentMode === "PDF" && artifact
        ? `/api/webb/exam/artifacts?${new URLSearchParams({ examVersionId: version.id, artifactId: artifact.artifactId })}`
        : "";
      return {
        id: part.partId, examSetId: binding.examSet.id, code: part.partCodeSnapshot,
        title: part.titleSnapshot, position: part.position,
        settings: settings ? { ...settings, examPdfUrl, hideMultipleAnswerLabels: Boolean(examPdfUrl) && settings.hideMultipleAnswerLabels === true } : null,
      };
    });
  };

  const requestedOfferIds = new Set(products.filter((product) => !product.isTrial && product.isOnSale)
    .flatMap((product) => product.offers.filter((offer) => offer.status === "ACTIVE").map((offer) => offer.id)));
  const saleRows = requestedOfferIds.size
    ? (await readWebbCatalog(webbPrisma, disabledParts, { adminOfferIds: requestedOfferIds })).data
    : [];
  const saleByBinding = new Map(saleRows.map((row) => [`${row.offer.id}:${row.examSet.id}`, row.readiness]));

  const entries = products.flatMap((product) =>
    product.offers.flatMap((offer) => offer.examSets.map((binding) => {
      const requiredParts = Array.isArray(offer.requiredParts)
        ? offer.requiredParts.filter((part): part is string => typeof part === "string")
        : [];
      const requiredPartIds = requiredParts.map((required) =>
        binding.examSet.parts.find((part) => part.id === required || part.code === required)?.id ?? required,
      );
      const version = binding.examSet.versions.find((v) =>
        requiredPartIds.length > 0
          ? requiredPartIds.every((reqId) => v.parts.some((p) => p.partId === reqId || p.partCodeSnapshot === reqId))
          : true,
      ) ?? binding.examSet.versions[0];
      const primary = primaryOffers.get(binding.examSet.id);
      const publishedPreviewParts = filters.examSetId && primary?.state === "selected" && primary.offerId === offer.id
        ? projectPublishedPreviewParts(binding) : undefined;
      const contentStatus = version?.status === "PUBLISHED"
        ? "เผยแพร่"
        : version?.status === "IN_REVIEW" ? "รอตรวจ" : "Draft";
      const sale = saleByBinding.get(`${offer.id}:${binding.examSetId}`);
      const saleReadiness = sale ? { purchasable: sale.purchasable, reasons: sale.reasons }
        : { purchasable: false, reasons: [requestedOfferIds.has(offer.id) ? "แพ็กเกจนี้ยังไม่อยู่ในรายการซื้อ" : "แพ็กเกจยังปิดขาย"] };
      return {
        product: {
          id: product.id,
          name: offer.name,
          parts: partLabel(requiredParts),
          price: Number(offer.price),
          payPrice: resolveSetOfferPayPrice(Number(offer.price), offer.payPrice === null ? null : Number(offer.payPrice)),
          status: product.isOnSale && offer.status === "ACTIVE" ? "เปิดขาย" as const : "ปิดขาย" as const,
          productOnSale: product.isOnSale,
          saleBlockedByPart: readOfferPartScope(offer.requiredParts, binding.examSet.parts, disabledParts).allDisabled,
          ...(!product.isTrial ? { saleReadiness } : {}),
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
          primaryOffer: primary,
          ...(publishedPreviewParts ? { publishedPreviewParts } : {}),
          productId: product.id,
          name: binding.examSet.name,
          code: binding.examSet.code,
          isActive: binding.examSet.isActive,
          familyId: binding.examSet.familyId,
          subjectId: binding.examSet.subjectId,
          position: binding.examSet.position,
          durationMinutes: setTimings.get(binding.examSet.id)?.durationMinutes ?? binding.examSet.durationMinutes,
          ...setTimings.get(binding.examSet.id),
          warningMinutes: resolveExamTimeWarningMinutes(systemSettingsMap.get(examSetTimeWarningSettingKey(binding.examSet.id))),
          hasReferences: ((binding.examSet._count.parts + binding.examSet._count.versions + binding.examSet._count.purchases + binding.examSet._count.orderItems) > 0),
          referenceCounts: binding.examSet._count,
          version: version ? `Revision ${version.revision}` : binding.examSet.legacyVersionLabel ?? "Draft",
          contentStatus,
          questionCount: version?._count.questions ?? 0,
          parts: binding.examSet.parts.map((part) => ({
            id: part.id,
            examSetId: part.examSetId,
            code: part.code,
            title: part.title,
            position: part.position,
            settings: resolvePartSettings(binding.examSet, part),
            summary: summarizePart(binding.examSet, part),
          })),
        },
      };
    })),
  );
  const boundSetKeys = new Set<string>();
  const boundExamSets = entries.flatMap(({ examSet }) => {
    const key = `${examSet.id}:${examSet.productId}`;
    if (boundSetKeys.has(key)) return [];
    boundSetKeys.add(key);
    return [examSet];
  });
  const boundSetIds = new Set(boundExamSets.map((set) => set.id));
  const unboundExamSets = persistedSets
    .filter((examSet) => !boundSetIds.has(examSet.id))
    .map((examSet) => {
      const version = examSet.versions[0];
      return {
        id: examSet.id,
        primaryOffer: primaryOffers.get(examSet.id),
        ...(examSet.offers[0]?.offer.productId ? { productId: examSet.offers[0].offer.productId } : {}),
        name: examSet.name,
        code: examSet.code,
        isActive: examSet.isActive,
        familyId: examSet.familyId,
        subjectId: examSet.subjectId,
        position: examSet.position,
        ...projectAdminExamSetTiming(examSet, systemSettingsMap),
        warningMinutes: resolveExamTimeWarningMinutes(systemSettingsMap.get(examSetTimeWarningSettingKey(examSet.id))),
        hasReferences: ((examSet._count.parts + examSet._count.versions + examSet._count.purchases + examSet._count.orderItems) > 0),
        referenceCounts: examSet._count,
        version: version ? `Revision ${version.revision}` : examSet.legacyVersionLabel ?? "Draft",
        contentStatus: version?.status === "PUBLISHED" ? "เผยแพร่" as const : version?.status === "IN_REVIEW" ? "รอตรวจ" as const : "Draft" as const,
        questionCount: version?._count.questions ?? 0,
        parts: examSet.parts.map((part) => ({
          id: part.id,
          examSetId: part.examSetId,
          code: part.code,
          title: part.title,
          position: part.position,
          settings: resolvePartSettings(examSet, part),
          summary: summarizePart(examSet, part),
        })),
      };
    });
  return { products: entries.map((entry) => entry.product), examSets: [...boundExamSets, ...unboundExamSets] };
}

async function writeCatalogEntry(value: unknown, create: boolean) {
  const data = parseAdminCatalogWrite(value);
  return webbPrisma.$transaction(async (tx) => {
    const [existingProduct, existingOffer, existingSet, existingBinding] = await Promise.all([
      tx.webbProduct.findUnique({ where: { id: data.identity.productId }, select: { id: true, isTrial: true } }),
      tx.webbOffer.findUnique({ where: { id: data.identity.offerId }, select: { id: true, productId: true, status: true } }),
      tx.webbExamSet.findUnique({ where: { id: data.identity.examSetId }, select: { id: true } }),
      tx.webbOfferSet.findUnique({ where: { offerId_examSetId: { offerId: data.identity.offerId, examSetId: data.identity.examSetId } }, select: { offerId: true } }),
    ]);
    if (create && (existingOffer || existingBinding || (existingProduct && (!existingProduct.isTrial || !data.product.isTrial)))) throw new Error("WEBB_CATALOG_ENTRY_EXISTS");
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

    if (existingProduct?.isTrial && existingOffer && (existingOffer.status === "RETIRED" ||
      existingOffer.status !== data.offer.status || !data.product.isTrial)) {
      throw new Error("WEBB_CATALOG_TRIAL_STATUS");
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
      if (existingProduct) {
        if (!existingProduct.isTrial || !data.product.isTrial) throw new Error("WEBB_CATALOG_ENTRY_EXISTS");
      } else {
        await tx.webbProduct.create({ data: { id: data.identity.productId, ...data.product, isActive: true, isPublished: false } });
      }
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
    if (error instanceof Error && error.message === "WEBB_CATALOG_TRIAL_STATUS") {
      return Response.json({ ok: false, error: "เปลี่ยนสถานะชุดทดลองจากเมนูจัดการทดลองสอบ" }, { status: 409 });
    }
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
        select: { offer: { select: { id: true, productId: true, product: { select: { isTrial: true } } } } },
      });
      if (!binding || binding.offer.productId !== productId) throw new Error("WEBB_CATALOG_ENTRY_NOT_FOUND");
      if (binding.offer.product.isTrial) throw new Error("WEBB_CATALOG_TRIAL_DELETE");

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
    if (error instanceof Error && error.message === "WEBB_CATALOG_TRIAL_DELETE") {
      return Response.json({ ok: false, error: "ลบหรือเก็บชุดทดลองเข้าคลังจากเมนูจัดการทดลองสอบ" }, { status: 409 });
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
