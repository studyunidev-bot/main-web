import { Prisma } from "@prisma/client";
import { resolveExamFamilyDescription } from "@/components/webb/admin/official-exam-family-blueprints";
import { webbPrisma } from "@/server/webb/prisma";
import { readWebbCatalog } from "@/server/webb/catalog-service";
import { readDisabledExamPartIds, readOfferPartScope } from "@/server/webb/exam-part-availability";
import { resolveOfferPartIds } from "@/server/webb/exam-set-binding-parts";
import { PUBLIC_WEBB_FAMILY_VISIBILITY, publicWebbTutorProfile, toWebbPublicImageUrl } from "@/server/webb/public-images";
import { ALEVEL_DURATION_SETTING_KEY, displayQuestionCountInput, examFamilyDisplaySettingKey, paidDurationSettingKey, readPaidDurationSettings, resolvePaidDurationMinutes, subjectDisplayQuestionCountKey } from "@/server/webb/tgat-exam-settings";
import { readSubjectGroupRoots } from "@/server/webb/subject-group-root";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const familyCode = params.get("family")?.trim().toUpperCase();
    const tutorMode = params.get("includeTutors");
    const tutorNamesOnly = tutorMode === "names";
    const imageUrls = params.get("imageUrls") === "1";
    const families = await webbPrisma.webbExamFamily.findMany({
      omit: { homeCoverImage: tutorNamesOnly },
      where: {
        visibility: PUBLIC_WEBB_FAMILY_VISIBILITY,
        ...(familyCode ? { code: { equals: familyCode, mode: "insensitive" } } : {}),
      },
      orderBy: [{ position: "asc" }, { name: "asc" }],
      include: {
        directExamSets: {
          where: { isActive: true },
          orderBy: [{ position: "asc" }, { name: "asc" }],
          include: {
            parts: { orderBy: [{ position: "asc" }, { title: "asc" }] },
            offers: {
              where: { offer: { product: { isTrial: false } } },
              orderBy: { position: "asc" },
              include: { offer: { include: { product: { select: { isActive: true, isPublished: true, isOnSale: true } } } } },
            },
          },
        },
        subjects: {
          where: { visibility: PUBLIC_WEBB_FAMILY_VISIBILITY, OR: [
            { subjectGroupId: null }, { subjectGroup: { visibility: PUBLIC_WEBB_FAMILY_VISIBILITY } },
          ] },
          orderBy: [{ position: "asc" }, { name: "asc" }],
          include: {
            subjectGroup: { select: { id: true, code: true, name: true, position: true } },
            examSets: {
              where: { isActive: true },
              orderBy: [{ position: "asc" }, { name: "asc" }],
              include: {
                parts: { orderBy: [{ position: "asc" }, { title: "asc" }] },
                offers: {
                  where: { offer: { product: { isTrial: false } } },
                  orderBy: { position: "asc" },
                  include: { offer: { include: { product: { select: { isActive: true, isPublished: true, isOnSale: true } } } } },
                },
              },
            },
          },
        },
      },
    });

    const groupRoots = await readSubjectGroupRoots(webbPrisma, families.filter((family) => family.code.toUpperCase() === "TPAT")
      .flatMap((family) => family.subjects.flatMap((subject) => subject.subjectGroupId ? [subject.subjectGroupId] : [])));
    const sets = families.flatMap((family) => family.code.toUpperCase() === "TGAT"
      ? family.directExamSets
      : family.subjects.flatMap((subject) => subject.examSets));
    const disabledParts = await readDisabledExamPartIds(webbPrisma);
    const tutorKeys = tutorMode === "0" ? [] : [...new Set(sets.flatMap((set) => set.parts
      .filter((part) => !disabledParts.has(part.id)).map((part) => `exam-part-tutor:v1:${part.id}`)))];
    const settings = tutorKeys.length === 0 ? [] : tutorNamesOnly
      ? await webbPrisma.$queryRaw<{ settingKey: string; value: unknown }[]>`
          SELECT "settingKey", jsonb_build_object('tutor', value->'tutor', 'image', '', 'bullets', value->'bullets') AS value
          FROM "webb_system_settings"
          WHERE "settingKey" IN (${Prisma.join(tutorKeys)}) AND jsonb_typeof(value->'image') = 'string'
        `
      : await webbPrisma.webbSystemSetting.findMany({
          where: { settingKey: { in: tutorKeys } }, select: { settingKey: true, value: true },
        });
    const subjectCountKeys = new Map(families.flatMap((family) => ["TPAT", "NETSAT"].includes(family.code.toUpperCase())
      ? family.subjects.map(({ id }) => [id, subjectDisplayQuestionCountKey(id)] as const) : []));
    const displaySettings = await webbPrisma.webbSystemSetting.findMany({
      where: { settingKey: { in: [...families.map(examFamilyDisplaySettingKey), ...subjectCountKeys.values()] } },
      select: { settingKey: true, value: true },
    });
    const displays = new Map(displaySettings.map((setting) => [setting.settingKey, setting.value]));
    const durationSettings = await readPaidDurationSettings(webbPrisma, families.flatMap((family) => [
      { family }, ...family.subjects.map((subject) => ({ subject: { ...subject, family } })),
    ]));
    const tutorsByPart = new Map(settings.map((setting) => [setting.settingKey.slice("exam-part-tutor:v1:".length), setting.value]));
    const catalog = await readWebbCatalog(webbPrisma, disabledParts);
    const saleableSetIds = new Set(catalog.data.filter((entry) => entry.readiness.purchasable).map((entry) => entry.examSet.id));
    const saleableOfferIds = new Set(catalog.data.filter((entry) => entry.readiness.purchasable).map((entry) => entry.offer.id));
    const priceBySet = new Map<string, number>();
    for (const entry of catalog.data) {
      if (!entry.readiness.purchasable) continue;
      const current = priceBySet.get(entry.examSet.id);
      if (current === undefined || entry.offer.payPrice < current) priceBySet.set(entry.examSet.id, entry.offer.payPrice);
    }

    return Response.json({ ok: true, data: families.map((family) => {
      const familySets = (family.code.toUpperCase() === "TGAT"
        ? family.directExamSets.map((set) => ({ ...set, subjectName: null, subjectGroupName: null, subjectGroupId: null }))
        : family.subjects.flatMap((subject) => subject.examSets.map((set) => ({
          ...set,
          subjectName: subject.name,
          subjectGroupName: subject.subjectGroup?.name ?? null,
          subjectGroupId: subject.subjectGroupId,
        })))).map((set) => ({
          ...set,
          offers: set.offers.filter(({ offer }) => !readOfferPartScope(offer.requiredParts, set.parts, disabledParts).allDisabled),
          parts: set.parts.filter((part) => !disabledParts.has(part.id)),
        }));
      return {
        id: family.id,
        code: family.code,
        name: family.name,
        homeSubtitle: family.homeSubtitle ?? "",
        description: resolveExamFamilyDescription(family.code, family.description) ?? "",
        homeCoverImage: tutorNamesOnly ? "" : imageUrls
          ? toWebbPublicImageUrl(family.homeCoverImage ?? "", "family", family.id) : family.homeCoverImage ?? "",
        position: family.position,
        ...(paidDurationSettingKey({ family }) === ALEVEL_DURATION_SETTING_KEY ? {
          durationMinutes: resolvePaidDurationMinutes({ family, durationMinutes: null }, durationSettings),
        } : {}),
        purchaseDisplay: (() => {
          const value = displays.get(examFamilyDisplaySettingKey(family));
          if (!value || typeof value !== "object" || Array.isArray(value)) return null;
          const display = value as Record<string, unknown>;
          return Number.isInteger(display.questionCount) && Number(display.questionCount) > 0
            ? { durationMinutes: Number.isInteger(display.durationMinutes) && Number(display.durationMinutes) > 0 ? Number(display.durationMinutes) : null,
              questionCount: Number(display.questionCount) } : null;
        })(),
        subjects: family.subjects.map((subject) => {
          const group = subject.subjectGroup;
          const rootSubjectId = group && groupRoots.get(group.id);
          const scope = { subject: { ...subject, family }, durationMinutes: null };
          const questionCountKey = subjectCountKeys.get(subject.id);
          return { id: subject.id, code: subject.code, name: subject.name,
            ...(family.code.toUpperCase() !== "TGAT" && paidDurationSettingKey(scope) ? { durationMinutes: resolvePaidDurationMinutes(scope, durationSettings) } : {}),
            ...(questionCountKey ? { questionCount: displayQuestionCountInput.safeParse(displays.get(questionCountKey)).data ?? null } : {}),
            group: rootSubjectId ? { ...group!, rootSubjectId } : group };
        }),
        saleOpenSetCount: familySets.filter((set) => set.offers.some(({ offer }) => offer.product.isOnSale && offer.status === "ACTIVE")).length,
        saleAvailable: familySets.some((set) => saleableSetIds.has(set.id)),
        sets: familySets.map((set) => ({
          id: set.id,
          code: set.code,
          name: set.name,
          position: set.position,
          subjectId: set.subjectId,
          subjectName: set.subjectName,
          subjectGroupName: set.subjectGroupName,
          saleOpen: set.offers.some(({ offer }) => offer.product.isOnSale && offer.status === "ACTIVE"),
          saleAvailable: saleableSetIds.has(set.id),
          durationMinutes: resolvePaidDurationMinutes({ family, durationMinutes: set.durationMinutes,
            subject: set.subjectId ? { id: set.subjectId, subjectGroupId: set.subjectGroupId, family } : null }, durationSettings),
          price: priceBySet.get(set.id) ?? null,
          packages: set.offers.map(({ offer }) => ({
            id: offer.id,
            code: offer.code,
            name: offer.name,
            description: offer.description ?? "",
            price: offer.payPrice === null ? Number(offer.price) : Number(offer.payPrice),
            saleOpen: offer.product.isOnSale && offer.status === "ACTIVE",
            saleAvailable: saleableOfferIds.has(offer.id),
            parts: resolveOfferPartIds(offer.requiredParts, set.parts)
              .flatMap((partId) => set.parts.filter((part) => part.id === partId).map((part) => part.title)),
          })),
          parts: set.parts.flatMap((part) => {
            const tutor = publicWebbTutorProfile(tutorsByPart.get(part.id), part);
            if (tutor && imageUrls) tutor.image = toWebbPublicImageUrl(tutor.image, "tutor", part.id);
            return [{ id: part.id, title: part.title, position: part.position, tutor }];
          }),
        })),
      };
    }) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB home catalog is unavailable" }, {
      status: 503, headers: { "Cache-Control": "private, no-store" },
    });
  }
}
