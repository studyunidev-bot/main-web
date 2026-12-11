import type { CatalogFamily, CatalogSet, CatalogStatus } from "../webb-exam-catalog-data";
import type { AdminTaxonomyNode } from "./webb-admin-api";
import type { DemoExamPart, DemoExamSet, DemoProduct } from "./admin-domain-types";
import type { CatalogPartSettings } from "../webb-exam-catalog-data";

type CatalogProductRow = DemoProduct & {
  requiredPartIds?: string[];
};
type CatalogSetRow = DemoExamSet & {
  subjectId?: string | null;
  familyId?: string | null;
  position?: number;
  parts?: (DemoExamPart & { settings?: Record<string, unknown> | null; summary?: { status: string; questionCount: number | null; pdf: string } })[];
};

export type CatalogProjectionResult =
  | { ok: true; data: CatalogFamily[] }
  | { ok: false; error: string };

const sortByPosition = <T extends { position?: number; name?: string }>(rows: T[]) =>
  [...rows].sort((left, right) =>
    (left.position ?? 0) - (right.position ?? 0) ||
    (left.name ?? "").localeCompare(right.name ?? ""),
  );
const sortByOfferPosition = <T extends { offerPosition?: number; name?: string }>(rows: T[]) =>
  [...rows].sort((left, right) =>
    (left.offerPosition ?? 0) - (right.offerPosition ?? 0) ||
    (left.name ?? "").localeCompare(right.name ?? ""),
  );

function readPartSettings(value: unknown, setId: string, partId: string): CatalogPartSettings | null {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Catalog set ${setId} part ${partId} has invalid persisted settings`);
  }
  const row = value as Record<string, unknown>;
  const settings: CatalogPartSettings = {};
  for (const key of ["questionCount", "durationMinutes", "choiceCount", "scoreMaximum"] as const) {
    const field = row[key];
    if (field === undefined) continue;
    if (!Number.isInteger(field) || Number(field) < 1) {
      throw new Error(`Catalog set ${setId} part ${partId} has invalid ${key}`);
    }
    settings[key] = Number(field);
  }
  for (const key of ["examFileName", "answerFileName", "examPdfUrl"] as const) {
    const field = row[key];
    if (field === undefined) continue;
    if (typeof field !== "string") throw new Error(`Catalog set ${setId} part ${partId} has invalid ${key}`);
    settings[key] = field;
  }
  if (row.contentStatus !== undefined) {
    if (!["Draft", "รอตรวจ", "เผยแพร่"].includes(String(row.contentStatus))) {
      throw new Error(`Catalog set ${setId} part ${partId} has invalid contentStatus`);
    }
    settings.contentStatus = row.contentStatus as NonNullable<CatalogPartSettings["contentStatus"]>;
  }
  if (row.answers !== undefined) {
    if (!Array.isArray(row.answers) || !row.answers.every((answer) =>
      Boolean(answer) && typeof answer === "object" && !Array.isArray(answer) &&
      typeof (answer as Record<string, unknown>).value === "string" &&
      typeof (answer as Record<string, unknown>).score === "number" &&
      Number.isFinite((answer as Record<string, unknown>).score),
    )) throw new Error(`Catalog set ${setId} part ${partId} has invalid answer settings`);
    settings.answers = row.answers.map((answer) => ({
      value: (answer as { value: string }).value,
      score: (answer as { score: number }).score,
    }));
  }
  return settings;
}

export function projectAdminCatalogFamilies(
  taxonomy: AdminTaxonomyNode[],
  products: CatalogProductRow[],
  examSets: CatalogSetRow[],
): CatalogProjectionResult {
  const families: CatalogFamily[] = [];

  for (const family of sortByPosition(taxonomy)) {
    const directSets = sortByPosition(examSets.filter((set) => set.familyId === family.id));
    const subjectIds = new Set((family.subjects ?? []).map((subject) => subject.id));
    const linkedSets = sortByPosition(examSets.filter((set) => set.subjectId && subjectIds.has(set.subjectId)));
    if (directSets.length && linkedSets.length) {
      return { ok: false, error: `Catalog family ${family.id} mixes direct and subject-linked sets` };
    }

    const ownedSets = [...directSets, ...linkedSets];
    const orphan = examSets.find((set) => !set.subjectId && !set.familyId);
    if (orphan) {
      return { ok: false, error: `Catalog set ${orphan.id} has no persisted family or subject relationship` };
    }

    const buildSet = (set: CatalogSetRow): CatalogSet => {
      const parts = sortByPosition(set.parts ?? []);
      const partSettings = Object.fromEntries(parts.flatMap((part) => {
        const settings = readPartSettings(part.settings, set.id, part.id);
        return settings ? [[part.title || part.code, settings]] : [];
      }));
      const offers = sortByOfferPosition(products
        .filter((product) => product.examSetId === set.id)
      ).map((product) => {
          const requiredPartIds = product.requiredPartIds ?? product.sectionIds ?? [];
          const partLabels = requiredPartIds.map((partId) => {
            const part = parts.find((candidate) => candidate.id === partId || candidate.code === partId);
            return part?.title ?? part?.code ?? partId;
          });
          return {
            id: product.offerId || product.id,
            productId: product.id,
            name: product.name,
            price: product.price,
            payPrice: product.payPrice,
            status: (product.offerStatus
              ? product.offerStatus === "ACTIVE" ? "open" : "draft"
              : product.status === "เปิดขาย" ? "open" : "draft") as CatalogStatus,
            parts: partLabels,
            partIds: requiredPartIds,
            ...(product.productOnSale !== undefined ? { productOnSale: product.productOnSale } : {}),
            saleReadiness: product.saleReadiness,
          };
        });
      return {
        id: set.id,
        name: set.name,
        parts: parts.map((part) => part.title || part.code),
        partSummaries: Object.fromEntries(parts.filter((part) => part.summary).map((part) => [part.title || part.code, part.summary!])),
        partRefs: parts.map((part) => ({ id: part.id, code: part.code, title: part.title, position: part.position })),
        offers,
        ...(Object.keys(partSettings).length ? { partSettings } : {}),
      };
    };

    const groupNames = new Map((family.groups ?? []).map((group) => [group.id, group.name]));
    const subjects = sortByPosition(family.subjects ?? []).map((subject) => ({
      id: subject.id,
      name: subject.name,
      ...(subject.subjectGroupId && groupNames.has(subject.subjectGroupId)
        ? { groupName: groupNames.get(subject.subjectGroupId)! }
        : {}),
      sets: linkedSets.filter((set) => set.subjectId === subject.id).map(buildSet),
    }));
    const description = family.description ?? "";
    families.push({
      id: family.id,
      code: family.code,
      position: family.position,
      visibility: family.visibility,
      name: family.name,
      description,
      homeSubtitle: family.homeSubtitle ?? "",
      homeActive: family.visibility === "AVAILABLE",
      ...(family.homeCoverImage ? { homeCoverImage: family.homeCoverImage } : {}),
      detailDescription: description,
      flow: subjects.length ? "subject-first" : "set-first",
      status: (family.visibility === "AVAILABLE" ? "open" : "draft") as CatalogStatus,
      subjects,
      sets: directSets.map(buildSet),
    });
    if (subjects.length && directSets.length) {
      return { ok: false, error: `Catalog family ${family.id} mixes direct and subject-linked sets` };
    }
    if (ownedSets.some((set) => !set.subjectId && set.familyId !== family.id)) {
      const invalid = ownedSets.find((set) => !set.subjectId && set.familyId !== family.id)!;
      return { ok: false, error: `Catalog set ${invalid.id} family relationship is invalid` };
    }
  }

  return { ok: true, data: families };
}
