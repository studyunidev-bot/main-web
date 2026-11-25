"use client";

import { useEffect, useState } from "react";
import {
  LuArrowLeft,
  LuArrowRight,
  LuDownload,
} from "react-icons/lu";
import WebBFullAnalysisPdfReport from "../WebBFullAnalysisPdfReport";
import { RESULT_PART_COLORS, type PreviewQuestionScore, type ResultQuestionScore, type WeightedResultPart } from "./result-types";
import type { PreviewResultPart } from "./result-types";
import { ExamPartDetails } from "./ExamPartDetails";
import { classifyStudentResultsResponse, selectStudentResult } from "./student-results-state";
import type { StudentInfo } from "./student-types";
import { StudentResultOverview } from "./StudentResultOverview";
import { PreviewPartOverview } from "./StudentPreviewPartOverview";
import Ranking from "./Ranking";
import type { StudentView } from "./student-view-model";

export type LiveStudentResult = {
  id: string;
  totalScore: number;
  maxScore: number;
  parts: Array<WeightedResultPart & {
    partId: string;
    title: string;
    score: number;
    maxScore: number;
    partCode?: string | null;
    questions?: ResultQuestionScore[];
  }>;
  rankPosition: number | null;
  rankTotal: number | null;
  createdAt: string;
  examVersionId: string;
  manifestHash: string;
  versionBindingStatus: string;
  purchase?: {
    productId: string;
    subjectTitle: string;
    setName: string;
    offerId?: string | null;
    examSetId?: string | null;
  };
  exam?: { productCode: string; productTitle: string; setName: string };
  attempt?: {
    startedAt?: string | null;
    submittedAt?: string | null;
    durationSeconds?: number | null;
    timeSpentText?: string;
    answers?: any;
  };
  examStats?: {
    totalQuestions: number | null;
    durationMinutes: number | null;
    choiceType: string | null;
  };
};

function useStudentResult(resultId?: string) {
  const [state, setState] = useState<{
    resultId?: string;
    result: LiveStudentResult | null;
    error: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    const url = resultId
      ? `/api/webb/student/results?result=${encodeURIComponent(resultId)}`
      : "/api/webb/student/results";
    void fetch(url, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (classifyStudentResultsResponse(response.ok, payload) === "error") {
          throw new Error("โหลดผลสอบไม่สำเร็จ กรุณาลองใหม่");
        }
        const found = selectStudentResult<LiveStudentResult>(payload.data, resultId);
        if (!controller.signal.aborted) setState({ resultId, result: found ?? null, error: "" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ resultId, result: null, error: "โหลดผลสอบไม่สำเร็จ กรุณาลองใหม่" });
      });
    return () => controller.abort();
  }, [resultId]);

  const current = state?.resultId === resultId ? state : null;
  return { liveResult: current?.result ?? null, liveResultsLoading: current === null, liveResultsError: current?.error ?? "" };
}

export function ExamResults({
  onSelect,
  student,
  resultId,
}: {
  onSelect: (view: StudentView, resultId?: string) => void;
  student: StudentInfo;
  resultId?: string;
}) {
  const { liveResult, liveResultsLoading, liveResultsError } = useStudentResult(resultId);

  if (liveResultsLoading) {
    return <div className="wb-dashboard-view"><section className="wb-dashboard-card" role="status">กำลังโหลดผลสอบ…</section></div>;
  }

  if (!liveResult) {
    return (
      <div className="wb-dashboard-view">
        <section className="wb-dashboard-card">
          <h2>{liveResultsError ? "โหลดผลสอบไม่สำเร็จ" : "ยังไม่มีผลสอบ"}</h2>
          <p role={liveResultsError ? "alert" : "status"}>
            {liveResultsError || "ผลสอบจะปรากฏหลังจากส่งข้อสอบในรายการที่สมัครสอบและผู้ดูแลเผยแพร่ผลแล้ว"}
          </p>
        </section>
      </div>
    );
  }

  const subjectTitle = liveResult?.exam?.productTitle || liveResult?.purchase?.subjectTitle || "—";
  const setName = liveResult?.exam?.setName || liveResult?.purchase?.setName || "—";
  const displayScore = liveResult.totalScore;
  const maxScore = liveResult.maxScore;

  const examDateText = liveResult.attempt?.submittedAt
    ? new Intl.DateTimeFormat("th-TH", {
        timeZone: "Asia/Bangkok",
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(liveResult.attempt.submittedAt))
    : "—";

  const persistedPartPills = (liveResult?.parts ?? []).map((p, idx) => ({
        id: p.partId,
        name: p.title,
        score: p.score,
        maxScore: p.maxScore,
        color: RESULT_PART_COLORS[idx % RESULT_PART_COLORS.length],
      }));
  const partPills = persistedPartPills;

  return (
    <div className="wb-dashboard-view">
      <WebBFullAnalysisPdfReport
        student={student}
        displayScore={displayScore}
        maxScore={maxScore}
        subjectTitle={subjectTitle}
        setName={setName}
        totalQuestions={liveResult.examStats?.totalQuestions ?? undefined}
        durationMinutes={liveResult.examStats?.durationMinutes ?? undefined}
        choiceType={liveResult.examStats?.choiceType ?? undefined}
        examDateText={examDateText}
        timeSpentText={liveResult?.attempt?.timeSpentText}
        rankPosition={liveResult?.rankPosition ?? undefined}
        rankTotal={liveResult?.rankTotal ?? undefined}
        parts={partPills}
        liveResult={liveResult}
      />
      <section className="wb-dashboard-card wb-result-summary">
        <div>
          <span className="wb-subject-chip">
            {subjectTitle} · ชุด {setName}
          </span>
          <small>สอบเมื่อ: {examDateText}</small>
          <div className="wb-score-pills">
            {partPills.map((part) => (
              <span key={part.id}>
                <i style={{ background: part.color }} />
                {part.name} · {part.score.toFixed(1)}/{part.maxScore}
              </span>
            ))}
          </div>
        </div>
        <strong>
          {displayScore.toFixed(1)}
          <small>/{maxScore}</small>
        </strong>
        <footer>
          <button
            type="button"
            className="wb-ranking-action"
            onClick={() => onSelect("ranking", liveResult.id)}
          >
            🏆 จัดคะแนนอันดับ
          </button>
          <button
            type="button"
            className="wb-pdf-download"
            onClick={() => window.print()}
            aria-label="ดาวน์โหลดรายงานผลสอบ PDF"
            title="พิมพ์หรือบันทึกรายงานผลสอบเป็น PDF"
          >
            <LuDownload aria-hidden="true" />
            ดาวน์โหลด PDF
          </button>
          <button
            type="button"
            className="is-primary"
            onClick={() => onSelect("detail", liveResult.id)}
          >
            <span>ดูคะแนนสอบ</span>
            <LuArrowRight aria-hidden="true" />
          </button>
        </footer>
      </section>
    </div>
  );
}

export function ResultDetails({
  student,
  onSelect,
  onOpenPart,
  resultId,
}: {
  student: StudentInfo;
  onSelect: (view: StudentView, resultId?: string) => void;
  onOpenPart: (part: string, resultId: string) => void;
  resultId?: string;
}) {
  const { liveResult, liveResultsLoading, liveResultsError } = useStudentResult(resultId);

  if (liveResultsLoading) {
    return (
      <div className="wb-dashboard-view wb-detail-view">
        <div className="wb-detail-back">
          <button type="button" className="wb-detail-back-btn" onClick={() => onSelect("results")}>
            <LuArrowLeft aria-hidden="true" />
            <span>ผลสอบทั้งหมด</span>
          </button>
        </div>
        <section className="wb-dashboard-card" role="status">กำลังโหลดผลสอบ…</section>
      </div>
    );
  }

  if (!liveResult) {
    return (
      <div className="wb-dashboard-view wb-detail-view">
        <div className="wb-detail-back">
          <button
            type="button"
            className="wb-detail-back-btn"
            onClick={() => onSelect("results")}
          >
            <LuArrowLeft aria-hidden="true" />
            <span>ผลสอบทั้งหมด</span>
          </button>
        </div>
        <section className="wb-dashboard-card">
          <h2>{liveResultsError ? "โหลดผลสอบไม่สำเร็จ" : "ยังไม่มีผลสอบ"}</h2>
          <p role={liveResultsError ? "alert" : "status"}>
            {liveResultsError || "ผลสอบจะปรากฏหลังจากส่งข้อสอบในรายการที่สมัครสอบและผู้ดูแลเผยแพร่ผลแล้ว"}
          </p>
        </section>
      </div>
    );
  }

  const subjectTitle = liveResult?.exam?.productTitle || liveResult?.purchase?.subjectTitle || "—";
  const setName = liveResult?.exam?.setName || liveResult?.purchase?.setName || "—";
  const displayScore = liveResult.totalScore;
  const maxScore = liveResult.maxScore;

  const totalQuestions = liveResult?.examStats?.totalQuestions ?? undefined;
  const durationMinutes = liveResult?.examStats?.durationMinutes ?? undefined;
  const choiceType = liveResult?.examStats?.choiceType ?? undefined;
  const timeSpentText = liveResult?.attempt?.timeSpentText ?? undefined;

  const examDateText = liveResult.attempt?.submittedAt
    ? new Intl.DateTimeFormat("th-TH", {
        timeZone: "Asia/Bangkok",
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(liveResult.attempt.submittedAt))
    : "—";

  const persistedPartPills = (liveResult?.parts ?? []).map((p, idx) => ({
        id: p.partId,
        name: p.title,
        score: p.score,
        maxScore: p.maxScore,
        color: RESULT_PART_COLORS[idx % RESULT_PART_COLORS.length],
      }));
  const partPills = persistedPartPills;

  const rankPos = liveResult?.rankPosition;
  const rankTotal = liveResult?.rankTotal;
  const rankPlaceText = rankPos && rankTotal ? `${rankPos}/${rankTotal}` : "—";

  return (
    <div className="wb-dashboard-view wb-detail-view">
      <WebBFullAnalysisPdfReport
        student={student}
        displayScore={displayScore}
        maxScore={maxScore}
        subjectTitle={subjectTitle}
        setName={setName}
        totalQuestions={totalQuestions}
        durationMinutes={durationMinutes}
        choiceType={choiceType}
        examDateText={examDateText}
        timeSpentText={timeSpentText}
        rankPosition={rankPos ?? undefined}
        rankTotal={rankTotal ?? undefined}
        parts={partPills}
        liveResult={liveResult}
      />
      <div className="wb-detail-back wb-result-detail-actions">
        <button
          type="button"
          className="wb-detail-back-btn"
          onClick={() => onSelect("results")}
        >
          <LuArrowLeft aria-hidden="true" />
          <span>ผลสอบทั้งหมด</span>
        </button>
        <button
          type="button"
          className="wb-pdf-download"
          onClick={() => window.print()}
          aria-label="ดาวน์โหลดรายงานผลสอบ PDF"
          title="พิมพ์หรือบันทึกรายงานผลสอบเป็น PDF"
        >
          <LuDownload aria-hidden="true" />
          <span>ดาวน์โหลด PDF</span>
        </button>
      </div>
      <StudentResultOverview
        student={student}
        subjectTitle={subjectTitle}
        setName={setName}
        totalQuestions={totalQuestions}
        durationMinutes={durationMinutes}
        choiceType={choiceType}
        examDateText={examDateText}
        timeSpentText={timeSpentText}
        displayScore={displayScore}
        maxScore={maxScore}
        rankPlaceText={rankPlaceText}
        rankAction={
          <button onClick={() => onSelect("ranking", liveResult.id)}>
            🏆 จัดคะแนนอันดับ <LuArrowRight aria-hidden="true" />
          </button>
        }
        parts={partPills}
        partAction={(part) => (
          <button style={{ background: part.color }} onClick={() => onOpenPart(part.id, liveResult.id)}>
            ดูรายละเอียดรายข้อ
          </button>
        )}
      />
    </div>
  );
}

export function WebBPreviewResultReport({
  productId,
  productName,
  examSet,
  score,
  questionScores,
  previewParts = [],
  durationSeconds,
  examDurationMinutes,
  onClose,
}: {
  productId: string;
  productName?: string;
  examSet: string;
  score: number | null;
  questionScores: PreviewQuestionScore[];
  previewParts?: PreviewResultPart[];
  durationSeconds?: number;
  examDurationMinutes?: number;
  onClose: () => void;
}) {
  const partId = previewParts[0]?.partId ?? productId;
  const [showDetails, setShowDetails] = useState(false);
  const [selectedPreviewPartId, setSelectedPreviewPartId] = useState<string | null>(null);
  const student: StudentInfo = { name: "", email: "", phone: "", grade: "", school: "", province: "", citizenId: "" };
  const [rankingOpen, setRankingOpen] = useState(false);

  const selectedPreviewPart = previewParts.length > 1
    ? previewParts.find((part) => part.id === selectedPreviewPartId)
    : null;

  return (
    <div className="wb-dashboard is-detail-view wb-preview-client-report">
      <main className="wb-dashboard-container wb-preview-report-layout">
        <section className="wb-dashboard-main">
          {selectedPreviewPart ? (
            <ExamPartDetails
              partId={selectedPreviewPart.partId}
              productName={selectedPreviewPart.title}
              score={selectedPreviewPart.score}
              partResult={selectedPreviewPart}
              previewQuestionScores={selectedPreviewPart.questionScores}
              countUnansweredAsWrong={false}
              onBack={() => setSelectedPreviewPartId(null)}
              backLabel="กลับภาพรวมผลสอบ"
            />
          ) : showDetails ? (
            <ExamPartDetails
              partId={partId}
              productName={productName}
              score={score}
              partResult={previewParts[0]}
              previewQuestionScores={questionScores}
              countUnansweredAsWrong={false}
              onBack={() => setShowDetails(false)}
            />
          ) : (
            <PreviewPartOverview
              partId={partId}
              productName={productName}
              examSet={examSet}
              student={student}
              score={score}
              questionScores={questionScores}
              previewParts={previewParts}
              onOpenPart={(id) => setSelectedPreviewPartId(id)}
              durationSeconds={durationSeconds}
              examDurationMinutes={examDurationMinutes}
              onOpenDetails={() => setShowDetails(true)}
              onOpenRanking={() => setRankingOpen(true)}
              onClose={onClose}
            />
          )}
        </section>
      </main>
      {rankingOpen && (
        <Ranking
          student={student}
          previewMode
          previewScore={score}
          onClose={() => setRankingOpen(false)}
        />
      )}
    </div>
  );
}

