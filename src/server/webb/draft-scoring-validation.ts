import { parseStructuredQuestion, validateQuestionResponse } from "./exam-authoring-contract.ts";
import { scoreWithRegisteredAlgorithm } from "./scoring-handler-registry.ts";

type Row = Record<string, unknown>;

/** Checks authored dynamic rules before a Draft revision is persisted. Partial Drafts remain editable. */
export function validateDraftScoringEntries(
  questions: readonly { id: string; partId: string; ordinal: number; content: unknown }[],
  answerEntries: readonly Row[],
  scoringEntries: readonly Row[],
) {
  const answers = new Map(answerEntries.map((row) => [row.questionId, row]));
  const scoring = new Map(scoringEntries.map((row) => [row.questionId, row]));
  for (const question of questions) {
    if ((question.content as { schemaVersion?: unknown } | null)?.schemaVersion !== 2) continue;
    let authored;
    try { authored = parseStructuredQuestion(question); }
    catch { throw new TypeError(`Question ${question.id} has an invalid response contract`); }
    const response = authored.content.schemaVersion === 2 ? authored.content.response : null;
    if (!response) throw new TypeError("Dynamic response contract is invalid");
    const key = answers.get(question.id);
    const rule = scoring.get(question.id);
    if (!key && !rule) continue;
    if (response.type === "manual") throw new TypeError("Manual grading requires a persisted pending-review result state");
    const normalizedKey = key ? validateQuestionResponse(authored, key.value) : null;
    if (normalizedKey && (!normalizedKey.valid || JSON.stringify(normalizedKey.normalized) !== JSON.stringify(key?.value))) {
      throw new TypeError(`Answer Key for ${question.id} does not match its response contract`);
    }
    if (!rule) continue;
    const allowed = response.type === "numeric" ? ["exact-match", "numeric-tolerance"]
      : response.type === "linked" && response.config.responseIds.length === 3 ? ["exact-match", "three-statement"]
      : response.type === "multiple-choice" ? ["exact-match", "weighted-multiple"] : ["exact-match"];
    if (typeof rule.algorithm !== "string" || !allowed.includes(rule.algorithm) || rule.algorithmVersion !== 1 ||
      typeof rule.maxScore !== "number" || !Number.isFinite(rule.maxScore) || rule.maxScore <= 0) {
      throw new TypeError(`Scoring rule for ${question.id} is unsupported`);
    }
    if (!key) continue;
    const probe = scoreWithRegisteredAlgorithm({
      algorithm: rule.algorithm, version: 1, response: normalizedKey?.valid ? normalizedKey.normalized : key.value,
      answerKey: key.value, maxScore: rule.maxScore, config: rule.config,
    });
    if (probe.status !== "scored" || probe.score !== rule.maxScore) throw new TypeError(`Scoring rule for ${question.id} is invalid`);
  }
}
