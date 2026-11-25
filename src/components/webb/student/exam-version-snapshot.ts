import { getExamPlan } from "../exam-documents";

export type ExamVersionSnapshot = {
  schemaVersion: 1;
  snapshotId: string;
  productId: string;
  examSet: string;
  version: string;
  sourceSet: string;
  questionCount: number;
  durationMinutes: number;
  capturedAt: string;
  sections: ReturnType<typeof getExamPlan>["sections"];
  answerKey: string[];
};

export function createExamVersionSnapshot(
  productId: string,
  examSet: string,
  version: string,
  answerKey: string[],
  capturedAt = new Date().toISOString(),
): ExamVersionSnapshot {
  const plan = getExamPlan(productId, examSet);
  return {
    schemaVersion: 1,
    snapshotId: `${productId}:${encodeURIComponent(examSet)}:${encodeURIComponent(version)}`,
    productId,
    examSet,
    version,
    sourceSet: plan.sourceSet,
    questionCount: plan.questionCount,
    durationMinutes: plan.durationMinutes,
    capturedAt,
    sections: plan.sections.map((section) => ({ ...section })),
    answerKey: [...answerKey],
  };
}

export function isExamVersionSnapshot(value: unknown): value is ExamVersionSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Partial<ExamVersionSnapshot>;
  return row.schemaVersion === 1 &&
    typeof row.snapshotId === "string" &&
    typeof row.productId === "string" &&
    typeof row.examSet === "string" &&
    typeof row.version === "string" &&
    typeof row.sourceSet === "string" &&
    typeof row.questionCount === "number" && Number.isFinite(row.questionCount) &&
    typeof row.durationMinutes === "number" && Number.isFinite(row.durationMinutes) &&
    typeof row.capturedAt === "string" &&
    Array.isArray(row.sections) &&
    Array.isArray(row.answerKey) && row.answerKey.every((answer) => typeof answer === "string");
}
