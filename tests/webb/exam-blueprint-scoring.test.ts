import assert from "node:assert/strict";
import test from "node:test";
import { describeCategoryScoringIssue, resolveStandardTgat1Settings, type AdminExamPartSettings } from "../../src/components/webb/admin/admin-exam-part-settings-contract";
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

test("the reported TGAT1 round uses equal raw points on a standard legacy paper with environment-specific IDs", () => {
  const legacy = paper("authored", [[30, 50], [30, 50]]);
  delete legacy.scoringProfile;
  legacy.answers!.slice(0, 4).forEach((answer) => { answer.score = 10; });
  const choices = { 0: "1", 1: "0", 2: "0", 3: "1" };
  assert.equal(preview(legacy, choices).score.toFixed(1), "15.2");
  const corrected = resolveStandardTgat1Settings(legacy, "part-uuid", "TGAT1 การสื่อสารภาษาอังกฤษ")!;
  const result = preview(corrected, choices);
  assert.equal(result.score.toFixed(1), "3.3");
  assert(result.questionScores.every((row) => row.maximum === 1));
  assert.deepEqual(countResultQuestions(result.questionScores), { correct: 2, wrong: 2, partial: 0, unanswered: 56 });
  assert.equal(legacy.answers![0].score, 10);
  for (const subject of ["TGAT2", "TGAT3", "TPAT1", "ALEVEL", "NETSAT"]) {
    assert.equal(resolveStandardTgat1Settings(legacy, subject, subject), legacy);
  }
  const custom = structuredClone(legacy);
  custom.answers![0].scoring = { mode: "weighted", weightedScores: { "1": 10 } };
  assert.equal(resolveStandardTgat1Settings(custom, "TGAT1", ""), custom);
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

type AnswerScenario = {
  type: string; config: Record<string, unknown>; key: unknown; algorithm: string;
  ruleConfig?: Record<string, unknown>; cases: Array<[unknown, number]>;
};
const options = ["a", "b", "c"];
const scenarios: AnswerScenario[] = [
  { type: "single-choice", config: { optionIds: options }, key: "b", algorithm: "exact-match", cases: [["b", 2], ["a", 0]] },
  { type: "multiple-choice", config: { optionIds: options }, key: ["a", "c"], algorithm: "exact-match",
    cases: [[["c", "a"], 2], [["a"], 0], [["a", "b", "c"], 0]] },
  { type: "multiple-choice", config: { optionIds: options }, key: ["a", "c"], algorithm: "weighted-multiple",
    ruleConfig: { optionIds: options, weights: { a: 0.5, c: 1.5 } }, cases: [[["c"], 1.5], [["a", "c"], 2], [["b"], 0]] },
  { type: "numeric", config: { precision: 2, tolerance: 0.1 }, key: 1, algorithm: "numeric-tolerance",
    ruleConfig: { tolerance: 0.1 }, cases: [["1.10", 2], ["0.90", 2], ["1.11", 0], ["0.89", 0], [1, 2]] },
  { type: "short-text", config: { maxLength: 30, normalization: "case-insensitive" }, key: "yes", algorithm: "exact-match",
    cases: [[" YES ", 2], ["no", 0]] },
  { type: "linked", config: { responseIds: ["first", "second"] }, key: { first: "A", second: "B" }, algorithm: "exact-match",
    cases: [[{ second: "B", first: "A" }, 2], [{ first: "B", second: "A" }, 0]] },
];
for (const scenario of scenarios) {
  test(`published structured ${scenario.type} with ${scenario.algorithm} handles full, wrong and unanswered`, () => {
    const blocks = scenario.type.endsWith("-choice")
      ? [{ type: "choice-set", choices: options.map((id) => ({ id, text: id })) }]
      : [{ type: "rich-text", text: "Q" }];
    const content = { schemaVersion: 2, prompt: "Q", blocks,
      response: { type: scenario.type, config: scenario.config } };
    const question = { id: "q", partId: "part", ordinal: 1, content };
    const entries = [{ questionId: "q", value: scenario.key }];
    const rules = [{ questionId: "q", algorithm: scenario.algorithm, algorithmVersion: 1, maxScore: 2, config: scenario.ruleConfig }];
    validateDraftScoringEntries([question], entries, rules);
    for (const [answer, expected] of [...scenario.cases, [undefined, 0] as const]) {
      const result = scoreWebbVersionedAnswers({ questions: [{ ...question, questionId: question.id }], answers: answer === undefined ? {} : { q: answer },
        answerKey: { entries }, scoringRules: { entries: rules } });
      assert.equal(result.parts[0].questions![0].earned, expected);
      assert.equal(result.totalScore, expected * 50);
    }
  });
}

test("structured category IDs are scoped to the part in a combined paper", () => {
  const partIds = ["speaking", "reading"];
  const questions = partIds.map((partId, i) => ({ questionId: partId, partId, ordinal: i + 1 }));
  const entries = partIds.map((questionId) => ({ questionId, categoryId: "first", value: "A", maxScore: 1 }));
  const result = scoreWebbVersionedAnswers({ questions, answerKey: { entries }, scoringRules: { entries },
    answers: { speaking: "0" }, categoriesByPart: {
      speaking: [{ id: "first", name: "Conversation", position: 1 }],
      reading: [{ id: "first", name: "Passage", position: 1 }],
    } });
  assert.deepEqual(result.parts.map((part) => part.questions![0].categoryTitle), ["Conversation", "Passage"]);
});
