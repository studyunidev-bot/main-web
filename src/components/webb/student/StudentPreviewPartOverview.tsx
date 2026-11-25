"use client";

import { WebBBrand } from "../PublicShell";
import { LuArrowLeft, LuArrowRight, LuDownload } from "react-icons/lu";
import WebBFullAnalysisPdfReport from "../WebBFullAnalysisPdfReport";
import { maskCitizenId } from "./result-model";
import { RESULT_PART_COLORS, type PreviewQuestionScore, type PreviewResultPart } from "./result-types";
import type { StudentInfo } from "./student-types";

export function PreviewPartOverview({
  partId,
  productName,
  examSet,
  student,
  score,
  questionScores,
  previewParts = [],
  onOpenPart,
  durationSeconds,
  examDurationMinutes,
  onOpenDetails,
  onOpenRanking,
  onClose,
}: {
  partId: string;
  productName?: string;
  examSet: string;
  student: StudentInfo;
  score: number | null;
  questionScores?: PreviewQuestionScore[];
  previewParts?: PreviewResultPart[];
  onOpenPart: (id: string) => void;
  durationSeconds?: number;
  examDurationMinutes?: number;
  onOpenDetails: () => void;
  onOpenRanking?: () => void;
  onClose: () => void;
}) {
  const isAllPartsPreview = previewParts.length > 1;
  const allQuestionScores = previewParts.length ? previewParts.flatMap((part) => part.questionScores) : questionScores ?? [];
  const totalCount = allQuestionScores.length;
  const correctCount = allQuestionScores.filter((question) => question.correct).length;
  const answeredCount = allQuestionScores.filter((question) => question.answer.trim() !== "—" && question.answer.trim() !== "").length;
  const wrongCount = answeredCount - correctCount;
  const unansweredCount = totalCount - answeredCount;
  const rawEarned = allQuestionScores.reduce((sum, question) => sum + question.earned, 0);
  const rawMax = allQuestionScores.reduce((sum, question) => sum + question.maximum, 0);
  const singleWeightedPart = previewParts.length === 1 && previewParts[0].categoryScoring ? previewParts[0] : undefined;
  const displayedScore = singleWeightedPart?.score ?? score ?? (rawMax > 0 ? rawEarned / rawMax * 100 : null);
  const displayMaximum = singleWeightedPart?.maxScore ?? 100;
  const scoreText = displayedScore?.toFixed(1) ?? "—";
  const durationText = (() => {
    if (typeof durationSeconds !== "number" || durationSeconds < 0) return "—";
    const mins = Math.floor(durationSeconds / 60);
    const secs = durationSeconds % 60;
    if (mins === 0) return `${secs} วินาที`;
    return secs > 0 ? `${mins} นาที ${secs} วินาที` : `${mins} นาที`;
  })();
  const examDate = new Date().toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "short", day: "numeric",
  });
  const displayTitle = productName || previewParts[0]?.title || "ผลการทดลองตรวจข้อสอบ";
  const visibleParts: PreviewResultPart[] = previewParts.length > 0 ? previewParts : displayedScore !== null ? [{
    id: partId, partId, title: displayTitle, score: displayedScore,
    keyStatus: "ready" as const, questionScores: questionScores ?? [],
  }] : [];

  return (
    <div className="wb-dashboard-view wb-detail-view">
      {displayedScore !== null && <WebBFullAnalysisPdfReport
        student={student}
        displayScore={displayedScore}
        maxScore={displayMaximum}
        subjectTitle={displayTitle}
        setName={examSet}
        totalQuestions={totalCount}
        durationMinutes={examDurationMinutes}
        examDateText={examDate}
        timeSpentText={durationText}
        isPreview
        parts={visibleParts.map((part, index) => ({
          id: part.partId, name: part.title, score: part.score, maxScore: part.maxScore ?? 100,
          color: RESULT_PART_COLORS[index % RESULT_PART_COLORS.length],
        }))}
        liveResult={{ parts: visibleParts.map((part) => ({
          partId: part.partId, title: part.title, score: part.score, maxScore: part.maxScore ?? 100,
          questions: part.questionScores, categories: part.categories, categoryScoring: part.categoryScoring,
        })) }}
      />}
      <div className="wb-detail-back wb-result-detail-actions">
        <button type="button" className="wb-detail-back-btn" onClick={onClose}>
          <LuArrowLeft aria-hidden="true" />
          <span>กลับหน้ารายการ</span>
        </button>
        <button
          type="button"
          className="wb-pdf-download"
          disabled={displayedScore === null}
          onClick={() => window.print()}
          aria-label="ดาวน์โหลดรายงานผลสอบ PDF"
          title="พิมพ์หรือบันทึกรายงานผลสอบเป็น PDF"
        >
          <LuDownload aria-hidden="true" />
          <span>ดาวน์โหลด PDF</span>
        </button>
      </div>
      <section className="wb-detail-exam-head">
        <WebBBrand />
        <h2>{displayTitle}</h2>
        <p>ทดลองตรวจข้อสอบ · {isAllPartsPreview ? "ภาพรวมทุกพาร์ท" : displayTitle}</p>
        <div>
          {[
            ["ชุดข้อสอบ", examSet],
            ["จำนวนข้อสอบ", `${totalCount} ข้อ`],
            ["ระยะเวลาสอบ", examDurationMinutes ? `${examDurationMinutes} นาที` : "—"],
            ["คะแนน", `${displayMaximum} คะแนน`],
          ].map(([label, value]) => (
            <article key={label}><small>{label}</small><b>{value}</b></article>
          ))}
        </div>
      </section>
      <div className="wb-detail-columns">
        <section className="wb-dashboard-card">
          <h2>ข้อมูลผู้เข้าสอบ</h2>
          <dl>
            <dt>ชื่อ-นามสกุล</dt><dd>{student.name || "—"}</dd>
            <dt>เลขบัตรประชาชน</dt><dd>{student.citizenId ? maskCitizenId(student.citizenId) : "—"}</dd>
            <dt>วันที่สอบ</dt><dd>{examDate}</dd>
            <dt>เวลาที่ใช้ทำข้อสอบ</dt><dd>{durationText}</dd>
          </dl>
        </section>
        <section className="wb-detail-rank">
          <h2>
            <span>อันดับของคุณ</span>
            {onOpenRanking ? (
              <button
                type="button"
                onClick={onOpenRanking}
                aria-label="จัดคะแนนอันดับ"
                title="ดูการจัดคะแนนอันดับ"
              >
                🏆 จัดคะแนนอันดับ <LuArrowRight aria-hidden="true" />
              </button>
            ) : null}
          </h2>
          <div className="wb-detail-score"><span>คะแนน</span><b>{scoreText}/{displayMaximum}</b></div>
          <div className="wb-detail-place">
            <p>ถูก {correctCount} · ผิด {wrongCount} · ยังไม่ตอบ {unansweredCount} / {totalCount} ข้อ</p>
            <small>ผลสอบจากการตรวจคำตอบจริง</small>
          </div>
        </section>
      </div>
      <section className="wb-dashboard-card wb-total-score">
        <h2>{displayTitle} <b>{scoreText} / {displayMaximum}</b></h2>
        <i><em style={{ width: `${displayMaximum > 0 ? Math.min(100, Math.max(0, (displayedScore ?? 0) / displayMaximum * 100)) : 0}%` }} /></i>
        <div><span>0</span><span>{scoreText}</span><span>{displayMaximum}</span></div>
      </section>
      <div className="wb-score-detail-grid">
        {visibleParts.map((previewPart, index) => {
          const partCorrect = previewPart.questionScores.filter((question) => question.correct).length;
          const partAnswered = previewPart.questionScores.filter((question) => question.answer.trim() !== "—" && question.answer.trim() !== "").length;
          const partUnanswered = previewPart.questionScores.length - partAnswered;
          const color = RESULT_PART_COLORS[index % RESULT_PART_COLORS.length];
          const maxScore = previewPart.maxScore ?? 100;
          return (
            <article className="wb-dashboard-card" key={previewPart.id}>
              <h3>
                <i style={{ background: color }} />{previewPart.title}
                <b>{previewPart.score.toFixed(1)}/{maxScore}</b>
              </h3>
              {isAllPartsPreview && <p className="text-xs text-slate-600">ถูก {partCorrect} · ผิด {partAnswered - partCorrect} · ยังไม่ตอบ {partUnanswered} / {previewPart.questionScores.length} ข้อ</p>}
              {isAllPartsPreview && previewPart.keyStatus === "incomplete" && <small className="mt-2 block text-amber-700">เฉลยยังไม่ครบ</small>}
              <i className="wb-score-line"><em style={{ width: `${maxScore > 0 ? Math.min(100, Math.max(0, previewPart.score / maxScore * 100)) : 0}%`, background: color }} /></i>
              <button type="button" style={{ background: color }} onClick={() => isAllPartsPreview ? onOpenPart(previewPart.id) : onOpenDetails()}>
                ดูรายละเอียดรายข้อ
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
