import {
  LuChartNoAxesCombined,
  LuCirclePlay,
  LuFileText,
  LuKeyRound,
  LuLayoutDashboard,
  LuTag,
} from "react-icons/lu";
import type { AdminTaxonomyNode } from "./webb-admin-api";
import type { DemoProduct, DemoExamSet } from "./admin-domain-types";
import {
  type CatalogFamily,
  type CatalogFlow,
  type CatalogOffer,
  type CatalogPartSettings,
  type CatalogSet,
  type CatalogSubject,
} from "../webb-exam-catalog-data";
import type { TutorSubject } from "../webb-tutors";
import { SUBJECT_CATALOG_FAMILY_CODES } from "../catalog-family-list";

export type SetManagementTab =
  | "overview"
  | "content"
  | "offers"
  | "access"
  | "results"
  | "solutions";

export type ImagePreview = { src: string; alt: string; width: number; height: number };

export type PartModalState = {
  mode: "add" | "edit" | "manage";
  part?: string;
  name: string;
  questionCount: string;
  durationMinutes: string;
  choiceCount: string;
  scoreMaximum: string;
  examFileName: string;
  answerFileName: string;
  answers: { value: string; score: string }[];
  contentStatus: NonNullable<CatalogPartSettings["contentStatus"]>;
  tutorDraft?: TutorSubject;
  tutorId?: string;
  error?: string;
};

export type FamilyContentDraft = {
  id: string;
  dbId: string;
  isTgat: boolean;
  isAlevel: boolean;
  hasSeparateDuration: boolean;
  displayDuration: string;
  savedAlevelDuration?: string;
  displayCount: string;
  displayLoading: boolean;
  displayLoadError: boolean;
  displayConfigured: boolean;
  name: string;
  homeSubtitle: string;
  detailDescription: string;
  homeCoverImage: string;
  error?: string;
};

export function getTgatDefaultChoiceCount(part?: string) {
  const productId = part?.match(/^(TGAT[123])\b/i)?.[1].toLowerCase();
  return productId ? 4 : 1;
}

export function buildCatalogFamiliesFromApi(
  taxonomyNodes: AdminTaxonomyNode[],
  catalogData: { products: DemoProduct[]; examSets: DemoExamSet[] },
): CatalogFamily[] {
  const { products, examSets } = catalogData;

  const examSetMap = new Map<string, DemoExamSet>();
  for (const s of examSets) {
    const existing = examSetMap.get(s.id);
    if (!existing) {
      examSetMap.set(s.id, s);
    } else if ((!existing.parts || existing.parts.length === 0) && s.parts && s.parts.length > 0) {
      examSetMap.set(s.id, s);
    }
  }
  const uniqueExamSets = Array.from(examSetMap.values());

  return taxonomyNodes.map((famNode) => {
    const isSetFirst = famNode.code.toUpperCase() === "TGAT";
    const famId = famNode.code.toLowerCase();

    const mapSet = (s: DemoExamSet): CatalogSet => {
      const seenOfferIds = new Set<string>();
      const setOffers: CatalogOffer[] = products
        .filter((p) => p.examSetId === s.id)
        .filter((p) => {
          const offerKey = p.offerId || p.id;
          if (seenOfferIds.has(offerKey)) return false;
          seenOfferIds.add(offerKey);
          return true;
        })
        .map((p) => {
          const parts = (s.parts || [])
            .filter((part) => p.requiredPartIds?.includes(part.id) || p.sectionIds?.includes(part.code))
            .map((part) => part.title);
          return {
            id: p.offerId || p.id,
            productId: p.id,
            name: p.name,
            price: p.price,
            payPrice: p.payPrice,
            status: p.status === "เปิดขาย" ? "open" : "draft",
            parts: parts.length > 0 ? parts : (p.parts ? p.parts.split(" + ") : []),
            partIds: p.requiredPartIds,
            productOnSale: p.productOnSale ?? (p.status === "เปิดขาย"),
            saleBlockedByPart: p.saleBlockedByPart,
            saleReadiness: p.saleReadiness,
          };
        });

      const partSettings: Record<string, CatalogPartSettings> = {};
      for (const p of s.parts || []) {
        if (p.settings) {
          partSettings[p.title] = p.settings as CatalogPartSettings;
          partSettings[p.id] = p.settings as CatalogPartSettings;
          if (p.code) partSettings[p.code] = p.settings as CatalogPartSettings;
        }
      }

      const hasActiveOffers = setOffers.some((o) => o.parts.length > 0 || o.status === "open");
      const hasRefs = s.hasReferences ?? ((s.parts?.length ?? 0) > 0 || hasActiveOffers);

      return {
        id: s.id,
        primaryOffer: s.primaryOffer,
        code: s.code,
        name: s.name,
        isActive: s.isActive ?? true,
        hasReferences: hasRefs,
        referenceCounts: s.referenceCounts ?? {
          parts: s.parts?.length ?? 0,
          offers: setOffers.length,
          versions: 0,
          purchases: 0,
          orderItems: 0,
        },
        durationMinutes: s.durationMinutes,
        usesTgatDuration: s.usesTgatDuration,
        durationSource: s.durationSource,
        hasTgatDuration: s.hasTgatDuration,
        warningMinutes: s.warningMinutes,
        parts: (s.parts || []).map((p) => p.title),
        partSummaries: Object.fromEntries((s.parts || []).filter((p) => p.summary).map((p) => [p.title, p.summary!])),
        partRefs: (s.parts || []).map((p) => ({ id: p.id, code: p.code, title: p.title, position: p.position })),
        offers: setOffers,
        partSettings,
      };
    };

    if (isSetFirst) {
      const fSets = uniqueExamSets
        .filter((s) => s.familyId === famNode.id || s.id.startsWith("tgat-"))
        .map(mapSet);
      return {
        id: famId,
        dbId: famNode.id,
        code: famNode.code,
        position: famNode.position,
        visibility: famNode.visibility,
        name: famNode.name,
        description: famNode.description || "",
        homeSubtitle: famNode.homeSubtitle || "",
        homeActive: famNode.visibility === "AVAILABLE",
        homeCoverImage: famNode.homeCoverImage || undefined,
        detailDescription: famNode.description || "",
        flow: "set-first" as const,
        status: famNode.visibility === "AVAILABLE" ? ("open" as const) : ("draft" as const),
        subjects: [],
        sets: fSets,
      };
    }

    const subjectsList = famNode.subjects || [];
    const groups = new Map(famNode.groups?.map((group) => [group.id, group]));
    const activeSubjs = subjectsList.filter((subject) => {
      if (famNode.code.toUpperCase() !== "TPAT" || !subject.subjectGroupId) return true;
      const group = groups.get(subject.subjectGroupId);
      return group?.rootSubjectId ? group.rootSubjectId === subject.id : (group?.code ?? "TPAT2").toUpperCase() === subject.code.toUpperCase();
    });
    const fSubjects: CatalogSubject[] = activeSubjs.map((subj) => {
      const sSets = uniqueExamSets
        .filter((s) => s.subjectId === subj.id || (!s.subjectId && s.id.startsWith(`${subj.code.toLowerCase()}-`)))
        .map(mapSet);
      return {
        id: subj.id,
        code: subj.code,
        name: subj.name,
        visibility: subj.visibility,
        sets: sSets,
      };
    });

    return {
      id: famId,
      dbId: famNode.id,
      code: famNode.code,
      ...(SUBJECT_CATALOG_FAMILY_CODES.includes(famId.toUpperCase().replaceAll("-", "")) ? { position: famNode.position, visibility: famNode.visibility } : {}),
      name: famNode.name,
      description: famNode.description || "",
      homeSubtitle: famNode.homeSubtitle || "",
      homeActive: famNode.visibility === "AVAILABLE",
      homeCoverImage: famNode.homeCoverImage || undefined,
      detailDescription: famNode.description || "",
      flow: "subject-first" as const,
      status: famNode.visibility === "AVAILABLE" ? ("open" as const) : ("draft" as const),
      subjects: fSubjects,
      sets: [],
    };
  });
}

export const setManagementTabs: { id: SetManagementTab; label: string }[] = [
  { id: "overview", label: "ภาพรวมชุด" },
  { id: "content", label: "ข้อสอบและเฉลย" },
  { id: "access", label: "สิทธิ์และคำร้อง" },
  { id: "results", label: "ผลสอบและ Ranking" },
  { id: "solutions", label: "สื่อเฉลย" },
];

export const managementTabIcons: Record<SetManagementTab, typeof LuLayoutDashboard> = {
  overview: LuLayoutDashboard,
  content: LuFileText,
  offers: LuTag,
  access: LuKeyRound,
  results: LuChartNoAxesCombined,
  solutions: LuCirclePlay,
};

export function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatPrice(price: number) {
  return `${new Intl.NumberFormat("th-TH").format(price)} บาท`;
}

export function samplePayPrice(price: number) {
  return (
    ({ 100: 110, 179: 197, 180: 198, 249: 274 } as Record<number, number>)[
    price
    ] ?? price
  );
}

export function flowText(flow: CatalogFlow) {
  return flow === "set-first"
    ? "ประเภทสอบ → ชุด → พาร์ท"
    : "ประเภทสอบ → วิชาย่อย → ชุด";
}

export function compressCoverImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("เลือกไฟล์รูปภาพก่อน"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("รูปภาพต้องมีขนาดไม่เกิน 8 MB"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์รูปภาพไม่สำเร็จ"));
    reader.onload = () => {
      const image = new window.Image();
      image.onerror = () => reject(new Error("เปิดไฟล์รูปภาพไม่สำเร็จ"));
      image.onload = () => {
        const scale = Math.min(1, 1200 / image.width, 800 / image.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("เตรียมรูปภาพไม่สำเร็จ"));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/webp", 0.82));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

