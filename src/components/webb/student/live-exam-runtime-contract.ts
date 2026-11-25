export type LiveQuestion = {
  id: string;
  partId: string;
  ordinal: number;
  content:
    | { schemaVersion: 1; prompt: string; responseType: "single" | "multiple" | "linked"; choices: { id: string; text: string }[] }
    | { schemaVersion: 2; prompt: string; blocks: Record<string, unknown>[]; response: { type: string; config: Record<string, unknown> } };
};

export type LiveExamRuntime = {
  attempt: {
    id: string;
    attemptRef: string;
    status: "in_progress";
    updatedAt: string;
    startedAt: string;
    durationSeconds: number;
    deadlineAt: string;
    examVersionId: string;
    manifestHash: string;
  };
  exam: {
    versionId: string;
    manifestHash: string;
    parts: Array<{ partId: string; title: string; ordinal: number; contentMode: "structured" | "pdf"; hideMultipleAnswerLabels?: boolean }>;
    artifacts: Array<{ id: string; partId: string }>;
    questions: LiveQuestion[];
  };
  answers: Record<string, string | number | string[] | Record<string, string | string[]>>;
};

export function trialArtifactUrl(runtime: { attempt: Pick<LiveExamRuntime["attempt"], "id">; exam: Pick<LiveExamRuntime["exam"], "versionId" | "artifacts"> }, partId: string): string {
  const artifact = runtime.exam.artifacts.find((item) => item.partId === partId);
  return artifact ? `/api/webb/exam/trial/artifacts?examVersionId=${encodeURIComponent(runtime.exam.versionId)}&artifactId=${encodeURIComponent(artifact.id)}&attempt=${encodeURIComponent(runtime.attempt.id)}` : "";
}

export function trialSectionArtifactUrl(sectionSet: string, activeSet: string, partId: string, runtime: Parameters<typeof trialArtifactUrl>[0] | null): string {
  return sectionSet === activeSet && runtime ? trialArtifactUrl(runtime, partId) : "";
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const hasSafeAnswer = (value: unknown): value is LiveExamRuntime["answers"][string] =>
  typeof value === "string" || (typeof value === "number" && Number.isFinite(value)) ||
  (Array.isArray(value) && value.every((item) => typeof item === "string")) ||
  (isRecord(value) && Object.values(value).every((item) => typeof item === "string" || (Array.isArray(item) && item.every((part) => typeof part === "string"))));

function parseQuestion(value: unknown): LiveQuestion | null {
  if (!isRecord(value) || !isText(value.id) || !isText(value.partId) || !Number.isInteger(value.ordinal) || !isRecord(value.content)) return null;
  const content = value.content;
  if (!isText(content.prompt)) return null;
  if (content.schemaVersion === 1) {
    if (!Array.isArray(content.choices) || !content.choices.every((choice) => isRecord(choice) && isText(choice.id) && isText(choice.text)) ||
      !["single", "multiple", "linked"].includes(String(content.responseType))) return null;
    const choices = content.choices.map((choice) => ({ id: (choice as Record<string, string>).id, text: (choice as Record<string, string>).text }));
    if (new Set(choices.map((choice) => choice.id)).size !== choices.length) return null;
    return { id: value.id, partId: value.partId, ordinal: value.ordinal as number,
      content: { schemaVersion: 1, prompt: content.prompt, responseType: content.responseType as "single" | "multiple" | "linked", choices } };
  }
  if (content.schemaVersion !== 2 || !Array.isArray(content.blocks) || !isRecord(content.response) || !isRecord(content.response.config)) return null;
  if (!["single-choice", "multiple-choice", "numeric", "short-text", "linked"].includes(String(content.response.type))) return null;
  const blocks: Array<Record<string, unknown>> = [];
  for (const block of content.blocks) {
    if (!isRecord(block) || !["rich-text", "math", "table", "choice-set"].includes(String(block.type))) return null;
    if (block.type === "rich-text") {
      if (!isText(block.text)) return null;
      blocks.push({ type: "rich-text", text: block.text });
    } else if (block.type === "math") {
      if (!isText(block.latex)) return null;
      blocks.push({ type: "math", latex: block.latex });
    } else if (block.type === "table") {
      if (!Array.isArray(block.columns) || !block.columns.every(isText) || !Array.isArray(block.rows) ||
        !block.rows.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === "string"))) return null;
      blocks.push({ type: "table", columns: [...block.columns], rows: block.rows.map((row) => [...row as string[]]) });
    } else {
      if (!Array.isArray(block.choices) || !block.choices.every((choice) => isRecord(choice) && isText(choice.id) && isText(choice.text) && choice.imageArtifactId === undefined)) return null;
      const choices = block.choices.map((choice) => ({ id: (choice as Record<string, string>).id, text: (choice as Record<string, string>).text }));
      if (new Set(choices.map((choice) => choice.id)).size !== choices.length) return null;
      blocks.push({ type: "choice-set", choices });
    }
  }
  if (content.blocks.length === 0 || content.response.type === "manual") return null;
  const config = content.response.config;
  let safeConfig: Record<string, unknown>;
  if (content.response.type === "single-choice" || content.response.type === "multiple-choice") {
    const choiceBlock = blocks.find((block) => block.type === "choice-set");
    const optionIds = config.optionIds;
    if (!Array.isArray(optionIds) || !optionIds.every(isText) || new Set(optionIds).size !== optionIds.length || !choiceBlock ||
      optionIds.some((id) => !(choiceBlock.choices as Array<{ id: string }>).some((choice) => choice.id === id))) return null;
    safeConfig = { optionIds: [...optionIds] };
    if (content.response.type === "multiple-choice") {
      if (config.minSelections !== undefined && (!Number.isInteger(config.minSelections) || Number(config.minSelections) < 1)) return null;
      if (config.maxSelections !== undefined && (!Number.isInteger(config.maxSelections) || Number(config.maxSelections) < 1)) return null;
      safeConfig = { ...safeConfig, ...(config.minSelections === undefined ? {} : { minSelections: config.minSelections }),
        ...(config.maxSelections === undefined ? {} : { maxSelections: config.maxSelections }) };
    }
  } else if (content.response.type === "numeric") {
    if (!Number.isInteger(config.precision) || Number(config.precision) < 0 || typeof config.tolerance !== "number" || config.tolerance < 0) return null;
    safeConfig = { precision: config.precision, tolerance: config.tolerance, ...(isText(config.unit) ? { unit: config.unit } : {}) };
  } else if (content.response.type === "short-text") {
    if (!Number.isInteger(config.maxLength) || Number(config.maxLength) < 1 || !["exact", "trim", "case-insensitive"].includes(String(config.normalization))) return null;
    safeConfig = { maxLength: config.maxLength, normalization: config.normalization };
  } else {
    if (!Array.isArray(config.responseIds) || !config.responseIds.every(isText) || new Set(config.responseIds).size !== config.responseIds.length) return null;
    safeConfig = { responseIds: [...config.responseIds] };
  }
  return { id: value.id, partId: value.partId, ordinal: value.ordinal as number,
    content: { schemaVersion: 2, prompt: content.prompt, blocks, response: { type: String(content.response.type), config: safeConfig } } };
}

export function parseLiveExamRuntime(value: unknown, options: { allowEmptyQuestions?: boolean } = {}): LiveExamRuntime {
  if (!isRecord(value) || !isRecord(value.attempt) || !isRecord(value.exam) || !Array.isArray(value.exam.parts) || !Array.isArray(value.exam.questions)) {
    throw new TypeError("Student Exam Runtime payload is incomplete");
  }
  const attempt = value.attempt;
  const exam = value.exam;
  if (!isText(attempt.id) || !isText(attempt.attemptRef) || attempt.status !== "in_progress" || !isText(attempt.updatedAt) ||
    !isText(attempt.startedAt) || !Number.isInteger(attempt.durationSeconds) || !isText(attempt.deadlineAt) || !Number.isFinite(Date.parse(attempt.deadlineAt)) ||
    !isText(attempt.examVersionId) || !isText(attempt.manifestHash) ||
    exam.versionId !== attempt.examVersionId || exam.manifestHash !== attempt.manifestHash) {
    throw new TypeError("Student Exam Runtime version binding does not match");
  }
  const rawParts = exam.parts as unknown[];
  const rawQuestions = exam.questions as unknown[];
  const parts = rawParts.map((part) => {
    if (!isRecord(part) || !isText(part.partId) || !isText(part.title) || !Number.isInteger(part.ordinal) || !["structured", "pdf"].includes(String(part.contentMode))) {
      throw new TypeError("Unsupported content mode in Student Runtime");
    }
    return {
      partId: part.partId, title: part.title, ordinal: part.ordinal as number, contentMode: part.contentMode as "structured" | "pdf",
      ...(part.contentMode === "pdf" && part.hideMultipleAnswerLabels === true ? { hideMultipleAnswerLabels: true } : {}),
    };
  });
  const artifacts = Array.isArray(exam.artifacts) ? exam.artifacts.map((artifact) => {
    if (!isRecord(artifact) || !isText(artifact.id) || !isText(artifact.partId) || !parts.some((part) => part.partId === artifact.partId)) {
      throw new TypeError("Student Exam Runtime contains an invalid PDF artifact");
    }
    return { id: artifact.id, partId: artifact.partId };
  }) : [];
  const questions = rawQuestions.map(parseQuestion);
  if ((!questions.length && !options.allowEmptyQuestions) || questions.some((question) => question === null) || new Set(questions.map((question) => question?.id)).size !== questions.length ||
    questions.some((question) => !parts.some((part) => part.partId === question?.partId))) {
    throw new TypeError("Student Exam Runtime contains an invalid or unsupported Question");
  }
  const questionIds = new Set(questions.map((question) => question!.id));
  const rawAnswers = isRecord(value.answers) ? value.answers : {};
  const answerKeysValid = Object.entries(rawAnswers).every(([id, answer]) => {
    if (!hasSafeAnswer(answer)) return false;
    if (questionIds.has(id)) return true;
    const match = /^part:([^:]+):(0|[1-9]\d*)$/.exec(id);
    if (!match) return false;
    const part = parts.find((row) => row.partId === match[1] && row.contentMode === "pdf");
    return Boolean(part && Number(match[2]) < questions.filter((question) => question?.partId === part.partId).length);
  });
  if (!answerKeysValid) {
    throw new TypeError("Student Exam Runtime has an invalid saved answer snapshot");
  }
  // Whitelist the runtime contract; never retain extra API fields such as scoring or keys.
  return {
    attempt: {
      id: attempt.id,
      attemptRef: attempt.attemptRef,
      status: "in_progress",
      updatedAt: attempt.updatedAt,
      startedAt: attempt.startedAt,
      durationSeconds: attempt.durationSeconds as number,
      deadlineAt: attempt.deadlineAt,
      examVersionId: attempt.examVersionId,
      manifestHash: attempt.manifestHash,
    },
    exam: {
      versionId: exam.versionId as string,
      manifestHash: exam.manifestHash as string,
      parts,
      artifacts,
      questions: questions as LiveQuestion[],
    },
    answers: Object.fromEntries(Object.entries(rawAnswers).map(([id, answer]) => [id, answer])) as LiveExamRuntime["answers"],
  };
}
