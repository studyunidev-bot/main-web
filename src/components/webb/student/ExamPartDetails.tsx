"use client";

import { useEffect, useState } from "react";
import { LuArrowLeft, LuChevronDown, LuChevronUp } from "react-icons/lu";
import { countTgat3ResultQuestions, formatResultAnswer, isTgat3ResultPart, RESULT_PART_COLORS, type PreviewQuestionScore, type WeightedResultPart } from "./result-types";
import type { LiveStudentResult } from "./StudentResults";
import { selectStudentResult } from "./student-results-state";

function SubResultCheckIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="18" height="18" rx="4" fill="#22c55e" />
      <path
        d="M5 9.2L7.6 11.8L13 6.4"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SubResultCrossIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="#ef4444"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ExamPartDetails({
  partId,
  resultId,
  productName,
  score,
  previewQuestionScores,
  partResult,
  countUnansweredAsWrong = true,
  onBack,
  backLabel = "กลับใบวิเคราะห์รวม",
}: {
  partId: string;
  resultId?: string;
  productName?: string;
  score?: number | null;
  previewQuestionScores?: PreviewQuestionScore[];
  partResult?: WeightedResultPart & { score: number; maxScore?: number };
  countUnansweredAsWrong?: boolean;
  onBack: () => void;
  backLabel?: string;
}) {
  const [livePart, setLivePart] = useState<(LiveStudentResult["parts"][number] & { headerColor: string }) | null>(null);
  const [liveLoadState, setLiveLoadState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [openSkills, setOpenSkills] = useState<Record<string, boolean>>({});
  const isPreview = previewQuestionScores !== undefined;

  useEffect(() => {
    if (isPreview) return;
    const controller = new AbortController();
    setLivePart(null);
    setLiveLoadState("loading");
    setOpenSkills({});
    const url = resultId
      ? `/api/webb/student/results?result=${encodeURIComponent(resultId)}`
      : "/api/webb/student/results";
    void fetch(url, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload?.ok || !Array.isArray(payload.data)) throw new Error("Unable to load the exam result");
        const result = selectStudentResult<LiveStudentResult>(payload.data, resultId);
        const partIndex = result?.parts.findIndex((row) => row.partId === partId) ?? -1;
        const part = result?.parts[partIndex];
        if (!controller.signal.aborted) {
          setLivePart(part ? { ...part, headerColor: RESULT_PART_COLORS[partIndex % RESULT_PART_COLORS.length] } : null);
          setLiveLoadState(part?.questions?.length ? "ready" : "empty");
        }
      })
      .catch(() => { if (!controller.signal.aborted) setLiveLoadState("error"); });
    return () => controller.abort();
  }, [isPreview, partId, resultId]);

  const activeQuestions = (previewQuestionScores ?? livePart?.questions ?? []).map((question) => ({
    ...question,
    answer: formatResultAnswer(question.answer) ?? "—",
  }));
  const state = isPreview ? (activeQuestions.length > 0 ? "ready" : "empty") : liveLoadState;
  if (state !== "ready") {
    const loading = state === "loading";
    const failed = state === "error";
    return (
      <div className="wb-dashboard-view wb-detail-view">
        <div className="wb-subresults-top">
          <button type="button" className="wb-subresults-back-btn" onClick={onBack}>
            <LuArrowLeft size={20} aria-hidden="true" />
            <span>{backLabel}</span>
          </button>
        </div>
        <section className="wb-dashboard-card">
          <h2>{loading ? "กำลังโหลดรายละเอียดผลสอบ" : failed ? "โหลดผลสอบไม่สำเร็จ" : "ไม่มีรายละเอียดรายข้อ"}</h2>
          <p role={failed ? "alert" : "status"}>
            {loading ? "กำลังโหลดรายละเอียดผลสอบ…" : failed ? "กรุณาลองใหม่" : "ไม่พบข้อมูลคำตอบรายข้อในผลสอบนี้"}
          </p>
        </section>
      </div>
    );
  }

  const hasAnswer = (question: PreviewQuestionScore) => question.answer !== "—";
  const isTgat3 = livePart !== null && isTgat3ResultPart(livePart);
  function countQuestions(questions: PreviewQuestionScore[]) {
    if (isTgat3) return countTgat3ResultQuestions(questions, countUnansweredAsWrong);
    const correct = questions.filter((question) => question.correct).length;
    const counted = countUnansweredAsWrong ? questions.length : questions.filter(hasAnswer).length;
    return { correct, wrong: counted - correct };
  }
  const rawEarned = activeQuestions.reduce((sum, question) => sum + question.earned, 0);
  const rawMax = activeQuestions.reduce((sum, question) => sum + question.maximum, 0);
  const resultScoring = partResult ?? livePart;
  const categoryScoring = resultScoring?.categoryScoring === true;
  const weightedCategories = categoryScoring ? resultScoring.categories ?? [] : [];
  const part = {
    title: livePart?.title || productName || "รายละเอียดรายข้อ",
    label: livePart?.partCode,
    color: "#0066a7",
    score: (categoryScoring ? resultScoring.score : score ?? livePart?.score ?? (rawMax > 0 ? rawEarned / rawMax * 100 : 0)).toFixed(1),
    maxScore: resultScoring?.maxScore ?? 100,
    ...countQuestions(activeQuestions),
    total: activeQuestions.length,
  };
  const showUnanswered = !isTgat3 && !countUnansweredAsWrong;
  const unansweredCount = showUnanswered ? part.total - activeQuestions.filter(hasAnswer).length : 0;
  const summary = `· ถูก ${part.correct} · ผิด ${part.wrong}${showUnanswered ? ` · ยังไม่ตอบ ${unansweredCount}` : ""} / ${part.total} ข้อ`;

  const grouped = new Map<string, { name: string; questions: PreviewQuestionScore[] }>(
    weightedCategories.map(({ categoryId, title }) => [categoryId, { name: title, questions: [] }]),
  );
  for (const question of activeQuestions) {
    const key = question.categoryId && (grouped.has(question.categoryId) || question.categoryTitle) ? question.categoryId : "";
    const group = grouped.get(key) ?? { name: question.categoryTitle || "ไม่ระบุหมวด", questions: [] };
    group.questions.push(question);
    grouped.set(key, group);
  }
  const dynamicSkills = [...grouped].filter(([, group]) => group.questions.length > 0).map(([id, group]) => {
    const weighted = weightedCategories.find((category) => category.categoryId === id);
    const earnedScore = weighted?.score ?? group.questions.reduce((sum, question) => sum + question.earned, 0);
    const maxScore = weighted?.maxScore ?? group.questions.reduce((sum, question) => sum + question.maximum, 0);
    const counts = countQuestions(group.questions);
    const fullCreditCount = isTgat3 && !categoryScoring ? group.questions.filter((question) => question.correct).length : counts.correct;
    return {
      id, ...group, earnedScore, maxScore, ...counts, fullCreditCount,
      pct: maxScore > 0 ? Math.min(100, Math.max(0, earnedScore / maxScore * 100)) : 0,
    };
  });
  const sortedSkills = [...dynamicSkills].sort((a, b) => b.pct - a.pct);
  const hasChart = dynamicSkills.length === 2 || dynamicSkills.length === 4;

  return (
    <div
      className="wb-dashboard-view wb-detail-view wb-subresults-page"
    >
      <div className="wb-subresults-top">
        <button
          type="button"
          className="wb-subresults-back-btn"
          onClick={onBack}
        >
          <LuArrowLeft size={20} />
          <span>{backLabel}</span>
        </button>
      </div>

      <header
        className="wb-subresults-header"
        style={{ background: livePart?.headerColor ?? part.color }}
      >
        <div className="wb-subresults-header-info">
          {part.label && <span className="wb-subresults-pill">{part.label}</span>}
          <h1 className="wb-subresults-title">
            {part.title}
          </h1>
          <div className="wb-subresults-meta-mobile">
            {summary}
          </div>
        </div>
        <div className="wb-subresults-header-score">
          <div className="wb-subresults-score-num">
            <strong>{part.score}</strong>
            <span>/{part.maxScore}</span>
          </div>
          <div className="wb-subresults-meta-desktop">
            {summary}
          </div>
        </div>
      </header>

      <div className={`wb-subresults-grid is-${dynamicSkills.length}-skills`}>
        {dynamicSkills.map((skill, skillIndex) => {
          const isOpen = openSkills[skill.id] ?? (skillIndex === 0);
          const toggleSkill = () => setOpenSkills((current) => ({ ...current, [skill.id]: !isOpen }));

          return (
            <div
              className={`wb-subresults-card ${isOpen ? "is-open" : "is-collapsed"}`}
              key={skill.id}
            >
              <div
                className="wb-subresults-card-header"
                onClick={toggleSkill}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleSkill();
                  }
                }}
                aria-expanded={isOpen}
                role="button"
                tabIndex={0}
              >
                {/* แถวบน: หัวข้อ */}
                <div className="wb-subresults-card-title-row">
                  <h3 className="wb-subresults-card-name" title={skill.name}>
                    {skill.name}
                  </h3>
                  <div className="wb-subresults-card-meta-right">
                    <span className="wb-subresults-count-text wb-count-desktop-2skills">
                      {skill.questions.length} ข้อ ·{" "}
                      {skill.maxScore.toFixed(1)} คะแนน
                    </span>
                    <span className="wb-subresults-chevron">
                      {isOpen ? (
                        <LuChevronUp size={20} />
                      ) : (
                        <LuChevronDown size={20} />
                      )}
                    </span>
                  </div>
                </div>

                {/* แถวล่าง: คะแนน และจำนวนข้อ */}
                <div className="wb-subresults-count-row">
                  <span className="wb-subresults-count-text">
                    {skill.questions.length} ข้อ ·{" "}
                    {skill.maxScore.toFixed(1)} คะแนน
                  </span>
                </div>

                {/* แถวสรุปผลและคะแนน */}
                <div className="wb-subresults-card-sub-row">
                  <div className="wb-subresults-skill-badges">
                    <span className="wb-subresults-badge-correct">
                      <SubResultCheckIcon />
                      <span>ถูก {skill.correct}</span>
                    </span>
                    <span className="wb-subresults-dot">·</span>
                    <span className="wb-subresults-badge-wrong">
                      <SubResultCrossIcon />
                      <span>ผิด {skill.wrong}</span>
                    </span>
                  </div>
                  <div className="wb-subresults-card-score">
                    <strong>{skill.earnedScore.toFixed(1)}</strong>
                    <span>
                      /
                      {skill.maxScore.toFixed(1)}
                    </span>
                  </div>
                </div>

                <div className="wb-subresults-progress-bar">
                  <div
                    className="wb-subresults-progress-fill"
                    style={{
                      width: `${categoryScoring ? skill.pct : Math.min(100, (skill.fullCreditCount / skill.questions.length) * 100)}%`,
                      background: `linear-gradient(90deg, ${part.color} 0%, #38bdf8 100%)`,
                    }}
                  />
                </div>
              </div>

              <div
                className={`wb-subresults-table-wrap ${isOpen ? "is-open" : "is-collapsed"}`}
              >
                <table className="wb-subresults-table">
                  <thead>
                    <tr>
                      <th>ข้อ</th>
                      <th>คำตอบ</th>
                      <th>ผล</th>
                      <th>{categoryScoring ? "คะแนนดิบ" : "คะแนน"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {skill.questions.map((question) => (
                      <tr key={question.questionIndex}>
                        <td className="wb-col-no">{question.questionNumber}</td>
                        <td className="wb-col-ans">{question.answer}</td>
                        <td className="wb-col-result">
                          {question.correct ? (
                            <SubResultCheckIcon />
                          ) : question.earned > 0 ? (
                            isTgat3 ? (
                              <span className="wb-result-partial-text">ถูกบางส่วน</span>
                            ) : isPreview ? (
                              <span className="wb-badge-partial" role="img" aria-label="ถูกบางส่วน">ถูก<br />บางส่วน</span>
                            ) : (
                              <span role="img" aria-label="ถูกบางส่วน"><SubResultCheckIcon /></span>
                            )
                          ) : (
                            <SubResultCrossIcon />
                          )}
                        </td>
                        <td className={`wb-col-score ${question.earned === 0 ? "is-wrong-score" : question.correct ? "is-correct-score" : "is-amber-score"}`}>
                          <div className="wb-score-val">{question.earned.toFixed(2)} / {question.maximum.toFixed(2)}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      <section className="wb-subresults-radar-section">
        <div className="wb-subresults-radar-header">
          <h2>โปรไฟล์ความถนัดโดยรวม (Competency Radar)</h2>
          <p>เทียบสัดส่วน % ของคะแนนแต่ละพาร์ทย่อย</p>
        </div>

        <div className={`wb-subresults-radar-layout${hasChart ? "" : " is-list-only"}`}>
          {hasChart && <div className="wb-subresults-radar-chart-box">
            {dynamicSkills.length === 2 ? (
              <div className="wb-subresults-vertical-axis">
                <div className="wb-axis-point-top">
                  <span className="wb-axis-label">{dynamicSkills[0]?.name}</span>
                  <strong className="wb-axis-val">
                    {dynamicSkills[0]?.earnedScore.toFixed(1)}
                  </strong>
                </div>
                <div className="wb-axis-line-container">
                  <svg width="24" height="110" viewBox="0 0 24 110" fill="none">
                    <line
                      x1="12"
                      y1="12"
                      x2="12"
                      y2="98"
                      stroke={part.color}
                      strokeWidth="2.5"
                    />
                    <circle cx="12" cy="12" r="5" fill={part.color} />
                    <circle cx="12" cy="98" r="5" fill={part.color} />
                  </svg>
                </div>
                <div className="wb-axis-point-bottom">
                  <span className="wb-axis-label">{dynamicSkills[1]?.name}</span>
                  <strong className="wb-axis-val">
                    {dynamicSkills[1]?.earnedScore.toFixed(1)}
                  </strong>
                </div>
              </div>
            ) : (() => {
              // 4-axis SVG Radar Geometry
              // Center: cx = 230, cy = 135
              // Top (0): cy - (pct/100)*95
              // Right (1): cx + (pct/100)*120
              // Bottom (2): cy + (pct/100)*95
              // Left (3): cx - (pct/100)*120
              const s0 = dynamicSkills[0]?.pct ?? 0;
              const s1 = dynamicSkills[1]?.pct ?? 0;
              const s2 = dynamicSkills[2]?.pct ?? 0;
              const s3 = dynamicSkills[3]?.pct ?? 0;

              const p0 = [230, Math.round(135 - (s0 / 100) * 95)];
              const p1 = [Math.round(230 + (s1 / 100) * 120), 135];
              const p2 = [230, Math.round(135 + (s2 / 100) * 95)];
              const p3 = [Math.round(230 - (s3 / 100) * 120), 135];
              const pointsStr = `${p0[0]},${p0[1]} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]}`;

              return (
              <div className="wb-subresults-radar-svg-wrap">
                <svg viewBox="0 0 460 280" role="img" aria-hidden="true">
                  <g className="wb-radar-grid">
                    <polygon points="230,40 350,135 230,230 110,135" />
                    <polygon points="230,70 310,135 230,200 150,135" />
                    <polygon points="230,100 270,135 230,170 190,135" />
                    <line x1="230" y1="40" x2="230" y2="230" />
                    <line x1="110" y1="135" x2="350" y2="135" />
                  </g>
                  <polygon
                    className="wb-radar-area"
                    points={pointsStr}
                    style={{ stroke: part.color, fill: `${part.color}20` }}
                  />
                  {[p0, p1, p2, p3].map(([x, y], index) => (
                    <circle
                      key={index}
                      cx={x}
                      cy={y}
                      r="5"
                      style={{ fill: part.color }}
                    />
                  ))}
                  <text x="230" y="18" textAnchor="middle" fontWeight="600">
                    {dynamicSkills[0]?.name}
                  </text>
                  <text
                    x="230"
                    y="32"
                    textAnchor="middle"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {dynamicSkills[0]?.earnedScore.toFixed(1)}
                  </text>

                  <text x="360" y="130" textAnchor="start" fontWeight="600">
                    {dynamicSkills[1]?.name}
                  </text>
                  <text
                    x="360"
                    y="145"
                    textAnchor="start"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {dynamicSkills[1]?.earnedScore.toFixed(1)}
                  </text>

                  <text x="230" y="252" textAnchor="middle" fontWeight="600">
                    {dynamicSkills[2]?.name}
                  </text>
                  <text
                    x="230"
                    y="266"
                    textAnchor="middle"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {dynamicSkills[2]?.earnedScore.toFixed(1)}
                  </text>

                  <text x="100" y="130" textAnchor="end" fontWeight="600">
                    {dynamicSkills[3]?.name}
                  </text>
                  <text
                    x="100"
                    y="145"
                    textAnchor="end"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {dynamicSkills[3]?.earnedScore.toFixed(1)}
                  </text>
                </svg>
              </div>
            );
            })()}
          </div>}

          <div className="wb-subresults-ranking-box">
            <h3 className="wb-subresults-ranking-title">
              เรียงจากพาร์ทที่ทำได้ดีที่สุด → ควรพัฒนา
            </h3>
            <div className="wb-subresults-ranking-list">
              {sortedSkills.map((skill, index) => {
                return (
                  <div key={skill.id} className="wb-subresults-ranking-item">
                    <div className="wb-subresults-ranking-item-head">
                      <span className="wb-subresults-ranking-item-name">
                        {index + 1}. {skill.name}
                      </span>
                      <span className="wb-subresults-ranking-item-score">
                        <strong>{skill.earnedScore.toFixed(1)}</strong>
                        <span className="wb-subresults-ranking-max">
                          /{categoryScoring ? skill.maxScore : skill.maxScore.toFixed(0)}
                        </span>
                      </span>
                    </div>
                    <div className="wb-subresults-ranking-bar">
                      <div
                        className="wb-subresults-ranking-bar-fill"
                        style={{
                          width: `${skill.pct}%`,
                          background: `linear-gradient(90deg, #0369a1 0%, #38bdf8 100%)`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

