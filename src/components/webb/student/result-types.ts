export const RESULT_PART_COLORS = ["#0066a7", "#ff673f", "#4168ff", "#10b981", "#8b5cf6", "#f59e0b"];

export type ResultCategoryScore = {
  categoryId: string;
  title: string;
  score: number;
  maxScore: number;
  questionCount: number;
};

export type WeightedResultPart = {
  categoryScoring?: true;
  categories?: ResultCategoryScore[];
};

export type ResultQuestionScore = {
  questionIndex: number;
  questionNumber: string;
  answer: unknown;
  earned: number;
  maximum: number;
  correct: boolean;
  groupIndex?: number;
  categoryId?: string;
  categoryTitle?: string;
};

export type PreviewQuestionScore = ResultQuestionScore & { answer: string };

export function formatResultAnswer(value: unknown): string | undefined {
  if (Array.isArray(value)) return value.map(formatResultAnswer).filter(Boolean).join(",") || undefined;
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, entry]) => {
      const answer = formatResultAnswer(entry);
      return answer ? [`${key}: ${answer}`] : [];
    }).join(" · ") || undefined;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return undefined;
  const answer = value.trim();
  return answer && answer !== "—" ? answer : undefined;
}

export function isTgat3ResultPart(part: { partId: string; partCode?: string | null; title?: string }): boolean {
  const code = part.partCode?.trim();
  if (code) return /^tgat[\s_-]*3$/i.test(code);
  return /^tgat[\s_-]*3(?:-part)?$/i.test(part.partId) || /^tgat[\s_-]*3(?:\s|$)/i.test(part.title?.trim() ?? "");
}

type GradedResponse = { answer?: unknown; correct: boolean; earned: number };

export function resultQuestionStatus(question: GradedResponse) {
  if (formatResultAnswer(question.answer) === undefined) return "unanswered";
  if (question.correct) return "correct";
  return question.earned > 0 ? "partial" : "wrong";
}

export function countResultQuestions(questions: readonly GradedResponse[]) {
  const counts = { correct: 0, wrong: 0, unanswered: 0, partial: 0 };
  for (const question of questions) counts[resultQuestionStatus(question)]++;
  return counts;
}

export function resultCountSummary(counts: ReturnType<typeof countResultQuestions>) {
  const partial = counts.partial ? ` · ถูกบางส่วน ${counts.partial}` : "";
  return `· ถูก ${counts.correct} · ผิด ${counts.wrong}${partial} · ยังไม่ตอบ ${counts.unanswered}`;
}

export type PreviewResultPart = WeightedResultPart & {
  id: string;
  partId: string;
  title: string;
  score: number;
  maxScore?: number;
  keyStatus: "ready" | "incomplete";
  questionScores: PreviewQuestionScore[];
};

