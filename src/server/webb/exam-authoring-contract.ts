import { z } from "zod";

const choiceSchema = z.object({
  id: z.string().trim().min(1).max(64),
  text: z.string().trim().min(1).max(2_000),
}).strict();

const contentBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("rich-text"), text: z.string().trim().min(1).max(20_000) }).strict(),
  z.object({ type: z.literal("math"), latex: z.string().trim().min(1).max(10_000) }).strict(),
  z.object({ type: z.literal("image"), artifactId: z.string().trim().min(1).max(128), alt: z.string().trim().min(1).max(500) }).strict(),
  z.object({ type: z.literal("table"), columns: z.array(z.string().trim().min(1).max(200)).min(1).max(30), rows: z.array(z.array(z.string().max(2_000))).max(500) }).strict(),
  z.object({ type: z.literal("stimulus-ref"), stimulusId: z.string().trim().min(1).max(128) }).strict(),
  z.object({
    type: z.literal("choice-set"),
    choices: z.array(z.object({ id: z.string().trim().min(1).max(64), text: z.string().trim().min(1).max(2_000), imageArtifactId: z.string().trim().min(1).max(128).optional() }).strict()).min(2).max(20),
  }).strict(),
]);

const responseDefinitionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("single-choice"), config: z.object({ optionIds: z.array(z.string().trim().min(1).max(64)).min(2).max(20) }).strict() }).strict(),
  z.object({ type: z.literal("multiple-choice"), config: z.object({ optionIds: z.array(z.string().trim().min(1).max(64)).min(2).max(20), minSelections: z.number().int().positive().optional(), maxSelections: z.number().int().positive().optional() }).strict() }).strict(),
  z.object({ type: z.literal("numeric"), config: z.object({ precision: z.number().int().min(0).max(12), tolerance: z.number().nonnegative(), unit: z.string().trim().max(64).optional() }).strict() }).strict(),
  z.object({ type: z.literal("short-text"), config: z.object({ maxLength: z.number().int().positive().max(20_000), normalization: z.enum(["exact", "trim", "case-insensitive"]) }).strict() }).strict(),
  z.object({ type: z.literal("linked"), config: z.object({ responseIds: z.array(z.string().trim().min(1).max(128)).min(2).max(100) }).strict() }).strict(),
  z.object({ type: z.literal("manual"), config: z.object({ rubricId: z.string().trim().min(1).max(128) }).strict() }).strict(),
]);

const dynamicQuestionContentSchema = z.object({
  schemaVersion: z.literal(2),
  prompt: z.string().trim().min(1).max(20_000),
  blocks: z.array(contentBlockSchema).min(1).max(100),
  response: responseDefinitionSchema,
}).strict().superRefine((content, context) => {
  const choicesBlock = content.blocks.find((block) => block.type === "choice-set");
  const optionIds = choicesBlock?.choices.map((choice) => choice.id);
  if (optionIds && new Set(optionIds).size !== optionIds.length) {
    context.addIssue({ code: "custom", path: ["blocks"], message: "Choice IDs must be unique" });
  }
  if (content.response.type === "single-choice" || content.response.type === "multiple-choice") {
    const configuredIds = content.response.config.optionIds;
    if (!optionIds || new Set(configuredIds).size !== configuredIds.length || configuredIds.some((id) => !optionIds.includes(id))) {
      context.addIssue({ code: "custom", path: ["response", "config", "optionIds"], message: "Choice responses must reference unique options in a choice-set block" });
    }
  }
  if (content.response.type === "multiple-choice") {
    const { minSelections, maxSelections, optionIds } = content.response.config;
    if (minSelections !== undefined && maxSelections !== undefined && minSelections > maxSelections) {
      context.addIssue({ code: "custom", path: ["response", "config", "minSelections"], message: "Minimum selections cannot exceed maximum selections" });
    }
    if ((minSelections ?? 1) > optionIds.length || (maxSelections ?? optionIds.length) > optionIds.length) {
      context.addIssue({ code: "custom", path: ["response", "config"], message: "Selection limits cannot exceed configured options" });
    }
  }
});

const structuredQuestionSchema = z.object({
  id: z.string().trim().min(1).max(128),
  partId: z.string().trim().min(1).max(128),
  ordinal: z.number().int().positive().max(10_000),
  content: z.union([z.object({
    schemaVersion: z.literal(1),
    prompt: z.string().trim().min(1).max(20_000),
    responseType: z.enum(["single", "multiple", "linked"]),
    choices: z.array(choiceSchema).min(2).max(20),
  }).strict(), dynamicQuestionContentSchema]),
}).strict().superRefine((question, context) => {
  if (question.content.schemaVersion !== 1) return;
  const ids = question.content.choices.map((choice) => choice.id);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", path: ["content", "choices"], message: "Choice IDs must be unique" });
  }
});

export type StructuredQuestionInput = z.infer<typeof structuredQuestionSchema>;

export function parseStructuredQuestion(value: unknown): StructuredQuestionInput {
  const parsed = structuredQuestionSchema.safeParse(value);
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new TypeError(message || "Question content is invalid");
  }
  return parsed.data;
}

export type QuestionResponseValidation =
  | { valid: true; normalized: string | number | string[] | Record<string, string | string[]>; manualReview: boolean }
  | { valid: false; code: string };

/** Validates a submitted value against the authored response contract; it never evaluates an answer key. */
export function validateQuestionResponse(question: StructuredQuestionInput, value: unknown): QuestionResponseValidation {
  const content = question.content;
  if (content.schemaVersion !== 2) return { valid: false, code: "legacy-response-requires-legacy-validator" };
  switch (content.response.type) {
    case "single-choice": {
      const allowed = content.response.config.optionIds;
      return typeof value === "string" && allowed.includes(value)
        ? { valid: true, normalized: value, manualReview: false }
        : { valid: false, code: "invalid-single-choice-response" };
    }
    case "multiple-choice": {
      const { optionIds, minSelections = 1, maxSelections = optionIds.length } = content.response.config;
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string") || new Set(value).size !== value.length ||
        value.length < minSelections || value.length > maxSelections || value.some((item) => !optionIds.includes(item))) {
        return { valid: false, code: "invalid-multiple-choice-response" };
      }
      return { valid: true, normalized: [...value].sort(), manualReview: false };
    }
    case "numeric": {
      if ((typeof value !== "number" && typeof value !== "string") || (typeof value === "string" && !value.trim())) {
        return { valid: false, code: "invalid-numeric-response" };
      }
      const numericValue = Number(value);
      if (!Number.isFinite(numericValue) || Number(numericValue.toFixed(content.response.config.precision)) !== numericValue) {
        return { valid: false, code: "invalid-numeric-response" };
      }
      return { valid: true, normalized: numericValue, manualReview: false };
    }
    case "short-text": {
      const { maxLength, normalization } = content.response.config;
      if (typeof value !== "string" || value.length > maxLength) return { valid: false, code: "invalid-short-text-response" };
      const normalized = normalization === "trim" ? value.trim() : normalization === "case-insensitive" ? value.trim().toLocaleLowerCase("en") : value;
      return normalized ? { valid: true, normalized, manualReview: false } : { valid: false, code: "invalid-short-text-response" };
    }
    case "linked": {
      const ids = content.response.config.responseIds;
      if (!value || typeof value !== "object" || Array.isArray(value)) return { valid: false, code: "invalid-linked-response" };
      const entries = Object.entries(value);
      if (entries.length !== ids.length || entries.some(([id, answer]) => !ids.includes(id) ||
        !(typeof answer === "string" && answer.length <= 20_000 || Array.isArray(answer) && answer.length > 0 && answer.length <= 100 && answer.every((item) => typeof item === "string" && item.length <= 2_000)))) {
        return { valid: false, code: "invalid-linked-response" };
      }
      return { valid: true, normalized: Object.fromEntries(entries), manualReview: false };
    }
    case "manual":
      return typeof value === "string" && value.trim().length > 0 && value.length <= 20_000
        ? { valid: true, normalized: value, manualReview: true }
        : { valid: false, code: "invalid-manual-response" };
  }
}

export type QuestionReference = { questionId: string; partId: string; ordinal: number };

/** Validates authored structured rows against explicit Version references; never creates rows or slots. */
export function validateStructuredQuestionSet(
  questions: readonly StructuredQuestionInput[],
  references: readonly QuestionReference[],
  structuredPartIds: ReadonlySet<string>,
): { issues: string[] } {
  const issues: string[] = [];
  const questionIds = questions.map((question) => question.id);
  const questionKeys = questions.map((question) => `${question.partId}:${question.ordinal}`);
  if (new Set(questionIds).size !== questionIds.length) issues.push("question-id-duplicate");
  if (new Set(questionKeys).size !== questionKeys.length) issues.push("question-key-duplicate");
  for (const question of questions) {
    if (!structuredPartIds.has(question.partId)) issues.push(`question-part-not-structured:${question.partId}`);
  }
  const referenceById = new Map(references.map((reference) => [reference.questionId, reference]));
  if (questions.length !== references.length || questions.some((question) => {
    const reference = referenceById.get(question.id);
    return !reference || reference.partId !== question.partId || reference.ordinal !== question.ordinal;
  })) issues.push("question-reference-mismatch");
  return { issues };
}

const questionImportEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  questions: z.array(z.unknown()).max(2_000),
}).strict();

export function previewStructuredQuestionImport(value: unknown, structuredPartIds: ReadonlySet<string>) {
  const envelope = questionImportEnvelopeSchema.safeParse(value);
  if (!envelope.success) return { valid: false, questions: [] as StructuredQuestionInput[], issues: [{ row: 0, code: "invalid-import-envelope" }] };
  const parsedRows: { question: StructuredQuestionInput; row: number }[] = [];
  const issues: { row: number; code: string }[] = [];
  envelope.data.questions.forEach((raw, index) => {
    try { parsedRows.push({ question: parseStructuredQuestion(raw), row: index + 1 }); }
    catch { issues.push({ row: index + 1, code: "invalid-question-schema" }); }
  });
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  for (const { question, row } of parsedRows) {
    if (seenIds.has(question.id)) issues.push({ row, code: "duplicate-question-id" });
    seenIds.add(question.id);
    const key = `${question.partId}:${question.ordinal}`;
    if (seenKeys.has(key)) issues.push({ row, code: "duplicate-part-ordinal" });
    seenKeys.add(key);
    if (!structuredPartIds.has(question.partId)) issues.push({ row, code: "part-not-structured-or-not-owned" });
  }
  return { valid: issues.length === 0, questions: parsedRows.map(({ question }) => question), issues };
}
