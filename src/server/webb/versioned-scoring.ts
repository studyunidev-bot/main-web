import { calculateTGAT3Summary, isValidTgat3ScoringRule, normalizeChoice } from "../../components/webb/tgat3-scoring.ts";
import { parseStructuredQuestion, validateQuestionResponse } from "./exam-authoring-contract.ts";
import { scoreWithRegisteredAlgorithm } from "./scoring-handler-registry.ts";

type VersionQuestionRef = { partId: string; questionId: string; ordinal: number; content?: unknown };
export type ScoreCategory = { id: string; name: string; position: number };
export type ScoringCategorySnapshot = {
  categoriesByPart: Record<string, ScoreCategory[]>;
  assignmentsByPart: Record<string, Record<string, string | null>>;
};
type Entry = Record<string, unknown>;
const asRecord = (value: unknown): Entry => value && typeof value === "object" && !Array.isArray(value) ? value as Entry : {};
const asRows = (value: unknown): Entry[] => Array.isArray(value) ? value.filter((row): row is Entry => !!row && typeof row === "object" && !Array.isArray(row)) : [];
const CATEGORY_SNAPSHOT_KEY = "__webbCategorySnapshot";

export function attachScoringCategorySnapshot(scoringRules: unknown, snapshot: ScoringCategorySnapshot) {
  return { ...asRecord(scoringRules), [CATEGORY_SNAPSHOT_KEY]: snapshot };
}

export function readScoringCategorySnapshot(scoringRules: unknown): ScoringCategorySnapshot | null {
  const value = asRecord(asRecord(scoringRules)[CATEGORY_SNAPSHOT_KEY]);
  if (!Object.keys(value).length) return null;
  const categoriesByPart: ScoringCategorySnapshot["categoriesByPart"] = {};
  for (const [partId, rows] of Object.entries(asRecord(value.categoriesByPart))) {
    if (!Array.isArray(rows)) continue;
    categoriesByPart[partId] = rows.flatMap((row) => {
      const category = asRecord(row);
      return typeof category.id === "string" && typeof category.name === "string" &&
        typeof category.position === "number" && Number.isInteger(category.position)
        ? [{ id: category.id, name: category.name, position: category.position }]
        : [];
    });
  }
  const assignmentsByPart: ScoringCategorySnapshot["assignmentsByPart"] = {};
  for (const [partId, assignments] of Object.entries(asRecord(value.assignmentsByPart))) {
    const parsed: Record<string, string | null> = {};
    for (const [ordinal, categoryId] of Object.entries(asRecord(assignments))) {
      if (/^\d+$/.test(ordinal) && (typeof categoryId === "string" || categoryId === null)) {
        parsed[ordinal] = categoryId;
      }
    }
    assignmentsByPart[partId] = parsed;
  }
  return { categoriesByPart, assignmentsByPart };
}

const selected = (value: unknown): string[] => {
  const values = Array.isArray(value) ? value : value === undefined || value === null || value === "" ? [] : [value];
  return values.map((choice) => {
    const text = String(choice).trim().toUpperCase();
    if (/^\d+$/.test(text)) return String(Number(text) + 1);
    return normalizeChoice(text);
  }).filter(Boolean).sort();
};
const expected = (value: unknown): string[] => {
  const values = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,+\s/]+/) : [];
  return values.map((choice) => normalizeChoice(String(choice))).filter(Boolean).sort();
};

export function scoreWebbVersionedAnswers(input: {
  questions: readonly VersionQuestionRef[];
  answerKey: unknown;
  scoringRules: unknown;
  answers: Record<string, unknown>;
  partMaximums?: Record<string, number>;
  partIds?: ReadonlySet<string> | null;
  categoriesByPart?: Record<string, readonly ScoreCategory[]>;
  categoryAssignmentsByPart?: Record<string, Readonly<Record<string, string | null>>>;
}) {
  const keyEntries = asRows(asRecord(input.answerKey).entries);
  const scoring = asRecord(input.scoringRules);
  const scoreEntries = asRows(scoring.entries);
  const categorySnapshot = readScoringCategorySnapshot(input.scoringRules);
  const categoriesByPart = input.categoriesByPart || categorySnapshot?.categoriesByPart || {};
  const categoryAssignmentsByPart = input.categoryAssignmentsByPart || categorySnapshot?.assignmentsByPart || {};
  const questionIds = new Set(input.questions.map((question) => question.questionId));
  const keysById = new Map(keyEntries.map((row) => [String(row.questionId ?? ""), row]));
  const scoresById = new Map(scoreEntries.map((row) => [String(row.questionId ?? ""), row]));
  const categoryNames = new Map(Object.entries(categoriesByPart).map(([partId, categories]) =>
    [partId, new Map(categories.map((category) => [category.id, category.name]))]));
  const localOrdinals = new Map<string, string>();
  const nextLocalOrdinal = new Map<string, number>();
  for (const question of input.questions) {
    const ordinal = (nextLocalOrdinal.get(question.partId) || 0) + 1;
    nextLocalOrdinal.set(question.partId, ordinal);
    localOrdinals.set(question.questionId, String(ordinal));
  }
  const categoryIdFor = (question: VersionQuestionRef, rule: Entry) => {
    const assignments = categoryAssignmentsByPart[question.partId];
    const localOrdinal = localOrdinals.get(question.questionId) || String(question.ordinal);
    const localAssignmentExists = assignments && Object.prototype.hasOwnProperty.call(assignments, localOrdinal);
    const ordinalAssignmentExists = assignments && Object.prototype.hasOwnProperty.call(assignments, String(question.ordinal));
    const assignment = localAssignmentExists
      ? assignments[localOrdinal]
      : ordinalAssignmentExists
        ? assignments[String(question.ordinal)]
        : undefined;
    const names = categoryNames.get(question.partId);
    if (typeof assignment === "string" && names?.has(assignment)) {
      return assignment;
    }
    return typeof rule.categoryId === "string" && names?.has(rule.categoryId) ? rule.categoryId : undefined;
  };
  const categoryFieldsFor = (question: VersionQuestionRef, rule: Entry) => {
    const categoryId = categoryIdFor(question, rule);
    return categoryId ? { categoryId, categoryTitle: categoryNames.get(question.partId)?.get(categoryId) } : {};
  };
  if (!input.questions.length || questionIds.size !== input.questions.length ||
    keysById.size !== input.questions.length || scoresById.size !== input.questions.length ||
    input.questions.some((question) => !keysById.has(question.questionId) || !scoresById.has(question.questionId))) {
    throw new Error("VERSIONED_SCORING_BINDING_INVALID");
  }

  const partIds = input.partIds;
  const questions = partIds ? input.questions.filter((question) => partIds.has(question.partId)) : input.questions;
  if (!questions.length) throw new Error("VERSIONED_SCORING_BINDING_INVALID");
  const tgat3Rules = asRows(scoring.tgat3Rules);
  if (tgat3Rules.length) {
    if (tgat3Rules.length !== input.questions.length || tgat3Rules.some((rule, index) =>
      !isValidTgat3ScoringRule(rule) || rule.questionNumber !== input.questions[index].ordinal)) {
      throw new Error("TGAT3_SCORING_REVISION_INVALID");
    }
    const questionByOrdinal = new Map(questions.map((question) => [question.ordinal, question]));
    const scopedRules = tgat3Rules.filter((rule) => questionByOrdinal.has(Number(rule.questionNumber)));
    const normalizedAnswers = Object.fromEntries(scopedRules.map((rule, index) => {
      const question = questionByOrdinal.get(Number(rule.questionNumber))!;
      return [index, selected(input.answers[question.questionId])];
    }));
    const summary = calculateTGAT3Summary(scopedRules as never, normalizedAnswers);
    if (!Number.isFinite(summary.scaledTotalScore)) throw new Error("SCORING_RESULT_INVALID");
    const ruleByOrdinal = new Map(tgat3Rules.map((rule) => [Number(rule.questionNumber), rule]));
    const questionScores: Array<(typeof summary.questionScores)[number] & { categoryId?: string; categoryTitle?: string }> = summary.questionScores.flatMap((row) => {
      const ordinals = row.pairedQuestionNumber ? [row.questionNumber, row.pairedQuestionNumber] : [row.questionNumber];
      return ordinals.map((ordinal) => {
        const question = questionByOrdinal.get(ordinal);
        const rule = ruleByOrdinal.get(ordinal);
        if (!question || !rule) throw new Error("TGAT3_SCORING_REVISION_INVALID");
        return { partId: row.partId, questionNumber: ordinal, rawScore: row.rawScore / ordinals.length,
          maxRawScore: row.maxRawScore / ordinals.length, ...categoryFieldsFor(question, rule) };
      });
    });
    const totalsByPart = new Map<string, Map<string, { earned: number; possible: number; count: number }>>();
    for (const row of questionScores) {
      if (!row.categoryId || !row.categoryTitle) continue;
      const categories = totalsByPart.get(row.partId) || new Map<string, { earned: number; possible: number; count: number }>();
      const total = categories.get(row.categoryId) || { earned: 0, possible: 0, count: 0 };
      total.earned += row.rawScore;
      total.possible += row.maxRawScore;
      total.count += 1;
      categories.set(row.categoryId, total);
      totalsByPart.set(row.partId, categories);
    }
    const sections = summary.sections.filter((section) => section.questionCount > 0).map((section) => {
      const totals = totalsByPart.get(section.partId);
      const categories = [...(totals?.entries() || [])].map(([categoryId, total]) => ({
        categoryId,
        title: categoryNames.get(section.partId)?.get(categoryId) || categoryId,
        score: total.possible > 0 ? total.earned / total.possible * 100 : 0,
        maxScore: 100,
        questionCount: total.count,
      }));
      const questions = questionScores
        .filter((row) => row.partId === section.partId)
        .map((row, questionIndex) => {
          const question = questionByOrdinal.get(row.questionNumber);
          const rawAnswer = question ? input.answers[question.questionId] : undefined;
          const answer = Array.isArray(rawAnswer)
            ? rawAnswer.map(String).join(",")
            : rawAnswer === undefined || rawAnswer === null || rawAnswer === "" ? "—" : String(rawAnswer);
          return {
            questionIndex,
            questionNumber: String(row.questionNumber),
            answer,
            earned: row.rawScore,
            maximum: row.maxRawScore,
            correct: row.rawScore >= row.maxRawScore,
            ...(row.categoryId ? { categoryId: row.categoryId, categoryTitle: row.categoryTitle } : {}),
          };
        });
      return {
        ...section,
        title: section.partTitle,
        score: section.scaledScore,
        maxScore: 100,
        ...(questions.length ? { questions } : {}),
        ...(categories.length ? { categories } : {}),
      };
    });
    return {
      totalScore: summary.scaledTotalScore,
      maxScore: 100,
      parts: sections,
      questions: questionScores,
    };
  }

  const questionResults = questions.map((question) => {
    const key = keysById.get(question.questionId)!;
    const rule = scoresById.get(question.questionId)!;
    const maximum = Number(rule.maxScore);
    if (asRecord(question.content).schemaVersion === 1) {
      let authored;
      try { authored = parseStructuredQuestion({ id: question.questionId, partId: question.partId, ordinal: question.ordinal, content: question.content }); }
      catch { throw new Error("QUESTION_RESPONSE_CONTRACT_INVALID"); }
      if (authored.content.schemaVersion !== 1 || !Number.isFinite(maximum) || maximum <= 0) throw new Error("SCORING_REVISION_INVALID");
      const allowed = new Set(authored.content.choices.map((choice) => choice.id));
      const keyValues = Array.isArray(key.value) ? key.value : typeof key.value === "string" ? key.value.split(/[,+\s/]+/) : [];
      const expectedIds = keyValues.map(String).filter(Boolean).sort();
      if (!expectedIds.length || expectedIds.some((value) => !allowed.has(value))) throw new Error("SCORING_REVISION_INVALID");
      const submitted = input.answers[question.questionId];
      const answerIds = submitted === undefined ? [] : Array.isArray(submitted) ? submitted : [submitted];
      if (answerIds.some((value) => typeof value !== "string" || !allowed.has(value)) ||
        (authored.content.responseType === "single" && answerIds.length > 1) ||
        new Set(answerIds).size !== answerIds.length) throw new Error("ANSWER_RESPONSE_INVALID");
      const answer = [...answerIds].sort().join(",");
      const correct = answer !== "" && answer === expectedIds.join(",");
      return { questionId: question.questionId, partId: question.partId, ordinal: question.ordinal,
        ...categoryFieldsFor(question, rule),
        answer, earned: correct ? maximum : 0, maximum, correct };
    }
    if (asRecord(question.content).schemaVersion === 2) {
      let authored;
      try {
        authored = parseStructuredQuestion({ id: question.questionId, partId: question.partId, ordinal: question.ordinal, content: question.content });
      } catch {
        throw new Error("QUESTION_RESPONSE_CONTRACT_INVALID");
      }
      const submitted = input.answers[question.questionId];
      if (submitted !== undefined && !validateQuestionResponse(authored, submitted).valid) throw new Error("ANSWER_RESPONSE_INVALID");
      const algorithm = rule.algorithm;
      const algorithmVersion = rule.algorithmVersion;
      if (typeof algorithm !== "string" || typeof algorithmVersion !== "number") throw new Error("SCORING_ALGORITHM_UNSUPPORTED");
      const response = submitted === undefined ? null : validateQuestionResponse(authored, submitted);
      if (response && !response.valid) throw new Error("ANSWER_RESPONSE_INVALID");
      const hasAnswer = submitted !== undefined;
      const evaluated = scoreWithRegisteredAlgorithm({
        algorithm, version: algorithmVersion, response: response?.valid ? response.normalized : key.value,
        answerKey: key.value, maxScore: maximum, config: rule.config,
      });
      if (evaluated.status === "unsupported-algorithm") throw new Error("SCORING_ALGORITHM_UNSUPPORTED");
      if (evaluated.status === "pending-manual-review") throw new Error("MANUAL_REVIEW_REQUIRES_RESULT_STATE");
      if (evaluated.status !== "scored") throw new Error("SCORING_REVISION_INVALID");
      return { questionId: question.questionId, partId: question.partId, ordinal: question.ordinal,
        ...categoryFieldsFor(question, rule),
        answer: response?.valid ? response.normalized : null, earned: hasAnswer ? evaluated.score : 0, maximum: evaluated.maxScore,
        correct: hasAnswer && evaluated.score === evaluated.maxScore };
    }
    if (!Number.isFinite(maximum) || maximum <= 0 || typeof key.value !== "string" || !key.value.trim()) {
      throw new Error("SCORING_REVISION_INVALID");
    }
    const answer = selected(input.answers[question.questionId]);
    const correct = answer.join(",") === expected(key.value).join(",");
    return { questionId: question.questionId, partId: question.partId, ordinal: question.ordinal,
      ...categoryFieldsFor(question, rule),
      answer: answer.join(","), earned: correct ? maximum : 0, maximum, correct };
  });
  const maximum = questionResults.reduce((sum, row) => sum + row.maximum, 0);
  const earned = questionResults.reduce((sum, row) => sum + row.earned, 0);
  const grouped = new Map<string, { partId: string; score: number; maxScore: number }>();
  for (const row of questionResults) {
    const part = grouped.get(row.partId) || { partId: row.partId, score: 0, maxScore: 0 };
    part.score += row.earned;
    part.maxScore += row.maximum;
    grouped.set(row.partId, part);
  }
  const configured = input.partMaximums;
  const parts = [...grouped.values()].map((part) => {
    const target = configured?.[part.partId];
    if (configured && (typeof target !== "number" || !Number.isInteger(target) || target < 1 || target > 100_000)) throw new Error("SCORING_REVISION_INVALID");
    const partQuestions = questionResults
      .filter((q) => q.partId === part.partId)
      .map((q, idx) => ({
        questionIndex: idx,
        questionNumber: String(q.ordinal),
        answer: q.answer === "" ? "—" : q.answer ?? "—",
        earned: q.earned,
        maximum: q.maximum,
        correct: q.correct,
        ...(q.categoryId ? { categoryId: q.categoryId, categoryTitle: q.categoryTitle } : {}),
      }));
    const categories = (categoriesByPart[part.partId] || [])
      .map((category) => {
        const categorized = questionResults.filter((question) => question.partId === part.partId && question.categoryId === category.id);
        if (categorized.length === 0) return null;
        const earned = categorized.reduce((sum, question) => sum + question.earned, 0);
        const possible = categorized.reduce((sum, question) => sum + question.maximum, 0);
        return { categoryId: category.id, title: category.name, score: possible > 0 ? earned / possible * 100 : 0,
          maxScore: 100, questionCount: categorized.length };
      }).filter((category): category is NonNullable<typeof category> => category !== null);
    return {
      partId: part.partId,
      score: target === undefined ? part.score : part.score / part.maxScore * target,
      maxScore: target === undefined ? part.maxScore : target,
      ...(categories.length ? { categories } : {}),
      questions: partQuestions,
    };
  });
  const configuredMaximum = configured ? parts.reduce((sum, part) => sum + part.maxScore, 0) : 100;
  const configuredEarned = configured ? parts.reduce((sum, part) => sum + part.score, 0) : maximum > 0 ? earned / maximum * 100 : 0;
  return {
    totalScore: Math.min(configuredMaximum, configuredEarned),
    maxScore: configuredMaximum,
    parts,
    questions: questionResults,
  };
}
