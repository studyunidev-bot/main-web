import assert from "node:assert/strict";
import { test } from "node:test";
import { describeCategoryScoringIssue, validateAdminExamPartSettings } from "../../src/components/webb/admin/admin-exam-part-settings-contract";
import { applyWebbCategoryScoring, splitWebbLinkedQuestionScores } from "../../src/server/webb/category-scoring";

const settings = {
  questionCount: 4, questionStart: 141, durationMinutes: 10, choiceCount: 4,
  scoreMaximum: 100, responseMode: "single" as const, categoryScoring: true, hideMultipleAnswerLabels: true,
  categories: [{ id: "a", name: "กลุ่มแรก", position: 1, maxScore: 30 }, { id: "b", name: "กลุ่มสอง", position: 2, maxScore: 70 }],
  answers: [
    { value: "1/2", score: 2, categoryId: "a", scoring: { mode: "linked" as const, pairedOrdinal: 2, acceptedPairs: [{ q1: "1", q2: "2", score: 2 }] } },
    { value: "2", score: 1, categoryId: "a" },
    { value: "1", score: 4, categoryId: "b" },
    { value: "2", score: 1, categoryId: "b" },
  ],
};

test("category weights and PDF label setting survive parsing; publication reports invalid assignments", () => {
  assert.deepEqual(validateAdminExamPartSettings(settings), settings);
  assert.equal(describeCategoryScoringIssue(settings), null);
  assert.match(describeCategoryScoringIssue({ ...settings, scoreMaximum: 99 })!, /100.*99/);
  const missing = structuredClone(settings);
  missing.answers[2].categoryId = "";
  assert.match(describeCategoryScoringIssue(missing)!, /143/);
  const crossCategory = structuredClone(settings);
  crossCategory.answers[1].categoryId = "b";
  assert.match(describeCategoryScoringIssue(crossCategory)!, /141.*142/);
});

test("scales within each category, preserving raw scores and configured order", () => {
  const questions = [
    { questionNumber: "141", earned: 2, maximum: 2, correct: true },
    { questionNumber: "142", earned: 0, maximum: 0, correct: false },
    { questionNumber: "143", earned: 0, maximum: 4, correct: false },
    { questionNumber: "144", earned: 1, maximum: 1, correct: true },
  ];
  const split = splitWebbLinkedQuestionScores(questions, [["141", "142"]]);
  assert.deepEqual(split.slice(0, 2).map(({ earned, maximum, correct }) => [earned, maximum, correct]), [[1, 1, true], [1, 1, true]]);
  const result = applyWebbCategoryScoring({ score: 0, maxScore: 100, questions: split }, settings);
  assert.equal(result.score, 44);
  assert.equal(result.maxScore, 100);
  assert.deepEqual(result.categories.map(({ categoryId, score, maxScore, questionCount }) => [categoryId, score, maxScore, questionCount]), [["a", 30, 30, 2], ["b", 14, 70, 2]]);
  assert.equal(result.questions[1].earned, 1);
  assert.equal(result.questions[2].categoryId, "b");
  const partial = splitWebbLinkedQuestionScores([{ ...questions[0], earned: 1 }, questions[1]], [["141", "142"]]);
  assert.deepEqual(partial.map(({ earned, maximum, correct }) => [earned, maximum, correct]), [[0.5, 1, false], [0.5, 1, false]]);
});
