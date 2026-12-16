"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { liveExamApi } from "./live-exam-api";
import { parseLiveExamRuntime, type LiveExamRuntime, type LiveQuestion } from "./live-exam-runtime-contract";
import { trialOfferingKey } from "./trial-catalog-plan";

type SaveState = "saved" | "pending" | "saving" | "error" | "conflict";
export type LiveAnswerValue = LiveExamRuntime["answers"][string];
type RuntimeInput = { enabled?: boolean; attemptId?: string; trialProductId?: string; trialSet?: string; resumeTrialAttemptId?: string };
type TrialRoomHistory = { attemptId: string; entryId: string; restartedEntries: Map<string, string> };

export type LiveExamRuntimeController = {
  runtime: LiveExamRuntime | null;
  runtimeTrialKey: string | null;
  answers: LiveExamRuntime["answers"];
  loading: boolean;
  error: string;
  saveState: SaveState;
  remaining: number;
  clientDeadlineAt: number | null;
  terminal: { id: string; status: "submitted" | "expired" | "superseded" } | null;
  entryIdForSet(productId: string, set: string): string;
  rememberTrialLocation(attemptId: string, url: URL): void;
  submitted: boolean;
  reload(): Promise<void>;
  updateAnswer(questionId: string, answer: LiveAnswerValue | undefined): void;
  saveAnswers(): Promise<boolean>;
  submit(): Promise<void>;
  expire(): Promise<void>;
  restart(): Promise<void>;
};

export function useLiveExamRuntime({ enabled = true, attemptId, trialProductId, trialSet = "A", resumeTrialAttemptId }: RuntimeInput): LiveExamRuntimeController {
  const router = useRouter();
  const [runtime, setRuntime] = useState<LiveExamRuntime | null>(null);
  const [runtimeTrialKey, setRuntimeTrialKey] = useState<string | null>(null);
  const [answers, setAnswers] = useState<LiveExamRuntime["answers"]>({});
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(enabled);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [clientDeadlineAt, setClientDeadlineAt] = useState<number | null>(null);
  const [terminal, setTerminal] = useState<LiveExamRuntimeController["terminal"]>(null);
  const initialResumeId = useRef(resumeTrialAttemptId);
  const room = useRef<Pick<TrialRoomHistory, "entryId" | "restartedEntries"> | null>(null);
  const attemptIdsBySet = useRef(new Map<string, string>());
  const pendingRestart = useRef<{ attemptId: string; entryId: string } | null>(null);
  const trialRoom = useCallback(() => {
    if (room.current) return room.current;
    const previous: TrialRoomHistory | undefined = window.history.state?.webbTrialRoom;
    room.current = initialResumeId.current && previous?.attemptId === initialResumeId.current
      ? { entryId: previous.entryId, restartedEntries: previous.restartedEntries }
      : { entryId: safeRandomUUID(), restartedEntries: new Map() };
    return room.current;
  }, []);
  const entryIdForSet = useCallback((productId: string, set: string) => {
    const { entryId, restartedEntries } = trialRoom();
    return restartedEntries.get(trialOfferingKey(productId, set)) ?? entryId;
  }, [trialRoom]);
  const rememberTrialLocation = useCallback((attemptId: string, url: URL) => {
    if (window.history.state?.webbTrialRoom?.attemptId === attemptId && url.href === window.location.href) return;
    // Keep the identifiers in this history entry across reloads. Saved answers are loaded from the server.
    window.history.replaceState({ webbTrialRoom: { ...trialRoom(), attemptId } }, "", url);
  }, [trialRoom]);
  const clientDeadlineRef = useRef(0);
  const answersRef = useRef<LiveExamRuntime["answers"]>({});
  const runtimeRef = useRef<LiveExamRuntime | null>(null);
  const runtimeKeyRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef<Promise<boolean> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expiringRef = useRef(false);
  const reloadRevisionRef = useRef(0);

  const applyPayload = useCallback((payload: unknown) => {
    const data = payload as Record<string, unknown>;
    const attempt = data?.attempt as Record<string, unknown> | undefined;
    const status = attempt?.status;
    if (trialProductId && typeof attempt?.id === "string") {
      attemptIdsBySet.current.set(trialOfferingKey(trialProductId, trialSet), attempt.id);
    }
    if (trialProductId && typeof attempt?.id === "string" &&
      (status === "submitted" || status === "expired" || status === "superseded")) {
      runtimeRef.current = null;
      setRuntime(null);
      setRuntimeTrialKey(trialOfferingKey(trialProductId, trialSet));
      setRemaining(0);
      setTerminal({ id: attempt.id, status });
      return;
    }
    if (status === "submitted") {
      setCompleted(true);
      return;
    }
    const parsed = parseLiveExamRuntime(payload, { allowEmptyQuestions: Boolean(trialProductId) });
    runtimeRef.current = parsed;
    setRuntime(parsed);
    setRuntimeTrialKey(trialProductId ? trialOfferingKey(trialProductId, trialSet) : null);
    setTerminal(null);
    answersRef.current = parsed.answers;
    setAnswers(parsed.answers);
    dirtyRef.current = false;
    setSaveState("saved");
    const now = Date.now();
    const serverNow = typeof data.serverNow === "string" ? Date.parse(data.serverNow) : now;
    const deadline = Date.parse(parsed.attempt.deadlineAt) + (Number.isFinite(serverNow) ? now - serverNow : 0);
    clientDeadlineRef.current = deadline;
    setClientDeadlineAt(deadline);
    setRemaining(Math.max(0, Math.ceil((deadline - now) / 1000)));
  }, [trialProductId, trialSet]);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const revision = ++reloadRevisionRef.current;
    setLoading(true);
    setError("");
    try {
      if (trialProductId) {
        const runtimeKey = trialOfferingKey(trialProductId, trialSet);
        const sameSet = runtimeKeyRef.current === runtimeKey;
        if (!sameSet) {
          runtimeRef.current = null;
          setRuntime(null);
          setTerminal(null);
          answersRef.current = {};
          setAnswers({});
          setCompleted(false);
          setRemaining(0);
          setSaveState("saved");
        }
        const trialAttemptId = attemptIdsBySet.current.get(runtimeKey) ?? resumeTrialAttemptId;
        const data = trialAttemptId
          ? await liveExamApi.loadTrial(trialAttemptId, { product: trialProductId, set: trialSet })
          : await liveExamApi.startTrial(trialProductId, trialSet, undefined, entryIdForSet(trialProductId, trialSet));
        if (revision !== reloadRevisionRef.current) return;
        applyPayload(data);
        runtimeKeyRef.current = runtimeKey;
      } else if (attemptId) {
        const data = await liveExamApi.load(attemptId);
        if (revision !== reloadRevisionRef.current) return;
        applyPayload(data);
      } else {
        throw new Error("ไม่พบรหัสรอบสอบ");
      }
    } catch (cause) {
      if (revision !== reloadRevisionRef.current) return;
      const status = cause && typeof cause === "object" && "status" in cause ? cause.status : undefined;
      if (status === 409) setSaveState("conflict");
      setError(cause instanceof Error ? cause.message : "โหลดข้อสอบไม่สำเร็จ");
    } finally {
      if (revision === reloadRevisionRef.current) setLoading(false);
    }
  }, [enabled, trialProductId, trialSet, attemptId, applyPayload, entryIdForSet, resumeTrialAttemptId]);

  useEffect(() => {
    // A trial load can create an attempt. Drop a superseded mount before sending it.
    const start = window.setTimeout(() => { void reload(); }, 0);
    return () => {
      window.clearTimeout(start);
      reloadRevisionRef.current += 1;
    };
  }, [reload]);

  const restart = useCallback(async () => {
    if (!trialProductId || !terminal || loading) return;
    const revision = ++reloadRevisionRef.current;
    setLoading(true);
    setError("");
    try {
      if (pendingRestart.current?.attemptId !== terminal.id) {
        pendingRestart.current = { attemptId: terminal.id, entryId: safeRandomUUID() };
      }
      const { entryId } = pendingRestart.current;
      const data = await liveExamApi.startTrial(trialProductId, trialSet, terminal.id, entryId);
      if (revision === reloadRevisionRef.current) {
        trialRoom().restartedEntries.set(trialOfferingKey(trialProductId, trialSet), entryId);
        applyPayload(data);
      }
    } catch (cause) {
      if (revision === reloadRevisionRef.current) setError(cause instanceof Error ? cause.message : "เริ่มทดลองสอบใหม่ไม่สำเร็จ");
    } finally {
      if (revision === reloadRevisionRef.current) setLoading(false);
    }
  }, [trialProductId, trialSet, terminal, loading, applyPayload, trialRoom]);

  const saveAnswers = useCallback(async (): Promise<boolean> => {
    if (!dirtyRef.current) return true;
    const attemptId = runtimeRef.current?.attempt.id;
    if (!attemptId) return false;
    if (savingRef.current) return savingRef.current;
    const save = (async () => {
      while (dirtyRef.current) {
        const active = runtimeRef.current;
        if (!active || active.attempt.id !== attemptId) return false;
        const snapshot = answersRef.current;
        dirtyRef.current = false;
        setSaveState("saving");
        try {
          const result = trialProductId
            ? await liveExamApi.saveTrial(active.attempt.id, { expectedUpdatedAt: active.attempt.updatedAt, answers: snapshot }) as { updatedAt?: unknown }
            : await liveExamApi.save(active.attempt.id, { expectedUpdatedAt: active.attempt.updatedAt, answers: snapshot }) as { updatedAt?: unknown };
          if (typeof result.updatedAt !== "string") throw new Error("Server ไม่ส่ง Revision หลังบันทึกคำตอบ");
          if (runtimeRef.current?.attempt.id !== attemptId) return false;
          const next = { ...active, attempt: { ...active.attempt, updatedAt: result.updatedAt } };
          runtimeRef.current = next;
          setRuntime(next);
          setError("");
          setSaveState(dirtyRef.current ? "pending" : "saved");
        } catch (cause) {
          if (runtimeRef.current?.attempt.id !== attemptId) return false;
          dirtyRef.current = true;
          const status = cause && typeof cause === "object" && "status" in cause ? cause.status : undefined;
          setSaveState(status === 409 ? "conflict" : "error");
          setError(cause instanceof Error ? cause.message : "บันทึกคำตอบไม่สำเร็จ");
          return false;
        }
      }
      return true;
    })();
    savingRef.current = save;
    const result = await save;
    savingRef.current = null;
    return result;
  }, [trialProductId]);

  useEffect(() => {
    if (!enabled || !trialProductId) return;
    const saveOnLeave = () => {
      if (Date.now() < clientDeadlineRef.current) void saveAnswers();
    };
    window.addEventListener("pagehide", saveOnLeave);
    return () => {
      window.removeEventListener("pagehide", saveOnLeave);
      saveOnLeave();
    };
  }, [enabled, trialProductId, saveAnswers]);

  useEffect(() => {
    if (!enabled || !trialProductId || saveState !== "error") return;
    const retrySave = () => {
      if (Date.now() < clientDeadlineRef.current) void saveAnswers();
      else void reload();
    };
    window.addEventListener("online", retrySave);
    return () => window.removeEventListener("online", retrySave);
  }, [enabled, trialProductId, saveState, saveAnswers, reload]);

  useEffect(() => {
    if (!enabled || !dirtyRef.current || saveState === "conflict" || saveState === "error") return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { void saveAnswers(); }, 450);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [answers, enabled, saveState, saveAnswers]);

  const updateAnswer = useCallback((questionId: string, answer: LiveAnswerValue | undefined) => {
    const active = runtimeRef.current;
    if (!active) return;
    if (Date.now() >= clientDeadlineRef.current) {
      setRemaining(0);
      setError("หมดเวลาสอบแล้ว; ระบบเก็บคำตอบที่บันทึกล่าสุดไว้");
      return;
    }
    const next = { ...answersRef.current };
    if (answer === undefined) delete next[questionId];
    else next[questionId] = answer;
    answersRef.current = next;
    dirtyRef.current = true;
    setAnswers(next);
    setSaveState("pending");
    setError("");
  }, []);

  const expire = useCallback(async () => {
    const active = runtimeRef.current;
    if (!trialProductId || !active || expiringRef.current) return;
    expiringRef.current = true;
    try {
      const data = await liveExamApi.loadTrial(active.attempt.id);
      if (runtimeRef.current?.attempt.id === active.attempt.id) applyPayload(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "หมดเวลาสอบแล้ว");
      setSaveState("error");
    } finally {
      expiringRef.current = false;
    }
  }, [trialProductId, applyPayload]);

  useEffect(() => {
    if (!enabled || !runtime || submitting) return;
    // Keep expiry scheduled even when a late answer updates the displayed count to zero.
    let timer: number;
    function tick() {
      const milliseconds = Math.max(0, clientDeadlineRef.current - Date.now());
      setRemaining(Math.ceil(milliseconds / 1000));
      if (milliseconds === 0) { void expire(); return; }
      timer = window.setTimeout(tick, Math.min(milliseconds, 1000));
    }
    timer = window.setTimeout(tick, Math.max(0, Math.min(1000, clientDeadlineRef.current - Date.now())));
    return () => window.clearTimeout(timer);
  }, [enabled, runtime, submitting, expire]);

  const submit = useCallback(async () => {
    const active = runtimeRef.current;
    if (!active || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      if (!(await saveAnswers())) return;
      const result = trialProductId
        ? await liveExamApi.submitTrial(active.attempt.id, answersRef.current)
        : await liveExamApi.submit(active.attempt.id, answersRef.current) as { id?: unknown };
      setSaveState("saved");
      if (trialProductId) setCompleted(true);
      else router.push(typeof result.id === "string" ? `/webb/student?view=results&result=${encodeURIComponent(result.id)}` : "/webb/student?view=results");
    } catch (cause) {
      const status = cause && typeof cause === "object" && "status" in cause ? cause.status : undefined;
      setSaveState(status === 409 ? "conflict" : "error");
      setError(cause instanceof Error ? cause.message : "ส่งคำตอบไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }, [submitting, saveAnswers, trialProductId, router]);

  return { runtime, runtimeTrialKey, answers, loading, error, saveState, remaining, clientDeadlineAt, terminal, entryIdForSet, rememberTrialLocation, submitted: completed, reload, updateAnswer, saveAnswers, submit, expire, restart };
}

function choicesFor(question: LiveQuestion) {
  if (question.content.schemaVersion === 1) return question.content.choices as Array<{ id: string; text: string }>;
  const block = (question.content.blocks as Array<Record<string, unknown>>).find((item) => item.type === "choice-set");
  return block && Array.isArray(block.choices) ? block.choices as Array<{ id: string; text: string }> : [];
}

export function LiveQuestionContent({ question }: { question: LiveQuestion }) {
  if (question.content.schemaVersion === 1) return <p>{String(question.content.prompt)}</p>;
  return <div className="wb-live-question-content">
    <p>{String(question.content.prompt)}</p>
    {(question.content.blocks as Array<Record<string, unknown>>).map((block, index) => {
      if (block.type === "rich-text") return <p key={index}>{String(block.text)}</p>;
      if (block.type === "math") return <p key={index}><code>{String(block.latex)}</code></p>;
      if (block.type === "table") {
        const columns = block.columns as string[];
        const rows = block.rows as string[][];
        return <div key={index} className="overflow-x-auto"><table><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>;
      }
      return null;
    })}
  </div>;
}

export function LiveQuestionResponse({ question, value, disabled, onChange }: {
  question: LiveQuestion; value: LiveAnswerValue | undefined; disabled: boolean; onChange: (answer: LiveAnswerValue) => void;
}) {
  const content = question.content;
  const legacy = content.schemaVersion === 1;
  const response: { type: string; config: Record<string, unknown> } = legacy
    ? { type: String(content.responseType), config: {} }
    : content.response as { type: string; config: Record<string, unknown> };
  const choices = choicesFor(question);
  if (response.type === "single" || response.type === "single-choice") {
    return <fieldset disabled={disabled} className="grid gap-2">{choices.map((choice) => (
      <label key={choice.id} className="flex items-center gap-2"><input type="radio" name={question.id} checked={value === choice.id} onChange={() => onChange(choice.id)} />{choice.text}</label>
    ))}</fieldset>;
  }
  if (response.type === "multiple" || response.type === "multiple-choice") {
    const selected = Array.isArray(value) ? value : [];
    return <fieldset disabled={disabled} className="grid gap-2">{choices.map((choice) => (
      <label key={choice.id} className="flex items-center gap-2"><input type="checkbox" checked={selected.includes(choice.id)} onChange={(event) => onChange(event.target.checked ? [...selected, choice.id] : selected.filter((id) => id !== choice.id))} />{choice.text}</label>
    ))}</fieldset>;
  }
  if (response.type === "numeric") return <label className="grid gap-1">คำตอบตัวเลข<input disabled={disabled} inputMode="decimal" value={value === undefined ? "" : String(value)} onChange={(event) => onChange(event.target.value)} /></label>;
  if (response.type === "short-text") return <label className="grid gap-1">คำตอบ<input disabled={disabled} maxLength={Number(response.config.maxLength)} value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value)} /></label>;
  if (response.type === "linked") {
    const responseIds = legacy ? [] : response.config.responseIds as string[];
    const values = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, string | string[]> : {};
    if (!responseIds.length) return <p role="alert">รูปแบบคำตอบ Linked รุ่นนี้ยังไม่รองรับ</p>;
    return <div className="grid gap-2">{responseIds.map((id) => <label key={id} className="grid gap-1">{id}<input disabled={disabled} value={typeof values[id] === "string" ? values[id] as string : ""} onChange={(event) => onChange(Object.fromEntries(responseIds.map((key) => [key, key === id ? event.target.value : values[key] ?? ""])))} /></label>)}</div>;
  }
  return <p role="alert">ระบบไม่รองรับ Response Type นี้ จึงไม่สามารถส่งข้อสอบได้</p>;
}

export default function LiveExamRuntime({ attemptId, trialProductId, trialSet = "A" }: { attemptId?: string; trialProductId?: string; trialSet?: string }) {
  const state = useLiveExamRuntime({ attemptId, trialProductId, trialSet });
  const answeredCount = useMemo(() => Object.keys(state.answers).length, [state.answers]);
  const runtime = state.runtime;
  if (state.loading) return <main className="wb-answer-page"><p role="status">กำลังโหลดข้อสอบจาก Published Version…</p></main>;
  if (!runtime) return <main className="wb-answer-page"><section role="alert"><h1>เปิดข้อสอบไม่ได้</h1><p>{state.error || "ข้อมูลรอบสอบไม่พร้อมใช้งาน"}</p><button type="button" onClick={() => void state.reload()}>ลองอีกครั้ง</button></section></main>;
  const saveLabel = state.saveState === "saved" ? "บันทึกแล้ว" : state.saveState === "saving" ? "กำลังบันทึก…" : state.saveState === "conflict" ? "คำตอบเปลี่ยนจากแท็บอื่น" : state.saveState === "error" ? "บันทึกไม่สำเร็จ" : "รอบันทึก…";
  return <main className="wb-answer-page">
    <header className="wb-dashboard-card flex flex-wrap items-center justify-between gap-3">
      <div><h1>ทำข้อสอบ</h1><p>Version {runtime.exam.versionId} · ตอบแล้ว {answeredCount}/{runtime.exam.questions.length}</p></div>
      <div role="status" aria-live="polite">{saveLabel} · {Math.floor(state.remaining / 60)}:{String(state.remaining % 60).padStart(2, "0")}</div>
      {state.saveState === "conflict" && <button type="button" onClick={() => void state.reload()}>โหลดคำตอบล่าสุดจาก Server</button>}
      {state.saveState === "error" && <button type="button" onClick={() => void state.saveAnswers()}>บันทึกอีกครั้ง</button>}
      <button type="button" disabled={state.submitted || state.saveState === "conflict" || state.saveState === "error" || state.saveState === "saving" || state.saveState === "pending"} onClick={() => void state.submit()}>ส่งคำตอบ</button>
    </header>
    {state.error && <p role="alert">{state.error}</p>}
    {runtime.exam.parts.map((part) => <section key={part.partId} aria-labelledby={`part-${part.partId}`}>
      <h2 id={`part-${part.partId}`}>{part.title}</h2>
      {runtime.exam.questions.filter((question) => question.partId === part.partId).map((question) => <article className="wb-dashboard-card mb-4" key={question.id}>
        <h3>ข้อ {question.ordinal}</h3><LiveQuestionContent question={question} />
        <LiveQuestionResponse question={question} value={state.answers[question.id]} disabled={state.saveState === "conflict" || state.submitted} onChange={(answer) => state.updateAnswer(question.id, answer)} />
      </article>)}
    </section>)}
  </main>;
}
