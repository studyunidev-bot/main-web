import type { ExamVersionPartSnapshot } from "../student/exam-version-contract";

type DraftLike = {
  productId: string;
  manifest: { examVersionId: string; examSetId: string; status: string };
};

export type AdminExamPartDefinition = {
  id: string;
  code: string;
  title: string;
  position: number;
};

export function findMatchingDraftVersion<T extends DraftLike>(
  versions: readonly T[],
  productId: string,
  examSetId: string,
): T | null {
  return [...versions].reverse().find((version) =>
    version.productId === productId &&
    version.manifest.examSetId === examSetId &&
    version.manifest.status === "draft",
  ) ?? null;
}

export function findMatchingPdfDraftVersion<T extends DraftLike & { manifest: DraftLike["manifest"] & { parts?: readonly { partId?: string; contentMode: string }[] } }>(
  versions: readonly T[],
  productId: string,
  examSetId: string,
  requiredPartIds?: readonly string[],
): T | null {
  const required = requiredPartIds?.map((id) => id.trim().toLocaleLowerCase());
  return [...versions].reverse().find((version) =>
    version.productId === productId &&
    version.manifest.examSetId === examSetId &&
    version.manifest.status === "draft" &&
    Boolean(version.manifest.parts?.length) &&
    version.manifest.parts?.every((part) => part.contentMode === "pdf") &&
    (!required || (version.manifest.parts?.length === required.length &&
      required.every((id) => version.manifest.parts?.some((part) => part.partId?.toLocaleLowerCase() === id)))),
  ) ?? null;
}

export function buildPdfDraftPartSnapshots(
  requiredPartIds: readonly string[],
  definitions: readonly AdminExamPartDefinition[],
): ExamVersionPartSnapshot[] {
  const normalizedRequired = requiredPartIds.map((id) => id.trim().toLocaleLowerCase());
  if (!normalizedRequired.length || normalizedRequired.some((id) => !id) || new Set(normalizedRequired).size !== normalizedRequired.length) {
    throw new Error("Product ต้องมี required Parts ที่ไม่ซ้ำก่อนสร้าง Draft");
  }
  const required = new Set(normalizedRequired);
  const parts = definitions.filter((part) => required.has(part.id.toLocaleLowerCase()) || required.has(part.code.toLocaleLowerCase()));
  if (parts.length !== required.size || new Set(parts.map((part) => part.id)).size !== parts.length ||
    parts.some((part) => !part.code.trim() || !part.title.trim() || !Number.isInteger(part.position) || part.position < 1)) {
    throw new Error("Product required Parts ไม่ตรงกับ Part definitions ใน Exam Set");
  }
  return [...parts].sort((left, right) => left.position - right.position).map((part) => ({
    partId: part.id,
    partCode: part.code,
    title: part.title,
    ordinal: part.position,
    contentMode: "pdf",
  }));
}
