"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicShell } from "./PublicShell";
import { countTgat3ResultQuestions, formatResultAnswer, isTgat3ResultPart, type WeightedResultPart } from "./student/result-types";

type ResultQuestion = {
  questionNumber?: string;
  answer?: unknown;
  earned: number;
  maximum: number;
  correct: boolean;
};

type ResultDetail = {
  id: string;
  totalScore: number;
  maxScore: number;
  createdAt: string;
  parts: Array<WeightedResultPart & { partId: string; partCode?: string | null; title: string; score: number; maxScore: number; questions?: ResultQuestion[] }>;
  exam?: { productTitle?: string; setName?: string };
  purchase?: { subjectTitle?: string; setName?: string };
};

type DetailState = "loading" | "ready" | "empty" | "error";

export default function WebBResultDetail({ part }: { part: string }) {
  const [state, setState] = useState<DetailState>("loading");
  const [result, setResult] = useState<ResultDetail | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    const resultId = new URLSearchParams(window.location.search).get("result");
    const url = resultId ? `/api/webb/student/results?result=${encodeURIComponent(resultId)}` : "/api/webb/student/results";
    setState("loading");
    setResult(null);
    void fetch(url, { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => ({ response, payload: await response.json().catch(() => null) }))
      .then(({ response, payload }) => {
        if (!response.ok || !payload?.ok || !Array.isArray(payload.data)) throw new Error("โหลดผลสอบไม่สำเร็จ");
        if (!active) return;
        const selected = payload.data.find((row: ResultDetail) => !resultId || row.id === resultId) as ResultDetail | undefined;
        const selectedPart = selected?.parts?.find((row) => row.partId.toLowerCase() === part.toLowerCase());
        if (!selected || !selectedPart) {
          setState("empty");
          return;
        }
        setResult(selected);
        setState("ready");
      })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, [part, retryKey]);

  const resultPart = result?.parts.find((row) => row.partId.toLowerCase() === part.toLowerCase());
  const examTitle = result?.exam?.productTitle || result?.purchase?.subjectTitle || "";
  const setName = result?.exam?.setName || result?.purchase?.setName || "";
  const questions = resultPart?.questions || [];
  const tgat3Counts = resultPart && isTgat3ResultPart(resultPart) ? countTgat3ResultQuestions(questions) : null;
  const correctCount = tgat3Counts?.correct ?? questions.filter((question) => question.correct).length;
  const wrongCount = tgat3Counts?.wrong ?? questions.length - correctCount;
  const earned = questions.reduce((sum, question) => sum + question.earned, 0);
  const maximum = questions.reduce((sum, question) => sum + question.maximum, 0);
  const partPercent = resultPart && resultPart.maxScore > 0 ? Math.min(100, Math.max(0, resultPart.score / resultPart.maxScore * 100)) : 0;
  const date = result?.createdAt ? new Intl.DateTimeFormat("th-TH", { year: "numeric", month: "short", day: "numeric" }).format(new Date(result.createdAt)) : "";

  return (
    <PublicShell>
      <main className="webb-inner-page">
        <div className="webb-container">
          <header className="webb-page-head">
            <div>
              <span className="webb-kicker">RESULT ANALYSIS</span>
              <h1>ผลสอบรายพาร์ท</h1>
              <p>{state === "ready" ? `${examTitle} · ชุด ${setName} · ${date}` : "ดูคะแนนจากผลสอบที่เผยแพร่แล้ว"}</p>
            </div>
            <Link href={result ? `/webb/student?view=results&result=${encodeURIComponent(result.id)}` : "/webb/student?view=results"}>กลับหน้าผลสอบ</Link>
          </header>

          {state === "loading" && <section className="webb-card" role="status">กำลังโหลดผลสอบ…</section>}
          {state === "error" && <section className="webb-card" role="alert"><p>โหลดผลสอบไม่สำเร็จ กรุณาลองอีกครั้ง</p><button type="button" onClick={() => setRetryKey((value) => value + 1)}>ลองอีกครั้ง</button></section>}
          {state === "empty" && <section className="webb-card" role="status">ยังไม่มีผลสอบที่เผยแพร่สำหรับพาร์ทนี้</section>}

          {state === "ready" && result && resultPart && (
            <>
              <div className="webb-detail-grid">
                <section className="webb-card webb-detail-score">
                  <span className="webb-kicker">{resultPart.title}</span>
                  <h2>{resultPart.title}</h2>
                  <div className="webb-detail-score-number">{resultPart.score}<small>/{resultPart.maxScore}</small></div>
                  <div className="webb-detail-progress"><span style={{ width: `${partPercent}%` }} /></div>
                  <p>{questions.length ? `ตอบถูก ${correctCount} จาก ${questions.length} ข้อ` : "ไม่มีรายละเอียดคะแนนรายข้อในผลสอบนี้"}</p>
                  <Link className="webb-button webb-button-primary" href="/webb/solutions">ดูเฉลยพาร์ทนี้</Link>
                </section>
                <section className="webb-card">
                  <div className="webb-card-heading">
                    <div><h2>คะแนนพาร์ท</h2><p>{resultPart.score} / {resultPart.maxScore}</p></div>
                    <span className="webb-detail-badge">ผลสอบที่เผยแพร่</span>
                  </div>
                  <div className="webb-skill-list">
                    <div><div><b>ตอบถูก</b></div><strong>{correctCount}</strong></div>
                    <div><div><b>{tgat3Counts ? "ตอบผิด" : "ตอบผิดหรือไม่ได้คะแนน"}</b></div><strong>{wrongCount}</strong></div>
                    <div><div><b>{resultPart.categoryScoring ? "คะแนนดิบรวมรายข้อ" : "คะแนนรายข้อ"}</b></div><strong>{maximum ? `${earned} / ${maximum}` : "—"}</strong></div>
                    {resultPart.categoryScoring && resultPart.categories?.map((category) => (
                      <div key={category.categoryId}><div><b>{category.title}</b></div><strong>{category.score} / {category.maxScore}</strong></div>
                    ))}
                  </div>
                </section>
              </div>
              <section className="webb-card webb-detail-table">
                <div className="webb-card-heading">
                  <div><h2>สรุปผลรายข้อ</h2><p>{resultPart.title}</p></div>
                </div>
                {questions.length === 0 ? <p role="status">ผลสอบนี้ไม่มีรายละเอียดแยกรายข้อ</p> : (
                  <div className="webb-table-scroll"><table>
                    <thead><tr><th>ข้อ</th><th>คำตอบ</th><th>{resultPart.categoryScoring ? "คะแนนดิบ" : "คะแนน"}</th><th>ผลประเมิน</th></tr></thead>
                    <tbody>{questions.map((question, index) => (
                      <tr key={`${question.questionNumber || index}`}>
                        <td>{question.questionNumber || index + 1}</td>
                        <td>{formatResultAnswer(question.answer) ?? "—"}</td>
                        <td>{question.earned} / {question.maximum}</td>
                        <td>{question.correct ? "ถูก" : tgat3Counts && question.earned > 0
                          ? <span className="wb-badge-partial" role="img" aria-label="ถูกบางส่วน">ถูก<br />บางส่วน</span>
                          : resultPart.categoryScoring && question.earned > 0 ? "ได้คะแนนบางส่วน" : "ไม่ได้คะแนน"}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </PublicShell>
  );
}
