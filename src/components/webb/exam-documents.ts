import type { ExamVersionQuestionRef } from "./student/exam-version-contract";

export type ExamResponseType = "single" | "multiple" | "linked";

export type ExamDocumentSection = {
  id: string;
  title: string;
  questionStart: number;
  questionCount: number;
  answerIndexStart: number;
  choiceCount: number;
  responseMode?: string;
  responseTypes?: readonly (ExamResponseType | undefined)[];
  hideMultipleAnswerLabels?: boolean;
  durationMinutes: number;
  examPdf: string;
  solutionPdf: string;
};

type ExamSectionSource = Omit<ExamDocumentSection, "answerIndexStart">;

const suppliedSetFourSections: Record<ExamDocumentSection["id"], ExamSectionSource> = {
  tgat1: {
    id: "tgat1",
    title: "TGAT1 การสื่อสารภาษาอังกฤษ",
    questionStart: 1,
    questionCount: 60,
    choiceCount: 4,
    durationMinutes: 60,
    examPdf: "/exams/tgat/tgat1-set-04.pdf",
    solutionPdf: "/solutions/tgat/tgat1-set-04.pdf",
  },
  tgat2: {
    id: "tgat2",
    title: "TGAT2 การคิดอย่างมีเหตุผล",
    questionStart: 61,
    questionCount: 80,
    choiceCount: 5,
    durationMinutes: 60,
    examPdf: "/exams/tgat/tgat2-set-04.pdf",
    solutionPdf: "/solutions/tgat/tgat2-set-04.pdf",
  },
  tgat3: {
    id: "tgat3",
    title: "TGAT3 สมรรถนะการทำงาน",
    questionStart: 141,
    questionCount: 60,
    choiceCount: 4,
    durationMinutes: 60,
    examPdf: "/exams/tgat/tgat3-set-04.pdf",
    solutionPdf: "/solutions/tgat/tgat3-set-04.pdf",
  },
};

const sectionsByProduct: Record<string, ExamDocumentSection["id"][]> = {
  tgat: ["tgat1", "tgat2", "tgat3"],
  tgat1: ["tgat1"],
  tgat2: ["tgat2"],
  tgat3: ["tgat3"],
  tgat23: ["tgat2", "tgat3"],
  "tgat-full": ["tgat1", "tgat2", "tgat3"],
};

export type ExamPlan = {
  sections: ExamDocumentSection[];
  questionCount: number;
  durationMinutes: number;
  warningMinutes?: number;
  hasSuppliedExam: boolean;
  sourceSet: string;
  /** Authored question references only; never derived from questionCount. */
  questionRefs?: readonly ExamVersionQuestionRef[];
};

export function shouldFollowExamDocumentScroll(index: number, pendingIndex: number | null) {
  return pendingIndex === null || index === pendingIndex;
}

export function getExamDocumentSectionIndexAtLine(
  sections: readonly { top: number; bottom: number }[],
  lineY: number,
) {
  if (!sections.length || !Number.isFinite(lineY)) return -1;
  const containingIndex = sections.findIndex(({ top, bottom }) => lineY >= top && lineY < bottom);
  if (containingIndex >= 0) return containingIndex;

  let nearestIndex = -1;
  let nearestDistance = Number.POSITIVE_INFINITY;
  sections.forEach(({ top, bottom }, index) => {
    const distance = lineY < top ? top - lineY : lineY - bottom;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestIndex;
}

export type ExamSetPartSelection = {
  id: string;
  productId: string;
  name: string;
  sectionIds?: readonly ExamDocumentSection["id"][];
};

export type ExamDocumentBindingErrorCode =
  | "PRODUCT_SET_MISMATCH"
  | "SET_ID_MISMATCH"
  | "UNMAPPED_EXAM_SET"
  | "UNMAPPED_PART"
  | "PART_REQUIRED"
  | "VERSION_REQUIRED"
  | "VERSION_BINDING_MISMATCH"
  | "VERSION_NOT_DRAFT";

export type ExamDocumentVersionSelection = {
  id: string;
  productId: string;
  examSetId: string;
  status: string;
};

export class ExamDocumentBindingError extends Error {
  readonly code: ExamDocumentBindingErrorCode;

  constructor(code: ExamDocumentBindingErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "ExamDocumentBindingError";
  }
}

export function resolveExamDocumentPartBinding(input: {
  productId: string;
  examSetId: string;
  examSet: ExamSetPartSelection;
  examVersion?: ExamDocumentVersionSelection;
  plan: ExamPlan;
  selectedPartId?: string;
}): ExamDocumentSection {
  const { productId, examSetId, examSet, plan } = input;
  if (examSet.productId !== productId) {
    throw new ExamDocumentBindingError("PRODUCT_SET_MISMATCH", "Exam Set นี้ไม่ได้อยู่ภายใต้ Product ที่เลือก");
  }
  if (examSet.id !== examSetId) {
    throw new ExamDocumentBindingError("SET_ID_MISMATCH", "Exam Set ที่เลือกเปลี่ยนไประหว่างบันทึก กรุณาเลือกใหม่");
  }
  const examVersion = input.examVersion;
  if (!examVersion?.id) {
    throw new ExamDocumentBindingError("VERSION_REQUIRED", "เลือก Draft Version ก่อนผูกไฟล์ PDF");
  }
  if (examVersion.productId !== productId || examVersion.examSetId !== examSetId) {
    throw new ExamDocumentBindingError("VERSION_BINDING_MISMATCH", "Version นี้ไม่ได้อยู่ภายใต้ Product และ Exam Set ที่เลือก");
  }
  if (examVersion.status !== "draft") {
    throw new ExamDocumentBindingError("VERSION_NOT_DRAFT", "ผูกไฟล์ได้เฉพาะ Draft Version ที่ยังแก้ไขได้");
  }

  const legacySetA = examSet.id === `${productId}:A` && examSet.name === "A";
  const mappedPartIds = examSet.sectionIds?.length
    ? [...examSet.sectionIds]
    : legacySetA
      ? plan.sections.map((section) => section.id)
      : [];
  if (!mappedPartIds.length || !plan.sections.length ||
    new Set(mappedPartIds).size !== mappedPartIds.length ||
    mappedPartIds.some((partId) => !plan.sections.some((section) => section.id === partId))) {
    throw new ExamDocumentBindingError("UNMAPPED_EXAM_SET", "Exam Set นี้ยังไม่มี Mapping ของ Parts ที่ยืนยันแล้ว จึงบันทึกเอกสารไม่ได้");
  }

  const partId = input.selectedPartId || (mappedPartIds.length === 1 ? mappedPartIds[0] : "");
  if (!partId) {
    throw new ExamDocumentBindingError("PART_REQUIRED", "เลือก Part ที่จะผูกกับไฟล์ PDF ก่อนบันทึก");
  }
  if (!mappedPartIds.some((mappedPartId) => mappedPartId === partId)) {
    throw new ExamDocumentBindingError("UNMAPPED_PART", "Part ที่เลือกไม่อยู่ใน Mapping ของ Exam Set นี้");
  }
  const section = plan.sections.find((item) => item.id === partId);
  if (!section) {
    throw new ExamDocumentBindingError("UNMAPPED_PART", "ไม่พบ Part ใน Exam Plan ของ Exam Set นี้");
  }
  return section;
}

export async function storeExamArtifactForValidatedPart<T>(
  input: Parameters<typeof resolveExamDocumentPartBinding>[0],
  store: (part: ExamDocumentSection) => Promise<T>,
): Promise<{ part: ExamDocumentSection; artifact: T }> {
  const part = resolveExamDocumentPartBinding(input);
  const artifact = await store(part);
  return { part, artifact };
}

export function requireAuthoredQuestionRefs(plan: ExamPlan): readonly ExamVersionQuestionRef[] {
  const refs = plan.questionRefs ?? [];
  if (!refs.length) {
    throw new Error("ยังไม่มี Question Records จริงสำหรับ Version นี้ จำนวนข้อหรือ PDF ใช้สร้าง Question IDs แทนไม่ได้");
  }
  const partIds = new Set<string>(plan.sections.map((section) => section.id));
  const questionIds = new Set<string>();
  for (const ref of refs) {
    if (!partIds.has(ref.partId) || !ref.questionId.trim() || !Number.isInteger(ref.ordinal) || ref.ordinal < 1 || questionIds.has(ref.questionId)) {
      throw new Error("Question References ไม่ถูกต้องหรือไม่สัมพันธ์กับ Parts ของ Exam Set");
    }
    questionIds.add(ref.questionId);
  }
  return refs;
}

export function getExamResponseDetails(plan: ExamPlan, answerIndex: number): { responseType: ExamResponseType; linkedQuestionNumber?: number } {
  const section = plan.sections.find(
    (item) =>
      answerIndex >= item.answerIndexStart &&
      answerIndex < item.answerIndexStart + item.questionCount,
  );
  const responseType = section?.responseTypes?.[answerIndex - section.answerIndexStart];
  if (responseType) return { responseType };
  if (section?.responseMode === "single" || section?.responseMode === "multiple" || section?.responseMode === "linked") {
    return { responseType: section.responseMode };
  }
  if (section?.id === "tgat3") {
    return { responseType: "multiple" as const, linkedQuestionNumber: undefined };
  }

  return { responseType: "single" as const, linkedQuestionNumber: undefined };
}

export function getExamPlan(
  productId: string,
  examSet = "A",
  mappedPartIds?: readonly ExamDocumentSection["id"][],
): ExamPlan {
  const productPartIds = sectionsByProduct[productId] || [];
  const legacyLabel = examSet.toUpperCase() === "A" || examSet === "4";
  const legacyMappingMatches = mappedPartIds === undefined ||
    (mappedPartIds.length === productPartIds.length &&
      mappedPartIds.every((id) => productPartIds.includes(id)));
  const legacySourceSet = legacyLabel && legacyMappingMatches;
  const sectionIds = mappedPartIds === undefined
    ? (legacySourceSet ? productPartIds : [])
    : [...mappedPartIds];
  const validMapping = sectionIds.length > 0 &&
    new Set(sectionIds).size === sectionIds.length &&
    sectionIds.every((id) => productPartIds.includes(id));
  let answerIndexStart = 0;
  const sections = validMapping ? sectionIds.map((id) => {
    const source = suppliedSetFourSections[id];
    const section = {
      ...source,
      questionCount: legacySourceSet ? source.questionCount : 0,
      durationMinutes: legacySourceSet ? source.durationMinutes : 0,
      examPdf: legacySourceSet ? source.examPdf : "",
      solutionPdf: legacySourceSet ? source.solutionPdf : "",
      answerIndexStart,
    };
    answerIndexStart += section.questionCount;
    return section;
  }) : [];
  const setHasSuppliedFile = legacySourceSet && sections.length > 0;

  return {
    sections,
    questionCount: sections.reduce((count, section) => count + section.questionCount, 0) || (legacySourceSet ? 60 : 0),
    durationMinutes: sections.reduce((minutes, section) => minutes + section.durationMinutes, 0) || (legacySourceSet ? 180 : 0),
    hasSuppliedExam: sections.length > 0 && setHasSuppliedFile,
    sourceSet: setHasSuppliedFile ? "04" : "",
  };
}

export function getExamQuestionDetails(plan: ExamPlan, answerIndex: number) {
  const section = plan.sections.find(
    (item) => answerIndex >= item.answerIndexStart && answerIndex < item.answerIndexStart + item.questionCount,
  );

  if (!section) return { questionNumber: answerIndex + 1, choiceCount: 4 };

  return {
    questionNumber: section.questionStart + answerIndex - section.answerIndexStart,
    choiceCount: section.choiceCount,
  };
}
