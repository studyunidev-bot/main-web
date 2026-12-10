"use client";

import React from "react";
import { LuArrowRight } from "react-icons/lu";
import WebBModalPortal from "./WebBModalPortal";
import {
  examPartReports,
  TGAT1_SPEAKING_QUESTIONS,
  TGAT1_READING_QUESTIONS,
  TGAT3_SKILL1_QUESTIONS,
  TGAT3_SKILL2_QUESTIONS,
  TGAT3_SKILL3_QUESTIONS,
  TGAT3_SKILL4_QUESTIONS,
  type QuestionResult,
} from "./student/student-fixtures";
import { maskCitizenId, getSubResultQuestions } from "./student/result-model";
import { StudentResultOverview } from "./student/StudentResultOverview";
import { countTgat3ResultQuestions, formatResultAnswer, isTgat3ResultPart, RESULT_PART_COLORS, type ResultCategoryScore } from "./student/result-types";
import { isLiveWebbApi } from "./webb-client-api";
import { selectStudentResultRows } from "./student/student-results-state";

export type StudentPdfInfo = {
  name: string;
  email?: string;
  phone?: string;
  grade?: string;
  school?: string;
  province?: string;
  citizenId?: string;
  studentCode?: string;
};

export type AnalysisPdfPart = {
  id: string;
  name: string;
  score: number;
  maxScore: number;
  color: string;
  desc?: string;
  questions?: Array<{
    questionIndex: number;
    questionNumber: string;
    answer: string;
    earned: number;
    maximum: number;
    correct: boolean;
  }>;
};

export type WebBFullAnalysisPdfReportProps = {
  student: StudentPdfInfo;
  displayScore?: number;
  maxScore?: number;
  subjectTitle?: string;
  setName?: string;
  totalQuestions?: number;
  durationMinutes?: number;
  choiceType?: string;
  examDateText?: string;
  timeSpentText?: string;
  rankPosition?: number | null;
  rankTotal?: number | null;
  parts?: AnalysisPdfPart[];
  liveResult?: any;
  isPreview?: boolean;
  onClose?: () => void;
};

function ReportCheckIcon() {
  return <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
    <rect width="18" height="18" rx="4" fill="#22c55e" />
    <path d="M5 9.2L7.6 11.8L13 6.4" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function ReportCrossIcon() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M4 4L12 12M12 4L4 12" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export default function WebBFullAnalysisPdfReport({
  student,
  displayScore = 60.7,
  maxScore,
  subjectTitle,
  setName,
  totalQuestions,
  durationMinutes,
  choiceType,
  examDateText,
  timeSpentText,
  rankPosition,
  rankTotal,
  parts,
  liveResult,
  isPreview = false,
}: WebBFullAnalysisPdfReportProps) {
  const allowDemoReportData = !isLiveWebbApi();
  const resolvedSubjectTitle = subjectTitle || liveResult?.purchase?.subjectTitle || (allowDemoReportData ? "TGAT ความถนัดทั่วไป" : "—");
  const resolvedSetName = setName || liveResult?.purchase?.setName || (allowDemoReportData ? "A" : "—");
  const resolvedTotalQuestions = totalQuestions ?? liveResult?.examStats?.totalQuestions ?? (allowDemoReportData ? 200 : null);
  const resolvedDurationMinutes = durationMinutes ?? liveResult?.examStats?.durationMinutes ?? (allowDemoReportData ? 180 : null);
  const resolvedChoiceType = choiceType || liveResult?.examStats?.choiceType || (allowDemoReportData ? "ปรนัย 4-5 ตัวเลือก" : "—");
  const resolvedMaxScore = maxScore || liveResult?.maxScore || (allowDemoReportData ? 100 : 0);
  const resolvedExamDate = examDateText || "—";
  const resolvedTimeSpent = timeSpentText || liveResult?.attempt?.timeSpentText || "—";
  const resolvedRankPos = rankPosition ?? liveResult?.rankPosition;
  const resolvedRankTotal = rankTotal ?? liveResult?.rankTotal;
  const numericScore = displayScore ?? (allowDemoReportData ? 60.7 : 0);
  const roundedScore = numericScore.toFixed(1);

  const isSinglePart = resolvedSubjectTitle.toLowerCase().includes("tgat1") || (parts && parts.length === 1);
  const liveParts = Array.isArray(liveResult?.parts) ? liveResult.parts : [];
  const reportParts = parts ?? liveParts.map((part: any, index: number) => ({
    id: part.partId,
    name: part.title,
    score: part.score,
    maxScore: part.maxScore,
    color: RESULT_PART_COLORS[index % RESULT_PART_COLORS.length],
  }));
  const livePartSections = liveParts.flatMap((part: any) => {
    const questions = Array.isArray(part.questions) ? part.questions : [];
    const categories = Array.isArray(part.categories) ? part.categories : [];
    const categoryGroups = categories.map((category: any) => ({
      categoryId: category.categoryId,
      categoryTitle: category.title,
      questions: questions.filter((question: any) => question.categoryId === category.categoryId),
    })).filter((group: any) => group.questions.length > 0);
    const categorizedIds = new Set(categoryGroups.map((group: any) => group.categoryId));
    const uncategorized = questions.filter((question: any) => !categorizedIds.has(question.categoryId));
    if (uncategorized.length > 0) categoryGroups.push({ categoryId: "__uncategorized", categoryTitle: "ไม่ระบุหมวด", questions: uncategorized });
    if (categoryGroups.length === 0) categoryGroups.push({ categoryId: "__uncategorized", categoryTitle: "ไม่ระบุหมวด", questions });

    const sections = [{ part, groups: categoryGroups, isAnalysis: false }];
    if (categoryGroups.length > 1) sections.push({ part, groups: [], isAnalysis: true });
    return sections;
  });
  const totalPages = allowDemoReportData && !isSinglePart ? 4 : 2;

  // TGAT1 questions 1-60 directly from mock data as fallback
  const tgat1Q1to30 = allowDemoReportData ? TGAT1_SPEAKING_QUESTIONS.map((q) => ({
    no: q.no,
    ans: q.ans,
    correct: q.correct,
    score: q.score,
  })) : [];
  const tgat1Q31to60 = allowDemoReportData ? TGAT1_READING_QUESTIONS.map((q, idx) => ({
    no: idx + 31,
    ans: q.ans,
    correct: q.correct,
    score: q.score,
  })) : [];
  const tgat1AllQuestions = [...tgat1Q1to30, ...tgat1Q31to60];

  const hasRealQuestions = Array.isArray(liveResult?.parts?.[0]?.questions) && liveResult.parts[0].questions.length > 0;
  const persistedQuestions = hasRealQuestions
    ? liveResult.parts[0].questions.map((q: any) => ({
        no: Number(q.questionNumber || q.questionIndex + 1),
        ans: formatResultAnswer(q.answer) ?? "—",
        correct: Boolean(q.correct),
        score: typeof q.earned === "number" ? q.earned : (q.correct ? 1 : 0),
      }))
    : undefined;
  const realQuestionsList = selectStudentResultRows(isLiveWebbApi(), persistedQuestions, tgat1AllQuestions);

  // TGAT2 questions 1-80 directly from getSubResultQuestions
  const tgat2Part = allowDemoReportData ? examPartReports.tgat2 : null;
  const tgat2AllQuestions: QuestionResult[] = [];
  tgat2Part?.skills.forEach((skill, idx) => {
      const skillQuestions = getSubResultQuestions("tgat2", skill.name, idx, skill);
      tgat2AllQuestions.push(...skillQuestions);
    });

  // TGAT3 questions 1-60 directly from TGAT3 mock question lists
  const tgat3AllQuestions: QuestionResult[] = allowDemoReportData ? [
    ...TGAT3_SKILL1_QUESTIONS,
    ...TGAT3_SKILL2_QUESTIONS,
    ...TGAT3_SKILL3_QUESTIONS,
    ...TGAT3_SKILL4_QUESTIONS,
  ] : [];

  const firstPart = parts?.[0] || (liveResult?.parts?.[0] ? {
    id: liveResult.parts[0].partId,
    name: liveResult.parts[0].title,
    score: liveResult.parts[0].score,
    maxScore: liveResult.parts[0].maxScore,
    color: "#006ab5",
    desc: liveResult.parts[0].title,
  } : undefined);

  const firstPartScoreText = typeof firstPart?.score === "number"
    ? firstPart.score.toFixed(1)
    : roundedScore;
  const firstPartMaxScore = firstPart?.maxScore || resolvedMaxScore;

  const correctQuestionsCount = realQuestionsList.filter((q) => q.correct).length;
  const wrongQuestionsCount = realQuestionsList.length - correctQuestionsCount;

  const speakingList = realQuestionsList.slice(0, 30);
  const readingList = realQuestionsList.slice(30, 60);
  const speakingCorrect = speakingList.filter((q) => q.correct).length;
  const speakingEarned = speakingList.reduce((sum, q) => sum + (typeof q.score === "number" ? q.score : 0), 0);
  const readingCorrect = readingList.filter((q) => q.correct).length;
  const readingEarned = readingList.reduce((sum, q) => sum + (typeof q.score === "number" ? q.score : 0), 0);

  return (
    <WebBModalPortal lockScroll={false}>
      <div id="wb-print-container" className={isLiveWebbApi() ? "wb-live-print-report" : undefined} aria-hidden="true">
        {isLiveWebbApi() && (
          <section className="wb-print-sheet wb-report-sheet wb-report-overview-sheet" id="wb-print-page-1">
            <StudentResultOverview
              student={{ name: student.name || "—", citizenId: student.citizenId }}
              subjectTitle={resolvedSubjectTitle}
              subtitle={isPreview ? `ทดลองตรวจข้อสอบ · ${resolvedSubjectTitle}` : undefined}
              setName={resolvedSetName}
              totalQuestions={resolvedTotalQuestions ?? undefined}
              durationMinutes={resolvedDurationMinutes ?? undefined}
              choiceType={resolvedChoiceType}
              examDateText={resolvedExamDate}
              timeSpentText={resolvedTimeSpent}
              displayScore={numericScore}
              maxScore={resolvedMaxScore}
              rankPlaceText={resolvedRankPos && resolvedRankTotal ? `${resolvedRankPos}/${resolvedRankTotal}` : "—"}
              rankNote={isPreview ? "ผลจาก Preview ไม่ถูกนำไปจัดอันดับ" : undefined}
              rankAction={!isPreview && typeof liveResult?.id === "string" && (
                <a href={`/webb/ranking?result=${encodeURIComponent(liveResult.id)}`}>
                  🏆 จัดคะแนนอันดับ <LuArrowRight aria-hidden="true" />
                </a>
              )}
              parts={reportParts}
              partAction={(part) => {
                const index = livePartSections.findIndex(({ part: pagePart }: { part: { partId: string } }) => pagePart.partId === part.id);
                return index >= 0 && (
                  <a href={`#wb-print-page-${index + 2}`} style={{ background: part.color }}>
                    ดูรายละเอียดรายข้อ
                  </a>
                );
              }}
              printBrandSession={!isPreview}
            />
            <footer className="wb-report-footer">
              <span>{resolvedSubjectTitle} · รายงานผลสอบฉบับสมบูรณ์</span>
            </footer>
          </section>
        )}

        {!isLiveWebbApi() && (
        <>
        {/* ========================================================================= */}
        {/* PAGE 1: ข้อมูลทั้งหมดจากหน้า view=detail (ภาพรวมและผลการสอบฉบับสมบูรณ์)     */}
        {/* ========================================================================= */}
        <section className="wb-print-sheet" id="wb-print-page-1">
          {/* Header */}
          <div className="wb-print-header">
            <div className="wb-print-brand">
              <div className="wb-print-logo-box">TGAT</div>
              <div>
                <h1 className="wb-print-title">{resolvedSubjectTitle}</h1>
                <p className="wb-print-subtitle">{resolvedSubjectTitle} · รายการผลการสอบฉบับสมบูรณ์</p>
              </div>
            </div>
            <div className="wb-print-doc-meta">
              <span className="wb-print-page-badge">หน้าที่ 1 จาก {totalPages}</span>
              <p className="wb-print-ref">ชุดข้อสอบ {resolvedSetName}</p>
            </div>
          </div>

          {/* Exam Specs Bar */}
          <div className="wb-print-specs-bar">
            <div className="wb-print-spec-item">
              <span>ชุดข้อสอบ</span>
              <strong>{resolvedSetName}</strong>
            </div>
            <div className="wb-print-spec-item">
              <span>จำนวนข้อสอบ</span>
              <strong>{resolvedTotalQuestions} ข้อ</strong>
            </div>
            <div className="wb-print-spec-item">
              <span>ระยะเวลาสอบ</span>
              <strong>{resolvedDurationMinutes} นาที</strong>
            </div>
            <div className="wb-print-spec-item">
              <span>ประเภทข้อสอบ</span>
              <strong>{resolvedChoiceType}</strong>
            </div>
            <div className="wb-print-spec-item">
              <span>คะแนนเต็ม</span>
              <strong>100 คะแนน</strong>
            </div>
          </div>

          {/* Detail Columns: ข้อมูลผู้เข้าสอบ + อันดับของคุณ */}
          <div className="wb-print-2col">
            <div className="wb-print-card">
              <h3 className="wb-print-section-title">ข้อมูลผู้เข้าสอบ</h3>
              <dl className="wb-print-dl">
                <div>
                  <dt>ชื่อ-นามสกุล</dt>
                <dd><strong>{student.name || (allowDemoReportData ? "สมชาย ศิริกุล" : "—")}</strong></dd>
                </div>
                <div>
                  <dt>เลขบัตรประชาชน</dt>
                <dd>{student.citizenId ? maskCitizenId(student.citizenId) : allowDemoReportData ? maskCitizenId() : "—"}</dd>
                </div>
                <div>
                  <dt>วันที่สอบ</dt>
                  <dd>{resolvedExamDate}</dd>
                </div>
                <div>
                  <dt>เวลาที่ใช้ทำข้อสอบ</dt>
                  <dd>{resolvedTimeSpent}</dd>
                </div>
                <div>
                  <dt>ระดับชั้น / โรงเรียน</dt>
                  <dd>{[student.grade, student.school].filter(Boolean).join(" · ") || (allowDemoReportData ? "ม.6 · โรงเรียนตัวอย่างวิทยา" : "—")}{student.province ? ` (${student.province})` : ""}</dd>
                </div>
              </dl>
            </div>

            <div className="wb-print-card wb-print-rank-card">
              <h3 className="wb-print-section-title">🏆 อันดับของคุณ (Ranking)</h3>
              <div className="wb-print-rank-body">
                <div className="wb-print-rank-scorebox">
                  <span>คะแนนรวม</span>
                  <b>{roundedScore}<small>/100</small></b>
                </div>
                <div className="wb-print-rank-placebox">
                  <span className="wb-print-label">ลำดับที่ของคุณ</span>
                  <div className="wb-print-rank-num">
                    <strong>{resolvedRankPos && resolvedRankTotal ? `${resolvedRankPos}` : "—"}</strong>
                    {resolvedRankTotal ? <small>/ {resolvedRankTotal} คน</small> : null}
                  </div>
                  <small className="wb-print-rank-note">*คิดจากการสอบครั้งที่ 1 เท่านั้น</small>
                </div>
              </div>
            </div>
          </div>

          {/* Total Score Scale Bar */}
          <div className="wb-print-card wb-print-total-card">
            <div className="wb-print-total-head">
              <span className="wb-print-total-title">{resolvedSubjectTitle} รวม</span>
              <strong className="wb-print-total-score">{roundedScore} / 100</strong>
            </div>
            <div className="wb-print-bar-bg" style={{ height: 12 }}>
              <div
                className="wb-print-bar-fill"
                style={{ width: `${Math.min(100, Math.max(0, Number(roundedScore)))}%`, background: "#2563eb" }}
              />
            </div>
            <div className="wb-print-scale-labels">
              <span>0</span>
              <span style={{ fontWeight: 800, color: "#1e3a8a" }}>{roundedScore}</span>
              <span>100</span>
            </div>
          </div>

          {/* Parts breakdown: Dynamic if parts supplied, else fallback to 3 TGAT parts */}
          <div className="wb-print-card">
            <h3 className="wb-print-section-title">คะแนนแยกตามวิชา/พาร์ท</h3>
            <div className="wb-print-parts-grid">
              {parts && parts.length > 0 ? (
                parts.map((p) => {
                  const pct = Math.min(100, Math.max(0, p.score));
                  return (
                    <div key={p.id} className="wb-print-part-box" style={{ borderLeftColor: p.color }}>
                      <div className="wb-print-part-title-row">
                        <span className="wb-print-part-name" style={{ color: p.color }}>{p.name}</span>
                        <b>{p.score.toFixed(1)}/100</b>
                      </div>
                      <div className="wb-print-bar-bg">
                        <div className="wb-print-bar-fill" style={{ width: `${pct}%`, background: p.color }} />
                      </div>
                      {p.desc && <small className="wb-print-part-desc">{p.desc}</small>}
                    </div>
                  );
                })
              ) : isLiveWebbApi() ? (
                <p role="status">ไม่พบข้อมูลคะแนนแยกตามพาร์ท</p>
              ) : (
                <>
                  <div className="wb-print-part-box" style={{ borderLeftColor: "#006ab5" }}>
                    <div className="wb-print-part-title-row">
                      <span className="wb-print-part-name" style={{ color: "#006ab5" }}>TGAT1 การสื่อสารภาษาอังกฤษ</span>
                      <b>60.7/100</b>
                    </div>
                    <div className="wb-print-bar-bg">
                      <div className="wb-print-bar-fill" style={{ width: "60.7%", background: "#006ab5" }} />
                    </div>
                    <small className="wb-print-part-desc">Speaking 31.7/50 · Reading 29/50</small>
                  </div>

                  <div className="wb-print-part-box" style={{ borderLeftColor: "#ff6638" }}>
                    <div className="wb-print-part-title-row">
                      <span className="wb-print-part-name" style={{ color: "#ff6638" }}>TGAT2 การคิดอย่างมีเหตุผล</span>
                      <b>67.4/100</b>
                    </div>
                    <div className="wb-print-bar-bg">
                      <div className="wb-print-bar-fill" style={{ width: "67.4%", background: "#ff6638" }} />
                    </div>
                    <small className="wb-print-part-desc">ภาษา 15/20 · ตัวเลข 14/20 · มิติสัมพันธ์ 14/20 · เหตุผล 13/20</small>
                  </div>

                  <div className="wb-print-part-box" style={{ borderLeftColor: "#3b66ff" }}>
                    <div className="wb-print-part-title-row">
                      <span className="wb-print-part-name" style={{ color: "#3b66ff" }}>TGAT3 สมรรถนะการทำงาน</span>
                      <b>54.6/100</b>
                    </div>
                    <div className="wb-print-bar-bg">
                      <div className="wb-print-bar-fill" style={{ width: "54.6%", background: "#3b66ff" }} />
                    </div>
                    <small className="wb-print-part-desc">นวัตกรรม 15.42/25 · ปัญหา 7.50/25 · อารมณ์ 15/25 · สังคม 16.67/25</small>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="wb-print-footer">
            <span>เอกสารรายงานผลคะแนนสอบจำลอง TCAS · Web B (Study Unith)</span>
            <span>หน้าที่ 1 จาก {totalPages} (ข้อมูลจากหน้า รายละเอียดผลสอบ view=detail)</span>
          </div>
        </section>
        </>
        )}

        {isLiveWebbApi() && livePartSections.map(({ part, groups, isAnalysis }, index) => {
          const questions = Array.isArray(part.questions) ? part.questions : [];
          const isTgat3 = isTgat3ResultPart(part);
          const tgat3Counts = isTgat3 ? countTgat3ResultQuestions(questions, !isPreview) : null;
          const showUnanswered = isPreview && !isTgat3;
          const unansweredCount = showUnanswered ? questions.filter((question: any) => formatResultAnswer(question.answer) === undefined).length : 0;
          const correctCount = tgat3Counts?.correct ?? questions.filter((question: any) => question.correct).length;
          const wrongCount = tgat3Counts?.wrong ?? Math.max(0, questions.length - correctCount - unansweredCount);
          const partColor = reportParts.find((entry) => entry.id === part.partId)?.color || RESULT_PART_COLORS[0];
          const partLabel = typeof part.partCode === "string" ? part.partCode : "";
          const categories: ResultCategoryScore[] = Array.isArray(part.categories) ? part.categories : [];
          const weighted = part.categoryScoring === true;
          const analysisCategories = categories.map((category) => {
            const rows = questions.filter((question: any) => question.categoryId === category.categoryId);
            const earned = weighted ? category.score : rows.reduce((sum: number, question: any) => sum + Number(question.earned || 0), 0);
            const maximum = weighted ? category.maxScore : rows.reduce((sum: number, question: any) => sum + Number(question.maximum || 0), 0);
            return { id: category.categoryId, name: category.title, earned, maximum, pct: maximum > 0 ? earned / maximum * 100 : 0 };
          }).filter((category) => category.maximum > 0);
          const hasChart = !weighted || analysisCategories.length === 2 || analysisCategories.length === 4;
          return (
            <section className="wb-print-sheet wb-report-sheet wb-report-detail-sheet" id={`wb-print-page-${index + 2}`} key={`${part.partId}-${isAnalysis ? "analysis" : "questions"}`}>
              <div className="wb-subresults-page">
                <header className="wb-subresults-header" style={{ background: partColor }}>
                  <div className="wb-subresults-header-info">
                    {partLabel && <span className="wb-subresults-pill">{partLabel}</span>}
                    <h1 className="wb-subresults-title">{part.title}</h1>
                  </div>
                  <div className="wb-subresults-header-score">
                    <div className="wb-subresults-score-num"><strong>{Number(part.score || 0).toFixed(1)}</strong><span>/{part.maxScore || 100}</span></div>
                    <div className="wb-subresults-meta-desktop">· ถูก {correctCount} · ผิด {wrongCount}{showUnanswered && ` · ยังไม่ตอบ ${unansweredCount}`} / {questions.length} ข้อ</div>
                  </div>
                </header>

                {groups.length > 0 && <div className={`wb-subresults-grid is-${groups.length}-skills`}>
                  {groups.map((group: any) => {
                    const groupQuestions = group.questions;
                    const tgat3GroupCounts = isTgat3 ? countTgat3ResultQuestions(groupQuestions, !isPreview) : null;
                    const fullCreditCount = groupQuestions.filter((question: any) => question.correct).length;
                    const groupCorrect = tgat3GroupCounts?.correct ?? fullCreditCount;
                    const groupWrong = tgat3GroupCounts?.wrong ?? (isPreview
                      ? groupQuestions.filter((question: any) => !question.correct && formatResultAnswer(question.answer) !== undefined).length
                      : groupQuestions.length - groupCorrect);
                    const category = weighted ? analysisCategories.find((entry) => entry.id === group.categoryId) : undefined;
                    const groupEarned = category?.earned ?? groupQuestions.reduce((sum: number, question: any) => sum + Number(question.earned || 0), 0);
                    const groupMaximum = category?.maximum ?? groupQuestions.reduce((sum: number, question: any) => sum + Number(question.maximum || 0), 0);
                    const groupCountText = `${groupQuestions.length} ข้อ · ${weighted ? groupMaximum : groupMaximum.toFixed(0)} คะแนน`;
                    const progress = category?.pct ?? (groupQuestions.length ? fullCreditCount / groupQuestions.length * 100 : 0);
                    return <div className="wb-subresults-card is-open" key={`${group.categoryId}-${group.categoryTitle}`}>
                      <div className="wb-subresults-card-header">
                        <div className="wb-subresults-card-title-row">
                          <h3 className="wb-subresults-card-name">{group.categoryTitle}</h3>
                          <span className="wb-subresults-count-text wb-count-desktop-2skills">{groupCountText}</span>
                        </div>
                        <div className="wb-subresults-count-row"><span className="wb-subresults-count-text">{groupCountText}</span></div>
                        <div className="wb-subresults-card-sub-row">
                          <div className="wb-subresults-skill-badges">
                            <span className="wb-subresults-badge-correct"><ReportCheckIcon /><span>ถูก {groupCorrect}</span></span>
                            <span className="wb-subresults-dot">·</span>
                            <span className="wb-subresults-badge-wrong"><ReportCrossIcon /><span>ผิด {groupWrong}</span></span>
                          </div>
                          <div className="wb-subresults-card-score"><strong>{groupEarned.toFixed(1)}</strong><span>/{groupMaximum.toFixed(1)}</span></div>
                        </div>
                        <div className="wb-subresults-progress-bar"><div className="wb-subresults-progress-fill" style={{ width: `${progress}%`, background: `linear-gradient(90deg, ${partColor} 0%, #38bdf8 100%)` }} /></div>
                      </div>
                      <div className="wb-subresults-table-wrap is-open">
                        <table className="wb-subresults-table">
                          <thead><tr><th>ข้อ</th><th>คำตอบ</th><th>ผล</th><th>{weighted ? "คะแนนดิบ" : "คะแนน"}</th></tr></thead>
                          <tbody>{group.questions.map((question: any, questionIndex: number) => {
                            const earned = Number(question.earned || 0);
                            const maximum = Number(question.maximum || 0);
                            const scoreClass = earned === 0 ? "is-wrong-score" : earned < maximum ? "is-amber-score" : "is-correct-score";
                            return <tr key={`${question.questionNumber}-${questionIndex}`}>
                              <td className="wb-col-no">{question.questionNumber}</td>
                              <td className="wb-col-ans">{formatResultAnswer(question.answer) ?? "ไม่ได้ตอบ"}</td>
                              <td className="wb-col-result">{question.correct ? <ReportCheckIcon /> : earned > 0 ? <span className="wb-badge-partial" role="img" aria-label="ถูกบางส่วน">ถูก<br />บางส่วน</span> : <ReportCrossIcon />}</td>
                              <td className={`wb-col-score ${scoreClass}`}><div className="wb-score-val">{earned.toFixed(2)} / {maximum.toFixed(2)}</div></td>
                            </tr>;
                          })}</tbody>
                        </table>
                      </div>
                    </div>;
                  })}
                </div>}
                {questions.length === 0 && <p>ไม่มีข้อมูลคำตอบรายข้อ</p>}

                {isAnalysis && <section className="wb-subresults-radar-section">
                  <div className="wb-subresults-radar-header">
                    <h2>โปรไฟล์ความถนัดโดยรวม (Competency Radar)</h2>
                    <p>เทียบสัดส่วน % ของคะแนนแต่ละพาร์ทย่อย</p>
                  </div>
                  <div className={`wb-subresults-radar-layout${hasChart ? "" : " is-list-only"}`}>
                    {hasChart && <div className="wb-subresults-radar-chart-box">
                      {analysisCategories.length === 2 ? <div className="wb-subresults-vertical-axis">
                        <div className="wb-axis-point-top"><span className="wb-axis-label">{analysisCategories[0].name}</span><strong className="wb-axis-val">{analysisCategories[0].earned.toFixed(1)}</strong></div>
                        <div className="wb-axis-line-container"><svg width="24" height="110" viewBox="0 0 24 110" fill="none" aria-hidden="true">
                          <line x1="12" y1="12" x2="12" y2="98" stroke={partColor} strokeWidth="2.5" />
                          <circle cx="12" cy="12" r="5" fill={partColor} /><circle cx="12" cy="98" r="5" fill={partColor} />
                        </svg></div>
                        <div className="wb-axis-point-bottom"><span className="wb-axis-label">{analysisCategories[1].name}</span><strong className="wb-axis-val">{analysisCategories[1].earned.toFixed(1)}</strong></div>
                      </div> : (() => {
                        const scores = [0, 1, 2, 3].map((position) => analysisCategories[position]?.pct ?? 0);
                        const points = [
                          [230, Math.round(135 - scores[0] / 100 * 95)],
                          [Math.round(230 + scores[1] / 100 * 120), 135],
                          [230, Math.round(135 + scores[2] / 100 * 95)],
                          [Math.round(230 - scores[3] / 100 * 120), 135],
                        ];
                        return <div className="wb-subresults-radar-svg-wrap"><svg viewBox="0 0 460 280" role="img" aria-label="กราฟโปรไฟล์ความถนัด">
                          <g className="wb-radar-grid">
                            <polygon points="230,40 350,135 230,230 110,135" /><polygon points="230,70 310,135 230,200 150,135" /><polygon points="230,100 270,135 230,170 190,135" />
                            <line x1="230" y1="40" x2="230" y2="230" /><line x1="110" y1="135" x2="350" y2="135" />
                          </g>
                          <polygon className="wb-radar-area" points={points.map(([x, y]) => `${x},${y}`).join(" ")} style={{ stroke: partColor, fill: `${partColor}20` }} />
                          {points.map(([x, y], pointIndex) => <circle key={pointIndex} cx={x} cy={y} r="5" style={{ fill: partColor }} />)}
                          <text x="230" y="18" textAnchor="middle" fontWeight="600">{analysisCategories[0]?.name}</text>
                          <text x="230" y="32" textAnchor="middle" fontWeight="700">{analysisCategories[0]?.earned.toFixed(1)}</text>
                          <text x="360" y="130" textAnchor="start" fontWeight="600">{analysisCategories[1]?.name}</text>
                          <text x="360" y="145" textAnchor="start" fontWeight="700">{analysisCategories[1]?.earned.toFixed(1)}</text>
                          <text x="230" y="252" textAnchor="middle" fontWeight="600">{analysisCategories[2]?.name}</text>
                          <text x="230" y="266" textAnchor="middle" fontWeight="700">{analysisCategories[2]?.earned.toFixed(1)}</text>
                          <text x="100" y="130" textAnchor="end" fontWeight="600">{analysisCategories[3]?.name}</text>
                          <text x="100" y="145" textAnchor="end" fontWeight="700">{analysisCategories[3]?.earned.toFixed(1)}</text>
                        </svg></div>;
                      })()}
                    </div>}
                    <div className="wb-subresults-ranking-box">
                      <h3 className="wb-subresults-ranking-title">เรียงจากพาร์ทที่ทำได้ดีที่สุด → ควรพัฒนา</h3>
                      <div className="wb-subresults-ranking-list">
                        {[...analysisCategories].sort((left, right) => right.pct - left.pct).map((category, rank) => <div key={category.id} className="wb-subresults-ranking-item">
                          <div className="wb-subresults-ranking-item-head"><span className="wb-subresults-ranking-item-name">{rank + 1}. {category.name}</span><span className="wb-subresults-ranking-item-score"><strong>{category.earned.toFixed(1)}</strong> /{weighted ? category.maximum : category.maximum.toFixed(0)}</span></div>
                          <div className="wb-subresults-ranking-bar"><div className="wb-subresults-ranking-bar-fill" style={{ width: `${category.pct}%`, background: "linear-gradient(90deg, #0369a1 0%, #38bdf8 100%)" }} /></div>
                        </div>)}
                      </div>
                    </div>
                  </div>
                </section>}
              </div>
            </section>
          );
        })}

        {!isLiveWebbApi() && (
        <>
        {/* ========================================================================= */}
        {/* PAGE 2: ข้อมูลทั้งหมดจากหน้า view=subresults&part=tgat1                      */}
        {/* ========================================================================= */}
        <section className="wb-print-sheet" id="wb-print-page-2">
          {/* Header */}
          <div className="wb-print-header">
            <div className="wb-print-brand">
              <div className="wb-print-logo-box" style={{ background: firstPart?.color || "#006ab5" }}>
                {firstPart?.id ? firstPart.id.toUpperCase().slice(0, 5) : "TGAT"}
              </div>
              <div>
                <h2 className="wb-print-title">{firstPart?.name || resolvedSubjectTitle}</h2>
                <p className="wb-print-subtitle">รายงานผลคะแนนและการแจกแจงรายข้อ 1–{realQuestionsList.length} (ชุด {resolvedSetName})</p>
              </div>
            </div>
            <div className="wb-print-doc-meta">
              <span className="wb-print-page-badge">หน้าที่ 2 จาก {totalPages}</span>
              <p className="wb-print-ref">ผู้สอบ: {student.name || "สมชาย ศิริกุล"}</p>
            </div>
          </div>

          {/* Header Score Strip */}
          <div className="wb-print-subresults-head-banner" style={{ background: firstPart?.color || "#006ab5" }}>
            <div>
              <span className="wb-print-head-pill">{firstPart?.name || resolvedSubjectTitle}</span>
              <h3 className="wb-print-head-title">{firstPart?.desc || firstPart?.name || resolvedSubjectTitle}</h3>
              <p className="wb-print-head-meta">· ถูก {correctQuestionsCount} · ผิด {wrongQuestionsCount} · ทั้งหมด {realQuestionsList.length} ข้อ</p>
            </div>
            <div className="wb-print-head-scorebox">
              <strong>{firstPartScoreText}</strong>
              <span>/{firstPartMaxScore}</span>
            </div>
          </div>

          {/* Skills Breakdown */}
          {realQuestionsList.length >= 60 ? (
            <div className="wb-print-card">
              <h3 className="wb-print-section-title">จำแนกตามทักษะ (Skill Breakdown)</h3>
              <div className="wb-print-2col">
                <div className="wb-print-skill-card">
                  <div className="wb-print-skill-head">
                    <strong>Speaking Skill</strong>
                    <span className="wb-print-skill-score" style={{ color: firstPart?.color || "#006ab5" }}>
                      {speakingEarned.toFixed(1)}/50
                    </span>
                  </div>
                  <div className="wb-print-bar-bg">
                    <div className="wb-print-bar-fill" style={{ width: `${Math.min(100, Math.max(0, (speakingEarned / 50) * 100))}%`, background: firstPart?.color || "#006ab5" }} />
                  </div>
                  <div className="wb-print-skill-meta">ข้อ 1–30 · ถูก {speakingCorrect} ข้อ · ผิด {speakingList.length - speakingCorrect} ข้อ</div>
                </div>

                <div className="wb-print-skill-card">
                  <div className="wb-print-skill-head">
                    <strong>Reading Skill</strong>
                    <span className="wb-print-skill-score" style={{ color: firstPart?.color || "#006ab5" }}>
                      {readingEarned.toFixed(1)}/50
                    </span>
                  </div>
                  <div className="wb-print-bar-bg">
                    <div className="wb-print-bar-fill" style={{ width: `${Math.min(100, Math.max(0, (readingEarned / 50) * 100))}%`, background: firstPart?.color || "#006ab5" }} />
                  </div>
                  <div className="wb-print-skill-meta">ข้อ 31–60 · ถูก {readingCorrect} ข้อ · ผิด {readingList.length - readingCorrect} ข้อ</div>
                </div>
              </div>
            </div>
          ) : hasRealQuestions ? (
            <div className="wb-print-card">
              <h3 className="wb-print-section-title">สรุปภาพรวมการทำข้อสอบ</h3>
              <div className="wb-print-2col">
                <div className="wb-print-skill-card">
                  <div className="wb-print-skill-head">
                    <strong>ความถูกต้อง (Accuracy)</strong>
                    <span className="wb-print-skill-score" style={{ color: firstPart?.color || "#006ab5" }}>
                      {realQuestionsList.length > 0 ? ((correctQuestionsCount / realQuestionsList.length) * 100).toFixed(1) : 0}%
                    </span>
                  </div>
                  <div className="wb-print-bar-bg">
                    <div className="wb-print-bar-fill" style={{ width: `${realQuestionsList.length > 0 ? (correctQuestionsCount / realQuestionsList.length) * 100 : 0}%`, background: firstPart?.color || "#006ab5" }} />
                  </div>
                  <div className="wb-print-skill-meta">ถูก {correctQuestionsCount} จาก {realQuestionsList.length} ข้อ</div>
                </div>

                <div className="wb-print-skill-card">
                  <div className="wb-print-skill-head">
                    <strong>สัดส่วนคะแนนที่ได้</strong>
                    <span className="wb-print-skill-score" style={{ color: firstPart?.color || "#006ab5" }}>
                      {firstPartScoreText}/{firstPartMaxScore}
                    </span>
                  </div>
                  <div className="wb-print-bar-bg">
                    <div className="wb-print-bar-fill" style={{ width: `${Math.min(100, Math.max(0, (displayScore / firstPartMaxScore) * 100))}%`, background: firstPart?.color || "#006ab5" }} />
                  </div>
                  <div className="wb-print-skill-meta">คะแนนเต็ม {firstPartMaxScore} คะแนน</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="wb-print-card">
              <h3 className="wb-print-section-title">จำแนกตามทักษะ (Skill Breakdown)</h3>
              <div className="wb-print-2col">
                <div className="wb-print-skill-card">
                  <div className="wb-print-skill-head">
                    <strong>Speaking Skill</strong>
                    <span className="wb-print-skill-score" style={{ color: "#006ab5" }}>31.7/50</span>
                  </div>
                  <div className="wb-print-bar-bg">
                    <div className="wb-print-bar-fill" style={{ width: "63.4%", background: "#006ab5" }} />
                  </div>
                  <div className="wb-print-skill-meta">ข้อ 1–30 · ถูก 19 ข้อ · ผิด 11 ข้อ</div>
                </div>

                <div className="wb-print-skill-card">
                  <div className="wb-print-skill-head">
                    <strong>Reading Skill</strong>
                    <span className="wb-print-skill-score" style={{ color: "#006ab5" }}>29/50</span>
                  </div>
                  <div className="wb-print-bar-bg">
                    <div className="wb-print-bar-fill" style={{ width: "58%", background: "#006ab5" }} />
                  </div>
                  <div className="wb-print-skill-meta">ข้อ 31–60 · ถูก 17 ข้อ · ผิด 13 ข้อ</div>
                </div>
              </div>
            </div>
          )}

          {/* Question-by-Question Diagnostics */}
          <div className="wb-print-card" style={{ flex: 1 }}>
            <h3 className="wb-print-section-title">ตารางแจกแจงรายข้อ 1–{realQuestionsList.length}</h3>
            <div className={realQuestionsList.length > 60 ? "wb-print-grid-8" : "wb-print-grid-6"}>
              {realQuestionsList.map((q) => (
                <div
                  key={q.no}
                  className={`wb-print-q-cell ${q.correct ? "is-correct" : "is-wrong"}`}
                >
                  <span className="wb-print-q-no">{q.no}.</span>
                  <span className="wb-print-q-ans">{q.ans}</span>
                  <span className="wb-print-q-mark">{q.correct ? "✓" : "✗"}</span>
                  <span className="wb-print-q-score">{q.score}</span>
                </div>
              ))}
              {realQuestionsList.length === 0 && <p role="status">ไม่มีข้อมูลคำตอบรายข้อในผลสอบนี้</p>}
            </div>
          </div>

          {/* Footer */}
          <div className="wb-print-footer">
            <span>{firstPart?.name || resolvedSubjectTitle} · ข้อมูลจากระบบวิเคราะห์ผลสอบฉบับสมบูรณ์</span>
            <span>หน้าที่ 2 จาก {totalPages}</span>
          </div>
        </section>

        {!isSinglePart && !isLiveWebbApi() && (
          <>
            {/* ========================================================================= */}
            {/* PAGE 3: ข้อมูลทั้งหมดจากหน้า view=subresults&part=tgat2                      */}
            {/* ========================================================================= */}
        <section className="wb-print-sheet" id="wb-print-page-3">
          {/* Header */}
          <div className="wb-print-header">
            <div className="wb-print-brand">
              <div className="wb-print-logo-box" style={{ background: "#ff6638" }}>92</div>
              <div>
                <h2 className="wb-print-title">TGAT2 · 92 การคิดอย่างมีเหตุผล (Critical & Logical Thinking)</h2>
                <p className="wb-print-subtitle">รายงานผลคะแนนและการแจกแจงรายข้อ 1–80 (view=subresults&part=tgat2)</p>
              </div>
            </div>
            <div className="wb-print-doc-meta">
              <span className="wb-print-page-badge">หน้าที่ 3 จาก 4</span>
              <p className="wb-print-ref">ผู้สอบ: {student.name || "สมชาย ศิริกุล"}</p>
            </div>
          </div>

          {/* Header Score Strip (ตรงตาม Mockup) */}
          <div className="wb-print-subresults-head-banner" style={{ background: "#ff6638" }}>
            <div>
              <span className="wb-print-head-pill">TGAT2 · 92</span>
              <h3 className="wb-print-head-title">การคิดอย่างมีเหตุผล (Critical & Logical Thinking)</h3>
              <p className="wb-print-head-meta">· ถูก 54 · ผิด 14 · 80 ข้อ</p>
            </div>
            <div className="wb-print-head-scorebox">
              <strong>67.4</strong>
              <span>/100</span>
            </div>
          </div>

          {/* 4 Skills Breakdown (ตรงตาม examPartReports.tgat2) */}
          <div className="wb-print-card">
            <h3 className="wb-print-section-title">จำแนกตาม 4 ด้านการคิดอย่างมีเหตุผล</h3>
            <div className="wb-print-2col">
              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>1. ความสามารถทางภาษา</strong>
                  <span className="wb-print-skill-score" style={{ color: "#ff6638" }}>15/20</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "75%", background: "#ff6638" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 1–20 · ถูก 13 ข้อ · ผิด 7 ข้อ</div>
              </div>

              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>2. ความสามารถทางตัวเลข</strong>
                  <span className="wb-print-skill-score" style={{ color: "#ff6638" }}>14/20</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "70%", background: "#ff6638" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 21–40 · ถูก 14 ข้อ · ผิด 6 ข้อ</div>
              </div>

              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>3. ความสามารถทางมิติสัมพันธ์</strong>
                  <span className="wb-print-skill-score" style={{ color: "#ff6638" }}>14/20</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "70%", background: "#ff6638" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 41–60 · ถูก 14 ข้อ · ผิด 6 ข้อ</div>
              </div>

              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>4. ความสามารถทางเหตุผล</strong>
                  <span className="wb-print-skill-score" style={{ color: "#ff6638" }}>13/20</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "65%", background: "#ff6638" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 61–80 · ถูก 13 ข้อ · ผิด 7 ข้อ</div>
              </div>
            </div>
          </div>

          {/* Question-by-Question Diagnostics (1-80) ตรงตาม Mockup getSubResultQuestions */}
          <div className="wb-print-card" style={{ flex: 1 }}>
            <h3 className="wb-print-section-title">ตารางแจกแจงรายข้อ 1–80 (จำแนกตามทักษะ 4 ด้าน)</h3>
            <div className="wb-print-grid-8">
              {tgat2AllQuestions.map((q) => (
                <div
                  key={String(q.no)}
                  className={`wb-print-q-cell ${q.correct ? "is-correct" : "is-wrong"}`}
                >
                  <span className="wb-print-q-no">{q.no}.</span>
                  <span className="wb-print-q-ans">{q.ans}</span>
                  <span className="wb-print-q-mark">{q.correct ? "✓" : "✗"}</span>
                  <span className="wb-print-q-score">{q.score}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="wb-print-footer">
            <span>TGAT2 (92) การคิดอย่างมีเหตุผล · ข้อมูลจาก Mockup view=subresults&part=tgat2</span>
            <span>หน้าที่ 3 จาก 4</span>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* PAGE 4: ข้อมูลทั้งหมดจากหน้า view=subresults&part=tgat3                      */}
        {/* ========================================================================= */}
        <section className="wb-print-sheet" id="wb-print-page-4">
          {/* Header */}
          <div className="wb-print-header">
            <div className="wb-print-brand">
              <div className="wb-print-logo-box" style={{ background: "#3b66ff" }}>93</div>
              <div>
                <h2 className="wb-print-title">TGAT3 · 93 สมรรถนะการทำงาน (Future Workforce Competency)</h2>
                <p className="wb-print-subtitle">รายงานผลคะแนนและการแจกแจงรายข้อ 1–60 (view=subresults&part=tgat3)</p>
              </div>
            </div>
            <div className="wb-print-doc-meta">
              <span className="wb-print-page-badge">หน้าที่ 4 จาก 4</span>
              <p className="wb-print-ref">สิ้นสุดเอกสาร</p>
            </div>
          </div>

          {/* Header Score Strip (ตรงตาม Mockup) */}
          <div className="wb-print-subresults-head-banner" style={{ background: "#3b66ff" }}>
            <div>
              <span className="wb-print-head-pill">TGAT3 · 93</span>
              <h3 className="wb-print-head-title">สมรรถนะการทำงาน (Future Workforce Competency)</h3>
              <p className="wb-print-head-meta">· ถูก 41 · ผิด 19 · 60 ข้อ</p>
            </div>
            <div className="wb-print-head-scorebox">
              <strong>54.6</strong>
              <span>/100</span>
            </div>
          </div>

          {/* 4 Competency Domains Breakdown (ตรงตาม examPartReports.tgat3 เป๊ะ!) */}
          <div className="wb-print-card">
            <h3 className="wb-print-section-title">จำแนกตาม 4 ด้านสมรรถนะการทำงาน</h3>
            <div className="wb-print-2col">
              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>1. การสร้างคุณค่าและนวัตกรรม</strong>
                  <span className="wb-print-skill-score" style={{ color: "#3b66ff" }}>15.42/25</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "61.68%", background: "#3b66ff" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 1–15 · ถูก 9.25 ข้อ · ผิด 9.58 ข้อ</div>
              </div>

              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>2. การแก้ไขปัญหาที่ซับซ้อน</strong>
                  <span className="wb-print-skill-score" style={{ color: "#3b66ff" }}>7.50/25</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "30.0%", background: "#3b66ff" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 16–30 · ถูก 4.5 ข้อ · ผิด 10.5 ข้อ</div>
              </div>

              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>3. การบริหารจัดการอารมณ์</strong>
                  <span className="wb-print-skill-score" style={{ color: "#3b66ff" }}>15/25</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "60.0%", background: "#3b66ff" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 31–45 · ถูก 9 ข้อ · ผิด 6 ข้อ</div>
              </div>

              <div className="wb-print-skill-card">
                <div className="wb-print-skill-head">
                  <strong>4. การเป็นพลเมืองที่มีส่วนร่วมของสังคม</strong>
                  <span className="wb-print-skill-score" style={{ color: "#3b66ff" }}>16.67/25</span>
                </div>
                <div className="wb-print-bar-bg">
                  <div className="wb-print-bar-fill" style={{ width: "66.68%", background: "#3b66ff" }} />
                </div>
                <div className="wb-print-skill-meta">ข้อ 46–60 · ถูก 10 ข้อ · ผิด 5 ข้อ</div>
              </div>
            </div>
          </div>

          {/* Question-by-Question Diagnostics (1-60) ตรงตาม TGAT3 Mockup (ข้อเดี่ยว ข้อเชื่อมโยง ข้อหลายข้อ) */}
          <div className="wb-print-card" style={{ flex: 1 }}>
            <h3 className="wb-print-section-title">ตารางแจกแจงรายข้อ 1–60 (สมรรถนะการทำงาน 4 ด้าน)</h3>
            <div className="wb-print-grid-6">
              {tgat3AllQuestions.map((q, idx) => {
                const isIncorrect = q.isWrong || q.score === "0.00" || q.badge === "cross" || q.badge === "0";
                return (
                  <div
                    key={`${q.no}-${idx}`}
                    className={`wb-print-q-cell ${isIncorrect ? "is-wrong" : "is-correct"}`}
                  >
                    <span className="wb-print-q-no">{q.no}.</span>
                    <span className="wb-print-q-ans">{q.ans}</span>
                    <span className="wb-print-q-mark">
                      {q.badge === "double-check" ? "✓✓" : q.badge === "cross" || isIncorrect ? "✗" : q.badge ? q.badge : "✓"}
                    </span>
                    <span className="wb-print-q-score">{q.score}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="wb-print-footer">
            <span>TGAT3 (93) สมรรถนะการทำงาน · ข้อมูลจาก Mockup view=subresults&part=tgat3</span>
            <span>หน้าที่ 4 จาก 4 (สิ้นสุดเอกสาร)</span>
          </div>
        </section>
        </>
      )}
        </>
        )}

        {/* Global Print Stylesheet */}
        <style jsx global>{`
          .wb-report-sheet {
            justify-content: flex-start !important;
            gap: 3.5mm;
            color: #1f2937 !important;
            font-size: 9.5px !important;
          }

          .wb-report-footer { display: flex; justify-content: space-between; gap: 4mm; border-top: 1px solid #dbe5eb; padding-top: 2mm; color: #64748b; font-size: 8px; }

          @media screen {
            #wb-print-container {
              display: none !important;
            }
          }

          @media print {
            @page {
              size: A4 portrait;
              margin: 8mm 10mm;
            }

            @page wb-live-report {
              @bottom-left {
                content: "อ้างอิง Version ที่ใช้สอบ";
                padding-left: 6mm;
                color: #64748b;
                font: 8px sans-serif;
              }
              @bottom-right {
                content: "หน้า " counter(page) " / " counter(pages);
                padding-right: 6mm;
                color: #64748b;
                font: 8px sans-serif;
              }
            }

            *, *::before, *::after {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
              box-sizing: border-box !important;
            }

            html, body {
              background: #ffffff !important;
              color: #0f172a !important;
              margin: 0 !important;
              padding: 0 !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Thai", sans-serif !important;
              font-size: 11px !important;
              line-height: 1.4 !important;
            }

            /* Hide everything on the web page except the printable report */
            body > *:not(#wb-print-container) {
              display: none !important;
            }

            #wb-print-container {
              display: block !important;
              position: static !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
            }

            .wb-live-print-report { page: wb-live-report; }

            /* Overview and legacy sheets use the fixed A4 layout. */
            .wb-print-sheet {
              width: 100% !important;
              max-width: 190mm !important;
              height: 278mm !important;
              max-height: 278mm !important;
              min-height: 278mm !important;
              margin: 0 auto !important;
              padding: 4mm 6mm !important;
              background: #ffffff !important;
              color: #0f172a !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-between !important;
              page-break-after: always !important;
              break-after: page !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              overflow: hidden !important;
            }

            .wb-print-sheet.wb-report-sheet {
              justify-content: flex-start !important;
              gap: 5mm !important;
            }

            .wb-report-sheet .wb-report-footer {
              margin-top: auto;
            }

            .wb-print-sheet.wb-report-detail-sheet {
              display: block !important;
              height: auto !important;
              max-height: none !important;
              min-height: 0 !important;
              break-inside: auto !important;
              overflow: visible !important;
            }

            .wb-report-overview-sheet .wb-detail-exam-head { padding: 4mm; }
            .wb-report-overview-sheet .wb-detail-exam-head > div { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 2mm; }
            .wb-report-overview-sheet .wb-detail-exam-head article { padding: 2mm; overflow-wrap: anywhere; }
            .wb-report-overview-sheet .wb-detail-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 3mm; }
            .wb-report-overview-sheet .wb-dashboard-card,
            .wb-report-overview-sheet .wb-detail-rank { padding: 4mm; box-shadow: none; }
            .wb-report-overview-sheet .wb-detail-columns dl { grid-template-columns: auto minmax(0, 1fr); gap: 2mm; font-size: 11px; }
            .wb-report-overview-sheet .wb-detail-columns dd { overflow-wrap: anywhere; }
            .wb-report-overview-sheet .wb-detail-rank h2 a {
              display: inline-flex;
              align-items: center;
              gap: 4px;
              border-radius: 99px;
              padding: 1.5mm 2.5mm;
              background: white;
              color: #111;
              font-size: 10px;
              text-decoration: none;
            }
            .wb-report-overview-sheet .wb-detail-rank h2 a svg { width: 12px; height: 12px; }
            .wb-report-overview-sheet .wb-score-detail-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2mm; }
            .wb-report-overview-sheet .wb-score-detail-grid article {
              display: flex;
              flex-direction: column;
              gap: 2mm;
              padding: 3mm;
            }
            .wb-report-overview-sheet .wb-score-detail-grid article h3 {
              margin: 0;
              font-size: 10px;
              overflow-wrap: anywhere;
            }
            .wb-report-overview-sheet .wb-score-detail-grid article h3 i { flex: none; }
            .wb-report-overview-sheet .wb-score-detail-grid article > a {
              margin-top: auto;
              border-radius: 99px;
              padding: 1.5mm 2mm;
              color: white;
              font-size: 10px;
              text-align: center;
              text-decoration: none;
            }

            .wb-report-detail-sheet .wb-subresults-page { display: block; }
            .wb-report-detail-sheet .wb-subresults-header { min-height: 0; margin-bottom: 3mm; padding: 4mm 5mm; border-radius: 3mm; box-shadow: none; break-after: avoid; }
            .wb-report-detail-sheet .wb-subresults-title { font-size: 15px; }
            .wb-report-detail-sheet .wb-subresults-score-num strong { font-size: 22px; }
            .wb-report-detail-sheet .wb-subresults-score-num span { font-size: 11px; }
            .wb-report-detail-sheet .wb-subresults-meta-desktop { font-size: 8px; }
            .wb-report-detail-sheet .wb-subresults-grid { gap: 3mm; }
            .wb-report-detail-sheet .wb-subresults-grid:not(.is-1-skills) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .wb-report-detail-sheet .wb-subresults-card { border-radius: 2.5mm; box-shadow: none; overflow: visible; break-inside: avoid-page; }
            .wb-report-detail-sheet .wb-subresults-card-header { padding: 2.5mm; gap: 1.5mm; break-inside: avoid; break-after: avoid; }
            .wb-report-detail-sheet .wb-subresults-card-name { font-size: 10px; white-space: normal; }
            .wb-report-detail-sheet .wb-subresults-count-text,
            .wb-report-detail-sheet .wb-subresults-skill-badges { font-size: 8px; }
            .wb-report-detail-sheet .wb-subresults-card-score strong { font-size: 12px; }
            .wb-report-detail-sheet .wb-subresults-card-score span { font-size: 8px; }
            .wb-report-detail-sheet .wb-subresults-table-wrap { padding: 0 2mm 2mm; }
            .wb-report-detail-sheet .wb-subresults-table { margin-top: 1mm; font-size: 8px; }
            .wb-report-detail-sheet .wb-subresults-table th,
            .wb-report-detail-sheet .wb-subresults-table td { padding: 1.2mm 1mm; font-size: 8px; overflow-wrap: anywhere; }
            .wb-report-detail-sheet .wb-subresults-table tr { break-inside: avoid; }
            .wb-report-detail-sheet .wb-score-val { font-size: 8px; }
            .wb-report-detail-sheet .wb-subresults-radar-section { padding: 4mm; gap: 3mm; box-shadow: none; }
            .wb-report-detail-sheet .wb-subresults-radar-header h2 { font-size: 13px; }
            .wb-report-detail-sheet .wb-subresults-radar-header p { font-size: 9px; }
            .wb-report-detail-sheet .wb-subresults-radar-layout { gap: 4mm; }
            .wb-report-detail-sheet .wb-subresults-radar-chart-box { min-height: 70mm; padding: 3mm; }
            .wb-report-detail-sheet .wb-subresults-ranking-title { font-size: 11px; }
            .wb-report-detail-sheet .wb-subresults-ranking-item-head { font-size: 9px; }

            .wb-print-sheet:last-of-type {
              page-break-after: auto !important;
              break-after: auto !important;
            }

            /* Header */
            .wb-print-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 2px solid #0f172a;
              padding-bottom: 6px;
              margin-bottom: 8px;
            }

            .wb-print-brand {
              display: flex;
              align-items: center;
              gap: 8px;
            }

            .wb-print-logo-box {
              width: 36px;
              height: 36px;
              border-radius: 6px;
              background: #211d4f;
              color: #ffffff;
              display: flex;
              align-items: center;
              justify-content: center;
              font-weight: 900;
              font-size: 13px;
              letter-spacing: -0.5px;
            }

            .wb-print-title {
              font-size: 13.5px;
              font-weight: 800;
              margin: 0;
              color: #0f172a;
              letter-spacing: -0.2px;
            }

            .wb-print-subtitle {
              font-size: 9.5px;
              color: #64748b;
              margin: 1px 0 0;
            }

            .wb-print-doc-meta {
              text-align: right;
            }

            .wb-print-page-badge {
              display: inline-block;
              background: #f1f5f9;
              border: 1px solid #cbd5e1;
              padding: 2px 8px;
              border-radius: 4px;
              font-size: 9.5px;
              font-weight: 700;
              color: #334155;
            }

            .wb-print-ref {
              font-size: 9px;
              color: #64748b;
              font-weight: 600;
              margin: 2px 0 0;
            }

            /* Specs Bar */
            .wb-print-specs-bar {
              display: grid;
              grid-template-columns: repeat(5, 1fr);
              gap: 6px;
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              padding: 6px 10px;
              margin-bottom: 8px;
            }

            .wb-print-spec-item {
              display: flex;
              flex-direction: column;
            }

            .wb-print-spec-item span {
              font-size: 8.5px;
              color: #64748b;
              font-weight: 600;
            }

            .wb-print-spec-item strong {
              font-size: 11px;
              color: #0f172a;
              font-weight: 800;
            }

            /* Cards */
            .wb-print-card {
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              background: #ffffff;
              padding: 8px 10px;
              margin-bottom: 6px;
            }

            .wb-print-section-title {
              font-size: 11px;
              font-weight: 800;
              color: #0f172a;
              margin: 0 0 6px;
            }

            /* DL in Student Info */
            .wb-print-dl {
              margin: 0;
              display: grid;
              grid-template-columns: 1fr;
              gap: 4px;
              font-size: 10px;
            }

            .wb-print-dl > div {
              display: flex;
              justify-content: space-between;
              border-bottom: 1px dashed #f1f5f9;
              padding-bottom: 2px;
            }

            .wb-print-dl dt {
              color: #64748b;
              font-weight: 600;
            }

            .wb-print-dl dd {
              margin: 0;
              color: #0f172a;
              text-align: right;
            }

            /* Rank Card */
            .wb-print-rank-card {
              background: #fdfefe;
              border-color: #cbd5e1;
            }

            .wb-print-rank-body {
              display: flex;
              align-items: center;
              gap: 12px;
              margin-top: 4px;
            }

            .wb-print-rank-scorebox {
              background: #eff6ff;
              border: 1px solid #bfdbfe;
              border-radius: 6px;
              padding: 8px 12px;
              text-align: center;
              flex-shrink: 0;
            }

            .wb-print-rank-scorebox span {
              font-size: 9px;
              font-weight: 700;
              color: #1e40af;
              display: block;
            }

            .wb-print-rank-scorebox b {
              font-size: 20px;
              font-weight: 900;
              color: #1e3a8a;
              line-height: 1.1;
            }

            .wb-print-rank-scorebox b small {
              font-size: 10px;
              font-weight: 600;
              color: #60a5fa;
            }

            .wb-print-rank-placebox {
              flex: 1;
            }

            .wb-print-label {
              font-size: 9px;
              color: #64748b;
              font-weight: 600;
            }

            .wb-print-rank-num {
              font-size: 16px;
              font-weight: 900;
              color: #0f172a;
            }

            .wb-print-rank-num small {
              font-size: 11px;
              font-weight: 600;
              color: #64748b;
            }

            .wb-print-rank-note {
              display: block;
              font-size: 8.5px;
              color: #94a3b8;
              margin-top: 2px;
            }

            /* Total Score Card */
            .wb-print-total-card {
              background: #f8fafc;
              border-color: #cbd5e1;
            }

            .wb-print-total-head {
              display: flex;
              justify-content: space-between;
              font-size: 11px;
              font-weight: 800;
              margin-bottom: 4px;
            }

            .wb-print-total-score {
              color: #2563eb;
              font-size: 13px;
            }

            .wb-print-scale-labels {
              display: flex;
              justify-content: space-between;
              font-size: 8.5px;
              color: #64748b;
              margin-top: 2px;
            }

            /* 3 Parts Grid */
            .wb-print-parts-grid {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 8px;
            }

            .wb-print-part-box {
              border: 1px solid #e2e8f0;
              border-left-width: 4px;
              border-radius: 6px;
              padding: 6px 8px;
              background: #ffffff;
            }

            .wb-print-part-title-row {
              display: flex;
              justify-content: space-between;
              font-size: 9.5px;
              font-weight: 700;
              margin-bottom: 4px;
            }

            .wb-print-part-desc {
              display: block;
              font-size: 8.5px;
              color: #64748b;
              margin-top: 3px;
            }

            /* Banner on Subresults Pages (TGAT1, TGAT2, TGAT3) */
            .wb-print-subresults-head-banner {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 8px 12px;
              border-radius: 6px;
              color: #ffffff;
              margin-bottom: 8px;
            }

            .wb-print-head-pill {
              display: inline-block;
              background: rgba(255, 255, 255, 0.25);
              padding: 1px 6px;
              border-radius: 9999px;
              font-size: 9px;
              font-weight: 700;
              margin-bottom: 2px;
            }

            .wb-print-head-title {
              font-size: 13px;
              font-weight: 800;
              margin: 0;
              line-height: 1.2;
            }

            .wb-print-head-meta {
              font-size: 9.5px;
              margin: 2px 0 0;
              opacity: 0.9;
            }

            .wb-print-head-scorebox {
              text-align: right;
            }

            .wb-print-head-scorebox strong {
              font-size: 26px;
              font-weight: 900;
              line-height: 1;
            }

            .wb-print-head-scorebox span {
              font-size: 11px;
              opacity: 0.85;
            }

            /* Skill Cards */
            .wb-print-skill-card {
              border: 1px solid #e2e8f0;
              border-radius: 6px;
              padding: 5px 8px;
              background: #ffffff;
            }

            .wb-print-skill-head {
              display: flex;
              justify-content: space-between;
              font-size: 9.5px;
              font-weight: 700;
              color: #0f172a;
              margin-bottom: 3px;
            }

            .wb-print-skill-score {
              font-weight: 800;
            }

            .wb-print-skill-meta {
              font-size: 8.5px;
              color: #64748b;
              margin-top: 3px;
            }

            /* 2 Columns */
            .wb-print-2col {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 8px;
              margin-bottom: 6px;
            }

            /* Bars */
            .wb-print-bar-bg {
              width: 100%;
              height: 6px;
              background: #e2e8f0;
              border-radius: 9999px;
              overflow: hidden;
            }

            .wb-print-bar-fill {
              height: 100%;
              border-radius: 9999px;
            }

            /* Diagnostic Grids */
            .wb-print-grid-6 {
              display: grid;
              grid-template-columns: repeat(6, 1fr);
              gap: 2.5px;
            }

            .wb-print-grid-8 {
              display: grid;
              grid-template-columns: repeat(8, 1fr);
              gap: 2px;
            }

            .wb-print-q-cell {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 2px 4px;
              border-radius: 3px;
              font-size: 8.5px;
              border: 1px solid #e2e8f0;
            }

            .wb-print-q-cell.is-correct {
              background: #ecfdf5;
              border-color: #a7f3d0;
              color: #065f46;
            }

            .wb-print-q-cell.is-wrong {
              background: #fff1f2;
              border-color: #fecdd3;
              color: #9f1239;
            }

            .wb-print-q-no {
              font-weight: 700;
            }

            .wb-print-q-ans {
              font-weight: 600;
              font-size: 8px;
              color: #475569;
            }

            .wb-print-q-mark {
              font-weight: 900;
              font-size: 9px;
            }

            .wb-print-q-score {
              font-size: 8px;
              opacity: 0.8;
            }

            /* Footers */
            .wb-print-footer {
              display: flex;
              justify-content: space-between;
              border-top: 1px solid #cbd5e1;
              padding-top: 4px;
              margin-top: 4px;
              font-size: 8.5px;
              color: #64748b;
            }
          }
        `}</style>
      </div>
    </WebBModalPortal>
  );
}
