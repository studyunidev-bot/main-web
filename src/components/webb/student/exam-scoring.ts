import { clearExamState } from "./mock-exam-state";
import { readMockTgat3Rules } from "./mock-admin-content";
import { calculateTGAT3Summary, getTGAT3BlueprintPreset } from "../tgat3-scoring";
import type { PreviewQuestionScore } from "./result-types";
import { describeCategoryScoringIssue, type AdminExamPartAnswer, type AdminExamPartSettings } from "../admin/admin-exam-part-settings-contract";
import { gradeAuthoredPdfAnswer } from "../admin/authored-pdf-answer";
import { applyWebbCategoryScoring, splitWebbLinkedQuestionScores } from "../../../server/webb/category-scoring";

export type ExamAnswer = string | string[];
export type PreviewAnswerKeyEntry = AdminExamPartAnswer & {
  categoryTitle?: string;
};
export function calculatePreviewSectionScore(
  answers: Record<number, ExamAnswer>,
  answerKey: PreviewAnswerKeyEntry[],
  questionCount: number,
  scoreMaximum?: number,
  choiceCount = 4,
  categoryScoringSettings?: Pick<AdminExamPartSettings, "categoryScoring" | "categories">,
) {
  const count = questionCount > 0 ? questionCount : Math.max(answerKey.length, 60);
  const rawMax = scoreMaximum && scoreMaximum > 0 ? scoreMaximum : 100;
  const defaultPerQuestionScore = Number((rawMax / count).toFixed(2));

  const answerRows = Array.from({ length: count }, (_, index) => {
    const existing = answerKey[index];
    return {
      value: typeof existing?.value === "string" ? existing.value.trim() : "",
      score: Number(existing?.score) > 0 ? Number(existing.score) : defaultPerQuestionScore,
      ...(existing?.scoring ? { scoring: existing.scoring } : {}),
      ...(existing?.categoryId ? { categoryId: existing.categoryId } : {}),
      ...(existing?.categoryTitle ? { categoryTitle: existing.categoryTitle } : {}),
    };
  });

  const normalize = (value: string) => value
    .trim()
    .toUpperCase()
    .split(/[,+\s/]+/)
    .filter(Boolean)
    .map((choice) => (({ A: "1", B: "2", C: "3", D: "4", E: "5" } as Record<string, string>)[choice] || choice))
    .sort()
    .join(",");
  const actualAnswerAt = (ordinal: number) => {
    const selected = answers[ordinal - 1];
    if (Array.isArray(selected)) return selected.map((choice) => String(Number(choice) + 1));
    return selected === undefined || selected === "" ? undefined : String(Number(selected) + 1);
  };
  const linkedCompanions = new Set(answerRows.flatMap((item) =>
    item.scoring?.mode === "linked" ? [item.scoring.pairedOrdinal] : [],
  ));
  const rawQuestionScores: PreviewQuestionScore[] = answerRows.map((item, index) => {
    const selected = answers[index];
    const choices = (Array.isArray(selected) ? selected : selected === undefined || selected === null || selected === "" ? [] : [selected])
      .filter((choice) => String(choice).trim() !== "");
    const normalizedSelection = choices
      .map((choice) => String(Number(choice) + 1))
      .sort()
      .join(",");
    const expected = normalize(item.value);
    const exactMatch = choices.length > 0 && Boolean(expected) && normalizedSelection === expected;
    const authored = linkedCompanions.has(index + 1) ? { earned: 0, maximum: 0 }
      : gradeAuthoredPdfAnswer(item, actualAnswerAt(index + 1), choiceCount, actualAnswerAt);
    const maximum = authored?.maximum ?? item.score;
    const earned = authored?.earned ?? (exactMatch ? item.score : 0);
    return {
      questionIndex: index,
      questionNumber: String(index + 1),
      answer: choices.map((choice) => String(Number(choice) + 1)).join(", ") || "—",
      earned,
      maximum,
      correct: maximum > 0 && earned === maximum,
      ...(item.categoryId ? { categoryId: item.categoryId } : {}),
      ...(item.categoryTitle ? { categoryTitle: item.categoryTitle } : {}),
    };
  });
  const pairs = answerRows.flatMap((item, index) => item.scoring?.mode === "linked"
    ? [[String(index + 1), String(item.scoring.pairedOrdinal)] as const] : []);
  const questionScores = splitWebbLinkedQuestionScores(rawQuestionScores, pairs);
  const earned = questionScores.reduce((total, question) => total + question.earned, 0);
  const rawMaximum = questionScores.reduce((total, item) => total + item.maximum, 0);
  const reportedMaximum = 100;
  const result = {
    score:
      rawMaximum > 0
        ? Math.min(
            100,
            Math.round((earned / rawMaximum) * reportedMaximum * 10) / 10,
          )
        : 0,
    keyStatus: answerRows.every((item) => Boolean(item.value)) ? "ready" as const : "incomplete" as const,
    questionScores,
  };
  if (!categoryScoringSettings?.categoryScoring) return result;
  const settings: AdminExamPartSettings = {
    ...categoryScoringSettings, questionCount: count, questionStart: 1, durationMinutes: 1,
    choiceCount, scoreMaximum: rawMax, responseMode: "single", answers: answerRows,
  };
  if (result.keyStatus === "incomplete" || describeCategoryScoringIssue(settings)) {
    return { ...result, keyStatus: "incomplete" as const };
  }
  const weighted = applyWebbCategoryScoring({ score: result.score, maxScore: 100, questions: questionScores }, settings);
  return { ...result, score: weighted.score, maxScore: weighted.maxScore, categoryScoring: weighted.categoryScoring,
    questionScores: weighted.questions, categories: weighted.categories };
}

function calculateTGAT3PreviewScore(
  answers: Record<number, ExamAnswer>,
  questionCount: number,
  examSet: string,
) {
  const preset = getTGAT3BlueprintPreset();
  const mockRules = readMockTgat3Rules(examSet);
  const rules = mockRules && mockRules.length >= (questionCount || 60) ? mockRules : preset;

  const count = questionCount > 0 ? questionCount : rules.length;
  const answerRules = rules.slice(0, count);
  const hasCompleteKey = answerRules.length === questionCount && answerRules.every((rule) => {
    if (rule.isSecondOfLinkedPair) return true;
    if (!Number.isFinite(rule.maxScore) || rule.maxScore <= 0) return false;
    switch (rule.responseType) {
      case "single": return Boolean(rule.singleCorrectChoice);
      case "weighted": return Boolean(rule.weightedScores && Object.keys(rule.weightedScores).length);
      case "multiple": return Boolean(rule.targetChoices?.length);
      case "linked": return Boolean(rule.acceptedPairs?.length);
      default: return false;
    }
  });
  if (!hasCompleteKey) return { score: null, keyStatus: "incomplete" as const, questionScores: [] };

  const normalizedAnswers = Object.fromEntries(
    Object.entries(answers).map(([index, answer]) => [
      index,
      Array.isArray(answer)
        ? answer.map((choice) => String(Number(choice) + 1))
        : answer === "" || answer === undefined
          ? ""
          : String(Number(answer) + 1),
    ]),
  );
  const summary = calculateTGAT3Summary(answerRules, normalizedAnswers);
  const choiceLabel = (value: unknown) => {
    const choices = Array.isArray(value) ? value : value === undefined ? [] : [value];
    return choices.map((choice) => String(choice)).join(", ") || "—";
  };
  const questionScores: PreviewQuestionScore[] = summary.questionScores.map((question) => {
    const answer = question.pairedQuestionNumber
      ? `${choiceLabel(normalizedAnswers[question.questionNumber - 1])} → ${choiceLabel(normalizedAnswers[question.pairedQuestionNumber - 1])}`
      : choiceLabel(normalizedAnswers[question.questionNumber - 1]);
    return {
      questionIndex: question.questionNumber - 1,
      questionNumber: question.pairedQuestionNumber
        ? `${question.questionNumber}–${question.pairedQuestionNumber}`
        : String(question.questionNumber),
      answer,
      earned: question.rawScore,
      maximum: question.maxRawScore,
      correct: question.rawScore >= question.maxRawScore,
      groupIndex: Number(question.partId.replace("part", "")),
    };
  });
  return { score: summary.scaledTotalScore, keyStatus: "ready" as const, questionScores };
}

export function calculatePreviewResult(
  productId: string,
  answers: Record<number, ExamAnswer>,
  answerKey: PreviewAnswerKeyEntry[],
  questionCount: number,
  scoreMaximum: number | undefined,
  examSet: string,
) {
  return productId === "tgat3"
    ? calculateTGAT3PreviewScore(answers, questionCount, examSet)
    : calculatePreviewSectionScore(answers, answerKey, questionCount, scoreMaximum);
}

export function clearTrialAttempt(resultKey: string, answerKey: string, startedAtKey: string) {
  try {
    clearExamState(resultKey, answerKey, startedAtKey);
  } catch {
    /* Trial data is isolated from the student's saved exam results. */
  }
}

