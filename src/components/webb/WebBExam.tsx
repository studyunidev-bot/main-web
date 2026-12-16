"use client";

import { withMockBusinessLock } from "./mock-business-lock";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { saveExamAttempt, saveExamAnswers, migrateLegacyExamState, readExamStart, saveExamStart, clearExamState } from "./student/mock-exam-state";
import { mockExamCommands } from "./student/mock-exam-commands";
import type { ExamProduct } from "./data";
import { WebBPreviewResultReport } from "./WebBStudentArea";
import { calculatePreviewResult, calculatePreviewSectionScore, type ExamAnswer, type PreviewAnswerKeyEntry } from "./student/exam-scoring";
import type { PreviewQuestionScore, PreviewResultPart } from "./student/result-types";
import { getExamPlan, getExamQuestionDetails, getExamResponseDetails, type ExamPlan, type ExamResponseType } from "./exam-documents";
import PurchasedExamDocuments, { type PdfSectionScrollRequest } from "./PurchasedExamDocuments";
import { AnswerPaper } from "./student/AnswerPaper";
import { getTrialDisplayTitle } from "./trial-display-title";
import { fetchWebbStudentSession, fetchWebbTrialCatalogApi, isLiveWebbApi, sortWebbTrialOfferings, type WebbTrialOffering } from "./webb-client-api";
import { currentPurchaseForExam, currentPurchaseForRef, examAnswersStorageKey, examResultStorageKey, isDemoContentPublished, readSavedExamAnswers, readSavedExamAttempt } from "./demo-store";
import {
  MOCK_EXAM_PAGES,
  TOTAL_MOCK_QUESTIONS,
  TOTAL_MOCK_PAGES,
} from "./mock-exam-questions";
import { createLiveExamApi, LiveExamApiError } from "./student/live-exam-api";
import { changePreviewRound, openPreviewRound } from "./student/preview-round-api";
import type { PreviewKind, PreviewRound } from "./student/preview-round-contract";
import { LiveQuestionContent, LiveQuestionResponse, useLiveExamRuntime } from "./student/LiveExamRuntime";
import { parseLiveExamRuntime, trialArtifactUrl, trialSectionArtifactUrl, type LiveExamRuntime, type LiveQuestion } from "./student/live-exam-runtime-contract";
import { loadTrialPdfBytes } from "./student/trial-pdf-cache";
import { trialOfferingKey, trialRoomOfferings } from "./student/trial-catalog-plan";
import type { LiveAnswerValue } from "./student/LiveExamRuntime";
import { DEFAULT_EXAM_TIME_WARNING_MINUTES, shouldShowExamTimeWarning } from "@/server/webb/exam-duration-contract";
import type { AdminExamPartSettings } from "./admin/admin-exam-part-settings-contract";

const liveExamApi = createLiveExamApi();

function isAttemptVersionReplacedError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ATTEMPT_VERSION_REPLACED";
}

const TOTAL_QUESTIONS = TOTAL_MOCK_QUESTIONS;
const initialAnswers: Record<number, ExamAnswer> = {};

export type WebBExamPreviewSection = Pick<AdminExamPartSettings, "categoryScoring" | "categories" | "hideMultipleAnswerLabels"> & {
  id: string;
  code?: string;
  title: string;
  examPdfUrl: string;
  questionCount: number;
  questionStart: number;
  choiceCount: number;
  responseMode?: ExamResponseType;
  scoreMaximum: number;
  durationMinutes: number;
  answers: PreviewAnswerKeyEntry[];
  questions?: LiveQuestion[];
};

function previewResultPartId(section: WebBExamPreviewSection, fallback: string) {
  const match = `${section.code || ""} ${section.title} ${section.id}`.match(/\b(TGAT[123])\b/i);
  return match?.[1].toLowerCase() || fallback;
}

function ExamMark() {
  return (
    <span className="wb-answer-mark" aria-hidden="true">
      <span className="wb-brand-person wb-brand-yellow">
        <i />
        <b />
      </span>
      <span className="wb-brand-person wb-brand-orange">
        <i />
        <b />
      </span>
      <span className="wb-brand-person wb-brand-blue">
        <i />
        <b />
      </span>
    </span>
  );
}

function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return [hours, minutes, rest]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function structuredChoiceIds(question: any): string[] {
  const content = question?.content;
  if (content?.schemaVersion === 1 && Array.isArray(content.choices)) {
    return content.choices.map((choice: any) => choice.id).filter((id: unknown): id is string => typeof id === "string");
  }
  if (content?.schemaVersion === 2 && Array.isArray(content.blocks)) {
    const choiceSet = content.blocks.find((block: any) => block?.type === "choice-set");
    return Array.isArray(choiceSet?.choices)
      ? choiceSet.choices.map((choice: any) => choice.id).filter((id: unknown): id is string => typeof id === "string")
      : [];
  }
  return [];
}

function toUiAnswer(question: any, value: unknown): ExamAnswer | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const choiceIds = structuredChoiceIds(question);
  if (choiceIds.length) {
    const values = Array.isArray(value) ? value : [value];
    const indices = values.map((id) => choiceIds.indexOf(String(id))).filter((index) => index >= 0).map(String);
    return indices.length ? (Array.isArray(value) ? indices : indices[0]) : undefined;
  }
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value;
  return undefined;
}

function toUiPartAnswer(value: unknown): ExamAnswer | undefined {
  const toIndex = (choice: unknown) => {
    if (typeof choice !== "string" || !/^[1-9]\d*$/.test(choice)) return undefined;
    return String(Number(choice) - 1);
  };
  if (Array.isArray(value)) {
    const choices = value.map(toIndex);
    return choices.length && choices.every((choice): choice is string => choice !== undefined) ? choices : undefined;
  }
  return toIndex(value);
}

function toRuntimeAnswer(question: any, value: ExamAnswer): unknown {
  const choiceIds = structuredChoiceIds(question);
  if (!choiceIds.length) return value;
  const values = Array.isArray(value) ? value : [value];
  const mapped = values.map((index) => choiceIds[Number(index)]).filter((id): id is string => Boolean(id));
  return Array.isArray(value) ? mapped : mapped[0];
}

function trialAnswersForSections(
  runtime: LiveExamRuntime,
  sections: readonly (ExamPlan["sections"][number] & { trialKey: string; partId: string })[],
  trialKey: string,
  answers: LiveExamRuntime["answers"] = runtime.answers,
): Record<number, ExamAnswer> {
  const result: Record<number, ExamAnswer> = {};
  runtime.exam.questions.forEach((question, index) => {
    const answer = answers[question.id];
    const uiAnswer = toUiAnswer(question, answer) ?? (answer && typeof answer === "object" && !Array.isArray(answer) ? JSON.stringify(answer) : undefined);
    const section = sections.find((item) => item.trialKey === trialKey && item.partId === question.partId);
    const localIndex = section
      ? runtime.exam.questions.filter((item) => item.partId === question.partId).findIndex((item) => item.id === question.id)
      : index;
    if (uiAnswer !== undefined && uiAnswer !== "" && localIndex >= 0) result[(section?.answerIndexStart ?? 0) + localIndex] = uiAnswer;
  });
  return result;
}

function StructuredExamPart({ title, questions, answers, onAnswer, disabled }: {
  title: string;
  questions: LiveQuestion[];
  answers: LiveExamRuntime["answers"];
  onAnswer: (questionId: string, answer: LiveAnswerValue) => void;
  disabled: boolean;
}) {
  return (
    <article className="wb-pdf-sheet">
      <h2>{title}</h2>
      {questions.length === 0 && <p role="status">รายการนี้ยังไม่มีคำถามที่บันทึกไว้</p>}
      {questions.map((question) => {
        const content = question.content;
        const choiceBlock = content.schemaVersion === 2 ? content.blocks.find((block) => block.type === "choice-set") : null;
        const choices = content.schemaVersion === 1 ? content.choices :
          Array.isArray(choiceBlock?.choices) ? choiceBlock.choices as { id: string; text: string }[] : [];
        return (
          <section className="wb-pdf-question" key={question.id}>
            <b>{question.ordinal}.</b>
            <div>
              <LiveQuestionContent question={question} />
              {choices.length > 0 ? (
                <div className="wb-pdf-choices">{choices.map((choice, index) => (
                  <div key={choice.id} className="wb-pdf-choice-item"><span className="wb-choice-num">{index + 1}.</span><span>{choice.text}</span></div>
                ))}</div>
              ) : <LiveQuestionResponse question={question} value={answers[question.id]} disabled={disabled} onChange={(answer) => onAnswer(question.id, answer)} />}
            </div>
          </section>
        );
      })}
    </article>
  );
}

function TrialExamDocument({ runtime, answers, onAnswer, disabled, activeSectionIndex }: {
  runtime: LiveExamRuntime;
  answers: LiveExamRuntime["answers"];
  onAnswer: (questionId: string, answer: LiveAnswerValue) => void;
  disabled: boolean;
  activeSectionIndex: number;
}) {
  const viewerRef = useRef<HTMLElement>(null);
  const part = runtime.exam.parts[activeSectionIndex];
  useEffect(() => {
    viewerRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [part?.partId]);
  if (!part) return <section className="wb-pdf-viewer" aria-label="เอกสารข้อสอบ" />;
  return (
    <section className="wb-pdf-viewer" aria-label={`ข้อสอบ ${part.title}`} ref={viewerRef}>
      <StructuredExamPart title={part.title} questions={runtime.exam.questions.filter((question) => question.partId === part.partId)}
        answers={answers} onAnswer={onAnswer} disabled={disabled} />
    </section>
  );
}

function WebBExamMock({
  product,
  examType = "purchased",
  examSet = "A",
  purchaseRef,
  purchaseId,
  returnTo = "exam",
  attemptId,
  trialAttemptId,
  trialProductId,
  previewMode = false,
  previewRound,
  onPreviewRestart,
  previewAnswerKey = [],
  previewScoreMaximum,
  previewPdfUrl,
  previewQuestionCount,
  previewQuestionStart,
  previewChoiceCount,
  previewDurationMinutes,
  previewWarningMinutes,
  previewSections,
  trialPreviewAnswerTitle,
  previewActiveSectionIndex = 0,
  onPreviewExit,
}: {
  product: ExamProduct;
  examType?: "purchased" | "trial";
  examSet?: string;
  purchaseRef?: string;
  purchaseId?: string;
  returnTo?: "home" | "exam";
  attemptId?: string;
  trialAttemptId?: string;
  trialProductId?: string;
  previewMode?: boolean;
  previewRound?: PreviewRound;
  onPreviewRestart?: () => void;
  previewAnswerKey?: PreviewAnswerKeyEntry[];
  previewScoreMaximum?: number;
  previewPdfUrl?: string;
  previewQuestionCount?: number;
  previewQuestionStart?: number;
  previewChoiceCount?: number;
  previewDurationMinutes?: number;
  previewWarningMinutes?: number;
  previewSections?: WebBExamPreviewSection[];
  trialPreviewAnswerTitle?: string;
  previewActiveSectionIndex?: number;
  onPreviewExit?: () => void;
}) {
  const initialTrialProductId = trialProductId || product.id;
  const [activeTrial, setActiveTrial] = useState({ productId: initialTrialProductId, set: examSet });
  const activeTrialKey = trialOfferingKey(activeTrial.productId, activeTrial.set);
  const initialTrialKey = trialOfferingKey(initialTrialProductId, examSet);
  const trialPdfCacheRef = useRef(new Map<string, Promise<ArrayBuffer>>());
  const trialPdfPrefetchRef = useRef(new Set<string>());
  const liveTrial = useLiveExamRuntime({
    enabled: examType === "trial" && !previewMode,
    trialProductId: activeTrial.productId,
    trialSet: activeTrial.set,
    resumeTrialAttemptId: activeTrialKey === initialTrialKey ? trialAttemptId : undefined,
  });
  const selectedPurchase = (purchaseRef ? currentPurchaseForRef(purchaseRef) : currentPurchaseForExam(product.id, examSet));
  const answerStorageKey = examAnswersStorageKey(product.id, examType, undefined, examSet, selectedPurchase?.id);
  const resultKey = examResultStorageKey(product.id, examType, undefined, examSet, selectedPurchase?.id);
  const startedAtKey = selectedPurchase?.id && examType === "purchased" ? `webb-demo-started:purchase:${encodeURIComponent(selectedPurchase.id)}` : `webb-demo-started:${product.id}:${examType}:${examSet}`;
  const baseExamPlan = getExamPlan(product.id, examSet);

  const [livePlanData, setLivePlanData] = useState<{
    title?: string;
    setName?: string;
    partTitle?: string;
    questionCount: number;
    questionStart: number;
    durationMinutes: number | null;
    warningMinutes?: number;
    choiceCount: number;
    responseMode?: ExamResponseType | "pair";
    scoreMaximum: number | null;
    examPdfUrl: string;
    parts?: Array<{
      id: string;
      code?: string;
      title: string;
      position?: number;
      questionCount: number;
      questionStart: number;
      durationMinutes: number | null;
      choiceCount: number | null;
      responseMode?: ExamResponseType | "pair" | "single-choice" | "multiple-choice" | "numeric" | "short-text";
      hideMultipleAnswerLabels?: boolean;
      scoreMaximum: number | null;
      examPdfUrl: string;
    }>;
  } | null>(null);
  const [livePlanStatus, setLivePlanStatus] = useState<"checking" | "ready" | "error">("checking");
  const [trialCatalogOfferings, setTrialCatalogOfferings] = useState<WebbTrialOffering[]>([]);
  const [trialCatalogStatus, setTrialCatalogStatus] = useState<"checking" | "ready" | "error">(
    examType === "trial" && !previewMode ? "checking" : "ready",
  );

  useEffect(() => {
    if (previewMode || examType !== "trial") {
      setTrialCatalogStatus("ready");
      return;
    }
    let active = true;
    setTrialCatalogStatus("checking");
    void fetchWebbTrialCatalogApi()
      .then((offerings) => {
        if (!active) return;
        const ordered = sortWebbTrialOfferings(offerings);
        setTrialCatalogOfferings(ordered);
        if (!trialAttemptId) {
          const requested = trialRoomOfferings(ordered, initialTrialKey).filter((item) => item.productId === initialTrialProductId);
          const selected = requested.find((item) => item.set === examSet) ?? requested[0];
          if (selected) setActiveTrial({ productId: selected.productId, set: selected.set });
        }
        setTrialCatalogStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setTrialCatalogOfferings([]);
        setTrialCatalogStatus("error");
      });
    return () => { active = false; };
  }, [previewMode, examType, initialTrialKey, initialTrialProductId, examSet, trialAttemptId]);

  const activeTrialOffering = useMemo(
    () => trialCatalogOfferings.find((item) => trialOfferingKey(item.productId, item.set) === activeTrialKey) ?? null,
    [trialCatalogOfferings, activeTrialKey],
  );
  const runtimeMatchesActiveOffering = Boolean(liveTrial.runtime && liveTrial.runtimeTrialKey === activeTrialKey);
  const hasOpenedTrial = liveTrial.runtimeTrialKey !== null;
  const trialCatalogSections = useMemo(() => {
    if (previewMode || examType !== "trial" || !hasOpenedTrial) return [];
    const includedOfferings = trialRoomOfferings(trialCatalogOfferings, activeTrialKey);
    const activeSetHasPdf = runtimeMatchesActiveOffering && liveTrial.runtime
      ? liveTrial.runtime.exam.artifacts.length > 0
      : Boolean(activeTrialOffering?.parts.some((part) => part.examPdfUrl));
    if (!activeTrialOffering && runtimeMatchesActiveOffering && liveTrial.runtime) {
      const { exam, attempt } = liveTrial.runtime;
      includedOfferings.unshift({
        productId: activeTrial.productId,
        title: activeTrial.set, set: activeTrial.set, setId: exam.versionId,
        setPosition: 0, offerPosition: 0,
        questionCount: exam.questions.length, durationMinutes: attempt.durationSeconds / 60, parts: [],
      });
    }
    if (!activeSetHasPdf && includedOfferings.length < 2) return [];
    let answerIndexStart = 0;
    return includedOfferings.flatMap((offering) => {
      const trialKey = trialOfferingKey(offering.productId, offering.set);
      if (trialKey === activeTrialKey && runtimeMatchesActiveOffering && liveTrial.runtime) {
        const runtime = liveTrial.runtime;
        return [...runtime.exam.parts].sort((left, right) => left.ordinal - right.ordinal).map((part) => {
          const catalogPart = offering.parts.find((item) => item.id === part.partId);
          const partQuestions = runtime.exam.questions.filter((question) => question.partId === part.partId);
          const firstQuestion = partQuestions[0];
          const firstContent = firstQuestion?.content;
          const choiceCount = firstContent?.schemaVersion === 1
            ? firstContent.choices.length
            : firstContent?.schemaVersion === 2
              ? (((firstContent.blocks as Array<Record<string, unknown>>).find((block) => block.type === "choice-set")?.choices as unknown[] | undefined)?.length || 4)
              : catalogPart?.choiceCount ?? offering.choiceCount ?? 4;
          const rawResponseType = firstContent?.schemaVersion === 1
            ? firstContent.responseType
            : firstContent?.schemaVersion === 2
              ? String((firstContent.response as { type: string }).type)
              : catalogPart?.responseMode ?? offering.responseMode ?? "single";
          const responseMode: ExamResponseType = rawResponseType === "multiple" || rawResponseType === "multiple-choice"
            ? "multiple"
            : rawResponseType === "linked" || rawResponseType === "pair"
              ? "linked"
              : "single";
          const count = partQuestions.length;
          const section = {
            id: `${offering.setId}:${part.partId}`,
            partId: part.partId,
            productId: offering.productId,
            trialKey,
            set: offering.set,
            offeringTitle: offering.title,
            title: `${part.title} · ชุด ${offering.set}`,
            questionStart: firstQuestion?.ordinal ?? catalogPart?.questionStart ?? offering.questionStart ?? 1,
            questionCount: count,
            answerIndexStart,
            choiceCount,
            responseMode,
            hideMultipleAnswerLabels: part.hideMultipleAnswerLabels,
            durationMinutes: catalogPart?.durationMinutes ?? offering.durationMinutes ?? 15,
            examPdf: trialArtifactUrl(runtime, part.partId),
            solutionPdf: "",
          };
          answerIndexStart += count;
          return section;
        });
      }
      return (offering.parts.length
        ? [...offering.parts].sort((left, right) => left.position - right.position)
        : [
            {
              id: offering.setId,
              title: offering.title,
              position: 0,
              questionCount: offering.questionCount,
              questionStart: offering.questionStart ?? 1,
              durationMinutes: offering.durationMinutes ?? 15,
              choiceCount: offering.choiceCount ?? 4,
              scoreMaximum: offering.scoreMaximum ?? 100,
              responseMode: offering.responseMode ?? "single",
              examPdfUrl: offering.examPdfUrl ?? "",
              answers: offering.answers ?? [],
            },
          ]
      ).map((part) => {
        const count = part.questionCount ?? offering.questionCount ?? 0;
        const section = {
          id: `${offering.setId}:${part.id}`,
          partId: part.id,
          productId: offering.productId,
          trialKey,
          set: offering.set,
          offeringTitle: offering.title,
          title: `${part.title} · ชุด ${offering.set}`,
          questionStart: part.questionStart ?? offering.questionStart ?? 1,
          questionCount: count,
          answerIndexStart,
          choiceCount: part.choiceCount ?? offering.choiceCount ?? 4,
          responseMode: (part.responseMode === "multiple"
            ? "multiple"
            : part.responseMode === "pair" || part.responseMode === "linked"
              ? "linked"
              : "single") as ExamResponseType,
          durationMinutes: part.durationMinutes ?? offering.durationMinutes ?? 15,
          examPdf: part.examPdfUrl ?? offering.examPdfUrl ?? "",
          solutionPdf: "",
        };
        answerIndexStart += count;
        return section;
      });
    });
  }, [previewMode, examType, hasOpenedTrial, trialCatalogOfferings, activeTrialOffering, activeTrial, activeTrialKey, runtimeMatchesActiveOffering, liveTrial.runtime]);
  const hasTrialCatalogSections = trialCatalogSections.length > 0;

  useEffect(() => {
    if (previewMode) {
      setLivePlanStatus("ready");
      return;
    }
    if (examType === "trial") {
      setLivePlanStatus("ready");
      return;
    }
    let active = true;
    if (!purchaseId) {
      setLivePlanStatus("error");
      return;
    }
    const planUrl = `/api/webb/exam/plan?purchaseId=${encodeURIComponent(purchaseId)}`;
    setLivePlanStatus("checking");
    fetch(planUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Exam plan request failed (${res.status})`);
        return res.json();
      })
      .then((payload) => {
        if (!payload?.ok || !payload.data) throw new Error("Exam plan response is incomplete");
        if (!active) return;
        setLivePlanData(payload.data);
        setLivePlanStatus("ready");
      })
      .catch(() => {
        if (active) setLivePlanStatus("error");
      });
    return () => { active = false; };
  }, [previewMode, examType, product.id, examSet, purchaseId]);

  const [liveRuntime, setLiveRuntime] = useState<any>(null);
  const examPlan = useMemo(() => {
    if (previewMode) {
      if (previewSections?.length) {
        let answerIndexStart = 0;
        const sections = previewSections.map((section) => {
          const previewSection = {
            id: section.id,
            title: section.title,
            questionStart: section.questionStart,
            questionCount: section.questionCount,
            answerIndexStart,
            choiceCount: section.choiceCount,
            responseMode: section.responseMode,
            responseTypes: section.answers.map((answer) => answer.type === "single" || answer.type === "multiple" || answer.type === "linked" ? answer.type : undefined),
            hideMultipleAnswerLabels: section.hideMultipleAnswerLabels,
            durationMinutes: section.durationMinutes,
            examPdf: section.examPdfUrl,
            solutionPdf: "",
          };
          answerIndexStart += section.questionCount;
          return previewSection;
        });
        return {
          ...baseExamPlan,
          sections,
          questionCount: sections.reduce((total, section) => total + section.questionCount, 0),
          durationMinutes: typeof previewDurationMinutes === "number" && previewDurationMinutes > 0
            ? previewDurationMinutes
            : sections.reduce((total, section) => total + section.durationMinutes, 0),
          warningMinutes: previewWarningMinutes ?? DEFAULT_EXAM_TIME_WARNING_MINUTES,
          hasSuppliedExam: true,
        };
      }
      const count = typeof previewQuestionCount === "number" && previewQuestionCount > 0
        ? previewQuestionCount
        : (previewAnswerKey?.length || baseExamPlan.questionCount);
      const start = previewQuestionStart ?? baseExamPlan.sections[0]?.questionStart ?? 1;
      const choices = previewChoiceCount ?? baseExamPlan.sections[0]?.choiceCount ?? 4;
      const duration = previewDurationMinutes ?? baseExamPlan.durationMinutes;
      const pdfUrl = previewPdfUrl || "";
      return {
        ...baseExamPlan,
        questionCount: count,
        durationMinutes: duration,
        warningMinutes: previewWarningMinutes ?? DEFAULT_EXAM_TIME_WARNING_MINUTES,
        hasSuppliedExam: Boolean(pdfUrl),
        sections: [
          {
            id: baseExamPlan.sections[0]?.id || product.id,
            title: baseExamPlan.sections[0]?.title || product.name,
            questionStart: start,
            questionCount: count,
            answerIndexStart: 0,
            choiceCount: choices,
            responseMode: livePlanData?.responseMode === "multiple"
              ? "multiple"
              : livePlanData?.responseMode === "linked" || livePlanData?.responseMode === "pair"
                ? "linked"
                : "single",
            durationMinutes: duration,
            examPdf: pdfUrl,
            solutionPdf: baseExamPlan.sections[0]?.solutionPdf || "",
          },
        ],
      };
    }

    if (examType === "trial" && hasTrialCatalogSections) {
      return {
        ...baseExamPlan,
        sections: trialCatalogSections.map((section) => ({
          ...section,
          examPdf: trialSectionArtifactUrl(section.trialKey, activeTrialKey, section.partId, runtimeMatchesActiveOffering ? liveTrial.runtime : null),
        })),
        questionCount: trialCatalogSections.reduce((total, section) => total + section.questionCount, 0),
        durationMinutes: liveTrial.runtime?.attempt.durationSeconds
          ? liveTrial.runtime.attempt.durationSeconds / 60
          : trialCatalogOfferings[0]?.durationMinutes ?? trialCatalogSections.reduce((total, section) => total + section.durationMinutes, 0),
        warningMinutes: activeTrialOffering?.warningMinutes ?? DEFAULT_EXAM_TIME_WARNING_MINUTES,
        hasSuppliedExam: true,
      };
    }

    if (examType === "trial" && liveTrial.runtime) {
      let questionOffset = 0;
      const sections = liveTrial.runtime.exam.parts.map((part) => {
        const questions = liveTrial.runtime!.exam.questions.filter((question) => question.partId === part.partId);
        const firstQuestion = questions[0];
        const content = firstQuestion?.content;
        const choiceCount = content?.schemaVersion === 1
          ? (content.choices as unknown[]).length
          : content?.schemaVersion === 2
            ? (((content.blocks as Array<Record<string, unknown>>).find((block) => block.type === "choice-set")?.choices as unknown[] | undefined)?.length || 0)
            : 0;
        const section = {
          id: part.partId,
          title: part.title,
          questionStart: firstQuestion?.ordinal || 1,
          questionCount: questions.length,
          answerIndexStart: questionOffset,
          choiceCount: choiceCount || 4,
          durationMinutes: liveTrial.runtime!.attempt.durationSeconds / 60,
          examPdf: "",
          solutionPdf: "",
        };
        questionOffset += questions.length;
        return section;
      });
      return {
        ...baseExamPlan,
        questionCount: liveTrial.runtime.exam.questions.length,
        durationMinutes: liveTrial.runtime.attempt.durationSeconds / 60,
        warningMinutes: activeTrialOffering?.warningMinutes ?? DEFAULT_EXAM_TIME_WARNING_MINUTES,
        hasSuppliedExam: false,
        sections,
      };
    }

    if (livePlanData) {
      if (Array.isArray(livePlanData.parts) && livePlanData.parts.length > 0) {
        let answerIndexStart = 0;
        const sections = livePlanData.parts.map((part) => {
          const count = part.questionCount;
          const runtimePart = (liveRuntime?.exam.parts as LiveExamRuntime["exam"]["parts"] | undefined)?.find((item) => item.partId === part.id);
          const section = {
            id: part.id,
            title: part.title || livePlanData.partTitle || product.name,
            questionStart: part.questionStart ?? 1,
            questionCount: count,
            answerIndexStart,
            choiceCount: part.choiceCount ?? 4,
            responseMode: part.responseMode === "multiple"
              ? "multiple"
              : part.responseMode === "linked" || part.responseMode === "pair"
                ? "linked"
                : "single",
            durationMinutes: part.durationMinutes ?? 0,
            examPdf: part.examPdfUrl || "",
            hideMultipleAnswerLabels: runtimePart ? runtimePart.hideMultipleAnswerLabels : part.hideMultipleAnswerLabels,
            solutionPdf: "",
          };
          answerIndexStart += count;
          return section;
        });
        const totalQuestions = sections.reduce((total, section) => total + section.questionCount, 0);
        const totalDuration = livePlanData.durationMinutes ?? 0;
        return {
          ...baseExamPlan,
          questionCount: totalQuestions,
          durationMinutes: totalDuration,
          warningMinutes: livePlanData.warningMinutes ?? DEFAULT_EXAM_TIME_WARNING_MINUTES,
          hasSuppliedExam: sections.some((section) => Boolean(section.examPdf)),
          sections,
        };
      }
      const count = typeof livePlanData.questionCount === "number" && livePlanData.questionCount > 0
        ? livePlanData.questionCount
        : 0;
      const start = livePlanData.questionStart ?? 1;
      const choices = livePlanData.choiceCount ?? 4;
      const duration = livePlanData.durationMinutes ?? baseExamPlan.durationMinutes;
      const pdfUrl = livePlanData.examPdfUrl || baseExamPlan.sections[0]?.examPdf || "";
      return {
        ...baseExamPlan,
        questionCount: count,
        durationMinutes: duration,
        warningMinutes: livePlanData.warningMinutes ?? DEFAULT_EXAM_TIME_WARNING_MINUTES,
        hasSuppliedExam: Boolean(pdfUrl),
        sections: [
          {
            id: baseExamPlan.sections[0]?.id || product.id,
            title: livePlanData.partTitle || baseExamPlan.sections[0]?.title || product.name,
            questionStart: start,
            questionCount: count,
            answerIndexStart: 0,
            choiceCount: choices,
            durationMinutes: duration,
            examPdf: pdfUrl,
            solutionPdf: baseExamPlan.sections[0]?.solutionPdf || "",
          },
        ],
      };
    }

    return baseExamPlan;
  }, [baseExamPlan, previewMode, previewPdfUrl, previewAnswerKey, previewQuestionCount, previewQuestionStart, previewChoiceCount, previewDurationMinutes, previewWarningMinutes, previewSections, livePlanData, liveRuntime, examType, hasTrialCatalogSections, trialCatalogSections, trialCatalogOfferings, liveTrial.runtime, activeTrialKey, activeTrialOffering, runtimeMatchesActiveOffering, product.id, product.name]);
  const hasLiveStructuredQuestions = examType === "purchased" && isLiveWebbApi() &&
    Array.isArray(liveRuntime?.exam?.questions) && liveRuntime.exam.questions.length > 0;
  const pdfBacked = Boolean(examPlan.hasSuppliedExam && examPlan.sections.length > 0);
  const questionCount = pdfBacked
    ? examPlan.questionCount
    : hasLiveStructuredQuestions
    ? liveRuntime.exam.questions.length
    : examType === "trial" && !hasTrialCatalogSections && liveTrial.runtime
    ? liveTrial.runtime.exam.questions.length
    : Math.min(TOTAL_QUESTIONS, examPlan.questionCount);
  const examDurationSeconds = examType === "trial" && liveTrial.runtime
    ? liveTrial.runtime.attempt.durationSeconds
    : examPlan.durationMinutes * 60;
  const previewRoundRef = useRef(previewRound);
  const previewQueueRef = useRef<Promise<void>>(Promise.resolve());
  const previewMutationRef = useRef(0);
  const previewSavedRef = useRef(0);
  const previewConflictRef = useRef(false);
  const [answers, setAnswers] =
    useState<Record<number, ExamAnswer>>(initialAnswers);
  const answersRef = useRef<Record<number, ExamAnswer>>(initialAnswers);
  const trialAnswersBySetRef = useRef<Record<string, Record<number, ExamAnswer>>>({});
  const hydratedLiveAttemptIdRef = useRef<string | null>(null);
  const liveAnswerSaveRevisionRef = useRef<string | null>(null);
  const liveAnswerSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const answerMutationRevisionRef = useRef(0);
  const savedAnswerMutationRevisionRef = useRef(0);
  const answerSaveBlockedRef = useRef(false);
  const answerSaveConflictRef = useRef(false);
  const [answerSaveError, setAnswerSaveError] = useState<string | null>(null);
  const [answersLoaded, setAnswersLoaded] = useState(false);
  const [remaining, setRemaining] = useState(examDurationSeconds);
  const [studentDisplayName, setStudentDisplayName] = useState("");
  const [studentSessionState, setStudentSessionState] = useState<"checking" | "signed-in" | "guest">(
    isLiveWebbApi() && !previewMode ? "checking" : "guest",
  );

  function getLiveAnswerIndex(question: any, fallbackIndex: number, runtimeQuestions: any[] = liveRuntime?.exam?.questions ?? []) {
    const section = examPlan.sections.find((candidate) => candidate.id === question.partId);
    if (!section) return fallbackIndex;
    const sectionQuestions = runtimeQuestions.filter((candidate) => candidate.partId === section.id);
    const ordinalIndex = Number(question.ordinal) - section.questionStart;
    const localIndex = Number.isInteger(ordinalIndex) && ordinalIndex >= 0 && ordinalIndex < section.questionCount
      ? ordinalIndex
      : sectionQuestions.findIndex((candidate) => candidate.id === question.id);
    return localIndex >= 0 && localIndex < section.questionCount
      ? section.answerIndexStart + localIndex
      : fallbackIndex;
  }

  function applyAnswers(next: Record<number, ExamAnswer>, persistLiveAnswer = false) {
    answersRef.current = next;
    setAnswers(next);
    if (!persistLiveAnswer) return;
    if (previewMode) {
      previewMutationRef.current += 1;
      void runPreviewAction("save");
      return;
    }
    if (examType !== "purchased" || !isLiveWebbApi()) return;
    answerMutationRevisionRef.current += 1;
    if (!answerSaveBlockedRef.current) {
      setAnswerSaveError(null);
      queueLiveAnswerSave();
    }
  }

  useEffect(() => {
    if (previewMode || examType !== "trial" || !runtimeMatchesActiveOffering || !hasTrialCatalogSections) return;
    const controller = new AbortController();
    const available = trialRoomOfferings(trialCatalogOfferings);
    void Promise.all(available.map(async (offering) => {
      const key = trialOfferingKey(offering.productId, offering.set);
      if (key === activeTrialKey) return;
      const response = await fetch(
        `/api/webb/exam/trial?${new URLSearchParams({ product: offering.productId, set: offering.set, entryId: liveTrial.entryIdForSet(offering.productId, offering.set), optional: "1" })}`,
        { credentials: "same-origin", cache: "no-store", signal: controller.signal },
      );
      if (!response.ok) return;
      const payload = await response.json();
      if (!payload?.ok || !payload.data || controller.signal.aborted) return;
      const runtime = parseLiveExamRuntime(payload.data, { allowEmptyQuestions: true });
      trialAnswersBySetRef.current[key] = trialAnswersForSections(runtime, trialCatalogSections, key);
      applyAnswers(Object.assign({}, ...Object.values(trialAnswersBySetRef.current)));
    })).catch(() => {
      // A set without an active attempt has no saved answers to restore.
    });
    return () => controller.abort();
  }, [previewMode, examType, runtimeMatchesActiveOffering, hasTrialCatalogSections, liveTrial.entryIdForSet, trialCatalogOfferings, trialCatalogSections, activeTrialKey]);

  useEffect(() => {
    if (!isLiveWebbApi() || previewMode) {
      setStudentSessionState("guest");
      return;
    }
    let active = true;
    void fetchWebbStudentSession()
      .then(async (response) => ({ response, payload: await response.json().catch(() => null) }))
      .then(({ response, payload }) => {
        if (!response.ok || !payload?.ok || typeof payload.student?.displayName !== "string") throw new Error("Student session unavailable");
        if (active) {
          setStudentDisplayName(payload.student.displayName);
          setStudentSessionState("signed-in");
        }
      })
      .catch(() => {
        if (!active) return;
        setStudentDisplayName("");
        setStudentSessionState("guest");
      });
    return () => { active = false; };
  }, [previewMode]);

  useEffect(() => {
    if (previewMode || examType !== "trial" || !liveTrial.submitted || studentSessionState === "checking") return;
    const destination = studentSessionState === "signed-in"
      ? "/webb/student?view=exam"
      : returnTo === "home" ? "/webb" : "/webb/products";
    window.location.replace(destination);
  }, [previewMode, examType, liveTrial.submitted, studentSessionState, returnTo]);

  const [resolvedAttemptId, setResolvedAttemptId] = useState<string | undefined>(attemptId);
  useEffect(() => {
    if (attemptId) setResolvedAttemptId(attemptId);
  }, [attemptId]);

  useEffect(() => {
    if (isLiveWebbApi() && !previewMode && examType === "purchased" && !attemptId && !purchaseId) {
      setAttemptStatus("error");
      return;
    }
    const targetAttemptOrPurchase = attemptId || (isLiveWebbApi() && !previewMode ? purchaseId : undefined);
    if (!targetAttemptOrPurchase || examType === "trial") return;
    let active = true;
    const loader = liveExamApi.load(targetAttemptOrPurchase).catch((error) => {
      if (attemptId || !(error instanceof LiveExamApiError) || error.status !== 404) throw error;
      return liveExamApi.start(targetAttemptOrPurchase);
    });
    void loader
      .then((data: any) => {
        if (!active) return;
        setLiveRuntime(data);
        liveAnswerSaveRevisionRef.current = typeof data?.attempt?.updatedAt === "string" ? data.attempt.updatedAt : null;
        answerMutationRevisionRef.current = 0;
        savedAnswerMutationRevisionRef.current = 0;
        answerSaveBlockedRef.current = false;
        answerSaveConflictRef.current = false;
        setAnswerSaveError(null);
        if (typeof data?.attempt?.id === "string" && data.attempt.id) {
          setResolvedAttemptId(data.attempt.id);
        }
        if (data?.attempt?.status === "submitted") {
          setAttemptStatus("submitted");
          const destination = typeof data.resultId === "string"
            ? `/webb/student?view=results&result=${encodeURIComponent(data.resultId)}`
            : `/webb/success?product=${product.id}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&type=${examType}`;
          window.location.replace(destination);
          return;
        }
        if (data?.attempt?.status === "interrupted") {
          setAttemptStatus("submitted");
          window.location.replace(`/webb/error?product=${product.id}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&type=${examType}&reason=interrupted`);
          return;
        }
        if (data?.exam?.deadlineAt) {
          const serverNow = Date.parse(data.serverNow);
          const dl = Date.parse(data.exam.deadlineAt) + (Number.isFinite(serverNow) ? Date.now() - serverNow : 0);
          setDeadlineAt(dl);
          setRemaining(Math.max(0, Math.ceil((dl - Date.now()) / 1000)));
        }
        setAttemptStatus("ready");
      })
      .catch((err) => {
        if (isAttemptVersionReplacedError(err)) {
          setAttemptStatus("submitted");
          window.location.replace(`/webb/error?product=${encodeURIComponent(product.id)}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&reason=version-updated`);
          return;
        }
        if (!attemptId) {
          console.warn("Failed to start or load live attempt:", err);
          setAttemptStatus(err && typeof err === "object" && "code" in err && err.code === "EXAM_ALREADY_STARTED" ? "used" : "error");
          return;
        }
        console.warn("Failed to load live attempt:", err);
        setAttemptStatus(err && typeof err === "object" && "code" in err && err.code === "EXAM_ALREADY_STARTED" ? "used" : "error");
      });
    return () => { active = false; };
  }, [attemptId, purchaseId, previewMode, product.id, examSet, purchaseRef, examType]);

  useEffect(() => {
    if (examType !== "purchased" || previewMode || !liveRuntime || livePlanStatus !== "ready" || liveRuntime?.attempt?.status !== "in_progress") return;
    const liveAttemptId = typeof liveRuntime?.attempt?.id === "string"
      ? liveRuntime.attempt.id
      : resolvedAttemptId || attemptId || null;
    if (!liveAttemptId || hydratedLiveAttemptIdRef.current === liveAttemptId) return;
    const runtimeQuestions = Array.isArray(liveRuntime?.exam?.questions) ? liveRuntime.exam.questions : [];
    const savedAnswers = liveRuntime?.answers && typeof liveRuntime.answers === "object" && !Array.isArray(liveRuntime.answers)
      ? liveRuntime.answers as Record<string, unknown>
      : {};
    const nextAnswers: Record<number, ExamAnswer> = {};
    runtimeQuestions.forEach((question: any, index: number) => {
      const answer = toUiAnswer(question, savedAnswers[question.id]);
      if (answer !== undefined) nextAnswers[getLiveAnswerIndex(question, index, runtimeQuestions)] = answer;
    });
    Object.entries(savedAnswers).forEach(([key, value]) => {
      const match = /^part:([^:]+):(0|[1-9]\d*)$/.exec(key);
      if (!match) return;
      const section = examPlan.sections.find((candidate) => candidate.id === match[1]);
      const localIndex = Number(match[2]);
      if (!section || localIndex >= section.questionCount) return;
      const answer = toUiPartAnswer(value);
      if (answer !== undefined) nextAnswers[section.answerIndexStart + localIndex] = answer;
    });
    hydratedLiveAttemptIdRef.current = liveAttemptId;
    applyAnswers(nextAnswers);
    setAnswersLoaded(true);
  }, [examType, previewMode, liveRuntime, livePlanStatus, examPlan.sections, resolvedAttemptId, attemptId]);
  const [deadlineAt, setDeadlineAt] = useState<number | null>(null);
  const [attemptStatus, setAttemptStatus] = useState<
    "checking" | "ready" | "submitted" | "timeout" | "unsupported" | "error" | "used"
  >("checking");
  const submissionCompleteRef = useRef(false);
  useEffect(() => {
    if (examType !== "trial" || previewMode) return;
    if (trialCatalogStatus === "checking" || (liveTrial.loading && !hasTrialCatalogSections)) {
      setAttemptStatus("checking");
      return;
    }
    if (liveTrial.loading) return;
    if (liveTrial.error && !liveTrial.runtime) {
      setAttemptStatus("error");
      return;
    }
    const runtime = liveTrial.runtime;
    const currentTrialAttemptId = runtime?.attempt.id ?? liveTrial.terminal?.id;
    if (!currentTrialAttemptId) return;
    if (liveTrial.runtimeTrialKey !== activeTrialKey) return;
    if (runtime && hasTrialCatalogSections && !runtime.exam.parts.some((part) =>
      trialCatalogSections.some((section) => section.trialKey === activeTrialKey && section.partId === part.partId),
    )) {
      return;
    }
    const url = new URL(window.location.href);
    if (url.searchParams.get("trialAttempt") !== currentTrialAttemptId ||
      url.searchParams.get("product") !== activeTrial.productId || url.searchParams.get("set") !== activeTrial.set) {
      url.searchParams.set("trialAttempt", currentTrialAttemptId);
      url.searchParams.set("product", activeTrial.productId);
      url.searchParams.set("set", activeTrial.set);
      if (activeTrialOffering) url.searchParams.set("title", activeTrialOffering.title);
    }
    liveTrial.rememberTrialLocation(currentTrialAttemptId, url);
    if (!runtime) return;
    setLiveRuntime(runtime);
    setDeadlineAt(liveTrial.clientDeadlineAt);
    setRemaining(liveTrial.remaining);
    const nextAnswers = trialAnswersForSections(runtime, trialCatalogSections, activeTrialKey, liveTrial.answers);
    trialAnswersBySetRef.current[activeTrialKey] = nextAnswers;
    applyAnswers(Object.assign({}, ...Object.values(trialAnswersBySetRef.current)));
    setAnswersLoaded(true);
    setAttemptStatus("ready");
  }, [examType, previewMode, hasTrialCatalogSections, trialCatalogSections, activeTrial, activeTrialKey, activeTrialOffering, trialCatalogStatus, liveTrial.loading, liveTrial.error, liveTrial.runtime, liveTrial.runtimeTrialKey, liveTrial.terminal, liveTrial.answers, liveTrial.clientDeadlineAt, liveTrial.rememberTrialLocation]);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [previewSummary, setPreviewSummary] = useState<{
    score: number | null;
    keyStatus: "ready" | "missing" | "incomplete";
    questionScores: PreviewQuestionScore[];
    parts: PreviewResultPart[];
    answeredCount: number;
    questionCount: number;
    timedOut: boolean;
    durationSeconds: number;
  } | null>(null);
  const [answerPaperExpanded, setAnswerPaperExpanded] = useState(true);
  const [page, setPage] = useState(1);
  const [activeSectionIndex, setActiveSectionIndex] = useState(previewActiveSectionIndex);
  useEffect(() => {
    if (examType !== "trial") return;
    if (!hasTrialCatalogSections) {
      if (liveTrial.runtime && activeSectionIndex >= liveTrial.runtime.exam.parts.length) {
        setActiveSectionIndex(0);
      }
      return;
    }
    if (trialCatalogSections[activeSectionIndex]?.trialKey === activeTrialKey) return;
    const index = trialCatalogSections.findIndex((section) => section.trialKey === activeTrialKey);
    if (index >= 0) setActiveSectionIndex(index);
  }, [examType, hasTrialCatalogSections, trialCatalogSections, activeSectionIndex, activeTrialKey, liveTrial.runtime]);
  const [pdfScrollRequest, setPdfScrollRequest] = useState<PdfSectionScrollRequest | null>(null);
  const pdfScrollRevisionRef = useRef(0);
  const [timeWarningOpen, setTimeWarningOpen] = useState(false);
  const timeWarningShownForAttemptRef = useRef<string | null>(null);
  const activePdfSection = examPlan.sections[activeSectionIndex] || examPlan.sections[0];
  const activeSectionHasPdf = Boolean(activePdfSection?.examPdf);
  const trialRuntimeMatchesActiveSection = !hasTrialCatalogSections || (runtimeMatchesActiveOffering && Boolean(liveTrial.runtime?.exam.parts.some((part) =>
    trialCatalogSections.some((section) => section.trialKey === activeTrialKey && section.partId === part.partId),
  )));
  const timeWarningMinutes = examPlan.warningMinutes ?? DEFAULT_EXAM_TIME_WARNING_MINUTES;
  const warningAttemptKey = liveTrial.runtime?.attempt.id || attemptId ||
    `${examType}:${activeTrialKey}:${previewMode ? "preview" : "live"}`;
  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const activeAttemptId = useRef<string | undefined>(undefined);
  const pendingTrialKeyRef = useRef<string | null>(null);
  const commandContext = { expectedAttemptId: activeAttemptId.current, resultKey, answerKey: answerStorageKey, startedKey: startedAtKey, productId: product.id, productName: product.name, examSet, purchaseRef: selectedPurchase?.ref, purchaseId: selectedPurchase?.id, version: selectedPurchase?.version, examSnapshot: selectedPurchase?.examSnapshot, answers, answeredCount };

  function prepareNextExamPdf(nextIndex: number) {
    const section = examPlan.sections[nextIndex];
    if (!section?.examPdf) return;
    const key = `${examType}:${previewMode ? "preview" : "live"}:${section.id}:${section.examPdf}`;
    if (trialPdfPrefetchRef.current.has(key)) return;
    trialPdfPrefetchRef.current.add(key);
    void loadTrialPdfBytes(section.examPdf, trialPdfCacheRef.current).catch(() => {
      trialPdfPrefetchRef.current.delete(key);
    });
  }

  function prepareNextTrialPdf(nextIndex: number) {
    const section = trialCatalogSections[nextIndex];
    const current = liveTrial.runtime;
    if (!section?.examPdf || !current || liveTrial.loading || !trialRuntimeMatchesActiveSection) return;
    const key = `${current.attempt.id}:${section.id}`;
    if (trialPdfPrefetchRef.current.has(key)) return;
    trialPdfPrefetchRef.current.add(key);
    void (async () => {
      let runtime = current;
      if (section.trialKey !== activeTrialKey) {
        const response = await fetch(`/api/webb/exam/trial?${new URLSearchParams({
          product: section.productId, set: section.set, entryId: liveTrial.entryIdForSet(section.productId, section.set), optional: "1",
        })}`,
          { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json();
        if (!payload?.ok || !payload.data) return;
        runtime = parseLiveExamRuntime(payload.data, { allowEmptyQuestions: true });
      }
      const src = trialArtifactUrl(runtime, section.partId);
      if (src) await loadTrialPdfBytes(src, trialPdfCacheRef.current);
    })().catch(() => { trialPdfPrefetchRef.current.delete(key); });
  }

  async function handleTrialSectionChange(nextIndex: number) {
    const section = trialCatalogSections[nextIndex];
    if (!section) return;
    setActiveSectionIndex(nextIndex);
    if (section.trialKey === activeTrialKey || pendingTrialKeyRef.current === section.trialKey) return;
    pendingTrialKeyRef.current = section.trialKey;
    if (liveTrial.runtime && !(await liveTrial.saveAnswers())) {
      setAnswerSaveError(liveTrial.error || "บันทึกคำตอบชุดนี้ไม่สำเร็จ จึงยังเปลี่ยนรายการไม่ได้");
      pendingTrialKeyRef.current = null;
      return;
    }
    setAnswerSaveError(null);
    setAnswersLoaded(false);
    setActiveTrial({ productId: section.productId, set: section.set });
    pendingTrialKeyRef.current = null;
  }

  function handleAnswerPaperSectionChange(nextIndex: number) {
    if (nextIndex >= 0 && nextIndex < examPlan.sections.length) {
      pdfScrollRevisionRef.current += 1;
      setPdfScrollRequest({ index: nextIndex, revision: pdfScrollRevisionRef.current });
    }
    if (examType === "trial" && !previewMode && hasTrialCatalogSections) void handleTrialSectionChange(nextIndex);
    else setActiveSectionIndex(nextIndex);
  }

  function handleActivePdfSectionChange(nextIndex: number) {
    if (examType === "trial" && !previewMode) void handleTrialSectionChange(nextIndex);
    else setActiveSectionIndex(nextIndex);
  }

  function calculatePreviewReport(answerSnapshot: Record<number, ExamAnswer>) {
    if (previewSections?.length) {
      let offset = 0;
      const parts = previewSections.map((section) => {
        const sectionAnswers: Record<number, ExamAnswer> = {};
        for (let index = 0; index < section.questionCount; index += 1) {
          const structuredQuestion = section.questions?.[index];
          const answer = !structuredQuestion || structuredChoiceIds(structuredQuestion).length ? answerSnapshot[offset + index] : undefined;
          if (answer !== undefined && answer !== "" && (!Array.isArray(answer) || answer.length > 0)) sectionAnswers[index] = answer;
        }
        const result = calculatePreviewSectionScore(sectionAnswers, section.answers, section.questionCount, section.scoreMaximum, section.choiceCount, section);
        const questionStart = section.questionStart > 0 ? section.questionStart : 1;
        const questionScores = result.questionScores.map((question, index) => ({
          ...question,
          questionIndex: index,
          questionNumber: String(section.questions?.[index]?.ordinal ?? questionStart + index),
        }));
        offset += section.questionCount;
        return {
          id: section.id,
          partId: previewResultPartId(section, product.id),
          title: section.title,
          score: result.score,
          ...("categoryScoring" in result && result.categoryScoring ? {
            categoryScoring: result.categoryScoring, maxScore: result.maxScore, categories: result.categories,
          } : {}),
          keyStatus: result.keyStatus,
          questionScores,
        } satisfies PreviewResultPart;
      });
      const score = parts.length
        ? Math.round(parts.reduce((total, part) => total + (part.maxScore ? part.score / part.maxScore * 100 : part.score), 0) / parts.length * 10) / 10
        : 0;
      return { score, keyStatus: parts.every((part) => part.keyStatus === "ready") ? "ready" as const : "incomplete" as const,
        questionScores: parts.flatMap((part) => part.questionScores), parts };
    }

    const result = calculatePreviewResult(product.id, answerSnapshot, previewAnswerKey, questionCount, previewScoreMaximum, examSet);
    return { ...result, parts: [] as PreviewResultPart[] };
  }
  const hasTrialSections = examType === "trial" && Boolean(liveTrial.runtime);
  const activeExamSection = pdfBacked || hasTrialSections || hasLiveStructuredQuestions
    ? examPlan.sections[activeSectionIndex] || examPlan.sections[0]
    : null;
  const activeTrialPdfSection = trialCatalogSections[activeSectionIndex];
  const trialAnswerTitle = activeTrialPdfSection
    ? getTrialDisplayTitle(activeTrialPdfSection.offeringTitle, activeTrialPdfSection.set)
    : activeTrialOffering && getTrialDisplayTitle(activeTrialOffering.title, activeTrialOffering.set);
  const previewAnswerSectionTitle = trialPreviewAnswerTitle && examPlan.sections.length > 1 &&
    activeExamSection?.title && activeExamSection.title !== trialPreviewAnswerTitle
    ? `${trialPreviewAnswerTitle} · ${activeExamSection.title}`
    : trialPreviewAnswerTitle || undefined;
  const activeDemoPage = isLiveWebbApi() || examType === "trial" || pdfBacked
    ? null
    : hasLiveStructuredQuestions
      ? null
      : MOCK_EXAM_PAGES[page - 1] || MOCK_EXAM_PAGES[0];
  const structuredAnswersById = hasLiveStructuredQuestions
    ? Object.fromEntries(liveRuntime.exam.questions.flatMap((question: any, index: number) => {
        const answer = answers[getLiveAnswerIndex(question, index, liveRuntime.exam.questions)];
        return answer === undefined ? [] : [[question.id, toRuntimeAnswer(question, answer)]];
      }))
    : {};

  function handleAutoFill() {
    const newAnswers: Record<number, ExamAnswer> = {};
    for (let i = 0; i < questionCount; i++) {
      newAnswers[i] = String(Math.floor(Math.random() * getExamQuestionDetails(examPlan, i).choiceCount));
    }
    applyAnswers(newAnswers, true);
  }

  function syncPreviewRound(round: PreviewRound) {
    previewRoundRef.current = round;
    applyAnswers(round.answers);
    if (round.status === "superseded") {
      setConfirmSubmit(false);
      setRemaining(0);
      setAttemptStatus("error");
      return;
    }
    if (round.status !== "in_progress") {
      const result = calculatePreviewReport(round.answers);
      setConfirmSubmit(false);
      setPreviewSummary({
        ...result,
        answeredCount: Object.keys(round.answers).length,
        questionCount,
        timedOut: round.status === "expired",
        durationSeconds: Math.min(round.durationSeconds, Math.max(0, Math.round(
          (Date.parse(round.finishedAt ?? round.deadlineAt) - Date.parse(round.startedAt)) / 1000,
        ))),
      });
      setRemaining(0);
      setAttemptStatus(round.status === "expired" ? "timeout" : "submitted");
      return;
    }
    const milliseconds = Math.max(0, Date.parse(round.deadlineAt) - Date.parse(round.serverNow));
    setDeadlineAt(Date.now() + milliseconds);
    setRemaining(Math.ceil(milliseconds / 1000));
    setAttemptStatus("ready");
  }

  function runPreviewAction(action: "save" | "submit" | "check" | "test-expiry" | "test-warning") {
    previewQueueRef.current = previewQueueRef.current.then(async () => {
      const current = previewRoundRef.current;
      if (!current || current.status !== "in_progress") return;
      if (previewConflictRef.current && action !== "check") return;
      const mutation = previewMutationRef.current;
      if (action === "save" && mutation <= previewSavedRef.current) return;
      const roundId = current.id;
      const revision = current.revision;
      const round = await changePreviewRound(action === "check" ? { roundId, action }
        : action === "save" || action === "submit" ? { roundId, action, revision, answers: answersRef.current }
        : { roundId, action, revision });
      previewRoundRef.current = round;
      setAnswerSaveError(null);
      if (action === "save" || action === "check") previewSavedRef.current = mutation;
      if (action === "check") previewConflictRef.current = false;
      if (action === "test-warning") {
        timeWarningShownForAttemptRef.current = warningAttemptKey;
        setTimeWarningOpen(round.status === "in_progress");
      }
      if (action === "test-expiry") {
        timeWarningShownForAttemptRef.current = warningAttemptKey;
        setTimeWarningOpen(false);
      }
      if (action !== "save" || round.status !== "in_progress") {
        // Timer controls keep any newer local changes queued behind the action.
        syncPreviewRound(action.startsWith("test-") && round.status === "in_progress"
          ? { ...round, answers: answersRef.current }
          : round);
      }
    }).catch((error: unknown) => {
      previewConflictRef.current = error instanceof LiveExamApiError && error.status === 409;
      setAnswerSaveError(error instanceof Error ? error.message : "บันทึกข้อมูล Preview ไม่สำเร็จ");
    });
    return previewQueueRef.current;
  }

  async function testExamExpiry() {
    await runPreviewAction("save");
    await runPreviewAction("test-expiry");
  }

  async function testPreviewWarningRemaining() {
    await runPreviewAction("save");
    await runPreviewAction("test-warning");
  }

  useEffect(() => {
    if (previewMode) return;
    if (examType === "trial") return;
    if (isLiveWebbApi() && examType === "purchased") return;
    const redirectIfCompleted = async () => {
      if (attemptId) {
        // Live attempt mode: lifecycle and validity are driven by liveExamApi and PostgreSQL.
        return false;
      }
      try {
        if (examType === "purchased" && !selectedPurchase && !attemptId && !purchaseId) {
          setAttemptStatus("submitted");
          window.location.replace("/webb/products");
          return true;
        }
        if (examType === "purchased" && !examPlan.hasSuppliedExam && !attemptId && !purchaseId) {
          setAttemptStatus("unsupported");
          return true;
        }
        if (examType === "purchased" && !attemptId && !purchaseId && !isLiveWebbApi() && !isDemoContentPublished(product.id)) {
          setAttemptStatus("unsupported");
          return true;
        }
        let savedAttempt = readSavedExamAttempt(resultKey);
        if (!savedAttempt && !selectedPurchase?.id) {
          const legacyKey = examResultStorageKey(product.id, examType);
          const legacyAttempt = readSavedExamAttempt(legacyKey);
          if (legacyAttempt) {
            savedAttempt = legacyAttempt;
            migrateLegacyExamState(legacyKey, resultKey);
          }
        }
        const status = savedAttempt?.status ?? selectedPurchase?.examStatus;
        if (selectedPurchase?.id && savedAttempt?.attemptId && (status === "submitted" || status === "timeout")) {
          await mockExamCommands.finish({ ...commandContext, expectedAttemptId: savedAttempt.attemptId }, status, { suppressEmail: true });
        }
        if (status === "interrupted") {
          setAttemptStatus("submitted");
          window.location.replace(`/webb/error?product=${product.id}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&type=${examType}&reason=interrupted`);
          return true;
        }
        if (status === "authorized") {
          await mockExamCommands.startAuthorized({ ...commandContext, retryRequestId: savedAttempt?.retryRequestId }, Date.now());
        }
      } catch {
        setAttemptStatus("error");
        return true;
      }
      return false;
    };

    void redirectIfCompleted().then((redirected) => { if (!redirected) setAttemptStatus("ready"); });
    const onPageShow = () => redirectIfCompleted();
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [resultKey, answerStorageKey, product.id, examType, examSet, purchaseRef, examPlan.hasSuppliedExam, previewMode]);

  useEffect(() => {
    if (!previewMode) return;
    const closeAfterSummary = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (previewSummary) onPreviewExit?.();
    };
    window.addEventListener("keydown", closeAfterSummary);
    return () => window.removeEventListener("keydown", closeAfterSummary);
  }, [previewMode, previewSummary, onPreviewExit]);

  useEffect(() => {
    if (previewRound) syncPreviewRound(previewRound);
  }, [previewRound]);

  useEffect(() => {
    if (!previewMode) return;
    const onOnline = () => {
      if (remaining <= 0) void runPreviewAction("check");
      else if (!previewConflictRef.current) void runPreviewAction("save");
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [previewMode, remaining <= 0]);

  useEffect(() => {
    if (previewMode) return;
    if (examType === "trial") return;
    if (isLiveWebbApi() && examType === "purchased") return;
    if (attemptStatus !== "ready") return;
    if (attemptId) {
      // Live attempt answers and timers are managed via liveExamApi
      return;
    }
    if (pdfBacked && !examPlan.hasSuppliedExam) return;
    try {
      let parsed = readSavedExamAnswers(answerStorageKey);
      if (!parsed && !selectedPurchase?.id) {
        const legacyKey = examAnswersStorageKey(product.id, examType);
        const legacyParsed = readSavedExamAnswers(legacyKey);
        if (legacyParsed) {
          parsed = legacyParsed;
          migrateLegacyExamState(legacyKey, answerStorageKey);
        }
      }
      if (parsed) {
        // If the stored data was the old default mock { "0": "0", "1": "1" }, purge it
        const isOldMockDefault =
          Object.keys(parsed).length === 2 &&
          parsed["0"] === "0" &&
          parsed["1"] === "1";
        if (isOldMockDefault) {
          clearExamState(answerStorageKey);
          applyAnswers({});
        } else {
          applyAnswers(
            Object.fromEntries(
              Object.entries(parsed).filter(
                ([key]) => Number(key) < questionCount,
              ),
            ),
          );
        }
      } else {
        applyAnswers({});
      }
      void withMockBusinessLock(() => {
      const savedAttempt = readSavedExamAttempt(resultKey);
      const startedAt = savedAttempt?.startedAt || readExamStart(startedAtKey) || Date.now();
      const expectedDeadline = startedAt + examDurationSeconds * 1000;
      const nextDeadline = (savedAttempt?.deadlineAt && Math.abs(savedAttempt.deadlineAt - expectedDeadline) <= 5000)
        ? savedAttempt.deadlineAt
        : expectedDeadline;
      saveExamStart(startedAtKey, startedAt);
      if (!savedAttempt || (savedAttempt.status === "in-progress" && savedAttempt.deadlineAt !== nextDeadline)) {
        saveExamAttempt(resultKey, { ...savedAttempt, status: "in-progress", startedAt, deadlineAt: nextDeadline });
      }
      activeAttemptId.current = readSavedExamAttempt(resultKey)?.attemptId;
      setDeadlineAt(nextDeadline);
      setRemaining(Math.max(0, Math.ceil((nextDeadline - Date.now()) / 1000)));
      setAnswersLoaded(true);
      }).catch(() => setAttemptStatus("error"));
    } catch {
      setAttemptStatus("error");
    }
  }, [answerStorageKey, resultKey, startedAtKey, product.id, examType, examSet, examDurationSeconds, pdfBacked, examPlan.hasSuppliedExam, questionCount, previewMode, previewDurationMinutes, examPlan.durationMinutes, attemptStatus]);

  useEffect(() => {
    if (!livePlanData || attemptId || previewMode || examType === "trial" || (isLiveWebbApi() && examType === "purchased")) return;
    const duration = (typeof livePlanData.durationMinutes === "number" && livePlanData.durationMinutes > 0
      ? livePlanData.durationMinutes
      : baseExamPlan.durationMinutes) * 60;
    const savedAttempt = readSavedExamAttempt(resultKey);
    if (!savedAttempt || savedAttempt.status === "in-progress") {
      const startedAt = savedAttempt?.startedAt || readExamStart(startedAtKey) || Date.now();
      const currentDeadline = savedAttempt?.deadlineAt;
      const expectedDeadline = startedAt + duration * 1000;
      if (!currentDeadline || Math.abs(currentDeadline - expectedDeadline) > 5000) {
        setDeadlineAt(expectedDeadline);
        setRemaining(Math.max(0, Math.ceil((expectedDeadline - Date.now()) / 1000)));
        saveExamAttempt(resultKey, {
          ...savedAttempt,
          status: "in-progress",
          startedAt,
          deadlineAt: expectedDeadline,
        });
      }
    }
  }, [livePlanData, attemptId, previewMode, resultKey, startedAtKey, baseExamPlan.durationMinutes, examType]);

  useEffect(() => {
    if (previewMode || examType === "trial" || attemptStatus !== "ready" || !answersLoaded || attemptId || (isLiveWebbApi() && examType === "purchased")) return;
    try {
      saveExamAnswers(answerStorageKey, answers);
    } catch {
      /* Exam answers remain usable when browser storage is unavailable. */
    }
  }, [answers, answerStorageKey, previewMode, examType, attemptStatus, answersLoaded]);

  useEffect(() => {
    if (attemptStatus !== "ready" || deadlineAt === null) return;
    const timer = window.setInterval(
      () => setRemaining(Math.max(0, Math.ceil((deadlineAt - Date.now()) / 1000))),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [attemptStatus, deadlineAt]);

  useEffect(() => {
    if (attemptStatus !== "ready") {
      setTimeWarningOpen(false);
      return;
    }
    const alreadyShown = timeWarningShownForAttemptRef.current === warningAttemptKey;
    if (shouldShowExamTimeWarning(remaining, timeWarningMinutes, alreadyShown)) {
      timeWarningShownForAttemptRef.current = warningAttemptKey;
      setTimeWarningOpen(true);
    }
  }, [attemptStatus, remaining, timeWarningMinutes, warningAttemptKey]);

  function buildLiveAttemptAnswersPayload(answerSnapshot: Record<number, ExamAnswer> = answers): Record<string, unknown> {
    const payloadAnswers: Record<string, unknown> = {};
    const questions = liveRuntime?.exam?.questions ?? [];
    const planHasDifferentPartCounts = examPlan.sections.some((section) =>
      questions.filter((question: any) => question.partId === section.id).length !== section.questionCount,
    );
    const usePartKeys =
      Array.isArray(livePlanData?.parts) &&
      livePlanData.parts.length > 0 &&
      planHasDifferentPartCounts;

    if (usePartKeys && examPlan?.sections?.length) {
      for (const [k, v] of Object.entries(answerSnapshot)) {
        const num = Number(k);
        const section =
          examPlan.sections.find(
            (sec) => num >= sec.answerIndexStart && num < sec.answerIndexStart + sec.questionCount,
          ) || examPlan.sections[0];
        if (!section) continue;
        const localIdx = Math.max(0, num - section.answerIndexStart);
        const key = `part:${section.id}:${localIdx}`;
        if (Array.isArray(v)) {
          payloadAnswers[key] = v.map((choiceIdx) => String(Number(choiceIdx) + 1));
        } else if (v !== undefined && v !== "") {
          payloadAnswers[key] = String(Number(v) + 1);
        }
      }
      return payloadAnswers;
    }

    if (questions.length) {
      for (const [k, v] of Object.entries(answerSnapshot)) {
        const num = Number(k);
        const q = questions.find((question: any, index: number) => getLiveAnswerIndex(question, index, questions) === num);
        if (q) {
          payloadAnswers[q.id] = toRuntimeAnswer(q, v);
        }
      }
    }
    return payloadAnswers;
  }

  function queueLiveAnswerSave() {
    liveAnswerSaveQueueRef.current = liveAnswerSaveQueueRef.current.then(async () => {
      const mutationRevision = answerMutationRevisionRef.current;
      if (answerSaveBlockedRef.current || mutationRevision <= savedAnswerMutationRevisionRef.current) return;
      if (livePlanStatus === "checking") return;
      const activeLiveAttemptId = resolvedAttemptId || attemptId;
      const expectedUpdatedAt = liveAnswerSaveRevisionRef.current;
      if (!activeLiveAttemptId || !expectedUpdatedAt || !liveRuntime || livePlanStatus !== "ready") {
        answerSaveBlockedRef.current = true;
        setAnswerSaveError("ยังบันทึกคำตอบไม่ได้ กรุณาคงหน้านี้ไว้และแจ้งผู้ดูแล");
        return;
      }
      const snapshot = Object.fromEntries(Object.entries(answersRef.current).map(([key, value]) => [
        key,
        Array.isArray(value) ? [...value] : value,
      ])) as Record<number, ExamAnswer>;
      try {
        const saved = await liveExamApi.save(activeLiveAttemptId, {
          expectedUpdatedAt,
          answers: buildLiveAttemptAnswersPayload(snapshot),
        }) as { updatedAt?: string };
        if (!saved.updatedAt) throw new Error("missing answer revision");
        liveAnswerSaveRevisionRef.current = saved.updatedAt;
        savedAnswerMutationRevisionRef.current = mutationRevision;
        setAnswerSaveError(null);
      } catch (error) {
        if (isAttemptVersionReplacedError(error)) {
          setAttemptStatus("submitted");
          window.location.replace(`/webb/error?product=${encodeURIComponent(product.id)}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&reason=version-updated`);
          return;
        }
        const status = typeof error === "object" && error !== null && "status" in error
          ? Number((error as { status?: unknown }).status)
          : 0;
        answerSaveConflictRef.current = status === 409;
        answerSaveBlockedRef.current = true;
        setAnswerSaveError(status === 409
          ? "รอบสอบเปลี่ยนจากอีกแท็บ คำตอบล่าสุดยังไม่ได้รับการยืนยัน"
          : "บันทึกคำตอบไม่สำเร็จ โปรดคงหน้านี้ไว้และอย่ารีโหลด");
      }
    });
  }

  useEffect(() => {
    if (livePlanStatus === "ready" && answerMutationRevisionRef.current > savedAnswerMutationRevisionRef.current && !answerSaveBlockedRef.current) {
      queueLiveAnswerSave();
    } else if (livePlanStatus === "error" && answerMutationRevisionRef.current > savedAnswerMutationRevisionRef.current) {
      answerSaveBlockedRef.current = true;
      setAnswerSaveError("โหลดโครงสร้างข้อสอบไม่สำเร็จ คำตอบล่าสุดยังไม่ได้บันทึก โปรดคงหน้านี้ไว้");
    }
  }, [livePlanStatus]);

  function renderStructuredDocument(index: number) {
    const disabled = attemptStatus !== "ready" || remaining <= 0;
    if (previewMode) {
      const section = previewSections?.[index];
      if (!section?.questions?.length) return null;
      const questions = section.questions;
      const offset = examPlan.sections[index]?.answerIndexStart ?? 0;
      const values: LiveExamRuntime["answers"] = {};
      questions.forEach((question, questionIndex) => {
        const answer = answers[offset + questionIndex];
        if (answer === undefined || structuredChoiceIds(question).length) return;
        if (question.content.schemaVersion === 2 && question.content.response.type === "linked" && typeof answer === "string") {
          try { values[question.id] = JSON.parse(answer) as LiveAnswerValue; } catch { /* keep unanswered */ }
        } else {
          values[question.id] = answer;
        }
      });
      return <StructuredExamPart title={section.title} questions={questions} answers={values} disabled={disabled}
        onAnswer={(id, value) => {
          const questionIndex = questions.findIndex((question) => question.id === id);
          if (questionIndex < 0) return;
          const answerIndex = offset + questionIndex;
          const next = { ...answersRef.current };
          if (value === undefined || value === "") delete next[answerIndex];
          else next[answerIndex] = typeof value === "object" && !Array.isArray(value) ? JSON.stringify(value) : typeof value === "number" ? String(value) : value;
          applyAnswers(next, true);
        }} />;
    }
    if (examType === "trial" && liveTrial.runtime && trialRuntimeMatchesActiveSection) {
      const section = trialCatalogSections[index];
      if (!section || section.trialKey !== activeTrialKey) return null;
      const part = liveTrial.runtime.exam.parts.find(({ partId }) => partId === section.partId);
      if (part?.contentMode !== "structured") return null;
      return <StructuredExamPart title={part.title} questions={liveTrial.runtime.exam.questions.filter(({ partId }) => partId === part.partId)}
        answers={liveTrial.answers} onAnswer={liveTrial.updateAnswer} disabled={disabled || liveTrial.loading} />;
    }
    return null;
  }

  function applyLiveAnswerAtIndex(index: number, value: ExamAnswer) {
    const next = { ...answersRef.current, [index]: value };
    applyAnswers(next, true);
  }

  useEffect(() => {
    if (remaining !== 0 || attemptStatus !== "ready") return;
    if (previewMode) {
      setConfirmSubmit(false);
      setAttemptStatus("timeout");
      void runPreviewAction("check");
      return;
    }
    if (examType === "trial" && liveTrial.runtime) {
      setConfirmSubmit(false);
      setAttemptStatus("timeout");
      void liveTrial.expire();
      return;
    }
    if (examType === "trial") {
      setAttemptStatus("timeout");
      return;
    }
    const activeLiveAttemptId = resolvedAttemptId || attemptId;
    if (activeLiveAttemptId) {
      void (async () => {
        setConfirmSubmit(false);
        setAttemptStatus("timeout");
        try {
          await liveAnswerSaveQueueRef.current;
          const result = await liveExamApi.load(activeLiveAttemptId) as {
            attempt?: { status?: string }; resultId?: string; serverNow?: string; exam?: { deadlineAt?: string };
          };
          if (result.attempt?.status === "submitted") {
            submissionCompleteRef.current = true;
            window.location.replace(result.resultId
              ? `/webb/student?view=results&result=${encodeURIComponent(result.resultId)}`
              : "/webb/student?view=results");
            return;
          }
          if (result.attempt?.status === "in_progress" && result.exam?.deadlineAt && result.serverNow) {
            const serverRemaining = Math.max(1, Math.ceil((Date.parse(result.exam.deadlineAt) - Date.parse(result.serverNow)) / 1000));
            setDeadlineAt(Date.now() + serverRemaining * 1000);
            setRemaining(serverRemaining);
            setAttemptStatus("ready");
            return;
          }
          setAttemptStatus("error");
        } catch (err) {
          if (isAttemptVersionReplacedError(err)) {
            window.location.replace(`/webb/error?product=${encodeURIComponent(product.id)}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&reason=version-updated`);
            return;
          }
          console.warn("Live exam timeout submit fallback:", err);
          setAttemptStatus("error");
        }
      })();
      return;
    }
    if (isLiveWebbApi() && examType === "purchased") {
      setAttemptStatus("error");
      return;
    }
    void (async () => {
      try {
        await mockExamCommands.finish(commandContext, "timeout");
      } catch {
        setAttemptStatus("timeout");
        return;
      }
      setConfirmSubmit(false);
      setAttemptStatus("timeout");
    })();
  }, [
    remaining,
    attemptStatus,
    resultKey,
    product.id,
    examType,
    answers,
    answeredCount,
    questionCount,
    answerStorageKey,
    startedAtKey,
    previewMode,
    attemptId,
    liveRuntime,
    examPlan,
    liveTrial,
  ]);


  useEffect(() => {
    if (previewMode || examType === "trial" || attemptStatus !== "timeout") return;
    const timer = window.setTimeout(() => {
      window.location.replace(
        `/webb/error?product=${product.id}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&type=${examType}`,
      );
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [attemptStatus, product.id, examSet, purchaseRef, examType, resultKey, answerStorageKey, startedAtKey, previewMode]);

  function chooseAnswer(question: number, choice: number, responseType: ExamResponseType = "single") {
    if (attemptStatus !== "ready") return;
    if (examType === "trial" && hasTrialCatalogSections && (!trialRuntimeMatchesActiveSection || liveTrial.loading || activeTrialKey !== trialCatalogSections[activeSectionIndex]?.trialKey)) return;
    const next = { ...answersRef.current };
    if (responseType === "multiple") {
      const currentChoices = Array.isArray(next[question])
        ? (next[question] as string[])
        : next[question] !== undefined && next[question] !== ""
          ? [String(next[question])]
          : [];
      const selectedChoices = currentChoices.includes(String(choice))
        ? currentChoices.filter((item) => item !== String(choice))
        : [...currentChoices, String(choice)].sort((left, right) => Number(left) - Number(right));
      if (selectedChoices.length) next[question] = selectedChoices;
      else delete next[question];
    } else if (next[question] === String(choice)) {
      delete next[question];
    } else {
      next[question] = String(choice);
    }
    applyAnswers(next, true);

    if (examType === "trial" && liveTrial.runtime) {
      const activeSection = trialCatalogSections.find((section) =>
        question >= section.answerIndexStart && question < section.answerIndexStart + section.questionCount,
      );
      if (hasTrialCatalogSections && activeSection?.trialKey !== activeTrialKey) return;
      const liveQuestion = activeSection
        ? liveTrial.runtime.exam.questions.filter((item) => item.partId === activeSection.partId)[question - activeSection.answerIndexStart]
        : liveTrial.runtime.exam.questions[question];
      if (!liveQuestion) return;
      const content = liveQuestion.content;
      const choices = content.schemaVersion === 1
        ? content.choices as Array<{ id: string }>
        : (() => {
          const block = (content.blocks as Array<Record<string, unknown>>).find((item) => item.type === "choice-set");
          return block && Array.isArray(block.choices) ? block.choices as Array<{ id: string }> : [];
        })();
      if (responseType === "multiple") {
        const selected = next[question];
        const ids = (Array.isArray(selected) ? selected : selected === undefined ? [] : [selected])
          .map((index) => choices[Number(index)]?.id).filter((id): id is string => Boolean(id));
        liveTrial.updateAnswer(liveQuestion.id, ids.length ? ids : undefined);
      } else {
        const selected = next[question];
        liveTrial.updateAnswer(liveQuestion.id, selected === undefined ? undefined : choices[Number(selected)]?.id);
      }
    }
  }

  function handlePageChange(newPage: number) {
    setPage(Math.min(TOTAL_MOCK_PAGES, Math.max(1, newPage)));
  }

  async function submit() {
    if (attemptStatus !== "ready") return;
    if (previewMode) {
      setConfirmSubmit(false);
      await runPreviewAction("submit");
      return;
    }
    if (examType === "trial") {
      if (liveTrial.runtime) {
        await liveTrial.submit();
        return;
      }
      setConfirmSubmit(false);
      setAttemptStatus("error");
      return;
    }
    const activeLiveAttemptId = resolvedAttemptId || attemptId;
    if (activeLiveAttemptId) {
      try {
        await liveAnswerSaveQueueRef.current;
        if (answerSaveConflictRef.current) {
          setAnswerSaveError("รอบสอบเปลี่ยนจากอีกแท็บ จึงยังไม่ส่งคำตอบเพื่อป้องกันการเขียนทับข้อมูล");
          return;
        }
        const payloadAnswers = buildLiveAttemptAnswersPayload(answersRef.current);
        const res = await liveExamApi.submit(activeLiveAttemptId, payloadAnswers) as { id?: string };
        if (res?.id) {
          submissionCompleteRef.current = true;
          setAttemptStatus("submitted");
          window.location.replace(`/webb/student?view=results&result=${encodeURIComponent(res.id)}`);
          return;
        }
        setAttemptStatus("error");
        return;
      } catch (err) {
        if (isAttemptVersionReplacedError(err)) {
          window.location.replace(`/webb/error?product=${encodeURIComponent(product.id)}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&reason=version-updated`);
          return;
        }
        console.warn("Live exam submit failed:", err);
        setAnswerSaveError(err instanceof Error ? err.message : "ส่งคำตอบไม่สำเร็จ โปรดลองอีกครั้ง");
        return;
      }
    }
    if (isLiveWebbApi() && examType === "purchased") {
      setAttemptStatus("error");
      return;
    }
    try {
      await mockExamCommands.finish(commandContext, "submitted");
    } catch {
      setAttemptStatus("error");
      return;
    }
    setAttemptStatus("submitted");
    window.location.replace(
      `/webb/success?product=${product.id}&set=${encodeURIComponent(examSet)}&ref=${encodeURIComponent(purchaseRef || "")}&purchaseId=${encodeURIComponent(purchaseId || "")}&type=${examType}`,
    );
  }

  useEffect(() => {
    if (!isLiveWebbApi() || previewMode || examType !== "purchased" || !["ready", "timeout"].includes(attemptStatus)) return;
    const activeLiveAttemptId = resolvedAttemptId || attemptId;
    if (!activeLiveAttemptId) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (submissionCompleteRef.current || answerMutationRevisionRef.current <= savedAnswerMutationRevisionRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [attemptStatus, attemptId, resolvedAttemptId, examType, previewMode]);

  useEffect(() => {
    if (!isLiveWebbApi() || previewMode || examType !== "purchased" || attemptStatus !== "ready") return;
    const activeId = resolvedAttemptId || attemptId;
    if (!activeId) return;
    let active = true;
    let pending = false;
    const beat = async () => {
      if (!active || pending) return;
      pending = true;
      try {
        await liveExamApi.heartbeat(activeId);
        if (active && answerSaveBlockedRef.current && !answerSaveConflictRef.current && Date.now() < (deadlineAt ?? 0)) {
          answerSaveBlockedRef.current = false;
          queueLiveAnswerSave();
        }
      } catch (error) {
        const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 0;
        if (active && status === 409) {
          window.location.replace("/webb/student?view=results");
        }
      } finally {
        pending = false;
      }
    };
    void beat();
    window.addEventListener("online", beat);
    const timer = window.setInterval(() => void beat(), 30_000);
    return () => {
      active = false;
      window.removeEventListener("online", beat);
      window.clearInterval(timer);
    };
  }, [attemptStatus, attemptId, resolvedAttemptId, examType, previewMode, deadlineAt, livePlanStatus]);

  if (attemptStatus === "used") {
    return (
      <main className="wb-answer-page grid place-items-center p-6 text-center">
        <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold">สิทธิ์สอบนี้ถูกใช้แล้ว</h1>
          <p className="mt-3 text-slate-600">สอบได้หนึ่งครั้ง เมื่อส่งคำตอบหรือหมดเวลาแล้ว จะกลับมาทำต่อไม่ได้</p>
          <Link className="mt-6 inline-flex rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950" href="/webb/student?view=exam">กลับหน้ารายการสอบ</Link>
        </section>
      </main>
    );
  }

  if (examType === "trial" && !previewMode && liveTrial.terminal) {
    const status = liveTrial.terminal.status;
    return (
      <main className="wb-answer-page grid place-items-center p-6 text-center">
        <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold">{status === "expired" ? "หมดเวลาสอบทดลองแล้ว" : status === "submitted" ? "ส่งข้อสอบทดลองแล้ว" : "รอบสอบทดลองนี้สิ้นสุดแล้ว"}</h1>
          {liveTrial.error && <p role="alert">{liveTrial.error}</p>}
          <button type="button" className="mt-6 inline-flex rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950" disabled={liveTrial.loading} onClick={() => void liveTrial.restart()}>เริ่มทดลองสอบใหม่</button>
        </section>
      </main>
    );
  }

  if (attemptStatus === "unsupported") {
    return <main className="wb-answer-page"><p role="alert">ข้อสอบนี้ยังไม่มีคำถามที่เผยแพร่จากระบบ จึงยังเริ่มสอบไม่ได้</p></main>;
  }

  if ((attemptId || resolvedAttemptId) && livePlanStatus === "error") {
    return <main className="wb-answer-page"><p role="alert">ไม่สามารถโหลดข้อมูลข้อสอบจากระบบได้ กรุณาลองอีกครั้ง</p><button type="button" onClick={() => window.location.reload()}>ลองอีกครั้ง</button></main>;
  }

  if ((attemptId || resolvedAttemptId) && livePlanStatus !== "ready") {
    return <main className="wb-answer-page" aria-busy="true"><p className="wb-answer-checking" role="status">กำลังโหลดข้อมูลข้อสอบ…</p></main>;
  }

  if (attemptStatus === "error" && examType === "purchased" && isLiveWebbApi() && remaining <= 0 && (attemptId || resolvedAttemptId)) {
    return (
      <main className="wb-answer-page grid place-items-center p-6 text-center">
        <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold">หมดเวลาสอบแล้ว</h1>
          <p className="mt-3 text-slate-600">ระบบยังส่งคำตอบไม่สำเร็จ คำตอบที่บันทึกไว้ยังอยู่ กรุณาลองส่งอีกครั้ง</p>
          {answerSaveError && <p className="mt-3 text-sm text-rose-700" role="alert">{answerSaveError}</p>}
          <button type="button" className="mt-6 inline-flex rounded-xl bg-amber-400 px-5 py-3 font-bold text-slate-950" onClick={() => { setAnswerSaveError(null); setAttemptStatus("ready"); }}>ลองส่งคำตอบอีกครั้ง</button>
        </section>
      </main>
    );
  }

  if (previewMode && previewRoundRef.current?.status === "superseded") {
    return <main className="wb-answer-page"><p role="alert">รอบ Preview นี้สิ้นสุดแล้ว เนื่องจากเปิดรอบใหม่</p></main>;
  }

  if (attemptStatus === "error") {
    return <main className="wb-answer-page"><p role="alert">{examType === "trial" && liveTrial.error ? liveTrial.error : "ไม่สามารถบันทึกสถานะการสอบได้ กรุณาตรวจสอบสิทธิ์และลองอีกครั้ง"}</p><button type="button" onClick={() => examType === "trial" ? void liveTrial.reload() : window.location.reload()}>ลองอีกครั้ง</button></main>;
  }

  if (examType === "trial" && liveTrial.submitted) {
    return (
      <main className="wb-answer-page" aria-busy="true">
        <p className="wb-answer-checking" role="status">กำลังออกจากหน้าทดลองสอบ…</p>
      </main>
    );
  }

  if (attemptStatus !== "ready" && attemptStatus !== "timeout" && !(previewMode && previewSummary)) {
    return (
      <main className="wb-answer-page" aria-busy="true">
        <p className="wb-answer-checking" role="status">
          กำลังตรวจสอบสถานะการสอบ…
        </p>
      </main>
    );
  }

  if (previewMode && previewSummary) {
    return (
      <div className="wb-answer-page wb-preview-summary-page" aria-label="รายงานผลสอบ Preview">
        <div className="wb-dashboard-container mt-3 flex items-center justify-between gap-3">
          <p role="status">{previewSummary.timedOut ? "หมดเวลา Preview แล้ว" : "ส่งคำตอบ Preview แล้ว"}</p>
          <button type="button" className="wb-rules-start" onClick={onPreviewRestart}>เริ่ม Preview ใหม่</button>
        </div>
        <WebBPreviewResultReport
          productId={product.id}
          productName={product.name}
          examDurationMinutes={examPlan.durationMinutes}
          examSet={examSet}
          score={previewSummary.score}
          questionScores={previewSummary.questionScores}
          previewParts={previewSummary.parts}
          durationSeconds={previewSummary.durationSeconds}
          onClose={() => onPreviewExit?.()}
        />
      </div>
    );
  }

  return (
    <main className={`wb-answer-page${pdfBacked || (previewMode && examPlan.sections.length > 0) ? " wb-answer-page--pdf" : ""}`}>
      <header className={`wb-answer-header${previewMode ? " is-preview" : ""}`}>
        <div className="wb-answer-header-person">
          {previewMode && onPreviewExit && (
            <button
              type="button"
              onClick={onPreviewExit}
              className="mr-2 inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition-colors shadow-sm"
              title="กลับหน้ารายการ"
            >
              ← กลับหน้ารายการ
            </button>
          )}
          <ExamMark />
          <div>
            <strong>
              {examType === "trial"
                ? (trialCatalogOfferings[0]?.displayTitle || activeTrialOffering?.title || liveTrial.runtime?.exam.parts[0]?.title || "ชุดทดลองสอบ")
                : previewMode ? product.name : livePlanData?.title || "ข้อสอบที่ซื้อ"}{examType !== "trial" && <> · ชุด {livePlanData?.setName || examSet}</>}
            </strong>
            {(previewMode || studentDisplayName) && <span>{previewMode ? "โหมด Preview" : studentDisplayName}</span>}
          </div>
        </div>
        <div className="wb-answer-time-tools">
          <div className="wb-answer-clock" aria-label="เวลาที่เหลือ">
            {formatTime(remaining)}
          </div>
          {previewMode && (
            <div className="wb-preview-time-controls" aria-label="เครื่องมือทดสอบเวลา Preview">
              <button type="button" className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800" onClick={testPreviewWarningRemaining} disabled={timeWarningMinutes <= 0}>
                ทดสอบก่อนหมดเวลา (ตามที่ตั้งค่าไว้)
              </button>
              <button type="button" className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800" onClick={testExamExpiry}>
                ทดสอบหมดเวลา
              </button>
            </div>
          )}

        </div>
        <button
          type="button"
          className="wb-answer-submit"
          onClick={() => setConfirmSubmit(true)}
        >
         ส่งคำตอบ
        </button>
      </header>

      {answerSaveError && (
        <div className="wb-answer-alert-stack" role="alert" aria-live="assertive">
          <section className="wb-answer-warning">
            <b>คำตอบอาจยังไม่ได้บันทึก</b>
            <small>{answerSaveError}</small>
            {previewMode && <button type="button" onClick={() => void runPreviewAction(
              previewConflictRef.current || remaining <= 0 ? "check" : "save",
            )}>ลองอีกครั้ง</button>}
          </section>
        </div>
      )}

      {/* {timeWarningOpen && attemptStatus === "ready" && (
        <div className="wb-time-warning-backdrop">
          <section className="wb-time-warning-dialog" role="alertdialog" aria-modal="true" aria-labelledby="wb-time-warning-title" aria-describedby="wb-time-warning-description">
            <h2 id="wb-time-warning-title">เหลือเวลาอีก {timeWarningMinutes} นาที</h2>
            <p id="wb-time-warning-description">กรุณาตรวจทานคำตอบและส่งก่อนหมดเวลา</p>
            <button type="button" autoFocus onClick={() => setTimeWarningOpen(false)}>รับทราบ</button>
          </section>
        </div>
      )} */}

      {((timeWarningMinutes > 0 && remaining <= timeWarningMinutes * 60 && remaining > 0) || attemptStatus === "timeout") && (
        <div className="wb-answer-alert-stack" role="status" aria-live="polite">
          <section className="wb-answer-warning">
            <svg className="wb-answer-warning-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <b>{attemptStatus === "timeout" ? "กำลังส่งคำตอบอัตโนมัติ" : `เหลือเวลาอีก ${timeWarningMinutes} นาที`}</b>
            <small>{attemptStatus === "timeout" ? "ระบบจะใช้คำตอบที่บันทึกไว้ล่าสุด" : "กรุณาตรวจทานและส่งคำตอบก่อนหมดเวลา"}</small>
          </section>
          {attemptStatus === "timeout" && (
            <section className="wb-timeout-modal" aria-labelledby="wb-timeout-title" aria-describedby="wb-timeout-description">
              <svg className="wb-timeout-hourglass" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6 3h12M6 21h12M7 3c0 4 1.7 6 5 9-3.3 3-5 5-5 9m10-18c0 4-1.7 6-5 9 3.3 3 5 5 5 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M9 6h6l-3 4-3-4Zm0 12h6l-3-4-3 4Z" fill="currentColor" opacity=".28" />
              </svg>
              <h2 id="wb-timeout-title">หมดเวลาทำข้อสอบ</h2>
              <p id="wb-timeout-description">ระบบกำลังส่งคำตอบที่บันทึกไว้ล่าสุดโดยอัตโนมัติ</p>
            </section>
          )}
        </div>
      )}

      {examType === "trial" && !hasTrialCatalogSections && liveTrial.error && attemptStatus === "ready" && <p className="wb-answer-alert-stack" role="alert">{liveTrial.error}</p>}

      <div className="wb-answer-container">
        <div className="wb-answer-layout">
          {pdfBacked || (previewMode && examPlan.sections.length > 0) ? <PurchasedExamDocuments
            key={`${examType}:${examPlan.sections.map((section) => section.id).join("|")}`}
            plan={examPlan}
            activeSectionIndex={activeSectionIndex}
            onActiveSectionChange={handleActivePdfSectionChange}
            scrollRequest={pdfScrollRequest}
            previewMode={previewMode}
            renderStructuredSection={renderStructuredDocument}
            lockScrollDuringNavigation
            trialPdfCache={trialPdfCacheRef.current}
            onApproachNextSection={examType === "trial" && !previewMode ? prepareNextTrialPdf : prepareNextExamPdf}
            deferredSectionIds={examType === "trial" && !previewMode
              ? trialCatalogSections.filter((section, index) => section.trialKey !== activeTrialKey || !liveTrial.runtime || !trialRuntimeMatchesActiveSection || (index !== activeSectionIndex && Boolean(examPlan.sections[index]?.examPdf))).map((section) => section.id)
              : examPlan.sections.filter((section, index) => index !== activeSectionIndex && Boolean(section.examPdf)).map((section) => section.id)}
          /> : examType === "trial" && !hasTrialCatalogSections && liveTrial.runtime ? <TrialExamDocument
            runtime={liveTrial.runtime}
            answers={liveTrial.answers}
            onAnswer={(questionId, answer) => liveTrial.updateAnswer(questionId, answer)}
            disabled={attemptStatus !== "ready" || remaining <= 0 || (previewMode && examPlan.sections.length > 0 && !activeSectionHasPdf)}
            activeSectionIndex={activeSectionIndex}
          /> : hasLiveStructuredQuestions ? <TrialExamDocument
            runtime={liveRuntime as LiveExamRuntime}
            answers={structuredAnswersById as LiveExamRuntime["answers"]}
            onAnswer={(questionId, answer) => {
              const answerIndex = liveRuntime.exam.questions.findIndex((question: any) => question.id === questionId);
              if (answerIndex < 0) return;
              const question = liveRuntime.exam.questions[answerIndex];
              const uiAnswerIndex = getLiveAnswerIndex(question, answerIndex, liveRuntime.exam.questions);
              if (typeof answer === "string" || typeof answer === "number") {
                applyLiveAnswerAtIndex(uiAnswerIndex, String(answer));
              } else if (Array.isArray(answer) && answer.every((value) => typeof value === "string")) {
                applyLiveAnswerAtIndex(uiAnswerIndex, answer);
              } else {
                setAttemptStatus("error");
              }
            }}
            disabled={attemptStatus !== "ready" || remaining <= 0}
            activeSectionIndex={activeSectionIndex}
          /> : <section className="wb-pdf-viewer" role="alert">ข้อสอบนี้ไม่มีคำถามจาก Published Version และไม่มี PDF/mock fallback</section>}
          <AnswerPaper
            questionCount={activeExamSection?.questionCount || activeDemoPage?.questions.length || questionCount}
            totalQuestionCount={questionCount}
            examPlan={examPlan}
            sectionTitle={previewMode ? previewAnswerSectionTitle : examType === "trial" ? trialAnswerTitle ?? undefined : undefined}
            pdfBacked={pdfBacked || hasLiveStructuredQuestions}
            demoPageData={activeDemoPage}
            questionOffset={activeExamSection?.answerIndexStart ?? activeDemoPage?.questions[0]?.id ?? 0}
            activeSectionIndex={activeSectionIndex}
            sectionCount={examPlan.sections.length}
            onSectionChange={handleAnswerPaperSectionChange}
            canGoBack={false}
            liveQuestions={previewMode ? previewSections?.[activeSectionIndex]?.questions : examType === "trial"
              ? (!hasTrialCatalogSections || trialRuntimeMatchesActiveSection ? liveTrial.runtime?.exam.questions : undefined)
              : liveRuntime?.exam.questions}
            liveQuestionPartId={examType === "trial" && hasTrialCatalogSections
              ? trialCatalogSections[activeSectionIndex]?.partId
              : undefined}
            disabled={attemptStatus !== "ready" || remaining <= 0 || (examType === "trial" && hasTrialCatalogSections && (liveTrial.loading || !trialRuntimeMatchesActiveSection || activeTrialKey !== trialCatalogSections[activeSectionIndex]?.trialKey))}
            answers={answers}
            onAnswer={chooseAnswer}
            expanded={answerPaperExpanded}
            onToggle={() => setAnswerPaperExpanded((value) => !value)}
            page={page}
            totalPages={TOTAL_MOCK_PAGES}
            onPageChange={handlePageChange}
          />
        </div>
      </div>
      <footer className="wb-answer-copyright">
        © 2569 บริษัท เรียนต่อมหาลัย จำกัด
      </footer>

      {confirmSubmit && (
        <div className="wb-confirm-overlay">
          <button
            className="wb-confirm-backdrop"
            type="button"
            aria-label="ปิดหน้าต่างยืนยัน"
            onClick={() => setConfirmSubmit(false)}
          />
          <section
            className="wb-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wb-confirm-title"
          >
            <span className="wb-confirm-icon" aria-hidden="true">
              ✏️
            </span>
            <h2 id="wb-confirm-title">{previewMode ? "จบการทดลองสอบ?" : "ยืนยันการส่งคำตอบ?"}</h2>
            <p>{previewMode ? "ระบบจะแสดงสรุปคะแนน โดยไม่บันทึกเป็นผลสอบจริง" : "เมื่อส่งแล้วจะไม่สามารถกลับมาแก้ไขได้"}</p>
            <div className="wb-confirm-actions">
              <button
                type="button"
                className="wb-confirm-review"
                onClick={() => setConfirmSubmit(false)}
              >
                {previewMode ? "ทำข้อสอบต่อ" : "ตรวจทานอีกครั้ง"}
              </button>
              <button
                type="button"
                className="wb-confirm-send"
                onClick={submit}
              >
                {previewMode ? "ดูสรุปคะแนน" : "ยืนยันส่งคำตอบ"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

type WebBExamProps = {
  product: ExamProduct;
  examType?: "purchased" | "trial";
  examSet?: string;
  purchaseRef?: string;
  purchaseId?: string;
  returnTo?: "home" | "exam";
  attemptId?: string;
  trialAttemptId?: string;
  trialProductId?: string;
  previewMode?: boolean;
  previewAnswerKey?: PreviewAnswerKeyEntry[];
  previewScoreMaximum?: number;
  previewPdfUrl?: string;
  previewQuestionCount?: number;
  previewQuestionStart?: number;
  previewChoiceCount?: number;
  previewDurationMinutes?: number;
  previewWarningMinutes?: number;
  previewSections?: WebBExamPreviewSection[];
  previewActiveSectionIndex?: number;
  onPreviewExit?: () => void;
  previewKind?: PreviewKind;
  previewExamSetId?: string;
  trialPreviewAnswerTitle?: string;
};

function ServerExamPreview(props: WebBExamProps & { previewExamSetId: string }) {
  const { previewExamSetId, previewKind = "paid" } = props;
  const [round, setRound] = useState<PreviewRound | null>(null);
  const [error, setError] = useState("");
  const loadingRef = useRef(false);
  const entryRequest = useRef<{ entryId: string; restartFrom?: string } | null>(null);
  async function load(restartFrom?: string) {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setError("");
    try {
      if (!entryRequest.current || (restartFrom && entryRequest.current.restartFrom !== restartFrom)) {
        entryRequest.current = { entryId: safeRandomUUID(), restartFrom };
      }
      const entry = entryRequest.current;
      setRound(await openPreviewRound(previewExamSetId, previewKind, entry.entryId, entry.restartFrom));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เปิด Preview ไม่สำเร็จ");
    } finally {
      loadingRef.current = false;
    }
  }
  useEffect(() => { void load(); }, [previewExamSetId, previewKind]);

  if (error) return <main className="wb-answer-page"><p role="alert">{error}</p><button type="button" onClick={() => void load()}>ลองอีกครั้ง</button></main>;
  if (!round) return <main className="wb-answer-page" aria-busy="true"><p role="status">กำลังเปิดรอบ Preview…</p></main>;
  return <WebBExamMock {...props}
    key={round.id}
    previewRound={round}
    previewSections={round.sections}
    trialPreviewAnswerTitle={previewKind === "trial" ? props.trialPreviewAnswerTitle : undefined}
    previewDurationMinutes={round.durationSeconds / 60}
    previewWarningMinutes={round.warningMinutes}
    onPreviewRestart={() => void load(round.id)}
  />;
}

export default function WebBExam(props: WebBExamProps) {
  const [restoredPage, setRestoredPage] = useState(0);
  const restartsOnEntry = props.previewMode || props.examType === "trial";
  useEffect(() => {
    if (!restartsOnEntry) return;
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setRestoredPage((value) => value + 1);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [restartsOnEntry]);
  if (!props.previewMode) return <WebBExamMock key={restoredPage} {...props} />;
  if (!props.previewExamSetId) return <main className="wb-answer-page"><p role="alert">ไม่พบชุดข้อสอบจริงสำหรับเปิด Preview</p></main>;
  return <ServerExamPreview key={`${props.previewExamSetId}:${props.previewKind ?? "paid"}:${restoredPage}`}
    {...props} previewExamSetId={props.previewExamSetId} />;
}
