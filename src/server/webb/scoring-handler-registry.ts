import { Prisma } from "@prisma/client";

export type ScoringAlgorithmInput = Readonly<{
  algorithm: string;
  version: number;
  response: unknown;
  answerKey: unknown;
  maxScore: number;
  config?: unknown;
}>;

export type ScoringAlgorithmResult =
  | { status: "scored"; score: number; maxScore: number; algorithm: string; algorithmVersion: number }
  | { status: "pending-manual-review"; maxScore: number; algorithm: "manual-review"; algorithmVersion: 1 }
  | { status: "invalid-rule" }
  | { status: "unsupported-algorithm"; algorithm: string; algorithmVersion: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalJson(value: unknown, seen = new Set<object>()): string | null {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(Object.is(value, -0) ? 0 : value) : null;
  if (Array.isArray(value)) {
    if (seen.has(value)) return null;
    seen.add(value);
    const items = value.map((item) => canonicalJson(item, seen));
    seen.delete(value);
    return items.some((item) => item === null) ? null : `[${items.join(",")}]`;
  }
  if (!isRecord(value) || seen.has(value) || Object.getPrototypeOf(value) !== Object.prototype) return null;
  seen.add(value);
  const entries = Object.keys(value).sort().map((key) => {
    const encoded = canonicalJson(value[key], seen);
    return encoded === null ? null : `${JSON.stringify(key)}:${encoded}`;
  });
  seen.delete(value);
  return entries.some((entry) => entry === null) ? null : `{${entries.join(",")}}`;
}

function validMaxScore(value: number) {
  return Number.isFinite(value) && value > 0;
}

const handlers = {
  "exact-match": (input: ScoringAlgorithmInput): ScoringAlgorithmResult => {
    const expected = canonicalJson(input.answerKey);
    const actual = canonicalJson(input.response);
    if (!validMaxScore(input.maxScore) || expected === null || actual === null) return { status: "invalid-rule" };
    return { status: "scored", score: expected === actual ? input.maxScore : 0, maxScore: input.maxScore, algorithm: input.algorithm, algorithmVersion: input.version };
  },
  "numeric-tolerance": (input: ScoringAlgorithmInput): ScoringAlgorithmResult => {
    if (!validMaxScore(input.maxScore) || typeof input.answerKey !== "number" || !Number.isFinite(input.answerKey) ||
      typeof input.response !== "number" || !Number.isFinite(input.response) || !isRecord(input.config) ||
      typeof input.config.tolerance !== "number" || !Number.isFinite(input.config.tolerance) || input.config.tolerance < 0) {
      return { status: "invalid-rule" };
    }
    // Compare the authored decimal boundary exactly (e.g. 1.1 - 1 with tolerance 0.1).
    const distance = new Prisma.Decimal(input.response).minus(input.answerKey).abs();
    return { status: "scored", score: distance.lte(input.config.tolerance) ? input.maxScore : 0,
      maxScore: input.maxScore, algorithm: input.algorithm, algorithmVersion: input.version };
  },
  // Three linked statements: one correct earns zero, two half, and three full credit.
  "three-statement": (input: ScoringAlgorithmInput): ScoringAlgorithmResult => {
    const { response, answerKey } = input;
    if (!validMaxScore(input.maxScore) || !isRecord(answerKey) || !isRecord(response)) return { status: "invalid-rule" };
    const ids = Object.keys(answerKey);
    if (ids.length !== 3 || Object.keys(response).length !== 3 || ids.some((id) =>
      typeof answerKey[id] !== "string" || !answerKey[id].trim() ||
      !Object.hasOwn(response, id) || typeof response[id] !== "string")) return { status: "invalid-rule" };
    const matches = ids.filter((id) => answerKey[id] === response[id]).length;
    const score = matches === 3 ? input.maxScore : matches === 2 ? input.maxScore / 2 : 0;
    return { status: "scored", score, maxScore: input.maxScore, algorithm: input.algorithm, algorithmVersion: input.version };
  },
  "weighted-multiple": (input: ScoringAlgorithmInput): ScoringAlgorithmResult => {
    if (!validMaxScore(input.maxScore) || !Array.isArray(input.answerKey) || !input.answerKey.every((id) => typeof id === "string") || new Set(input.answerKey).size !== input.answerKey.length ||
      !Array.isArray(input.response) || !input.response.every((id) => typeof id === "string") || new Set(input.response).size !== input.response.length ||
      !isRecord(input.config)) return { status: "invalid-rule" };
    const { weights, optionIds } = input.config;
    if (!isRecord(weights) || !Array.isArray(optionIds) || !optionIds.every((id) => typeof id === "string") || new Set(optionIds).size !== optionIds.length ||
      input.response.some((id) => !optionIds.includes(id)) || input.answerKey.some((id) => !optionIds.includes(id))) return { status: "invalid-rule" };
    const correctWeights = input.answerKey.map((id) => weights[id]);
    if (Object.values(weights).some((weight) => typeof weight !== "number" || !Number.isFinite(weight) || weight < 0) ||
      correctWeights.some((weight) => typeof weight !== "number")) return { status: "invalid-rule" };
    const selected = new Set(input.response);
    const score = Math.min(input.maxScore, input.answerKey.reduce<number>((sum, id, index) => sum + (selected.has(id) ? correctWeights[index] as number : 0), 0));
    return { status: "scored", score, maxScore: input.maxScore, algorithm: input.algorithm, algorithmVersion: input.version };
  },
  "manual-review": (input: ScoringAlgorithmInput): ScoringAlgorithmResult => validMaxScore(input.maxScore)
    ? { status: "pending-manual-review", maxScore: input.maxScore, algorithm: "manual-review", algorithmVersion: 1 }
    : { status: "invalid-rule" },
} satisfies Record<string, (input: ScoringAlgorithmInput) => ScoringAlgorithmResult>;

/** Runs only an explicitly registered algorithm/version. Keys are expected to remain server-side. */
export function scoreWithRegisteredAlgorithm(input: ScoringAlgorithmInput): ScoringAlgorithmResult {
  const handler = input.version === 1 ? handlers[input.algorithm as keyof typeof handlers] : undefined;
  return handler ? handler(input) : { status: "unsupported-algorithm", algorithm: input.algorithm, algorithmVersion: input.version };
}
