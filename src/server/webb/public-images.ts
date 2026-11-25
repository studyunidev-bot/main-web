import "server-only";
import { createHash } from "node:crypto";

export const PUBLIC_WEBB_FAMILY_VISIBILITY = { notIn: ["HIDDEN", "RETIRED"] as ("HIDDEN" | "RETIRED")[] };
export const WEBB_HOME_IMAGE_KEYS = ["studentCover", "confidenceCover", "freeTrialCover", "tcasMockCover"] as const;

export function getWebbPublicImageVersion(source: string) {
  return createHash("sha256").update(source).digest("hex");
}

export function toWebbPublicImageUrl(source: string, kind: "home" | "family" | "tutor", id: string) {
  if (!/^data:image\/(?:webp|png|jpeg);base64,/.test(source)) return source;
  const root = `/api/webb/public-images/${kind}/${encodeURIComponent(id)}`;
  const version = getWebbPublicImageVersion(source);
  // The default Next image optimizer excludes URLs with a query, so visibility is checked on every family/tutor read.
  return kind === "home" ? `${root}/${version}` : `${root}/asset?v=${version}`;
}

export function publicWebbTutorProfile(value: unknown, part: { id: string; title: string; position: number }) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.tutor !== "string" || !row.tutor.trim() || typeof row.image !== "string" || !Array.isArray(row.bullets)) return null;
  const bullets = row.bullets.filter((item): item is string => typeof item === "string").slice(0, 3);
  if (bullets.length !== 3) return null;
  return {
    id: part.id, title: part.title, position: part.position,
    tutor: row.tutor, image: row.image, bullets,
    education: typeof row.education === "string" ? row.education : "",
    experience: typeof row.experience === "string" ? row.experience : "",
  };
}
