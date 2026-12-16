import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAdminExamPartSettings } from "../../src/components/webb/admin/admin-exam-part-settings-contract";
import { describeAuthoredPdfAnswerIssues, gradeAuthoredPdfAnswer, readAuthoredPdfAnswer, toAuthoredPdfAnswer, toAuthoredPdfAnswers } from "../../src/components/webb/admin/authored-pdf-answer";
import { calculatePreviewSectionScore, type ExamAnswer } from "../../src/components/webb/student/exam-scoring";
import { validatePdfVersionPart } from "../../src/server/webb/version-part-settings";

const settings = {
  questionCount: 4, questionStart: 141, durationMinutes: 60,
  choiceCount: 6, scoreMaximum: 100, responseMode: "single",
  answers: [
    { value: "2/3", score: 2, type: "single",
      scoring: { mode: "linked", pairedOrdinal: 2, acceptedPairs: [{ q1: "2", q2: "3", score: 2 }, { q1: "6", q2: "4", score: 1.5 }] } },
    { value: "3", score: 1, type: "single", scoring: { mode: "single" } },
    { value: "6", score: 1, type: "single", scoring: { mode: "weighted", weightedScores: { "3": 0.5, "6": 1 } } },
    { value: "1,6", score: 1, type: "multiple", scoring: { mode: "multiple" } },
  ],
};

function part(metadataSnapshot: unknown) {
  return {
    partId: "new-part", contentMode: "PDF", metadataSnapshot,
    answerSlots: settings.answers.map((answer, index) => ({ slotKey: `slot-${index + 1}`, ordinal: index + 1, responseType: answer.type })),
  };
}

test("PDF snapshots preserve all accepted pairs and all authored response types", () => {
  assert.deepEqual(validateAdminExamPartSettings(settings), settings);
  assert.deepEqual(validatePdfVersionPart(part(settings)), []);
  const changed = structuredClone(settings);
  Object.assign(changed.answers[0].scoring, { pairedOrdinal: 1 });
  assert.ok(validatePdfVersionPart(part(changed)).some((issue) => issue.includes("scoring")));
  const orphanChoice = structuredClone(settings);
  orphanChoice.choiceCount = 5;
  assert.ok(validatePdfVersionPart(part(orphanChoice)).some((issue) => issue.includes("scoring")));
});

test("authored scores use both linked selections once and the configured number of choices", () => {
  const parsed = validateAdminExamPartSettings(settings)!;
  const grade = (index: number, answers: unknown[]) =>
    gradeAuthoredPdfAnswer(parsed.answers![index], answers[index], parsed.choiceCount, (ordinal) => answers[ordinal - 1]);
  assert.deepEqual(grade(0, ["2", "3"]), { earned: 2, maximum: 2 });
  assert.deepEqual(grade(0, ["6", "4"]), { earned: 1.5, maximum: 2 });
  assert.deepEqual(grade(0, ["6", "3"]), { earned: 0, maximum: 2 });
  assert.deepEqual(grade(0, ["6"]), { earned: 0, maximum: 2 });
  assert.deepEqual(grade(2, [null, null, "3"]), { earned: 0.5, maximum: 1 });
  assert.deepEqual(grade(3, [null, null, null, ["1", "6", "3"]]), { earned: 5 / 6, maximum: 1 });
  assert.deepEqual(grade(3, [null, null, null, []]), { earned: 0, maximum: 1 });
  assert.equal(gradeAuthoredPdfAnswer({ value: "1", score: 1 }, "1", 4, () => "1"), null);
});

test("serializing a linked row keeps its alternatives and its companion's category", () => {
  const rules = [
    { id: "first", partId: "part", partTitle: "Part", questionNumber: 1, responseType: "linked" as const,
      maxScore: 2, linkedPairQuestionNumber: 2, acceptedPairs: [{ q1: "2", q2: "3", score: 2 }, { q1: "6", q2: "4", score: 1.5 }] },
    { id: "second", partId: "part", partTitle: "Part", questionNumber: 2, responseType: "single" as const,
      maxScore: 1, singleCorrectChoice: "5" },
  ];
  assert.deepEqual(toAuthoredPdfAnswer(rules[0], "pair-category"), { ...settings.answers[0], categoryId: "pair-category" });
  assert.deepEqual(toAuthoredPdfAnswer(rules[1], "other-category"),
    { value: "5", score: 1, type: "single", scoring: { mode: "single" }, categoryId: "other-category" });
});

test("loads a legacy pair without inventing alternatives and gives Preview the same score", () => {
  const row = { id: "first", partId: "part", partTitle: "Part", questionNumber: 1, choiceCount: 6 };
  assert.deepEqual(readAuthoredPdfAnswer({ value: "B/C", type: "linked", score: 2 }, row, 2).acceptedPairs,
    [{ q1: "2", q2: "3", score: 2 }]);
  const parsed = validateAdminExamPartSettings(settings)!;
  const preview = calculatePreviewSectionScore({ 0: "5", 1: "3", 2: "2", 3: ["0", "5"] },
    parsed.answers!, parsed.questionCount, parsed.scoreMaximum, parsed.choiceCount);
  assert.equal(preview.score, 75);
  assert.deepEqual(preview.questionScores.map(({ earned, maximum }) => [earned, maximum]), [[0.75, 1], [0.75, 1], [0.5, 1], [1, 1]]);
});

test("Preview applies saved category weights and keeps unanswered or wrong pairs at zero per row", () => {
  const parsed = validateAdminExamPartSettings(settings)!;
  const answers = parsed.answers!.map((answer, index) => ({ ...answer, categoryId: index < 2 ? "linked" : "other" }));
  const weights = { categoryScoring: true, categories: [
    { id: "linked", name: "เชื่อมโยง", position: 1, maxScore: 70 },
    { id: "other", name: "ความรู้", position: 2, maxScore: 30 },
  ] };
  const selections: Record<number, ExamAnswer>[] = [{ 0: "1", 1: "0" }, { 0: "1" }];
  for (const selection of selections) {
    const preview = calculatePreviewSectionScore({ ...selection, 3: ["0", "5"] }, answers, 4, 100, 6, weights);
    assert.equal(preview.score, 15);
    assert.deepEqual(preview.questionScores.slice(0, 2).map(({ earned, maximum, correct }) => [earned, maximum, correct]), [[0, 1, false], [0, 1, false]]);
  }
});

test("resaving TGAT3 cleans identical linked pairs and serializes their locked companion as one choice", () => {
  const saved = validateAdminExamPartSettings(settings)!;
  const parent = saved.answers![0];
  assert.equal(parent.scoring?.mode, "linked");
  if (parent.scoring?.mode !== "linked") throw new Error("Missing linked rule");
  const pair = parent.scoring.acceptedPairs[0];
  parent.scoring.acceptedPairs.push({ ...pair });
  saved.answers![1] = { value: "1,3", score: 1, type: "single", scoring: { mode: "multiple" }, categoryId: "companion" };
  saved.categories = [{ id: "companion", name: "Companion", position: 1 }];
  assert.equal(describeAuthoredPdfAnswerIssues(saved), "ตรวจประเภทคำตอบ คู่คำตอบ หรือคะแนนของข้อ 141, 142");
  const rules = saved.answers!.map((answer, index) => readAuthoredPdfAnswer(answer,
    { id: String(index), partId: "new-part", partTitle: "Part", questionNumber: index + 1, choiceCount: 6 }, saved.questionCount));
  const fixed = { ...saved, answers: toAuthoredPdfAnswers(rules, saved.answers!.map((answer) => answer.categoryId)) };
  assert.deepEqual(fixed.answers[0], settings.answers[0]);
  assert.deepEqual(fixed.answers[1], { ...settings.answers[1], categoryId: "companion" });
  assert.deepEqual(validatePdfVersionPart(part(fixed)), []);

  rules[0].acceptedPairs!.push({ ...pair, score: 1 });
  const conflict = { ...fixed, answers: toAuthoredPdfAnswers(rules, []) };
  assert.equal(describeAuthoredPdfAnswerIssues(conflict), "ตรวจประเภทคำตอบ คู่คำตอบ หรือคะแนนของข้อ 141");
});

test("a PDF rule must have an attainable full score before publication; old snapshots remain readable", () => {
  const parsed = validateAdminExamPartSettings(settings)!;
  parsed.answers![2].scoring = { mode: "weighted", weightedScores: { "3": 0.5 } };
  assert.deepEqual(validatePdfVersionPart(part(parsed)), []);
  assert.ok(validatePdfVersionPart(part(parsed), { forPublication: true }).includes("pdf-full-score-unreachable:new-part:3"));
  assert.match(describeAuthoredPdfAnswerIssues(parsed)!, /143/);
});

test("plain multiple-answer PDF keys match choices as a set and preserve all-or-nothing credit", () => {
  const row = { value: "3,1", type: "multiple", score: 2 };
  for (const [choices, earned] of [[["0", "2"], 2], [["2", "0"], 2], [["0"], 0], [["0", "1", "2"], 0], [[], 0]] as const) {
    const result = calculatePreviewSectionScore({ 0: [...choices] }, [row], 1);
    assert.equal(result.questionScores[0].earned, earned);
  }
});

test("legacy ordered pairs use both rows and never count the companion twice", () => {
  const key = [{ value: "B/C", type: "linked", score: 2 }, { value: "C", type: "single", score: 1 }];
  for (const [answers, expected] of [
    [{ 0: "1", 1: "2" }, 100], [{ 0: "2", 1: "1" }, 0], [{ 1: "2" }, 0], [{}, 0],
  ] as [Record<number, ExamAnswer>, number][]) {
    const result = calculatePreviewSectionScore(answers, key, 2);
    assert.deepEqual(result.questionScores.map((row) => row.maximum), [1, 1]);
    assert.equal(result.score, expected);
  }
});
