import test from "node:test";
import assert from "node:assert/strict";
import { computeExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { parseLiveExamRuntime } from "@/components/webb/student/live-exam-runtime-contract";
import { buildStudentExamRuntime } from "@/server/webb/student-runtime-contract";
import { readStudentArtifact } from "@/server/webb/student-artifact-delivery";
import { buildTrialRuntime } from "@/server/webb/trial-attempt-service";

test("paid Student runtime projects PDF slots from its published Version snapshot", async () => {
  const id = "published-version";
  const baseManifest = {
    schemaVersion: 1,
    canonicalizationAlgorithm: "WEBB-CJSON-1",
    examVersionId: id,
    examSetId: "tgat-a",
    versionLabel: "PDF 9/2/3",
    status: "published",
    artifacts: [
      { id: "pdf-tgat2", partId: "tgat2", objectKey: "versions/v2/tgat2.pdf", objectVersion: "v2", sha256: "c".repeat(64) },
      { id: "pdf-extra", partId: "extra", objectKey: "versions/v2/extra.pdf", objectVersion: "v2", sha256: "e".repeat(64) },
    ],
    questionMap: [],
    parts: [
      { partId: "tgat2", partCode: "TGAT2", title: "TGAT2", ordinal: 1, contentMode: "pdf" },
      { partId: "extra", partCode: "EXTRA", title: "Extra", ordinal: 2, contentMode: "pdf" },
    ],
    contentHashVersion: 2,
    answerKeyRevisionId: "key-v2",
    scoringRevisionId: "score-v2",
    reviewManifestId: "review-v2",
    contentHash: "d".repeat(64),
    publishedAt: "2026-11-10T00:00:00.000Z",
  };
  const manifestHash = await computeExamVersionManifestHash(baseManifest);
  const startedAt = new Date("2026-11-11T00:00:00.000Z");
  const deadlineAt = new Date("2026-11-11T01:00:00.000Z");
  const settings = {
    questionCount: 2, questionStart: 20, durationMinutes: 60, choiceCount: 5, scoreMaximum: 100,
    responseMode: "linked",
    hideMultipleAnswerLabels: true,
    categories: [{ id: "cat", name: "Category", position: 1 }],
    answers: [
      { value: "1", score: 1, type: "linked", categoryId: "cat" },
      { value: "2", score: 1, type: "linked", categoryId: "cat" },
    ],
  };
  const runtime = await buildStudentExamRuntime({
    id: "attempt-1", attemptRef: "attempt-ref", status: "in_progress", startedAt, submittedAt: null,
    updatedAt: startedAt, durationSeconds: 3600, deadlineAt, expiredAt: null, examVersionId: id,
    manifestHash, answerKeyRevisionId: "key-v2", scoringRevisionId: "score-v2", versionBindingStatus: "KNOWN",
  }, {
    id, status: "PUBLISHED", manifestHash,
    manifest: { ...baseManifest, manifestHash }, revision: 2,
    answerKeyRevisionId: "key-v2", scoringRevisionId: "score-v2", durationMinutesSnapshot: null,
    questions: [],
    parts: [{
      id: "version-part-tgat2", partId: "tgat2", partCodeSnapshot: "TGAT2", titleSnapshot: "TGAT2", position: 1,
      contentMode: "PDF", metadataSnapshot: settings,
      answerSlots: [
        { id: "slot-row-1", slotKey: "tgat2:slot-1", ordinal: 1, responseType: "linked" },
        { id: "slot-row-2", slotKey: "tgat2:slot-2", ordinal: 2, responseType: "linked" },
      ],
    }, {
      id: "version-part-extra", partId: "extra", partCodeSnapshot: "EXTRA", titleSnapshot: "Extra", position: 2,
      contentMode: "PDF", metadataSnapshot: settings,
      answerSlots: [
        { id: "extra-slot-row-1", slotKey: "extra:slot-1", ordinal: 1, responseType: "linked" },
        { id: "extra-slot-row-2", slotKey: "extra:slot-2", ordinal: 2, responseType: "linked" },
      ],
    }],
    artifacts: [
      { artifactId: "pdf-tgat2", partId: "tgat2", versionPartId: "version-part-tgat2" },
      { artifactId: "pdf-extra", partId: "extra", versionPartId: "version-part-extra" },
    ],
  }, new Set(["tgat2"]));

  assert.deepEqual(runtime.exam.questions.map((question) => [question.id, question.ordinal]), [
    ["tgat2:slot-1", 20], ["tgat2:slot-2", 21],
  ]);
  assert.deepEqual(runtime.exam.parts.map((part) => part.partId), ["tgat2"]);
  assert.deepEqual(runtime.exam.artifacts, [{ id: "pdf-tgat2", partId: "tgat2" }]);
  assert.equal(JSON.stringify(runtime).includes('"categoryId"'), false);
  assert.equal(JSON.stringify(runtime).includes('"answers"'), false);
  const parsedRuntime = parseLiveExamRuntime({ ...runtime, answers: { "part:tgat2:0": "1" } });
  assert.equal(parsedRuntime.exam.questions.length, 2);
  assert.equal(parsedRuntime.exam.parts[0]?.hideMultipleAnswerLabels, true);
  assert.equal(parsedRuntime.answers["part:tgat2:0"], "1");
  const hiddenArtifact = await readStudentArtifact({
    studentId: "student",
    artifactId: "pdf-extra",
    purchases: [{
      studentId: "student", order: { status: "PAID" }, versionBindingStatus: "KNOWN",
      examVersionId: id, manifestHash, requiredPartIds: ["tgat2"],
      examVersion: {
        id, manifestHash, status: "PUBLISHED", publishedAt: new Date(baseManifest.publishedAt),
        manifest: { ...baseManifest, manifestHash }, artifacts: [], parts: [],
      },
    }],
    storage: { read: async () => assert.fail("must not read an unpurchased PDF") },
  });
  assert.deepEqual(hiddenArtifact, { kind: "not_found" });

});

test("trial PDF URLs use the version and artifact pinned to the current attempt", async () => {
  const { trialArtifactUrl } = await import("@/components/webb/student/live-exam-runtime-contract");
  const runtime = { attempt: { id: "attempt one" }, exam: { versionId: "version one", artifacts: [{ id: "old-pdf", partId: "part-a" }] } };
  assert.equal(trialArtifactUrl(runtime, "part-a"), "/api/webb/exam/trial/artifacts?examVersionId=version%20one&artifactId=old-pdf&attempt=attempt%20one");
  assert.equal(trialArtifactUrl(runtime, "part-b"), "");
});

test("trial sections only load PDFs for the active set and its current attempt", async () => {
  const { trialSectionArtifactUrl } = await import("@/components/webb/student/live-exam-runtime-contract");
  const runtime = { attempt: { id: "attempt-a" }, exam: { versionId: "version-a", artifacts: [{ id: "pdf-a", partId: "part-a" }] } };
  assert.equal(trialSectionArtifactUrl("B", "A", "part-b", runtime), "");
  assert.equal(trialSectionArtifactUrl("A", "A", "part-a", null), "");
  assert.equal(trialSectionArtifactUrl("B", "B", "part-b", runtime), "");
  assert.match(trialSectionArtifactUrl("A", "A", "part-a", runtime), /attempt=attempt-a/);
});

test("trial runtime scopes PDF label settings to actual PDFs and preserves the attempt snapshot", async () => {
  const startedAt = new Date("2026-11-11T00:00:00.000Z");
  const deadlineAt = new Date("2026-11-11T00:15:00.000Z");
  for (const { mode, hasPdf } of [{ mode: "pdf", hasPdf: false }, { mode: "structured", hasPdf: false }, { mode: "pdf", hasPdf: true }] as const) {
    const id = `trial-${mode}-${hasPdf ? "with-artifact" : "empty"}`;
    const baseManifest = {
      schemaVersion: 1 as const,
      canonicalizationAlgorithm: "WEBB-CJSON-1" as const,
      examVersionId: id,
      examSetId: "trial-set-1",
      versionLabel: "Revision 1",
      status: "draft" as const,
      artifacts: hasPdf ? [{ id: "version-pdf", partId: "part-1", objectKey: "trial/part.pdf", objectVersion: "v1", sha256: "c".repeat(64) }] : [],
      questionMap: [],
      parts: [{ partId: "part-1", partCode: "P1", title: "Part 1", ordinal: 1, contentMode: mode }],
      contentHashVersion: 2 as const,
      activationMode: "admin-save" as const,
      answerKeyRevisionId: `key:${id}`,
      scoringRevisionId: `scoring:${id}`,
      reviewManifestId: `review:${id}`,
      contentHash: "a".repeat(64),
    };
    const manifestHash = await computeExamVersionManifestHash(baseManifest);
    const attempt: Parameters<typeof buildTrialRuntime>[0] = {
      id: `attempt-${mode}`,
      attemptRef: `TR-${mode}`,
      activeKey: `guest:abc:tgat1:set-${mode}`,
      entryKey: null,
      studentId: null,
      guestSessionHash: "a".repeat(64),
      productCode: "tgat1",
      productTitle: "TGAT1",
      setName: `set-${mode}`,
      examVersionId: id,
      manifestHash,
      answerKeyRevisionId: `key:${id}`,
      scoringRevisionId: `scoring:${id}`,
      versionBindingStatus: "KNOWN",
      answerKeySnapshot: {},
      scoringSnapshot: {},
      startedAt,
      durationSeconds: 900,
      deadlineAt,
      expiredAt: null,
      submittedAt: null,
      status: "in_progress",
      answersJson: {},
      contentSnapshot: null,
      createdAt: startedAt,
      updatedAt: startedAt,
      examVersion: {
        id,
        examSetId: "trial-set-1",
        parentVersionId: null,
        revision: 1,
        status: "DRAFT",
        manifest: { ...baseManifest, manifestHash },
        manifestHash,
        contentHash: "a".repeat(64),
        contentAuthorIds: ["admin-1"],
        answerKeyRevisionId: `key:${id}`,
        scoringRevisionId: `scoring:${id}`,
        canonicalization: "WEBB-CJSON-1",
        publishedAt: null,
        durationMinutesSnapshot: null,
        createdAt: startedAt,
        updatedAt: startedAt,
        questions: [],
        parts: [{
          id: `vp-${mode}`,
          examVersionId: id,
          partId: "part-1",
          partCodeSnapshot: "P1",
          titleSnapshot: "Part 1",
          position: 1,
          contentMode: mode === "pdf" ? "PDF" : "STRUCTURED",
          createdAt: startedAt,
          metadataSnapshot: {
            questionCount: 8,
            questionStart: 1,
            durationMinutes: 15,
            choiceCount: 4,
            scoreMaximum: 100,
            responseMode: "single",
            hideMultipleAnswerLabels: true,
            answers: [{ type: "multiple", value: "1,2", score: 1 }],
          },
          answerSlots: [],
        }],
      },
    };
    const runtime = await buildTrialRuntime(attempt);
    assert.equal(runtime.exam.questions.length, hasPdf ? 8 : 0);
    assert.equal(runtime.exam.artifacts.length, hasPdf ? 1 : 0);
    if (!hasPdf) assert.throws(() => parseLiveExamRuntime(runtime), /invalid or unsupported Question/);
    const parsed = parseLiveExamRuntime(runtime, { allowEmptyQuestions: true });
    assert.equal(parsed.exam.parts[0]?.hideMultipleAnswerLabels, hasPdf ? true : undefined);
    if (hasPdf) {
      assert.deepEqual(parsed.exam.questions.slice(0, 2).map((question) =>
        question.content.schemaVersion === 1 ? question.content.responseType : null,
      ), ["multiple", "single"]);
      attempt.contentSnapshot = JSON.parse(JSON.stringify({ exam: runtime.exam }));
      attempt.examVersion.parts[0].metadataSnapshot = { hideMultipleAnswerLabels: false };
      const replayed = parseLiveExamRuntime(await buildTrialRuntime(attempt));
      assert.equal(replayed.exam.parts[0]?.hideMultipleAnswerLabels, true);
      assert.deepEqual(replayed.exam.questions, parsed.exam.questions);
    }
  }
});
