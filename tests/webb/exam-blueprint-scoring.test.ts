import assert from "node:assert/strict";
import test from "node:test";
import { describeCategoryScoringIssue, type AdminExamPartSettings } from "../../src/components/webb/admin/admin-exam-part-settings-contract";
import { combinesByMean, type ExamScoringProfile } from "../../src/components/webb/admin/exam-scoring-profiles";
import { calculatePreviewSectionScore } from "../../src/components/webb/student/exam-scoring";
import { countResultQuestions } from "../../src/components/webb/student/result-types";
import { meanWebbPartPercentage } from "../../src/server/webb/category-scoring";
import { validateDraftScoringEntries } from "../../src/server/webb/draft-scoring-validation";
import { scoreWebbVersionedAnswers } from "../../src/server/webb/versioned-scoring";

function paper(profile: ExamScoringProfile, sections: [number, number][]): AdminExamPartSettings {
  const answers = sections.flatMap(([count], i) => Array.from({ length: count }, () => ({ value: "1", score: 1, categoryId: String(i) })));
  return { questionCount: answers.length, questionStart: 1, durationMinutes: 60, choiceCount: 4, scoreMaximum: 100,
    responseMode: "single", scoringProfile: profile, categoryScoring: true,
    categories: sections.map(([, maxScore], i) => ({ id: String(i), name: `Group ${i + 1}`, maxScore, position: i + 1 })), answers };
}

function preview(paper: AdminExamPartSettings, choices: Record<number, string>) {
  return calculatePreviewSectionScore(choices, paper.answers!, paper.questionCount, paper.scoreMaximum, paper.choiceCount, paper);
}

test("TGAT1 mock: all three pairs have the same score, blanks are separate, averaging uses full precision", () => {
  const settings = paper("tgat1-equal-v1", [[30, 50], [30, 50]]);
  assert.equal(describeCategoryScoringIssue(settings), null);
  for (const [a, b] of [[2, 3], [1, 5], [5, 6], [30, 31]]) {
    const result = preview(settings, { [a - 1]: "0", [b - 1]: "0" });
    assert(Math.abs(result.score - 10 / 3) < 1e-12);
    assert.deepEqual(countResultQuestions(result.questionScores), { correct: 2, wrong: 0, partial: 0, unanswered: 58 });
  }
  const original = preview(settings, { 0: "1", 1: "0", 2: "0", 3: "1" });
  assert.deepEqual(countResultQuestions(original.questionScores), { correct: 2, wrong: 2, partial: 0, unanswered: 56 });
  assert(Math.abs(meanWebbPartPercentage([original.score, 0, 0].map((score) => ({ score, maxScore: 100 }))) - 10 / 9) < 1e-12);
  assert.equal(preview(settings, {}).score, 0);
  assert.equal(preview(settings, { 59: "0" }).score.toFixed(2), "1.67");
  const wrong = preview(settings, Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i, "1"])));
  assert.equal(wrong.score, 0);
  assert.equal(countResultQuestions(wrong.questionScores).wrong, 60);
  settings.answers![0].score = 10;
  assert.match(describeCategoryScoringIssue(settings)!, /TGAT1.*1/);
  settings.scoringProfile = "authored";
  assert.equal(describeCategoryScoringIssue(settings), null);
});

const papers: [ExamScoringProfile, [number, number][], number, number][] = [
  ["tgat3-v1", [[15, 25], [15, 25], [15, 25], [15, 25]], 0, 25],
  ["tpat3-v1", [[45, 60], [25, 40]], 0, 60],
  ["tpat4-v1", [[24, 24], [16, 16], [24, 24], [16, 36]], 3, 36],
  ["tpat5-v1", [[50, 50], [50, 50]], 0, 50],
  ["netsat-language-paper-2570-2", [[30, 60], [20, 40]], 1, 40],
  ["tgat1-equal-v1", [[30, 50], [30, 50]], 0, 50],
];
for (const [profile, sections, chosen, expected] of papers) {
  test(`${profile}: full selected category and perfect paper`, () => {
    const settings = paper(profile, sections);
    assert.equal(describeCategoryScoringIssue(settings), null);
    const choices = Object.fromEntries(settings.answers!.flatMap((a, i) => a.categoryId === String(chosen) ? [[i, "0"]] : []));
    assert.equal(preview(settings, choices).score, expected);
    assert.equal(preview(settings, Object.fromEntries(settings.answers!.map((_, i) => [i, "0"]))).score, 100);
    settings.answers![0].categoryId = "1";
    assert.ok(describeCategoryScoringIssue(settings));
  });
}
test("TPAT2 combines three 100-point parts by mean; TGAT2 mock scores 1/80 without early rounding", () => {
  assert.equal(combinesByMean(["tpat2-component-v1", "tpat2-component-v1", "tpat2-component-v1"]), true);
  assert.equal(combinesByMean(["authored", "tpat2-component-v1"]), false);
  assert.equal(combinesByMean(["tgat1-equal-v1", "tgat2-v1", "tgat3-v1"]), true);
  assert.equal(describeCategoryScoringIssue(paper("tpat2-component-v1", [[50, 100]])), null);
  assert.ok(describeCategoryScoringIssue(paper("tgat2-v1", [[40, 100]])));
  assert.equal(meanWebbPartPercentage([60, 80, 100].map((score) => ({ score, maxScore: 100 }))), 80);
  assert.equal(preview(paper("authored", [[80, 100]]), { 0: "0" }).score, 1.25);
});

for (const [subject, maximum] of [["Applied Science", 4.2], ["Biology", 3.2]] as const) {
  test(`A-Level ${subject}: three statements use the saved scoring revision from draft validation to final score`, () => {
    const content = { schemaVersion: 2, prompt: "Three statements", blocks: [{ type: "rich-text", text: "True or false" }],
      response: { type: "linked", config: { responseIds: ["a", "b", "c"] } } };
    const question = { id: "q", partId: "main", ordinal: 1, content };
    const key = [{ questionId: "q", value: { a: "T", b: "F", c: "F" } }];
    const rules = [{ questionId: "q", algorithm: "three-statement", algorithmVersion: 1, maxScore: maximum }];
    validateDraftScoringEntries([question], key, rules);
    for (const [responses, expected] of [["FTT", 0], ["TTT", 0], ["TFT", maximum / 2], ["TFF", maximum], ["TF", maximum / 2]] as const) {
      const scored = scoreWebbVersionedAnswers({ questions: [{ ...question, questionId: question.id }], answerKey: { entries: key }, scoringRules: { entries: rules },
        answers: { q: { a: responses[0], b: responses[1], c: responses[2] ?? "" } } });
      assert.equal(scored.parts[0].score, expected);
    }
  });
}

for (const [subject, choices, choiceScore] of [["Math 1", 25, 3], ["Chemistry", 30, 2.5]] as const) {
  test(`A-Level ${subject}: a choice and a numerical answer have different maxima`, () => {
    const items = Array.from({ length: choices + 5 }, (_, index) => {
      const numerical = index >= choices;
      const id = String(index + 1);
      const content = numerical
        ? { schemaVersion: 2, prompt: "Numerical", blocks: [{ type: "rich-text", text: "Numerical" }],
            response: { type: "numeric", config: { precision: 0, tolerance: 0 } } }
        : { schemaVersion: 1, prompt: "Choice", responseType: "single", choices: [{ id: "a", text: "A" }, { id: "b", text: "B" }] };
      return { question: { questionId: id, partId: "paper", ordinal: index + 1, content },
        key: { questionId: id, value: numerical ? 0 : "a" },
        rule: { questionId: id, maxScore: numerical ? 5 : choiceScore, algorithm: "exact-match", algorithmVersion: 1 } };
    });
    const result = scoreWebbVersionedAnswers({ questions: items.map((item) => item.question),
      answerKey: { entries: items.map((item) => item.key) }, scoringRules: { entries: items.map((item) => item.rule) },
      partMaximums: { paper: 100 }, answers: { "1": "a", [String(choices + 1)]: 0 } });
    assert.equal(result.totalScore, choiceScore + 5);
    assert.equal(result.maxScore, 100);
  });
}

test("a scoped structured TGAT3 pair reads its own answers and counts both slots exactly once", () => {
  const rules = [
    { id: "r1", partId: "part1", questionNumber: 1, responseType: "single", singleCorrectChoice: "2", maxScore: 1 },
    { id: "r2", partId: "part2", questionNumber: 2, responseType: "linked", linkedPairQuestionNumber: 3, maxScore: 2,
      acceptedPairs: [{ q1: "1", q2: "2", score: 2 }, { q1: "2", q2: "2", score: 1 }] },
    { id: "r3", partId: "part2", questionNumber: 3, responseType: "single", isSecondOfLinkedPair: true, maxScore: 1 },
  ];
  const entries = rules.map((r) => ({ questionId: r.id, maxScore: r.maxScore, value: "A" }));
  const grade = (answers: Record<string, string>) => scoreWebbVersionedAnswers({
    questions: rules.map((r) => ({ partId: r.partId, questionId: r.id, ordinal: r.questionNumber })),
    partIds: new Set(["part2"]), answerKey: { entries }, scoringRules: { entries, tgat3Rules: rules }, answers,
  });
  const complete = grade({ r2: "0", r3: "1" });
  assert.equal(complete.totalScore, 100);
  assert.equal(complete.parts.length, 1);
  const partial = grade({ r2: "1", r3: "1" });
  assert.equal(partial.totalScore, 50);
  assert.deepEqual(countResultQuestions(partial.parts[0].questions!), { correct: 0, wrong: 0, partial: 2, unanswered: 0 });
  const halfAnswered = grade({ r2: "0" });
  assert.deepEqual(countResultQuestions(halfAnswered.parts[0].questions!), { correct: 0, wrong: 1, partial: 0, unanswered: 1 });
});
