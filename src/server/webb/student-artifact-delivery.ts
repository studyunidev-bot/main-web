import { createHash } from "node:crypto";
import { MAX_EXAM_ARTIFACT_BYTES } from "../../components/webb/exam-artifact-core.mjs";
import { parseExamVersionManifest, verifyExamVersionManifestHash, type ExamArtifactRef } from "../../components/webb/student/exam-version-contract.ts";
import type { ExamArtifactStorage } from "../../components/webb/exam-artifact-storage";

type VersionArtifactRow = {
  artifactId: string;
  partId: string | null;
  versionPartId: string | null;
  objectKey: string;
  objectVersion: string;
  sha256: string;
  byteLength: bigint;
  mediaType: string;
};

type StudentPurchaseArtifactCandidate = {
  studentId: string;
  versionBindingStatus: string;
  examVersionId: string | null;
  manifestHash: string | null;
  requiredPartIds?: readonly string[];
  order: { status: string };
  examVersion: null | {
    id: string;
    status: string;
    publishedAt: Date | null;
    manifest: unknown;
    manifestHash: string;
    artifacts: VersionArtifactRow[];
    parts: { id: string; examVersionId: string; partId: string; contentMode: string }[];
  };
};

export type StudentArtifactDeliveryResult =
  | { kind: "ready"; file: Blob }
  | { kind: "not_found" }
  | { kind: "integrity_error" }
  | { kind: "unavailable" };

function hasExactStoredBinding(
  candidate: StudentPurchaseArtifactCandidate,
  artifactId: string,
  ref: ExamArtifactRef,
): boolean {
  const version = candidate.examVersion;
  if (!version) return false;
  const stored = version.artifacts.find((row) => row.artifactId === artifactId);
  if (!stored || !stored.partId || !stored.versionPartId ||
    stored.partId !== ref.partId || stored.sha256 !== ref.sha256 ||
    stored.objectKey !== ref.objectKey || stored.objectVersion !== ref.objectVersion ||
    stored.mediaType !== "application/pdf" || stored.byteLength <= 0n ||
    stored.byteLength > BigInt(MAX_EXAM_ARTIFACT_BYTES)) return false;

  const part = version.parts.find((row) => row.id === stored.versionPartId);
  return Boolean(part && part.examVersionId === version.id && part.partId === stored.partId && part.contentMode === "PDF");
}

export async function readStudentArtifact(input: {
  studentId: string;
  artifactId: string;
  purchases: readonly StudentPurchaseArtifactCandidate[];
  storage: Pick<ExamArtifactStorage, "read">;
}): Promise<StudentArtifactDeliveryResult> {
  let integrityFailure = false;
  for (const purchase of input.purchases) {
    const version = purchase.examVersion;
    if (purchase.studentId !== input.studentId || purchase.order.status !== "PAID" ||
      purchase.versionBindingStatus !== "KNOWN" || !purchase.examVersionId || !purchase.manifestHash ||
      !version || purchase.examVersionId !== version.id || purchase.manifestHash !== version.manifestHash ||
      version.status !== "PUBLISHED" || !version.publishedAt) continue;

    const manifest = parseExamVersionManifest(version.manifest);
    if (!manifest || manifest.status !== "published" || manifest.examVersionId !== version.id ||
      manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(version.manifest)) {
      integrityFailure = true;
      continue;
    }
    const ref = manifest.artifacts.find((artifact) => artifact.id === input.artifactId);
    if (!ref || (purchase.requiredPartIds?.length && !purchase.requiredPartIds.includes(ref.partId))) continue;
    if (!hasExactStoredBinding(purchase, input.artifactId, ref)) {
      integrityFailure = true;
      continue;
    }

    let file: Blob | null;
    try { file = await input.storage.read(ref); }
    catch { return { kind: "unavailable" }; }
    if (!file) return { kind: "unavailable" };
    const stored = version.artifacts.find((row) => row.artifactId === input.artifactId)!;
    if (BigInt(file.size) !== stored.byteLength || file.size > MAX_EXAM_ARTIFACT_BYTES || file.type !== "application/pdf") {
      return { kind: "integrity_error" };
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== stored.sha256 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
      return { kind: "integrity_error" };
    }
    return { kind: "ready", file };
  }
  return integrityFailure ? { kind: "integrity_error" } : { kind: "not_found" };
}
