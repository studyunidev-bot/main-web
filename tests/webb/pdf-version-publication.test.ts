import test from "node:test";
import assert from "node:assert/strict";
import { computeExamVersionManifestHash, validateExamVersionPublication } from "@/components/webb/student/exam-version-contract";
import { validatePdfVersionArtifactCoverage } from "@/server/webb/version-part-settings";

async function sha256(blob: Blob) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function publicationManifest(input: {
  questionMap: { partId: string; questionId: string; ordinal: number }[];
  artifacts: { id: string; partId: string; objectKey: string; objectVersion: string; sha256: string }[];
  parts: { partId: string; partCode: string; title: string; ordinal: number; contentMode: "pdf" | "structured" }[];
}) {
  const payload = {
    schemaVersion: 1,
    canonicalizationAlgorithm: "WEBB-CJSON-1",
    examVersionId: "version-2",
    examSetId: "full-tgat",
    versionLabel: "PDF successor",
    status: "draft",
    artifacts: input.artifacts,
    questionMap: input.questionMap,
    parts: input.parts,
    contentHashVersion: 2,
    contentHash: "b".repeat(64),
    answerKeyRevisionId: "key-2",
    scoringRevisionId: "scoring-2",
    reviewManifestId: "review-2",
  };
  const manifestHash = await computeExamVersionManifestHash(payload);
  return { ...payload, manifestHash };
}

test("publication contract accepts a complete PDF-only 9/2/3 review scope", async () => {
  const source = new Blob(["real-pdf-bytes"]);
  const digest = await sha256(source);
  const partIds = ["tgat1", "tgat2", "tgat3"];
  const artifacts = partIds.map((partId, index) => ({
    id: `artifact-${index + 1}`, partId, objectKey: `versions/v2/${partId}.pdf`, objectVersion: `v${index + 1}`, sha256: digest,
  }));
  const manifest = await publicationManifest({
    questionMap: [],
    artifacts,
    parts: partIds.map((partId, index) => ({ partId, partCode: partId.toUpperCase(), title: partId, ordinal: index + 1, contentMode: "pdf" })),
  });
  const reviewItemIds = ["pdf:tgat1:1", "pdf:tgat1:9", "pdf:tgat2:1", "pdf:tgat2:2", "pdf:tgat3:1", "pdf:tgat3:3"];
  const result = await validateExamVersionPublication({
    requiredPartIds: partIds,
    manifest,
    answerKey: { revisionId: "key-2", questionIds: [] },
    scoring: { revisionId: "scoring-2", questionIds: [] },
    review: { manifestId: "review-2", questionIds: reviewItemIds },
    reviewItemIds,
    artifactSources: artifacts.map((artifact) => ({ artifactId: artifact.id, file: source })),
  });
  assert.equal(result.ready, true, JSON.stringify(result.issues));
});

test("publication contract rejects missing PDF slot review evidence and accepts mixed structured/PDF scope", async () => {
  const source = new Blob(["pdf"]);
  const digest = await sha256(source);
  const artifacts = [{ id: "pdf-tgat2", partId: "tgat2", objectKey: "versions/v2/tgat2.pdf", objectVersion: "v1", sha256: digest }];
  const parts = [
    { partId: "tgat1", partCode: "TGAT1", title: "TGAT1", ordinal: 1, contentMode: "structured" as const },
    { partId: "tgat2", partCode: "TGAT2", title: "TGAT2", ordinal: 2, contentMode: "pdf" as const },
  ];
  const questionMap = [{ partId: "tgat1", questionId: "q1", ordinal: 1 }];
  const manifest = await publicationManifest({ questionMap, artifacts, parts });
  const input = {
    requiredPartIds: ["tgat1", "tgat2"],
    manifest,
    answerKey: { revisionId: "key-2", questionIds: ["q1"] },
    scoring: { revisionId: "scoring-2", questionIds: ["q1"] },
    review: { manifestId: "review-2", questionIds: ["q1"] },
    reviewItemIds: ["q1", "pdf:tgat2:1"],
    artifactSources: [{ artifactId: artifacts[0].id, file: source }],
  };
  const incomplete = await validateExamVersionPublication(input);
  assert.equal(incomplete.ready, false);
  assert.ok(incomplete.issues.some((issue) => issue.code === "review-question-missing"));

  const complete = await validateExamVersionPublication({
    ...input,
    review: { manifestId: "review-2", questionIds: input.reviewItemIds },
  });
  assert.equal(complete.ready, true, JSON.stringify(complete.issues));
});

test("PDF artifact coverage rejects missing, wrong-Part, and duplicate artifacts", () => {
  const parts = [
    { id: "vp1", partId: "tgat1", contentMode: "PDF" },
    { id: "vp2", partId: "tgat2", contentMode: "PDF" },
    { id: "vp3", partId: "tgat3", contentMode: "PDF" },
  ];
  const manifest = [
    { id: "a1", partId: "tgat1" }, { id: "a2", partId: "tgat2" }, { id: "a3", partId: "tgat3" },
  ];
  const stored = manifest.map((artifact, index) => ({ artifactId: artifact.id, partId: artifact.partId, versionPartId: `vp${index + 1}` }));
  assert.deepEqual(validatePdfVersionArtifactCoverage(["tgat1", "tgat2", "tgat3"], parts, manifest, stored), []);
  assert.ok(validatePdfVersionArtifactCoverage(["tgat1", "tgat2", "tgat3"], parts, manifest.slice(0, 2), stored.slice(0, 2)).length > 0);
  assert.ok(validatePdfVersionArtifactCoverage(["tgat1", "tgat2", "tgat3"], parts, [manifest[0], { id: "wrong", partId: "tgat2" }, manifest[2]], [stored[0], { artifactId: "wrong", partId: "tgat2", versionPartId: "vp1" }, stored[2]]).length > 0);
  assert.ok(validatePdfVersionArtifactCoverage(["tgat1", "tgat2", "tgat3"], parts, [...manifest, { id: "a4", partId: "tgat2" }], [...stored, { artifactId: "a4", partId: "tgat2", versionPartId: "vp2" }]).length > 0);
});
