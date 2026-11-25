import type { ReactNode } from "react";
import { WebBBrand } from "../PublicShell";
import { maskCitizenId } from "./result-model";

type ResultOverviewPart = { id: string; name: string; color: string; score: number; maxScore: number };

type ResultOverviewProps = {
  student: { name: string; citizenId?: string };
  subjectTitle: string;
  subtitle?: string;
  setName: string;
  totalQuestions?: number;
  durationMinutes?: number;
  choiceType?: string;
  examDateText: string;
  timeSpentText?: string;
  displayScore: number;
  maxScore: number;
  rankPlaceText: string;
  rankNote?: string;
  rankAction?: ReactNode;
  parts: readonly ResultOverviewPart[];
  partAction?: (part: ResultOverviewPart) => ReactNode;
  printBrandSession?: boolean;
};

export function StudentResultOverview({
  student, subjectTitle, subtitle, setName, totalQuestions, durationMinutes, choiceType,
  examDateText, timeSpentText, displayScore, maxScore, rankPlaceText, rankAction,
  rankNote = "คำนวณจากผลล่าสุดของผู้เข้าสอบแต่ละคนในชุดและเวอร์ชันเดียวกัน",
  parts, partAction, printBrandSession,
}: ResultOverviewProps) {
  return (
    <>
      <section className="wb-detail-exam-head">
        <WebBBrand studentLoggedIn={printBrandSession} />
        <h2>{subjectTitle}</h2>
        <p>{subtitle ?? `${subjectTitle} · รายการผลการสอบฉบับสมบูรณ์`}</p>
        <div>
          {[
            ["ชุดข้อสอบ", setName],
            ["จำนวนข้อสอบ", totalQuestions === undefined ? "—" : `${totalQuestions} ข้อ`],
            ["ระยะเวลาสอบ", durationMinutes === undefined ? "—" : `${durationMinutes} นาที`],
            ["ประเภทข้อสอบ", choiceType ?? "—"],
            ["คะแนน", `${maxScore} คะแนน`],
          ].map(([label, value]) => (
            <article key={label}>
              <small>{label}</small>
              <b>{value}</b>
            </article>
          ))}
        </div>
      </section>
      <div className="wb-detail-columns">
        <section className="wb-dashboard-card">
          <h2>ข้อมูลผู้เข้าสอบ</h2>
          <dl>
            <dt>ชื่อ-นามสกุล</dt>
            <dd>{student.name}</dd>
            <dt>เลขบัตรประชาชน</dt>
            <dd>{maskCitizenId(student.citizenId)}</dd>
            <dt>วันที่สอบ</dt>
            <dd>{examDateText}</dd>
            <dt>เวลาที่ใช้ทำข้อสอบ</dt>
            <dd>{timeSpentText || "—"}</dd>
          </dl>
        </section>
        <section className="wb-detail-rank">
          <h2>
            อันดับของคุณ{" "}
            {rankAction}
          </h2>
          <div className="wb-detail-score">
            <span>คะแนน</span>
            <b>{displayScore.toFixed(1)}<small>/{maxScore}</small></b>
          </div>
          <div className="wb-detail-place">
            <p>
              ลำดับที่ <strong>{rankPlaceText}</strong>
            </p>
            <small>{rankNote}</small>
          </div>
        </section>
      </div>
      <section className="wb-dashboard-card wb-total-score">
        <h2>
          {subjectTitle} <b>{displayScore.toFixed(1)} / {maxScore}</b>
        </h2>
        <i>
          <em style={{ width: `${maxScore > 0 ? Math.min(100, Math.max(0, displayScore / maxScore * 100)) : 0}%` }} />
        </i>
        <div>
          <span>0</span>
          <span>{displayScore.toFixed(1)}</span>
          <span>{maxScore}</span>
        </div>
      </section>
      <div className="wb-score-detail-grid">
        {parts.map((part) => (
          <article className="wb-dashboard-card" key={part.id}>
            <h3>
              <i style={{ background: part.color }} />
              {part.name}
              <b>{part.score.toFixed(1)}/{part.maxScore}</b>
            </h3>
            <i className="wb-score-line">
              <em style={{ width: `${part.maxScore > 0 ? Math.min(100, Math.max(0, part.score / part.maxScore * 100)) : 0}%`, background: part.color }} />
            </i>
            {partAction?.(part)}
          </article>
        ))}
      </div>
    </>
  );
}
