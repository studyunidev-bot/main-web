import {
  gradeTGAT3Question,
  normalizeChoice,
  type TGAT3AnswerRule,
} from "../tgat3-scoring";
import type { AdminExamPartAnswer, AdminExamPartSettings } from "./admin-exam-part-settings-contract";

function linkedChoiceKey(pair: { q1: string; q2: string }) {
  return JSON.stringify([normalizeChoice(pair.q1), normalizeChoice(pair.q2)]);
}

export function toAuthoredPdfAnswer(rule: TGAT3AnswerRule, categoryId?: string): AdminExamPartAnswer {
  const base = { score: rule.maxScore, ...(categoryId ? { categoryId } : {}) };
  if (rule.responseType === "linked") {
    const seen = new Set<string>();
    const pairs = (rule.acceptedPairs ?? []).filter((pair) => {
      const key = `${linkedChoiceKey(pair)}:${pair.score}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const first = pairs[0];
    return {
      ...base,
      value: first ? `${first.q1}/${first.q2}` : "",
      type: "single",
      scoring: {
        mode: "linked",
        pairedOrdinal: rule.linkedPairQuestionNumber ?? rule.questionNumber + 1,
        acceptedPairs: pairs,
      },
    };
  }
  if (rule.responseType === "weighted") {
    const weightedScores = rule.weightedScores ?? {};
    const highest = Object.entries(weightedScores).sort((left, right) => right[1] - left[1])[0];
    return { ...base, value: highest?.[0] ?? "", type: "single", scoring: { mode: "weighted", weightedScores } };
  }
  if (rule.responseType === "multiple") {
    return { ...base, value: (rule.targetChoices ?? []).join(","), type: "multiple", scoring: { mode: "multiple" } };
  }
  return { ...base, value: rule.singleCorrectChoice ?? "", type: "single", scoring: { mode: "single" } };
}

export function toAuthoredPdfAnswers(rules: readonly TGAT3AnswerRule[], categoryIds: readonly (string | undefined)[]) {
  const companions = new Map(rules.flatMap((rule) => rule.responseType === "linked"
    ? [[rule.linkedPairQuestionNumber ?? rule.questionNumber + 1, rule] as const] : []));
  return rules.map((rule, index) => {
    const answer = toAuthoredPdfAnswer(rule, categoryIds[index]);
    const parent = companions.get(rule.questionNumber);
    if (!parent || rule.responseType === "linked") return answer;
    return { ...answer, type: "single", scoring: { mode: "single" as const }, value: parent.acceptedPairs?.[0]?.q2 ?? "" };
  });
}

export function readAuthoredPdfAnswer(
  answer: AdminExamPartAnswer,
  row: Pick<TGAT3AnswerRule, "id" | "questionNumber" | "partId" | "partTitle" | "choiceCount">,
  answerCount: number,
): TGAT3AnswerRule {
  const base = { ...row, maxScore: answer.score };
  if (answer.scoring?.mode === "linked") {
    return { ...base, responseType: "linked", linkedPairQuestionNumber: answer.scoring.pairedOrdinal,
      acceptedPairs: answer.scoring.acceptedPairs };
  }
  if (answer.scoring?.mode === "weighted" || answer.type === "weighted") {
    return { ...base, responseType: "weighted",
      weightedScores: answer.scoring?.mode === "weighted" ? answer.scoring.weightedScores : {} };
  }
  if (answer.scoring?.mode === "multiple" || answer.type === "multiple") {
    return { ...base, responseType: "multiple", targetChoices: answer.value.split(",").map(normalizeChoice).filter(Boolean) };
  }
  if (answer.type === "linked" && row.questionNumber < answerCount) {
    const [q1, q2] = answer.value.split("/").map(normalizeChoice);
    return { ...base, responseType: "linked", linkedPairQuestionNumber: row.questionNumber + 1,
      acceptedPairs: q1 && q2 ? [{ q1, q2, score: answer.score }] : [] };
  }
  return { ...base, responseType: "single", singleCorrectChoice: normalizeChoice(answer.value) };
}

export function authoredPdfAnswerIssues(settings: AdminExamPartSettings): number[] {
  const answers = settings.answers ?? [];
  const pairedOrdinals = new Set<number>();
  const validChoice = (value: string) => {
    const choice = Number(normalizeChoice(value));
    return Number.isInteger(choice) && choice >= 1 && choice <= settings.choiceCount;
  };
  return answers.flatMap((answer, index) => {
    const scoring = answer.scoring;
    if (!scoring) return [];
    const ordinal = index + 1;
    const invalid = [ordinal];
    if (pairedOrdinals.has(ordinal)) return scoring.mode !== "linked" && answer.type === "single" ? [] : invalid;
    if (answer.type !== (scoring.mode === "multiple" ? "multiple" : "single")) return invalid;
    if (scoring.mode === "weighted") {
      const entries = Object.entries(scoring.weightedScores);
      return entries.length > 0 && entries.every(([choice, score]) => validChoice(choice) && score <= answer.score) ? [] : invalid;
    }
    if (scoring.mode === "linked") {
      const pairedOrdinal = scoring.pairedOrdinal;
      const keys = scoring.acceptedPairs.map(linkedChoiceKey);
      if (pairedOrdinal !== ordinal + 1 || pairedOrdinal > settings.questionCount || !answers[pairedOrdinal - 1] ||
        pairedOrdinals.has(ordinal) || pairedOrdinals.has(pairedOrdinal) ||
        keys.length === 0 || new Set(keys).size !== keys.length ||
        scoring.acceptedPairs.some((pair) => !validChoice(pair.q1) || !validChoice(pair.q2) || pair.score > answer.score)) return invalid;
      pairedOrdinals.add(pairedOrdinal);
      return [];
    }
    const choices = scoring.mode === "multiple" ? answer.value.split(",") : [answer.value];
    return choices.every(validChoice) && new Set(choices.map(normalizeChoice)).size === choices.length ? [] : invalid;
  });
}

// Used on publication only so existing attempts keep their original grading contract.
export function unreachablePdfMaximums(settings: AdminExamPartSettings): number[] {
  return (settings.answers ?? []).flatMap((answer, index) => {
    const scoring = answer.scoring;
    if (scoring?.mode === "weighted" && !Object.values(scoring.weightedScores).includes(answer.score)) return [index + 1];
    if (scoring?.mode === "linked" && !scoring.acceptedPairs.some((pair) => pair.score === answer.score)) return [index + 1];
    return [];
  });
}

export function describeAuthoredPdfAnswerIssues(settings: AdminExamPartSettings): string | null {
  const ordinals = authoredPdfAnswerIssues(settings);
  if (!ordinals.length) {
    const missing = unreachablePdfMaximums(settings);
    return missing.length ? `ไม่มีคำตอบที่ได้คะแนนเต็มในข้อ ${missing.map((ordinal) => settings.questionStart + ordinal - 1).join(", ")}` : null;
  }
  const numbers = ordinals.slice(0, 5).map((ordinal) => settings.questionStart + ordinal - 1);
  return `ตรวจประเภทคำตอบ คู่คำตอบ หรือคะแนนของข้อ ${numbers.join(", ")}${ordinals.length > numbers.length ? ", …" : ""}`;
}

/** Legacy PDF editors stored an ordered adjacent pair as one "A/B" key on the first row. */
export function resolvePdfAnswerPairs<T extends AdminExamPartAnswer>(answers: readonly T[], choiceCount: number) {
  return answers.map((answer, index) => {
    if (answer.scoring || answer.type !== "linked" || index + 1 >= answers.length) return answer;
    const choices = answer.value.split("/").map(normalizeChoice);
    if (choices.length !== 2 || choices.some((choice) => !/^\d+$/.test(choice) || Number(choice) < 1 || Number(choice) > choiceCount)) return answer;
    return { ...answer, scoring: { mode: "linked" as const, pairedOrdinal: index + 2,
      acceptedPairs: [{ q1: choices[0], q2: choices[1], score: answer.score }] } };
  });
}

export function matchesPdfChoiceKey(key: string, selection: unknown): boolean {
  const choices = (value: string) => value.split(/[,+\s/]+/).map(normalizeChoice).filter(Boolean).sort();
  const actual = Array.isArray(selection) ? selection.map(normalizeChoice).sort()
    : choices(String(selection ?? ""));
  const expected = choices(key);
  return expected.length > 0 && actual.length === expected.length &&
    actual.every((choice, index) => choice === expected[index]);
}

export function gradeAuthoredPdfAnswer(
  answer: AdminExamPartAnswer,
  studentAnswer: unknown,
  choiceCount: number,
  answerAtOrdinal: (ordinal: number) => unknown,
): { earned: number; maximum: number } | null {
  if (!answer.scoring) return null;
  const rule = readAuthoredPdfAnswer(answer, { id: "", partId: "", partTitle: "", questionNumber: 0, choiceCount }, 0);
  const pairedAnswer = rule.linkedPairQuestionNumber ? answerAtOrdinal(rule.linkedPairQuestionNumber) : undefined;
  return { earned: gradeTGAT3Question(rule, studentAnswer, pairedAnswer, choiceCount), maximum: rule.maxScore };
}
