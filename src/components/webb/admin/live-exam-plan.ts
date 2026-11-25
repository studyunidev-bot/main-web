import type { ExamDocumentSection, ExamPlan } from "../exam-documents";
import type { AdminExamPartSettings } from "./admin-exam-part-settings-contract";
import type { DemoExamPart } from "./admin-domain-types";

export function buildLiveAdminExamPlan(
  parts: readonly DemoExamPart[],
  settingsByPartId: Readonly<Record<string, AdminExamPartSettings>>,
  selectedPartId?: string,
  draft?: { questionCount: number; questionStart?: number; choiceCount: number; durationMinutes: number } | null,
): ExamPlan {
  let answerIndexStart = 0;
  const sections: ExamDocumentSection[] = [...parts]
    .sort((left, right) => left.position - right.position)
    .flatMap((part) => {
      if (selectedPartId && part.id !== selectedPartId) return [];
      const savedSettings = settingsByPartId[part.id];
      const settings = selectedPartId && part.id === selectedPartId && draft
        ? { ...savedSettings, ...draft, questionStart: draft.questionStart ?? savedSettings?.questionStart ?? 1 }
        : savedSettings;
      if (!settings) return [];
      const section: ExamDocumentSection = {
        id: part.code.toLocaleLowerCase(),
        title: part.title,
        questionStart: settings.questionStart,
        questionCount: settings.questionCount,
        answerIndexStart,
        choiceCount: settings.choiceCount,
        durationMinutes: settings.durationMinutes,
        examPdf: "",
        solutionPdf: "",
      };
      answerIndexStart += settings.questionCount;
      return [section];
    });

  return {
    sections,
    questionCount: sections.reduce((count, section) => count + section.questionCount, 0),
    durationMinutes: sections.reduce((minutes, section) => minutes + section.durationMinutes, 0),
    hasSuppliedExam: false,
    sourceSet: "",
  };
}
