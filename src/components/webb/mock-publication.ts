import { readMockValue, writeMockValue } from "./mock-storage";

export type PublicationResource = {
  kind: "result" | "solution" | "content";
  productId: string;
  examSet: string;
  version: string;
};

const key = "webb-mock:publication-v1";
const resourceKey = (resource: PublicationResource) => JSON.stringify([resource.kind, resource.productId, resource.examSet, resource.version]);

export function matchesSolutionResource(solution: { productId?: string; examSet?: string; version?: string }, resource: { productId: string; examSet: string; version: string }) {
  if (solution.productId !== resource.productId) return false;
  if ((solution.examSet || "A").toLowerCase() !== (resource.examSet || "A").toLowerCase()) return false;
  // If version is present on both, compare them. If one is missing, allow matching to the product/set
  if (solution.version && resource.version) {
    return solution.version === resource.version;
  }
  return true;
}

export function readPublication(resource: PublicationResource, fallback = true): boolean {
  const entries = readMockValue<Record<string, unknown>>(key, {});
  const value = entries && typeof entries === "object" ? entries[resourceKey(resource)] : undefined;
  return typeof value === "boolean" ? value : fallback;
}

export function writePublication(resource: PublicationResource, published: boolean): void {
  const entries = readMockValue<Record<string, unknown>>(key, {});
  writeMockValue(key, { ...(entries && typeof entries === "object" ? entries : {}), [resourceKey(resource)]: published });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("webb-publication-updated"));
    window.dispatchEvent(new Event("webb-admin-mock-updated"));
  }
}

export function canonicalResultModel(record: { attemptId?: string; productId: string; examSet?: string; version: string; score: number }) {
  if (!record.attemptId) return null;
  return { productId: record.productId, examSet: record.examSet || "A", version: record.version, score: record.score };
}
