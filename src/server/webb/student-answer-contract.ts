export type StudentQuestionAnswerContract = {
  id: string;
  content: {
    schemaVersion: 1 | 2;
    responseType?: "single" | "multiple" | "linked";
    choices?: readonly { id: string }[];
    response?: { type: string; config: Record<string, unknown> };
  };
};

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

export function validateStudentAnswerSnapshot(questions: readonly StudentQuestionAnswerContract[], answers: Record<string, unknown>) {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const normalized: Record<string, string | number | string[] | Record<string, string | string[]>> = {};
  for (const [questionId, answer] of Object.entries(answers)) {
    const question = byId.get(questionId);
    if (!question) throw new Error("ANSWER_QUESTION_MISMATCH");
    const content = question.content;
    if (content.schemaVersion === 1) {
      const choiceIds = new Set(content.choices?.map((choice) => choice.id) ?? []);
      if ((content.responseType === "single" || content.responseType === "linked") && typeof answer === "string" && choiceIds.has(answer)) {
        normalized[questionId] = answer;
      } else if (content.responseType === "multiple" && isStringArray(answer) &&
        new Set(answer).size === answer.length && answer.every((choice) => choiceIds.has(choice))) {
        normalized[questionId] = answer;
      } else {
        throw new Error("ANSWER_RESPONSE_INVALID");
      }
      continue;
    }
    const response = content.response;
    if (!response) throw new Error("ANSWER_RESPONSE_INVALID");
    const config = response.config;
    switch (response.type) {
      case "single-choice": {
        const optionIds = config.optionIds;
        if (typeof answer !== "string" || !Array.isArray(optionIds) || !optionIds.includes(answer)) throw new Error("ANSWER_RESPONSE_INVALID");
        normalized[questionId] = answer;
        break;
      }
      case "multiple-choice": {
        const optionIds = config.optionIds;
        const min = typeof config.minSelections === "number" ? config.minSelections : 1;
        const max = typeof config.maxSelections === "number" ? config.maxSelections : Array.isArray(optionIds) ? optionIds.length : 0;
        if (!isStringArray(answer) || answer.length > max || (answer.length > 0 && answer.length < min) || new Set(answer).size !== answer.length ||
          !Array.isArray(optionIds) || answer.some((item) => !optionIds.includes(item))) throw new Error("ANSWER_RESPONSE_INVALID");
        normalized[questionId] = answer;
        break;
      }
      case "numeric":
        if (answer === "") { normalized[questionId] = ""; break; }
        if ((typeof answer !== "number" && typeof answer !== "string") || !Number.isFinite(Number(answer))) throw new Error("ANSWER_RESPONSE_INVALID");
        normalized[questionId] = Number(answer);
        break;
      case "short-text":
        if (typeof answer !== "string" || answer.length > Number(config.maxLength)) throw new Error("ANSWER_RESPONSE_INVALID");
        normalized[questionId] = answer;
        break;
      case "linked": {
        const responseIds = config.responseIds;
        if (!Array.isArray(responseIds) || !answer || typeof answer !== "object" || Array.isArray(answer) ||
          Object.keys(answer).some((key) => !responseIds.includes(key)) ||
          Object.values(answer).some((value) => typeof value !== "string" && !isStringArray(value))) throw new Error("ANSWER_RESPONSE_INVALID");
        normalized[questionId] = answer as Record<string, string | string[]>;
        break;
      }
      default:
        // Manual grading and unregistered response types are fail-closed.
        throw new Error("ANSWER_RESPONSE_INVALID");
    }
  }
  return normalized;
}
