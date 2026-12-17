import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { parseExamVersionManifest } from "../../components/webb/student/exam-version-contract.ts";
import { safeSolutionUrl, solutionVideoSource } from "../../components/webb/student/solution-video-utils.ts";

type Row = Record<string, unknown>;

function row(value: unknown): Row | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Row : null;
}

export const currentSolutionAttemptQuery = {
  orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  take: 1,
  select: { status: true, examVersionId: true, manifestHash: true, versionBindingStatus: true },
} satisfies Prisma.WebbPurchase$attemptsArgs;

export const currentPublishedSolutionVersion = {
  where: { status: "PUBLISHED", publishedAt: { not: null } },
  orderBy: { revision: "desc" },
} satisfies Prisma.WebbExamVersionFindFirstArgs;

export const solutionVersionParts = { select: { partId: true } } satisfies Prisma.WebbExamVersion$partsArgs;

function versionPartIds(version: Row) {
  const savedParts = Array.isArray(version.parts) ? version.parts.flatMap((entry) => {
    const partId = row(entry)?.partId;
    return typeof partId === "string" && partId ? [partId] : [];
  }) : [];
  return savedParts.length ? savedParts : parseExamVersionManifest(version.manifest)?.parts?.map((part) => part.partId) ?? [];
}

export function canReadWebbPurchaseSolutions(purchaseValue: unknown, versionValue: unknown): boolean {
  const purchase = row(purchaseValue);
  const version = row(versionValue);
  const order = row(purchase?.order);
  // Callers provide the most recent Attempt first.
  const attempt = Array.isArray(purchase?.attempts) ? row(purchase.attempts[0]) : null;
  return Boolean(purchase && version && attempt && !purchase.revocation && order?.status === "PAID" &&
    purchase.examStatus === "submitted" && attempt.status === "submitted" &&
    version.status === "PUBLISHED" && version.publishedAt instanceof Date &&
    typeof version.id === "string" && typeof version.manifestHash === "string" && version.manifestHash.length > 0 &&
    purchase.examVersionId === version.id && purchase.manifestHash === version.manifestHash &&
    attempt.examVersionId === version.id && attempt.manifestHash === version.manifestHash &&
    purchase.versionBindingStatus === "KNOWN" && attempt.versionBindingStatus === "KNOWN");
}

export function canReadWebbSolution(input: unknown): boolean {
  const value = row(input);
  const solution = row(value?.solution);
  const version = row(value?.version);
  const source = row(value?.sourceVersion ?? value?.version);
  const purchase = row(value?.purchase);
  const studentId = value?.studentId;
  if (!solution || !version || !source || !purchase || typeof studentId !== "string" || !studentId ||
    purchase.studentId !== studentId || !canReadWebbPurchaseSolutions(purchase, version) ||
    source.status !== "PUBLISHED" || !(source.publishedAt instanceof Date) ||
    typeof source.id !== "string" || typeof source.manifestHash !== "string" || !source.manifestHash ||
    solution.status !== "RELEASED" || typeof solution.id !== "string" ||
    solution.examVersionId !== source.id || solution.manifestHash !== source.manifestHash ||
    typeof solution.contentHash !== "string" || !isValidWebbSolutionContent(solution.content) ||
    solution.contentHash !== hashWebbSolutionContent(solution.content)) return false;

  const sameVersion = version.id === source.id;
  if (!sameVersion && (typeof version.examSetId !== "string" || !version.examSetId ||
    version.examSetId !== source.examSetId || (purchase.examSetId != null && purchase.examSetId !== version.examSetId))) return false;

  const purchasedParts = Array.isArray(purchase.requiredPartIds) ? purchase.requiredPartIds : [];
  if (sameVersion && !purchasedParts.length) return true;
  const originalParts = purchasedParts.length ? purchasedParts : versionPartIds(version);
  if (!originalParts.length) return false;
  const sourceParts = versionPartIds(source);
  if (typeof solution.partId === "string") {
    return originalParts.includes(solution.partId) && (sameVersion || sourceParts.includes(solution.partId));
  }
  return sourceParts.length > 0 && sourceParts.every((partId) => originalParts.includes(partId));
}

export function projectWebbSolutionForStudent(value: unknown) {
  const solution = row(value);
  if (!solution || typeof solution.id !== "string" || typeof solution.examVersionId !== "string" ||
    typeof solution.contentHash !== "string" || solution.content === null || solution.content === undefined) {
    throw new Error("WEBB_SOLUTION_INVALID");
  }
  return {
    id: solution.id,
    examVersionId: solution.examVersionId,
    partId: typeof solution.partId === "string" ? solution.partId : null,
    content: solution.content,
    contentHash: solution.contentHash,
    releasedAt: solution.releasedAt instanceof Date ? solution.releasedAt.toISOString() : null,
    updatedAt: solution.updatedAt instanceof Date ? solution.updatedAt.toISOString() : null,
  };
}

export function resolveWebbSolutionVideo(value: unknown) {
  const content = row(value);
  if (!content) return null;
  const { videoUrl, videoSha256, videoObjectId, videoMimeType } = content;
  if (!videoUrl && typeof videoSha256 === "string" && /^[a-f0-9]{64}$/.test(videoSha256) &&
    videoObjectId === videoSha256 && (videoMimeType === "video/mp4" || videoMimeType === "video/webm")) {
    return { kind: "stored", sha256: videoSha256, mimeType: videoMimeType } as const;
  }
  if (videoSha256 !== undefined || videoObjectId !== undefined) return null;
  const url = safeSolutionUrl(videoUrl);
  if (!url || new URL(url).pathname.startsWith("/api/webb/student/solutions/")) return null;
  const source = solutionVideoSource(url);
  return source ? { kind: "external", src: source.src } as const : null;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`).join(",")}}`;
}

export function hashWebbSolutionContent(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export function isValidWebbSolutionContent(value: unknown): boolean {
  const content = row(value);
  if (!content) return false;
  const serialized = JSON.stringify(content);
  return typeof serialized === "string" && Buffer.byteLength(serialized, "utf8") <= 100_000;
}

export function isValidWebbSolutionVideoChoice(value: unknown): boolean {
  const content = row(value);
  if (!content) return false;
  const url = typeof content.videoUrl === "string" ? content.videoUrl.trim() : "";
  const hasUpload = content.videoObjectId !== undefined || content.videoSha256 !== undefined ||
    content.videoMimeType !== undefined || content.videoName !== undefined;
  if (url && hasUpload) return false;
  if (hasUpload) {
    return typeof content.videoSha256 === "string" && /^[a-f0-9]{64}$/.test(content.videoSha256) &&
      content.videoObjectId === content.videoSha256 &&
      (content.videoMimeType === "video/mp4" || content.videoMimeType === "video/webm") &&
      typeof content.videoName === "string" && content.videoName.length > 0 && content.videoName.length <= 180;
  }
  if (!url) return content.kind !== "Video";
  try { return new URL(url).protocol === "https:"; }
  catch { return false; }
}
