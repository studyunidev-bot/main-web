import test from "node:test";
import assert from "node:assert/strict";
import { computeExamVersionContentHash, parseExamVersionManifest } from "@/components/webb/student/exam-version-contract";
import { buildExamVersionReviewItemIds, computePartAwareVersionContentHash, hasCompleteExamVersionReviewCoverage, hasCurrentExamVersionReviewEvidence, projectPdfVersionPartQuestions, projectPdfVersionPartReadiness, projectExamVersionPartsForContentHash, resolvePdfDraftSourceVersionId, shouldAutoSeedPdfDraft, validatePartAwareAnswerKeys, validatePdfVersionPart } from "@/server/webb/version-part-settings";

const legacyContent = {
  requiredPartIds: ["tg1"],
  questions: [{ questionId: "q1", partId: "tg1", ordinal: 1, content: {
    schemaVersion: 1, prompt: "Question", responseType: "single", choices: [{ id: "1", text: "A" }],
  } }],
  answerKey: { entries: [{ questionId: "q1", value: "1" }] },
  scoring: { entries: [{ questionId: "q1", maxScore: 1, partialScore: 0, responseType: "single" }] },
};

function pdfPart(partId: string, questionCount: number, choiceCount = 4) {
  return {
    partId,
    contentMode: "PDF",
    metadataSnapshot: {
      questionCount,
      questionStart: 1,
      durationMinutes: 60,
      choiceCount,
      scoreMaximum: 100,
      responseMode: "single",
      categories: [{ id: `${partId}-cat`, name: "Category", position: 1 }],
      answers: Array.from({ length: questionCount }, () => ({
        value: "1", score: 1, type: "single", categoryId: `${partId}-cat`,
      })),
    },
    answerSlots: Array.from({ length: questionCount }, (_, index) => ({
      slotKey: `${partId}:slot-${index + 1}`, ordinal: index + 1, responseType: "single",
    })),
  };
}

test("content hash keeps the legacy WEBB-CONTENT-1 digest when Part snapshots are omitted", async () => {
  assert.equal(await computeExamVersionContentHash(legacyContent), "828d137d3f8b474e6ebdc602b458c1e6b88261d3bc06ba39578ff03df0d962f0");
});

test("manifest parser preserves the Part-aware content hash version while accepting legacy manifests", () => {
  const base = {
    schemaVersion: 1,
    examVersionId: "version-1",
    examSetId: "set-1",
    versionLabel: "v1",
    status: "draft",
    artifacts: [],
    questionMap: [],
    answerKeyRevisionId: "key-1",
    scoringRevisionId: "score-1",
    reviewManifestId: "review-1",
    manifestHash: "a".repeat(64),
  };
  assert.equal(parseExamVersionManifest({ ...base, contentHashVersion: 2 })?.contentHashVersion, 2);
  assert.equal(parseExamVersionManifest(base)?.contentHashVersion, undefined);
});

test("content hash changes when a PDF Part answer, category, or slot changes", async () => {
  const part = pdfPart("tg1", 1);
  const base = await computeExamVersionContentHash({ ...legacyContent, partSettings: [part] });
  const changedAnswer = structuredClone(part);
  changedAnswer.metadataSnapshot.answers[0].value = "2";
  assert.notEqual(await computeExamVersionContentHash({ ...legacyContent, partSettings: [changedAnswer] }), base);
  const changedCategory = structuredClone(part);
  changedCategory.metadataSnapshot.categories[0].name = "Updated Category";
  assert.notEqual(await computeExamVersionContentHash({ ...legacyContent, partSettings: [changedCategory] }), base);
  const changedSlot = structuredClone(part);
  changedSlot.answerSlots[0].responseType = "multiple";
  assert.notEqual(await computeExamVersionContentHash({ ...legacyContent, partSettings: [changedSlot] }), base);
});

test("validates all saved 9/2/3 PDF Part answers and answer slots", () => {
  const parts = [pdfPart("tgat1", 9, 5), pdfPart("tgat2", 2, 5), pdfPart("tgat3", 3, 4)];
  assert.deepEqual(parts.map((part) => validatePdfVersionPart(part)), [[], [], []]);
});

test("Part-aware submissions accept structured and bounded PDF slot keys, including an unanswered exam", () => {
  const pdfParts = [pdfPart("tgat2", 2)];
  const structuredIds = new Set(["structured-q1"]);
  const structuredCounts = new Map([["tgat1", 1]]);
  assert.equal(validatePartAwareAnswerKeys([], structuredIds, pdfParts), true);
  assert.equal(validatePartAwareAnswerKeys(["tgat2:slot-1"], structuredIds, pdfParts), true);
  assert.equal(validatePartAwareAnswerKeys(["structured-q1", "part:tgat1:0", "part:tgat2:0", "part:tgat2:1"], structuredIds, pdfParts, structuredCounts), true);
  assert.equal(validatePartAwareAnswerKeys(["part:tgat2:2"], structuredIds, pdfParts), false);
  assert.equal(validatePartAwareAnswerKeys(["part:tgat1:0"], structuredIds, pdfParts), false);
  assert.equal(validatePartAwareAnswerKeys(["part:tgat1:1"], structuredIds, pdfParts, structuredCounts), false);
  assert.equal(validatePartAwareAnswerKeys(["unknown-question"], structuredIds, pdfParts), false);
});

test("rejects a PDF Part whose saved answer count does not match its settings", () => {
  const part = pdfPart("tgat2", 2);
  part.metadataSnapshot.answers.pop();
  assert.ok(validatePdfVersionPart(part).includes("pdf-answer-count-mismatch:tgat2"));
});

test("rejects PDF answers that reference a category outside the saved category list", () => {
  const part = pdfPart("tgat1", 1);
  part.metadataSnapshot.answers[0].categoryId = "deleted-category";
  assert.ok(validatePdfVersionPart(part).includes("pdf-answer-category-invalid:tgat1:1"));
});

test("rejects duplicate, gapped, or wrong-response PDF answer slots", () => {
  const duplicate = pdfPart("tgat1", 2);
  duplicate.answerSlots[1].ordinal = 1;
  assert.ok(validatePdfVersionPart(duplicate).includes("pdf-answer-slots-mismatch:tgat1"));
  const wrongType = pdfPart("tgat2", 1);
  wrongType.answerSlots[0].responseType = "multiple";
  assert.ok(validatePdfVersionPart(wrongType).includes("pdf-answer-slot-response-mismatch:tgat2:1"));
});

test("review coverage combines structured Questions and stable PDF slot IDs", () => {
  assert.deepEqual(buildExamVersionReviewItemIds(
    [{ questionId: "structured-q1" }],
    [pdfPart("tgat2", 2)],
  ), ["structured-q1", "pdf:tgat2:1", "pdf:tgat2:2"]);
});

test("review approval requires exactly one decision for every stable review item", () => {
  const expected = ["structured-q1", "pdf:tgat2:1"];
  assert.equal(hasCompleteExamVersionReviewCoverage(expected, expected), true);
  assert.equal(hasCompleteExamVersionReviewCoverage(expected, ["structured-q1"]), false);
  assert.equal(hasCompleteExamVersionReviewCoverage(expected, ["structured-q1", "pdf:tgat2:1", "pdf:tgat2:1"]), false);
  assert.equal(hasCompleteExamVersionReviewCoverage(expected, ["structured-q1", "pdf:tgat2:1", "extra"]), false);
});

test("Part hash projection uses semantic settings and slot identity, not database row IDs", () => {
  const persistedPart = {
    id: "storage-part-id",
    partId: "tgat2",
    contentMode: "PDF",
    metadataSnapshot: { questionCount: 1 },
    answerSlots: [{ id: "storage-slot-id", slotKey: "tgat2:slot-1", ordinal: 1, responseType: "single" }],
  };
  assert.deepEqual(projectExamVersionPartsForContentHash([persistedPart]), [{
    partId: "tgat2",
    contentMode: "PDF",
    metadataSnapshot: { questionCount: 1 },
    answerSlots: [{ slotKey: "tgat2:slot-1", ordinal: 1, responseType: "single" }],
  }]);
});

test("Part-aware content hash combines authored content with the exact Version Part snapshot", async () => {
  const part = pdfPart("tgat2", 1);
  const input = {
    requiredPartIds: ["tgat2"],
    questions: [],
    answerEntries: [],
    scoringEntries: [],
    parts: [part],
  };
  const original = await computePartAwareVersionContentHash(input);
  const changed = structuredClone(part);
  changed.metadataSnapshot.answers[0].categoryId = "new-category";
  assert.notEqual(await computePartAwareVersionContentHash({ ...input, parts: [changed] }), original);
});

test("Part edits invalidate approval evidence tied to the previous Draft hash", async () => {
  const part = pdfPart("tgat1", 1);
  const input = {
    requiredPartIds: ["tgat1"],
    questions: [],
    answerEntries: [],
    scoringEntries: [],
    parts: [part],
  };
  const previousHash = await computePartAwareVersionContentHash(input);
  const evidence = { manifestId: "review-1", manifestHash: "manifest-hash-1", contentHash: previousHash };
  const nextManifestHash = "manifest-hash-2";

  assert.equal(hasCurrentExamVersionReviewEvidence(evidence, "review-1", "manifest-hash-1", previousHash), true);
  for (const edit of [
    (next: typeof part) => { next.metadataSnapshot.answers[0].value = "2"; },
    (next: typeof part) => { next.metadataSnapshot.answers[0].categoryId = "tgat1-other-category"; },
    (next: typeof part) => { next.metadataSnapshot.categories[0].name = "Renamed"; },
  ]) {
    const changed = structuredClone(part);
    edit(changed);
    const nextHash = await computePartAwareVersionContentHash({ ...input, parts: [changed] });
    assert.equal(hasCurrentExamVersionReviewEvidence(evidence, "review-1", nextManifestHash, nextHash), false);
  }
});

test("Student PDF question slots are projected from the bound Version snapshot without exposing answers", () => {
  const part = pdfPart("tgat2", 2);
  part.metadataSnapshot.questionStart = 20;
  const questions = projectPdfVersionPartQuestions(part);
  assert.deepEqual(questions.map((question) => ({ id: question.id, partId: question.partId, ordinal: question.ordinal })), [
    { id: "tgat2:slot-1", partId: "tgat2", ordinal: 20 },
    { id: "tgat2:slot-2", partId: "tgat2", ordinal: 21 },
  ]);
  assert.equal(questions.every((question) => question.content.responseType === "single" && question.content.choices.length === 4), true);
  assert.equal(JSON.stringify(questions).includes('"value"'), false);
  assert.equal(JSON.stringify(questions).includes('"categoryId"'), false);
});

test("PDF catalog readiness uses Version answers, slots and stable review evidence", () => {
  const part = pdfPart("tgat2", 2);
  const complete = projectPdfVersionPartReadiness(part, ["pdf:tgat2:1", "pdf:tgat2:2"]);
  assert.equal(complete?.published, true);
  assert.equal(complete?.questionCount, 2);
  assert.equal(complete?.examQuestionCount, 2);
  assert.equal(complete?.answerKeys.length, 2);
  assert.equal(complete?.scoringRules.every((row) => row.valid), true);
  assert.equal(complete?.answerKeyReviewed, true);
  assert.equal(projectPdfVersionPartReadiness(part, ["pdf:tgat2:1"])?.answerKeyReviewed, false);
});

test("auto-seeds only an exact complete all-PDF request without an explicit parent", () => {
  const requiredPartIds = ["tgat1", "tgat2", "tgat3"];
  const parts = requiredPartIds.map((partId) => ({ partId, contentMode: "pdf" }));
  assert.equal(shouldAutoSeedPdfDraft({ requiredPartIds, parts }), true);
  assert.equal(shouldAutoSeedPdfDraft({ requiredPartIds, parts: parts.slice(0, 2) }), false);
  assert.equal(shouldAutoSeedPdfDraft({ requiredPartIds, parts: [{ ...parts[0] }, { ...parts[1], contentMode: "structured" }, parts[2]] }), false);
  assert.equal(shouldAutoSeedPdfDraft({ requiredPartIds, parts: [...parts, parts[0]] }), false);
  assert.equal(shouldAutoSeedPdfDraft({ requiredPartIds, parts, sourceVersionId: "published-version" }), false);
});

test("auto-seed parent must be the current known Published binding", () => {
  assert.equal(resolvePdfDraftSourceVersionId(true, [{
    examVersionId: "bound-version", versionBindingStatus: "KNOWN", examVersionStatus: "PUBLISHED",
  }]), "bound-version");
  assert.throws(() => resolvePdfDraftSourceVersionId(true, []), /verified current Published Version binding/);
  assert.throws(() => resolvePdfDraftSourceVersionId(true, [{
    examVersionId: "legacy-version", versionBindingStatus: "LEGACY_UNKNOWN", examVersionStatus: "PUBLISHED",
  }]), /verified current Published Version binding/);
  assert.throws(() => resolvePdfDraftSourceVersionId(true, [{
    examVersionId: "draft-version", versionBindingStatus: "KNOWN", examVersionStatus: "DRAFT",
  }]), /verified current Published Version binding/);
  assert.throws(() => resolvePdfDraftSourceVersionId(true, [
    { examVersionId: "bound-version", versionBindingStatus: "KNOWN", examVersionStatus: "PUBLISHED" },
    { examVersionId: "other-version", versionBindingStatus: "KNOWN", examVersionStatus: "PUBLISHED" },
  ]), /verified current Published Version binding/);
});
