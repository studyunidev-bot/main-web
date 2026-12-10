"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import WebAAdminTable, { type WebAAdminColumn, type WebAPageMeta } from "@/components/Gatpat/WebAAdminTable";
import AdminSelect from "../AdminSelect";

type CheckIn = { id: string; scannedAt: string; barcode: string; studentName: string; nationalId: string };
type Session = { id: string; name: string; examRound: string; academicYear: number; startedAt: string; checkedInCount: number; examLocation: { name: string; province: string | null } | null };
type HistoryView = { sessionId: string; page: number; pageSize: number };
type Bootstrap = {
  sessions: Session[];
  locations: Array<{ id: string; code: string; name: string; province: string | null }>;
  isCheckInOpen: boolean;
  history: { sessionId: string | null; items: CheckIn[]; meta: WebAPageMeta };
};
const card = "min-w-0 rounded-xl border border-stroke bg-white p-5 shadow-1 dark:border-stroke-dark dark:bg-gray-dark";
const emptyHistory = { page: 1, pageSize: 10, total: 0, totalPages: 1 };
const scanTime = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const scanColumns: WebAAdminColumn<CheckIn>[] = [
  { label: "เวลา", width: "23%", render: ({ scannedAt }) => scanTime.format(new Date(scannedAt)) },
  { label: "นักเรียน", render: ({ studentName, nationalId }) => <>{studentName}<p className="text-xs text-dark-6">{nationalId}</p></> },
  { label: "บาร์โค้ด", width: "25%", className: "font-mono", render: ({ barcode }) => barcode },
];

function getBarcode(value: string) {
  const code = value.trim().replace(/^\]C0/i, "").replace(/[๐-๙０-９]/g, (digit) => {
    const zero = digit >= "０" ? "０" : "๐";
    return String(digit.charCodeAt(0) - zero.charCodeAt(0));
  });
  return /^\d{8}$/.test(code) ? code : null;
}

export default function GatpatCheckinPage() {
  const [state, setState] = useState<Bootstrap | null>(null); const [round, setRound] = useState("MORNING"); const [locationId, setLocationId] = useState(""); const [barcode, setBarcode] = useState(""); const [sessionId, setSessionId] = useState(""); const [message, setMessage] = useState(""); const [result, setResult] = useState<{ name: string; location: string; barcode: string; nationalId: string; checkedAt: string } | null>(null); const [busy, setBusy] = useState(false); const [refreshing, setRefreshing] = useState(false);
  const [submitOnTab, setSubmitOnTab] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const barcodeInput = useRef<HTMLInputElement>(null);
  const scanInProgress = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const historyView = useRef<HistoryView>({ sessionId: "", page: 1, pageSize: 10 });
  const load = useCallback(async (selection: Partial<HistoryView> = {}) => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const view = { ...historyView.current, ...selection };
    historyView.current = view;
    const query = new URLSearchParams({ page: String(view.page), pageSize: String(view.pageSize) });
    if (view.sessionId) query.set("sessionId", view.sessionId);
    try {
      const response = await fetch(`/api/gatpat/admin/checkin/bootstrap?${query}`, { cache: "no-store", signal: controller.signal });
      const body = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(body.message || "โหลด session ไม่สำเร็จ");
      const { sessionId: activeId, meta } = (body as Bootstrap).history;
      historyView.current = { sessionId: activeId ?? "", page: meta.page, pageSize: meta.pageSize };
      setState(body);
      setSessionId(activeId ?? "");
      setLocationId((current) => current || body.locations[0]?.id || "");
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "โหลด session ไม่สำเร็จ");
    } finally {
      if (activeRequest.current === controller && !controller.signal.aborted) {
        activeRequest.current = null;
        setHistoryLoading(false);
        setRefreshing(false);
      }
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (!activeRequest.current && document.visibilityState === "visible") {
        setRefreshing(true);
        void load();
      }
    }, 10_000);
    return () => {
      window.clearInterval(timer);
      activeRequest.current?.abort();
    };
  }, [load]);
  const selectedSession = useMemo(() => state?.sessions.find((session) => session.id === sessionId) ?? null, [state, sessionId]);
  const history = state && (state.history.sessionId ?? "") === sessionId ? state.history : null;
  const canScan = Boolean(selectedSession && state?.isCheckInOpen && !busy);

  function loadHistory(selection: Partial<HistoryView>) {
    setHistoryLoading(true);
    return load(selection);
  }

  async function startSession() {
    if (selectedSession && !window.confirm("จะปิด session เดิมของบัญชีนี้และเปิด session ใหม่ ต้องการดำเนินการหรือไม่?")) return;
    setBusy(true);
    setMessage("");
    setResult(null);
    setBarcode("");
    barcodeInput.current?.focus();
    try {
      const response = await fetch("/api/gatpat/admin/checkin/sessions", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ examRound: round, examLocationId: locationId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "เปิด session ไม่สำเร็จ");
      setSessionId(body.id);
      setMessage("เปิด session ใหม่แล้ว · session ก่อนหน้าถูกปิดและประวัติเดิมยังคงอยู่");
      await loadHistory({ sessionId: body.id, page: 1 });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  function handleBarcodeKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    const tab = submitOnTab && event.key === "Tab";
    if (!tab && event.key !== "Enter") return;
    const value = event.currentTarget.value;
    if (!value.trim()) return;

    if (!getBarcode(value)) {
      event.preventDefault();
      setResult(null);
      setMessage("กรุณาสแกนบาร์โค้ดสมัครสอบ 8 หลักอีกครั้ง");
      setBarcode("");
    } else if (tab || event.repeat) {
      event.preventDefault();
      if (tab && !event.repeat && canScan) event.currentTarget.form?.requestSubmit();
    }
  }

  async function scan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = getBarcode(barcodeInput.current?.value ?? "");
    if (!code || !canScan || scanInProgress.current) return;

    scanInProgress.current = true;
    setBusy(true);
    setMessage("");
    setResult(null);
    setBarcode("");
    barcodeInput.current?.focus();
    try {
      const response = await fetch("/api/gatpat/admin/checkin/scan", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ barcode: code, sessionId }),
      });
      const body = await response.json();
      if (!response.ok) {
        if (response.status >= 500 || response.status === 429) setBarcode((current) => current || code);
        setMessage(body.message || (body.duplicate ? "รายการนี้เช็คอินแล้ว" : "เช็คอินไม่สำเร็จ"));
        return;
      }
      setResult({ name: body.studentName, location: body.location, barcode: code, nationalId: body.nationalId ?? "", checkedAt: new Date(body.checkIn?.scannedAt ?? Date.now()).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", second: "2-digit" }) });
      setMessage("เช็คอินสำเร็จ");
      setRefreshing(true);
      void load();
    } catch (error) {
      setBarcode((current) => current || code);
      setMessage(error instanceof Error ? error.message : "เกิดข้อผิดพลาด");
    } finally {
      scanInProgress.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="mt-1 text-2xl font-bold text-dark dark:text-white">Check-in หน้างาน</h1><p className="mt-1 text-sm text-dark-6">สแกนบาร์โค้ด 8 หลัก · อัปเดตรายการล่าสุดทุก 10 วินาที{refreshing ? " · กำลังอัปเดต" : ""}</p></div><span className={`rounded-full px-3 py-1 text-sm font-semibold ${state?.isCheckInOpen ? "bg-green/10 text-green" : "bg-red/10 text-red"}`}>{state?.isCheckInOpen ? "ระบบเปิด" : "ระบบปิด"}</span></div>
    {message && <p role="status" className={`rounded-lg border p-3 text-sm ${result ? "border-green/20 bg-green/5 text-green" : "border-stroke bg-white text-dark-6 dark:border-stroke-dark dark:bg-gray-dark"}`}>{message}</p>}
    {result && <section className="rounded-xl border border-green/30 bg-green/5 p-5"><p className="text-sm font-semibold text-green">ยืนยันการเข้าสอบสำเร็จ</p><div className="mt-3 grid gap-3 sm:grid-cols-4"><div><p className="text-xs text-dark-6">ชื่อ</p><p className="font-semibold text-dark dark:text-white">{result.name}</p></div><div><p className="text-xs text-dark-6">เลขบัตร</p><p className="font-mono font-semibold text-dark dark:text-white">{result.nationalId || "—"}</p></div><div><p className="text-xs text-dark-6">บาร์โค้ด</p><p className="font-mono font-semibold text-dark dark:text-white">{result.barcode}</p></div><div><p className="text-xs text-dark-6">เวลา</p><p className="font-semibold text-dark dark:text-white">{result.checkedAt}</p></div></div><p className="mt-2 text-sm text-dark-6">{result.location}</p></section>}
    {!state?.isCheckInOpen && <p className="rounded-lg border border-amber/30 bg-amber/10 p-4 text-sm text-amber-800">ผู้ดูแลระบบปิด Check-in ไว้ จึงไม่สามารถบันทึกการสแกนได้</p>}
    <div className="grid gap-5 xl:grid-cols-[minmax(300px,0.9fr)_minmax(0,1.4fr)]">
      <section className={card}><div className="flex items-center justify-between"><div><h2 className="font-semibold text-dark dark:text-white">เปิดรอบเช็คอิน</h2><p className="mt-1 text-xs text-dark-6">เริ่ม session ใหม่จะปิด session ที่เปิดก่อนหน้าของบัญชีนี้</p></div><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">ปี {((new Date().getFullYear() + 543)).toLocaleString("th-TH")}</span></div><div className="mt-4 grid gap-3"><label className="grid gap-1 text-xs text-dark-6">รอบสอบ<AdminSelect value={round} onChange={setRound} options={[{ value: "MORNING", label: "เช้า" }, { value: "AFTERNOON", label: "บ่าย" }]} ariaLabel="รอบสอบ" /></label><label className="grid gap-1 text-xs text-dark-6">สนามสอบ<AdminSelect value={locationId} onChange={setLocationId} options={(state?.locations ?? []).map((item) => ({ value: item.id, label: `${item.code} · ${item.name} ${item.province ?? ""}` }))} ariaLabel="สนามสอบ" /></label><button disabled={busy || !locationId} onClick={() => void startSession()} className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">{selectedSession ? "บันทึกยอดจุดนี้แล้วเริ่มนับใหม่" : "เปิด session เช็คอิน"}</button></div><h3 className="mt-6 text-sm font-semibold text-dark dark:text-white">เลือก session ที่เปิดอยู่</h3><div className="mt-2 space-y-2">{state?.sessions.map((session) => <button key={session.id} disabled={busy} onClick={() => { setSessionId(session.id); setBarcode(""); barcodeInput.current?.focus(); void loadHistory({ sessionId: session.id, page: 1 }); }} className={`w-full rounded-lg border p-3 text-left ${session.id === sessionId ? "border-primary bg-primary/5" : "border-stroke dark:border-stroke-dark"}`}><div className="flex justify-between gap-2"><span className="text-sm font-semibold text-dark dark:text-white">{session.name}</span><span className="text-sm font-bold text-primary">{session.checkedInCount.toLocaleString("th-TH")} คน</span></div><p className="mt-1 text-xs text-dark-6">{session.examLocation?.name ?? "ไม่ระบุสนาม"} · {session.examRound}</p></button>)}{!state?.sessions.length && <p className="rounded-lg border border-dashed border-stroke p-4 text-center text-sm text-dark-6">ยังไม่มี session ที่เปิดอยู่</p>}</div></section>
      <section className={card}><div className="flex items-center justify-between"><div><h2 className="font-semibold text-dark dark:text-white">สแกนบาร์โค้ด</h2><p className="mt-1 text-xs text-dark-6">{selectedSession ? `${selectedSession.name} · ${selectedSession.examLocation?.name ?? "ไม่ระบุสนาม"}` : "เลือก session ก่อนเริ่มสแกน"}</p></div><span className="rounded-full bg-gray-2 px-3 py-1 text-xs font-medium text-dark-6 dark:bg-dark-2">{selectedSession?.checkedInCount ?? 0} เช็คอิน</span></div><form onSubmit={scan} className="mt-5 space-y-3">
        <input
          ref={barcodeInput}
          aria-label="บาร์โค้ดสมัครสอบ"
          aria-describedby="barcode-help"
          className="w-full rounded-xl border border-stroke bg-gray-2 px-4 py-5 text-center font-mono text-3xl tracking-[0.3em] text-dark placeholder:text-gray-5 dark:border-stroke-dark dark:bg-dark-2 dark:text-white"
          value={barcode}
          onChange={(event) => setBarcode(event.target.value)}
          onKeyDown={handleBarcodeKey}
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder="00000000"
          required
        />
        <p id="barcode-help" className="text-center text-xs text-dark-6">สแกนบาร์โค้ดสมัครสอบ 8 หลัก แล้วกด Enter หรือกดยืนยัน</p>
        <label className="flex items-center gap-2 text-xs text-dark-6">
          <input type="checkbox" checked={submitOnTab} onChange={(event) => setSubmitOnTab(event.target.checked)} />
          ส่งเมื่อเครื่องสแกนกด Tab
        </label>
        <button type="submit" disabled={!canScan || !getBarcode(barcode)} className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-white disabled:opacity-40">{busy ? "กำลังตรวจสอบ…" : "ยืนยัน Check-in"}</button>
      </form>
      <div className="mt-6 space-y-2">
        <h3 className="text-sm font-semibold text-dark dark:text-white">รายการสแกนล่าสุด</h3>
        <WebAAdminTable
          caption="รายการสแกนล่าสุด"
          rows={history?.items ?? []}
          columns={scanColumns}
          getRowKey={(item) => item.id}
          loading={historyLoading}
          emptyMessage="ยังไม่มีประวัติใน session นี้"
          pagination={{
            meta: history?.meta ?? emptyHistory,
            onPageChange: (page) => void loadHistory({ page }),
            onPageSizeChange: (pageSize) => void loadHistory({ page: 1, pageSize }),
          }}
        />
      </div>
      </section>
    </div>
  </div>;
}
