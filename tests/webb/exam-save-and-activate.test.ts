import test from "node:test";
import assert from "node:assert/strict";
import { computeExamVersionManifestHash, parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { requiresIndependentExamReview } from "@/server/webb/version-part-settings";

test("authorized Admin Save marker is retained in the hashed Version manifest", async () => {
  const payload = {
    schemaVersion: 1 as const, canonicalizationAlgorithm: "WEBB-CJSON-1" as const,
    examVersionId: "auto-1", examSetId: "tgat-a", versionLabel: "Set A update",
    status: "published" as const, publishedAt: "2026-11-11T00:00:00.000Z",
    activationMode: "admin-save" as const, contentHashVersion: 2 as const,
    artifacts: [{ id: "pdf-1", partId: "tgat1", objectKey: "key", objectVersion: "v1", sha256: "b".repeat(64) }],
    questionMap: [], parts: [{ partId: "tgat1", partCode: "TGAT1", title: "TGAT1", ordinal: 1, contentMode: "pdf" as const }],
    answerKeyRevisionId: "key:auto-1", scoringRevisionId: "scoring:auto-1",
    reviewManifestId: "review:auto-1", contentHash: "a".repeat(64),
  };
  const manifest = { ...payload, manifestHash: await computeExamVersionManifestHash(payload) };
  assert.equal(await verifyExamVersionManifestHash(manifest), true);
  assert.equal(parseExamVersionManifest(manifest)?.activationMode, "admin-save");
  assert.equal(requiresIndependentExamReview(parseExamVersionManifest(manifest)!), false);
  assert.equal(requiresIndependentExamReview({ ...parseExamVersionManifest(manifest)!, activationMode: undefined }), true);
});

test("an invalid activation mode is rejected", async () => {
  const payload = {
    schemaVersion: 1, examVersionId: "auto-1", examSetId: "tgat-a", versionLabel: "Set A",
    status: "published", activationMode: "skip-all-checks", artifacts: [], questionMap: [],
    answerKeyRevisionId: "key:auto-1", scoringRevisionId: "scoring:auto-1",
    reviewManifestId: "review:auto-1",
  };
  assert.equal(parseExamVersionManifest({ ...payload, manifestHash: await computeExamVersionManifestHash(payload) }), null);
});
