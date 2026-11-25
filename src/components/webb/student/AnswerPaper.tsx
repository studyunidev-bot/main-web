"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuChevronDown, LuChevronUp } from "react-icons/lu";
import { getExamQuestionDetails, getExamResponseDetails, type ExamPlan, type ExamResponseType } from "../exam-documents";
import { MOCK_EXAM_PAGES, getPageForQuestion } from "../mock-exam-questions";
import type { ExamAnswer } from "./exam-scoring";
import type { LiveExamRuntime } from "./live-exam-runtime-contract";
import { getAnswerProgress } from "./answer-progress";

export function AnswerPaper({
  questionCount,
  totalQuestionCount = questionCount,
  examPlan,
  sectionTitle,
  pdfBacked,
  demoPageData,
  answers,
  onAnswer,
  expanded,
  onToggle,
  page,
  totalPages,
  onPageChange,
  questionOffset = 0,
  activeSectionIndex = 0,
  sectionCount = 1,
  onSectionChange,
  canGoBack = false,
  liveQuestions,
  liveQuestionPartId,
  disabled = false,
}: {
  questionCount: number;
  totalQuestionCount?: number;
  examPlan: ExamPlan | null;
  sectionTitle?: string;
  pdfBacked: boolean;
  demoPageData?: (typeof MOCK_EXAM_PAGES)[number] | null;
  answers: Record<number, ExamAnswer>;
  onAnswer: (question: number, choice: number, responseType: ExamResponseType) => void;
  expanded: boolean;
  onToggle: () => void;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  questionOffset?: number;
  activeSectionIndex?: number;
  sectionCount?: number;
  onSectionChange?: (index: number) => void;
  canGoBack?: boolean;
  liveQuestions?: LiveExamRuntime["exam"]["questions"];
  liveQuestionPartId?: string;
  disabled?: boolean;
}) {
  const [filter, setFilter] = useState<"all" | "answered" | "unanswered">("all");
  const answeredCount = Object.keys(answers).filter((question) => {
    const index = Number(question);
    return index >= questionOffset && index < questionOffset + questionCount;
  }).length;
  const unansweredCount = questionCount - answeredCount;
  const overallProgress = getAnswerProgress(answers, totalQuestionCount);
  const gridScrollRef = useRef<HTMLDivElement>(null);
  const activeSection = examPlan?.sections[activeSectionIndex];
  const sectionLiveQuestions = useMemo(() => {
    const partId = liveQuestionPartId ?? activeSection?.id;
    return partId ? liveQuestions?.filter((item) => item.partId === partId) ?? [] : [];
  }, [activeSection?.id, liveQuestionPartId, liveQuestions]);
  const liveQuestionsByOrdinal = useMemo(
    () => new Map(sectionLiveQuestions.map((item) => [Number(item.ordinal), item])),
    [sectionLiveQuestions],
  );
  const activeResponseType = activeSection?.responseMode ?? (examPlan
    ? getExamResponseDetails(examPlan, activeSection?.answerIndexStart ?? 0).responseType
    : "single");

  const filteredQuestions = useMemo(() => {
    return Array.from({ length: questionCount }, (_, i) => i)
      .filter((q) => {
        const answer = answers[questionOffset + q];
        const isAnswered = Array.isArray(answer) ? answer.length > 0 : answer !== undefined;
        if (filter === "answered") return isAnswered;
        if (filter === "unanswered") return !isAnswered;
        return true;
      })
      .slice(pdfBacked || demoPageData ? 0 : (page - 1) * 10, pdfBacked || demoPageData ? undefined : page * 10);
  }, [filter, answers, questionCount, questionOffset, pdfBacked, demoPageData, page]);

  useEffect(() => {
    if (pdfBacked || demoPageData || liveQuestions) return;
    const pageData = MOCK_EXAM_PAGES.find((p) => p.pageNumber === page);
    if (pageData && pageData.questions.length > 0) {
      const firstQ = pageData.questions[0].number;
      const targetRow = document.getElementById(`wb-answer-row-${firstQ}`);
      if (targetRow && gridScrollRef.current) {
        targetRow.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    }
  }, [page, pdfBacked, demoPageData]);

  useEffect(() => {
    gridScrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [activeSectionIndex]);

  return (
    <aside
      className={`wb-answer-panel${expanded ? " is-expanded" : " is-collapsed"}`}
    >
      <header className="wb-answer-panel-header">
        <strong>กระดาษคำตอบ</strong>
        <span>
          <em>{overallProgress.answered}</em>/{overallProgress.total}
        </span>
        <button
          type="button"
          className="wb-answer-collapse"
          onClick={onToggle}
          aria-label={expanded ? "ย่อกระดาษคำตอบ" : "ขยายกระดาษคำตอบ"}
        >
          {expanded ? <LuChevronUp /> : <LuChevronDown />}
        </button>
      </header>
      {expanded && (
        <>
          {examPlan ? (
            <div className="wb-answer-legend wb-answer-legend-static" aria-label="สถานะคำตอบ">
              <span><i className="is-answered" />ตอบแล้ว</span>
              <span><i />ยังไม่ตอบ</span>
            </div>
          ) : <div className="wb-answer-legend" role="tablist" aria-label="กรองสถานะข้อสอบ">
            <button
              type="button"
              className={`wb-legend-filter-btn ${filter === "all" ? "is-active" : ""}`}
              onClick={() => setFilter("all")}
            >
              ทั้งหมด ({questionCount})
            </button>
            <button
              type="button"
              className={`wb-legend-filter-btn ${filter === "answered" ? "is-active" : ""}`}
              onClick={() => setFilter(filter === "answered" ? "all" : "answered")}
            >
              <i className="is-answered" />
              ตอบแล้ว ({answeredCount})
            </button>
            <button
              type="button"
              className={`wb-legend-filter-btn ${filter === "unanswered" ? "is-active" : ""}`}
              onClick={() => setFilter(filter === "unanswered" ? "all" : "unanswered")}
            >
              <i />
              ยังไม่ตอบ ({unansweredCount})
            </button>
          </div>}
          {examPlan && (
            <div className="wb-answer-instruction">
              <b>{sectionTitle ?? (demoPageData?.section || activeSection?.title)}</b>
              <small>
                {demoPageData
                  ? `${demoPageData.questions[0]?.choices.length || 4} ตัวเลือก (1–${demoPageData.questions[0]?.choices.length || 4}) · เลือกคำตอบที่ถูกต้อง`
                  : activeResponseType === "multiple"
                    ? `${examPlan.sections[activeSectionIndex]?.choiceCount} ตัวเลือก · เลือกตอบได้หลายตัวเลือกในทุกข้อ`
                    : activeResponseType === "linked"
                      ? `${examPlan.sections[activeSectionIndex]?.choiceCount} ตัวเลือก · คำตอบเชื่อมโยง`
                      : `${examPlan.sections[activeSectionIndex]?.choiceCount} ตัวเลือก (1–${examPlan.sections[activeSectionIndex]?.choiceCount}) · เลือกคำตอบที่ถูกต้อง`}
              </small>
            </div>
          )}
          <div className="wb-answer-grid-scroll" ref={gridScrollRef}>
            {filteredQuestions.length === 0 ? (
              <div className="wb-filter-empty-message">
                {questionCount === 0
                  ? "รายการนี้ยังไม่มีคำถามหรือไฟล์ข้อสอบที่บันทึกไว้"
                  : filter === "unanswered"
                    ? "ตอบครบทุกข้อแล้ว 🎉"
                    : "ยังไม่มีข้อที่ตอบ"}
              </div>
            ) : (
              <div className="wb-answer-grid">
                {filteredQuestions.map((question, idx) => {
                  const answerIndex = questionOffset + question;
                  const demoQuestion = demoPageData?.questions.find((item) => item.id === answerIndex);
                  const section = examPlan?.sections[activeSectionIndex];
                  const plannedQuestionDetails = examPlan ? getExamQuestionDetails(examPlan, answerIndex) : null;
                  const liveQuestion = section
                    ? sectionLiveQuestions.length === section.questionCount
                      ? liveQuestionsByOrdinal.get(Number(plannedQuestionDetails?.questionNumber)) ?? sectionLiveQuestions[question]
                      : undefined
                    : liveQuestions?.[answerIndex];
                  const liveContent = liveQuestion?.content;
                  const liveChoices = liveContent?.schemaVersion === 1
                    ? liveContent.choices as Array<{ id: string }>
                    : liveContent?.schemaVersion === 2
                      ? (() => {
                        const block = (liveContent.blocks as Array<Record<string, unknown>>).find((item) => item.type === "choice-set");
                        return block && Array.isArray(block.choices) ? block.choices as Array<{ id: string }> : [];
                      })()
                      : [];
                  const questionDetails = liveQuestion && liveChoices.length
                    ? { questionNumber: liveQuestion.ordinal, choiceCount: liveChoices.length }
                    : demoQuestion
                    ? { questionNumber: demoQuestion.number, choiceCount: demoQuestion.choices.length }
                    : plannedQuestionDetails
                    ? plannedQuestionDetails
                    : { questionNumber: answerIndex + 1, choiceCount: 4 };
                  const questionNumber = questionDetails.questionNumber;
                  const liveResponseType = liveContent?.schemaVersion === 1
                    ? liveContent.responseType
                    : liveContent?.schemaVersion === 2
                      ? (liveContent.response as { type: string }).type
                      : "single-choice";
                  const responseDetails = liveQuestion
                    ? { responseType: liveResponseType === "multiple" || liveResponseType === "multiple-choice" ? "multiple" as const : liveResponseType === "linked" ? "linked" as const : "single" as const, linkedQuestionNumber: undefined }
                    : examPlan
                    ? getExamResponseDetails(examPlan, answerIndex)
                    : { responseType: "single" as const, linkedQuestionNumber: undefined };
                  const selectedAnswer = answers[answerIndex];
                  const pageNum = pdfBacked ? null : demoPageData?.pageNumber ?? getPageForQuestion(question);
                  const isFirstOfPage =
                    !pdfBacked && !demoPageData &&
                    filter === "all" &&
                    (idx === 0 ||
                      getPageForQuestion(filteredQuestions[idx - 1]) !== pageNum);

                  return (
                    <div key={answerIndex} style={{ display: "contents" }}>
               
                      <div
                        className="wb-answer-row"
                        data-response-type={responseDetails.responseType}
                        data-choice-count={questionDetails.choiceCount}
                        id={`wb-answer-row-${questionNumber}`}
                      >
                        <b
                          style={{ cursor: "pointer" }}
                          title={`คลิกเพื่อเปิดหน้าที่มีข้อ ${questionNumber}`}
                          onClick={() => pageNum !== null && onPageChange(pageNum)}
                        >
                          {questionNumber}
                          {responseDetails.responseType === "linked" && <small>{responseDetails.linkedQuestionNumber ? `คู่ข้อ ${responseDetails.linkedQuestionNumber}` : "เชื่อมโยง"}</small>}
                        </b>
                        {Array.from({ length: questionDetails.choiceCount }, (_, choice) => choice).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            disabled={disabled}
                            className={(Array.isArray(selectedAnswer)
                              ? selectedAnswer.includes(String(choice))
                              : selectedAnswer === String(choice)) ? "is-selected" : ""}
                            aria-label={`ข้อ ${questionNumber} ตัวเลือก ${choice + 1}`}
                            aria-pressed={Array.isArray(selectedAnswer)
                              ? selectedAnswer.includes(String(choice))
                              : selectedAnswer === String(choice)}
                            onClick={() => onAnswer(answerIndex, choice, responseDetails.responseType)}
                          >
                            {choice + 1}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {(pdfBacked || demoPageData || sectionCount > 1 || canGoBack) && <footer className="wb-answer-panel-actions">
            <button
              type="button"
              onClick={() => demoPageData ? onPageChange(page - 1) : onSectionChange?.(activeSectionIndex - 1)}
              disabled={demoPageData ? page <= 1 : activeSectionIndex <= 0 && !canGoBack}
              aria-label="ย้อนกลับ"
            >
              ย้อนกลับ
            </button>
            <button
              type="button"
              onClick={() => demoPageData ? onPageChange(page + 1) : onSectionChange?.(activeSectionIndex + 1)}
              disabled={demoPageData ? page >= totalPages : activeSectionIndex >= sectionCount - 1}
              aria-label="ถัดไป"
            >
              ถัดไป <span aria-hidden="true">→</span>
            </button>
          </footer>}
        </>
      )}
    </aside>
  );
}
