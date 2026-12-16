"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { liveExamApi } from "./live-exam-api";
import { parseLiveExamRuntime } from "./live-exam-runtime-contract";

type EntryState = "loading" | "ready" | "active" | "submitted" | "error";

export default function LiveExamEntry({ purchaseId, title, examSet, trialProductId }: { purchaseId?: string; title: string; examSet: string; trialProductId?: string }) {
  const router = useRouter();
  const [state, setState] = useState<EntryState>(trialProductId ? "ready" : purchaseId ? "loading" : "error");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [error, setError] = useState(purchaseId || trialProductId ? "" : "ไม่พบรหัสสิทธิ์สอบ ให้เปิดหน้านี้จากรายการสิทธิ์สอบของบัญชีคุณ");
  const [busy, setBusy] = useState(false);

  const [reloadCount, setReloadCount] = useState(0);
  if (useInputsChanged(purchaseId, trialProductId, reloadCount)) {
    setAttemptId(null);
    setState(trialProductId ? "ready" : purchaseId ? "loading" : "error");
    setError(purchaseId || trialProductId ? "" : "ไม่พบรหัสสิทธิ์สอบ ให้เปิดหน้านี้จากรายการสิทธิ์สอบของบัญชีคุณ");
  }
  useEffect(() => {
    if (!purchaseId) return;
    let active = true;
    void liveExamApi.load(purchaseId).then((payload: unknown) => {
      if (!active) return;
      const attempt = payload && typeof payload === "object" ? (payload as Record<string, unknown>).attempt as Record<string, unknown> | undefined : undefined;
      if (attempt?.status === "submitted") {
        setAttemptId(typeof attempt.id === "string" ? attempt.id : null);
        setState("submitted");
        return;
      }
      const runtime = parseLiveExamRuntime(payload);
      setAttemptId(runtime.attempt.id);
      setState("active");
    }).catch((cause: unknown) => {
      if (!active) return;
      if (cause && typeof cause === "object" && "status" in cause && cause.status === 404) {
        setAttemptId(null);
        setState("ready");
        return;
      }
      setError(cause instanceof Error ? cause.message : "ตรวจสอบรอบสอบไม่สำเร็จ");
      setState("error");
    });
    return () => { active = false; };
  }, [purchaseId, reloadCount]);

  async function enterExam() {
    if (trialProductId) {
      router.push(`/webb/exam?type=trial&product=${encodeURIComponent(trialProductId)}&set=${encodeURIComponent(examSet)}`);
      return;
    }
    if (!purchaseId || busy) return;
    setBusy(true);
    setError("");
    try {
      if (state === "ready") {
        const payload = await liveExamApi.start(purchaseId);
        const runtime = parseLiveExamRuntime(payload);
        setAttemptId(runtime.attempt.id);
        router.push(`/webb/exam?attempt=${encodeURIComponent(runtime.attempt.id)}`);
      } else if (state === "active" && attemptId) {
        router.push(`/webb/exam?attempt=${encodeURIComponent(attemptId)}`);
      } else if (state === "submitted") {
        router.push("/webb/student?view=results");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เริ่มรอบสอบไม่สำเร็จ");
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wb-answer-page">
      <section className="wb-dashboard-card wb-exam-rules" aria-labelledby="wb-live-exam-entry-title">
        <h1 id="wb-live-exam-entry-title">เงื่อนไขก่อนเข้าสอบ</h1>
        <h2>{title} · ชุด {examSet}</h2>
        <ul>
          <li>ระบบโหลดข้อสอบจาก Published Version ที่ผูกกับสิทธิ์สอบของคุณ</li>
          <li>คำตอบบันทึกผ่าน Server API และกู้คืนจากฐานข้อมูลเมื่อกลับเข้ามา</li>
          <li>ไม่สามารถย้อนแก้ข้อสอบหลังส่งคำตอบแล้ว</li>
        </ul>
        {state === "loading" && <p role="status">กำลังตรวจสอบสิทธิ์และรอบสอบ…</p>}
        {error && <p role="alert">{error}</p>}
        {state === "error" && <button type="button" onClick={() => setReloadCount((count) => count + 1)}>ตรวจสอบอีกครั้ง</button>}
        {(state === "ready" || state === "active" || state === "submitted") && (
          <button type="button" disabled={busy} onClick={() => void enterExam()}>
            {busy ? "กำลังเชื่อมต่อ…" : state === "ready" ? "เริ่มทำข้อสอบ" : state === "active" ? "ทำข้อสอบต่อ" : "ดูผลสอบ"}
          </button>
        )}
        <Link href="/webb/student">กลับหน้ารายการสอบ</Link>
      </section>
    </main>
  );
}
