import { describeCategoryScoringIssue, type AdminExamPartSettings } from "../../components/webb/admin/admin-exam-part-settings-contract";

type QuestionScore = {
  questionNumber: string;
  earned: number;
  maximum: number;
  correct: boolean;
  categoryId?: string;
  categoryTitle?: string;
};

export function splitWebbLinkedQuestionScores<T extends QuestionScore>(
  questions: readonly T[], pairs: readonly (readonly [string, string])[],
): T[] {
  if (!pairs.length) return [...questions];
  const questionsByNumber = new Map(questions.map((question) => [question.questionNumber, question]));
  const shares = new Map<string, { earned: number; maximum: number; correct: boolean }>();
  for (const [primary, companion] of pairs) {
    const first = questionsByNumber.get(primary);
    const second = questionsByNumber.get(companion);
    if (!first || !second || first.maximum <= 0 || second.maximum !== 0) continue;
    const share = { earned: first.earned / 2, maximum: first.maximum / 2, correct: first.earned === first.maximum };
    shares.set(primary, share);
    shares.set(companion, share);
  }
  return questions.map((question) => {
    const share = shares.get(question.questionNumber);
    return share ? { ...question, ...share } : question;
  });
}

export function applyWebbCategoryScoring<T extends { score: number; maxScore: number; questions: readonly QuestionScore[] }>(
  part: T, settings: AdminExamPartSettings,
) {
  const issue = describeCategoryScoringIssue(settings);
  if (!settings.categoryScoring || issue || part.questions.length !== settings.questionCount) {
    throw new Error(issue ?? "CATEGORY_SCORING_QUESTIONS_INVALID");
  }
  const categories = (settings.categories ?? []).filter((category) => category.maxScore !== undefined)
    .sort((left, right) => left.position - right.position);
  const totals = new Map(categories.map((category) => [category.id, { category, earned: 0, maximum: 0, count: 0 }]));
  const ordinals = new Set<number>();
  const questions = part.questions.map((question) => {
    const index = Number(question.questionNumber) - settings.questionStart;
    const categoryId = settings.answers?.[index]?.categoryId;
    const total = categoryId && totals.get(categoryId);
    if (!Number.isSafeInteger(index) || ordinals.has(index) || !total ||
      !Number.isFinite(question.earned) || !Number.isFinite(question.maximum) ||
      question.earned < 0 || question.earned > question.maximum) {
      throw new Error("CATEGORY_SCORING_QUESTIONS_INVALID");
    }
    ordinals.add(index);
    total.earned += question.earned;
    total.maximum += question.maximum;
    total.count++;
    return { ...question, categoryId: total.category.id, categoryTitle: total.category.name };
  });
  const weighted = Array.from(totals.values(), ({ category, earned, maximum, count }) => {
    if (maximum <= 0) throw new Error("CATEGORY_SCORING_MAXIMUM_INVALID");
    const maxScore = category.maxScore!;
    return { categoryId: category.id, title: category.name, score: earned / maximum * maxScore, maxScore, questionCount: count };
  });
  return { ...part, categoryScoring: true as const, questions, categories: weighted,
    score: weighted.reduce((sum, category) => sum + category.score, 0), maxScore: settings.scoreMaximum };
}

export function meanWebbPartPercentage(parts: readonly { score: number; maxScore: number }[]) {
  if (!parts.length) return 0;
  return parts.reduce((sum, part) => sum + (part.maxScore > 0 ? part.score / part.maxScore * 100 : 0), 0) / parts.length;
}
