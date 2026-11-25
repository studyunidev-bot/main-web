import { safeRead } from "../demo-store";
import { adminMockKey } from "../webb-admin-mock-store";
import type { TGAT3AnswerRule } from "../tgat3-scoring";

// The Client mockup previews Admin-authored content through browser storage.
// Keep these reads in one place until the approved mockup is fully refactored.
export { WEBB_ADMIN_MOCK_UPDATED } from "../webb-admin-mock-store";

export type ManagedSolution = {
  id: string;
  productId?: string;
  examSet?: string;
  version?: string;
  name: string;
  product: string;
  kind: string;
  access: string;
  active: boolean;
  questionNumber?: number;
  duration?: string;
  videoUrl?: string;
  pdfUrl?: string;
  summary?: string;
  tutor?: string;
  tutorAvatar?: string;
  tutorCredential?: string;
  tutorBio?: string;
  pdfName?: string;
  lineUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
};

export function readManagedSolutions(): ManagedSolution[] {
  const saved = safeRead<unknown>(adminMockKey("mock-solutions"), []);
  if (!Array.isArray(saved)) return [];
  return saved.filter((row): row is ManagedSolution =>
    row !== null && typeof row === "object" &&
    typeof row.id === "string" && typeof row.name === "string" &&
    typeof row.product === "string" && typeof row.kind === "string" &&
    typeof row.access === "string" && typeof row.active === "boolean",
  );
}

export function readMockTgat3Rules(examSet: string): TGAT3AnswerRule[] | null {
  try {
    const stored = localStorage.getItem(
      adminMockKey(`tgat3-dynamic-rules:${encodeURIComponent(examSet)}`),
    );
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return null;
    return parsed.every((row): row is TGAT3AnswerRule =>
      row !== null && typeof row === "object" &&
      typeof row.id === "string" && Number.isInteger(row.questionNumber) &&
      typeof row.partId === "string" && typeof row.partTitle === "string" &&
      ["single", "weighted", "multiple", "linked"].includes(row.responseType) &&
      typeof row.maxScore === "number" && Number.isFinite(row.maxScore),
    ) ? parsed : null;
  } catch {
    return null;
  }
}
