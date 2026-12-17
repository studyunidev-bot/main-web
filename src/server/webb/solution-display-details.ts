import { readSolutionDetails } from "@/components/webb/student/solution-video-utils";
import { hashWebbSolutionContent, resolveWebbSolutionVideo } from "@/server/webb/solutions-contract";

type SolutionMediaRow = {
  scopeKey: string;
  partId: string | null;
  content: unknown;
  contentHash: string;
};

type VersionScope = {
  examSetId: string;
  revision: number;
};

type PublishedSolutionCopy = SolutionMediaRow & {
  status: string;
  manifestHash: string;
  updatedAt: Date;
  examVersion: VersionScope & { status: string; publishedAt: Date | null; manifestHash: string };
};

export function solutionDisplayScopeKey(examSetId: string, scopeKey: string) {
  return JSON.stringify([examSetId, scopeKey]);
}

function videoIdentity(content: unknown) {
  const video = resolveWebbSolutionVideo(content);
  return video?.kind === "stored" ? `${video.mimeType}:${video.sha256}` : video?.src;
}

export function resolveNewerSolutionDisplayDetails(
  original: SolutionMediaRow,
  version: VersionScope,
  newer: PublishedSolutionCopy | undefined,
) {
  if (!newer || newer.examVersion.examSetId !== version.examSetId ||
    newer.examVersion.revision <= version.revision || newer.examVersion.status !== "PUBLISHED" ||
    !newer.examVersion.publishedAt || newer.manifestHash !== newer.examVersion.manifestHash ||
    newer.status !== "RELEASED" || newer.scopeKey !== original.scopeKey ||
    newer.partId !== original.partId || newer.contentHash === original.contentHash ||
    hashWebbSolutionContent(newer.content) !== newer.contentHash) return undefined;

  const video = videoIdentity(original.content);
  if (!video || videoIdentity(newer.content) !== video) return undefined;

  const savedDetails = readSolutionDetails(original.content as Record<string, unknown>);
  const currentDetails = readSolutionDetails(newer.content as Record<string, unknown>);
  const keys = Object.keys(currentDetails) as (keyof typeof currentDetails)[];
  const changes = keys.filter((key) => savedDetails[key] !== currentDetails[key]);
  if (!changes.length) return undefined;
  return {
    details: Object.fromEntries(changes.map((key) => [key, currentDetails[key]])),
    detailsUpdatedAt: newer.updatedAt.toISOString(),
  };
}
