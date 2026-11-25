import { hashWebbSolutionContent, isValidWebbSolutionContent } from "@/server/webb/solutions-contract";

export function selectSolutionsForNewVersion<T extends { status: string; partId: string | null; content: unknown; contentHash: string; manifestHash: string }>(solutions: readonly T[], previousManifestHash: string, partIds: readonly string[]): T[] {
  return solutions.filter((solution) => {
    if (solution.status !== "RELEASED" || (solution.partId && !partIds.includes(solution.partId))) return false;
    if (solution.manifestHash !== previousManifestHash || !isValidWebbSolutionContent(solution.content) || hashWebbSolutionContent(solution.content) !== solution.contentHash) {
      throw new Error("Solution ของ Version เดิมตรวจสอบไม่ผ่าน");
    }
    return true;
  });
}
