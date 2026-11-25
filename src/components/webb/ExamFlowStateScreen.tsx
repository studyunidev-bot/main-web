"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchWebbEntitlementsApi } from "./webb-client-api";

export type ExamType = "purchased" | "trial";

type Summary = { startedAt: Date; endedAt: Date | null; resultId?: string };
type SummaryPurchase = { id: string; resultId?: string; attempts: {
  status: string; startedAt: string; submittedAt: string | null; expiredAt: string | null;
}[] };
const timeFormat = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const dateFormat = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" });

function formatElapsed(started: Date, ended: Date) {
  const seconds = Math.floor((ended.getTime() - started.getTime()) / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
}

export function ExamStateScreen({
  success,
  productId,

  purchaseId,
  examType = "purchased",
  interrupted = false,
  versionUpdated = false,
}: {
  success: boolean;
  productId: string;
  purchaseId?: string;
  examType?: ExamType;
  interrupted?: boolean;
  versionUpdated?: boolean;
}) {
  const [details, setDetails] = useState<Summary | null>(null);
  useEffect(() => {
    if (examType !== "purchased" || !purchaseId || versionUpdated) return;
    let active = true;
    void fetchWebbEntitlementsApi().then((rows) => {
      if (!active) return;
      const purchase = (rows as SummaryPurchase[] | null)?.find((item) => item.id === purchaseId);
      const attempt = purchase?.attempts[0];
      if (!attempt || (success ? attempt.status !== "submitted" : attempt.status !== "interrupted")) return;
      const startedAt = new Date(attempt.startedAt);
      const endedAtValue = attempt.submittedAt ?? attempt.expiredAt;
      const endedAt = endedAtValue ? new Date(endedAtValue) : null;
      if (!Number.isFinite(startedAt.getTime())) return;
      setDetails({ startedAt, endedAt: endedAt && Number.isFinite(endedAt.getTime()) && endedAt >= startedAt ? endedAt : null, resultId: purchase?.resultId });
    }).catch(() => {});
    return () => { active = false; };
  }, [examType, purchaseId, success, versionUpdated]);
  useEffect(() => {
    if (examType !== "trial") return;
    window.location.replace("/webb/products");
  }, [examType]);

  if (examType === "trial") {
    return <main className="wb-exam-state-page" aria-busy="true"><p className="wb-answer-checking">กำลังกลับไปหน้าข้อสอบ…</p></main>;
  }

  return (
    <main
      className={`wb-exam-state-page${success ? " is-success" : " is-error"}`}
    >
      <section className="wb-exam-state-content">
        <div className="wb-exam-state-art" aria-hidden="true">
          <i />
          <span>{success ? "🎉" : "⏰"}</span>
        </div>
        <h1>
          {success ? details ? "ส่งคำตอบสำเร็จ" : "สถานะการส่งคำตอบ" : versionUpdated ? "ข้อสอบมีฉบับใหม่" : interrupted ? "การเชื่อมต่อขัดข้อง" : "หมดเวลาทำข้อสอบ"}
          <span aria-hidden="true">{success ? "✧" : "〃"}</span>
        </h1>
        <p>
          {success
            ? details ? "ระบบบันทึกการส่งคำตอบแล้ว ผลสอบและเฉลยจะแสดงเมื่อเปิดให้ดู" : "ดูสถานะการส่งคำตอบและผลสอบได้ในห้องสอบ"
            : versionUpdated
              ? "ผู้ดูแลเผยแพร่ข้อสอบฉบับใหม่ระหว่างที่คุณกำลังสอบ ระบบเก็บรอบเดิมและคำตอบไว้เป็นประวัติแล้ว กรุณากลับไปรายการสอบเพื่อเริ่มฉบับใหม่ด้วยสิทธิ์เดิม คำตอบเดิมจะไม่ถูกย้ายไปยังฉบับใหม่"
              : interrupted
              ? "กรุณาตรวจสอบสถานะรอบสอบในรายการที่ซื้อแล้ว และติดต่อผู้ดูแลหากต้องการขอเปิดรอบใหม่"
              : "กรุณาตรวจสอบสถานะรอบสอบและผลสอบในห้องสอบ"}
        </p>
        {details && !versionUpdated && (
          <dl className="wb-exam-state-summary">
            <div>
              <dt>คุณใช้เวลาในการสอบทั้งหมด</dt>
              <dd>{details.endedAt ? formatElapsed(details.startedAt, details.endedAt) : "—"}</dd>
            </div>
            <div>
              <dt>เริ่มสอบ</dt>
              <dd>{timeFormat.format(details.startedAt)}{details.endedAt ? ` – ${timeFormat.format(details.endedAt)}` : ""} น.</dd>
            </div>
            <div>
              <dt>วันที่สอบ</dt>
              <dd>{dateFormat.format(details.startedAt)}</dd>
            </div>
          </dl>
        )}
        <div className="wb-exam-state-actions">
          <Link
            href={versionUpdated ? "/webb/student?view=exam#exam-list" : interrupted ? "/webb/status" : "/webb/student?view=profile"}
            className="wb-exam-state-back"
          >
            {versionUpdated ? "กลับรายการสอบและเริ่มฉบับใหม่" : interrupted ? "กลับรายการที่ซื้อแล้ว" : "กลับหน้าโปรไฟล์"}
          </Link>
          <Link
            href={versionUpdated ? "/webb/student?view=purchases" : interrupted ? "/webb" : `/webb/student?view=results${details?.resultId ? `&result=${encodeURIComponent(details.resultId)}` : ""}`}
            className="wb-exam-state-results"
          >
            {versionUpdated ? "ดูสิทธิ์สอบของฉัน" : interrupted ? "ติดต่อทีมช่วยเหลือ" : "ดูผลสอบ"}
          </Link>
        </div>
        {!versionUpdated && (
          <div style={{ marginTop: 18, textAlign: "center" }}>
            <Link
              href={`/webb/rules?product=${productId}&type=trial&back=exam`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 13,
                fontWeight: 600,
                color: "#2563eb",
                textDecoration: "underline",
              }}
            >
              ไปหน้ากติกาทดลองสอบ
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
