import type { Prisma } from "@prisma/client";
import { SUBJECT_CATALOG_FAMILY_CODES } from "@/components/webb/catalog-family-list";

const PUBLIC_TAXONOMY_VISIBILITY = new Set(["AVAILABLE", "COMING_SOON"]);

export function resolveWebbGlobalSalesOpen(serverEnabled: boolean, setting: unknown): boolean {
  if (!serverEnabled) return false;
  if (setting == null) return true;
  return typeof setting === "object" && !Array.isArray(setting) && "openSales" in setting && setting.openSales === true;
}

export const trialPublicSubjectWhere = {
  NOT: { subject: { is: {
    visibility: { in: ["HIDDEN", "RETIRED"] },
    family: { code: { in: [...SUBJECT_CATALOG_FAMILY_CODES, "A-LEVEL"], mode: "insensitive" } },
  } } },
} satisfies Prisma.WebbExamSetWhereInput;

type PublicWebbCatalogCandidate = Readonly<{
  productActive: boolean;
  offerStatus: string;
  examSetActive: boolean;
  familyVisibility: string | null;
  subjectVisibility?: string | null;
  groupVisibility?: string | null;
}>;

export function publicCatalogVisibilityStatus(candidate: PublicWebbCatalogCandidate): "AVAILABLE" | "COMING_SOON" | null {
  const visibility = [candidate.familyVisibility, candidate.subjectVisibility, candidate.groupVisibility]
    .filter((value): value is string => value !== null && value !== undefined);
  if (visibility.length === 0 || visibility.some((value) => !PUBLIC_TAXONOMY_VISIBILITY.has(value))) return null;
  if (!candidate.examSetActive) return null;
  if (!candidate.productActive || candidate.offerStatus !== "ACTIVE") return "COMING_SOON";
  return visibility.includes("COMING_SOON") ? "COMING_SOON" : "AVAILABLE";
}

export function isPublicWebbCatalogEntry(candidate: PublicWebbCatalogCandidate): boolean {
  return publicCatalogVisibilityStatus(candidate) !== null;
}

export function publicCatalogVisibilityBlockers(candidate: PublicWebbCatalogCandidate): string[] {
  const blockers: string[] = [];
  if (!candidate.productActive) blockers.push("Product ยังไม่เผยแพร่");
  if (candidate.offerStatus !== "ACTIVE") blockers.push("ชุดข้อสอบยังไม่เปิดขาย");
  if ([candidate.familyVisibility, candidate.subjectVisibility, candidate.groupVisibility].includes("COMING_SOON")) {
    blockers.push("รายการนี้ยังไม่เปิดให้ซื้อ");
  }
  return blockers;
}

export function isStudentRuntimePartReady(contentMode: string, questionCount: number): boolean {
  return (contentMode === "STRUCTURED" || contentMode === "PDF") && Number.isInteger(questionCount) && questionCount > 0;
}
