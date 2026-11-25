import test from "node:test";
import assert from "node:assert/strict";
import { buildExamSaveSnapshot, chooseSavePdfCandidate } from "@/server/webb/exam-save-snapshot";
import { projectPdfVersionPartQuestions } from "@/server/webb/version-part-settings";

function part(partId: string, count: number) {
  return {
    partId,
    contentMode: "PDF" as const,
    settings: {
      questionCount: count, questionStart: 1, durationMinutes: 30,
      choiceCount: 4, scoreMaximum: 100, responseMode: "single",
      categories: [{ id: `${partId}-cat`, name: "Category", position: 1 }],
      answers: Array.from({ length: count }, () => ({ value: "1", score: 1, type: "single", categoryId: `${partId}-cat` })),
    },
    slots: Array.from({ length: count }, (_, index) => ({ slotKey: `${partId}:slot-${index + 1}`, ordinal: index + 1, responseType: "single" })),
  };
}

function completeInput() {
  return {
    requiredPartIds: ["tgat1", "tgat2", "tgat3"],
    partSettings: [part("tgat1", 9), part("tgat2", 2), part("tgat3", 3)],
    artifacts: ["tgat1", "tgat2", "tgat3"].map((partId) => ({ partId, artifactId: `${partId}-pdf`, verified: true })),
    structuredQuestions: [],
  };
}

test("complete TGAT A snapshot has exactly 9/2/3 verified PDF questions", () => {
  const snapshot = buildExamSaveSnapshot(completeInput());
  assert.deepEqual(snapshot, { ready: true, parts: [
    { partId: "tgat1", contentMode: "PDF", questionCount: 9, artifactId: "tgat1-pdf" },
    { partId: "tgat2", contentMode: "PDF", questionCount: 2, artifactId: "tgat2-pdf" },
    { partId: "tgat3", contentMode: "PDF", questionCount: 3, artifactId: "tgat3-pdf" },
  ] });
});

test("overlapping visible question numbers remain distinct PDF slots by part", () => {
  const first = part("tgat1", 2);
  const second = part("tgat2", 2);
  first.settings.questionStart = 20;
  second.settings.questionStart = 20;
  const projected = [first, second].flatMap((item) => projectPdfVersionPartQuestions({
    partId: item.partId, contentMode: item.contentMode, metadataSnapshot: item.settings, answerSlots: item.slots,
  }));
  assert.deepEqual(projected.map((item) => [item.partId, item.ordinal, item.id]), [
    ["tgat1", 20, "tgat1:slot-1"], ["tgat1", 21, "tgat1:slot-2"],
    ["tgat2", 20, "tgat2:slot-1"], ["tgat2", 21, "tgat2:slot-2"],
  ]);
  assert.equal(buildExamSaveSnapshot({ requiredPartIds: ["tgat1", "tgat2"], partSettings: [first, second],
    artifacts: ["tgat1", "tgat2"].map((partId) => ({ partId, artifactId: `${partId}-pdf`, verified: true })), structuredQuestions: [] }).ready, true);
});

test("missing PDF answer blocks activation", () => {
  const input = completeInput();
  input.partSettings[1].settings.answers.pop();
  assert.deepEqual(buildExamSaveSnapshot(input), { ready: false, issues: [
    { partId: "tgat2", code: "pdf-answer-count-mismatch" },
  ] });
});

test("a mixed PDF part activates and projects the explicit multiple-choice row", () => {
  const input = completeInput();
  const item = input.partSettings[1];
  item.settings.answers[0] = { ...item.settings.answers[0], type: "multiple", value: "1,2,3,4" };
  item.slots[0].responseType = "multiple";
  assert.equal(buildExamSaveSnapshot(input).ready, true);

  const questions = projectPdfVersionPartQuestions({
    partId: item.partId, contentMode: item.contentMode, metadataSnapshot: item.settings, answerSlots: item.slots,
  });
  assert.deepEqual(questions.map(({ content }) => content.responseType), ["multiple", "single"]);
  assert.deepEqual(questions[0].content.choices.map(({ id }) => id), ["1", "2", "3", "4"]);
});

test("invalid PDF score category blocks activation", () => {
  const input = completeInput();
  input.partSettings[0].settings.answers[0].categoryId = "missing";
  assert.deepEqual(buildExamSaveSnapshot(input), { ready: false, issues: [
    { partId: "tgat1", code: "pdf-answer-category-invalid" },
  ] });
});

test("ambiguous, missing, or wrong-Part PDF blocks activation", () => {
  const ambiguous = completeInput();
  ambiguous.artifacts.push({ partId: "tgat2", artifactId: "second-tgat2-pdf", verified: true });
  assert.deepEqual(buildExamSaveSnapshot(ambiguous), { ready: false, issues: [
    { partId: "tgat2", code: "pdf-artifact-ambiguous" },
  ] });
  const missing = completeInput();
  missing.artifacts = missing.artifacts.filter((artifact) => artifact.partId !== "tgat3");
  assert.deepEqual(buildExamSaveSnapshot(missing), { ready: false, issues: [
    { partId: "tgat3", code: "pdf-artifact-missing" },
  ] });
  const wrong = completeInput();
  wrong.artifacts[1].partId = "tgat1";
  const result = buildExamSaveSnapshot(wrong);
  assert.equal(result.ready, false);
  if (!result.ready) assert.ok(result.issues.some((issue) => issue.partId === "tgat2"));
});

test("structured Part requires every authored Question in configured order", () => {
  const input = {
    requiredPartIds: ["s1"],
    partSettings: [{ ...part("s1", 2), contentMode: "STRUCTURED" as const, slots: [] }],
    artifacts: [],
    structuredQuestions: [{ partId: "s1", ordinal: 1, content: {
      schemaVersion: 1, prompt: "Question", responseType: "single",
      choices: [1, 2, 3, 4].map((n) => ({ id: String(n), text: String(n) })),
    } }],
  };
  const result = buildExamSaveSnapshot(input);
  assert.deepEqual(result, { ready: false, issues: [{ partId: "s1", code: "structured-question-count-mismatch" }] });
});

test("PDF selection rejects distinct stored bytes until Admin supplies a file", () => {
  const old = { sha256: "a", artifactId: "old" };
  const newCandidate = { sha256: "b", artifactId: "new" };
  assert.equal(chooseSavePdfCandidate([old, newCandidate]), null);
  assert.deepEqual(chooseSavePdfCandidate([old, { ...old, artifactId: "duplicate" }]), { ...old, artifactId: "duplicate" });
  assert.equal(chooseSavePdfCandidate([old, newCandidate], newCandidate), newCandidate);
});

