"use client";

import { type ChangeEvent, useState } from "react";
import ThaiDatePicker from "@/components/Gatpat/ThaiDatePicker";
import WebAAdminTable, { type WebAAdminColumn, type WebAPageMeta } from "@/components/Gatpat/WebAAdminTable";
import { useAdminTablePage } from "@/components/Gatpat/useAdminTablePage";
import AdminSelect from "../AdminSelect";
import { importHistoryFilename } from "./original-filename";

type ImportSummary = { fileId: string; rowCount: number; successCount: number; failedCount: number; warnings?: string[]; errors?: string[] };
type PreviewResult = {
  previewId: string;
  expiresAt: string;
  changes: { total: number; counts: Record<string, number> };
  result: { locations: ImportSummary | null; onsite: ImportSummary | null; simulated: ImportSummary | null };
};
type HistoryRow = { id: string; originalName: string; academicYear: number | null; uploadedAt: string; rowCount: number; successCount: number; changeCount: number; rolledBackAt: string | null };
type ChangeRow = { id: string; sequence: number; modelName: string; action: string; recordId: string | null; beforeData: unknown; afterData: unknown };
type PageRequest = { page: number; pageSize: number };
type PageResult<Row> = { items: Row[]; meta: WebAPageMeta };

const firstPage: PageRequest = { page: 1, pageSize: 10 };
const bangkokTimestamp = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "medium" });
const wrappedCode = "text-xs [overflow-wrap:anywhere]";

function ChangeValue({ value }: { value: unknown }) {
  return <pre className={`${wrappedCode} max-h-48 overflow-y-auto whitespace-pre-wrap`}>{JSON.stringify(value, null, 2)}</pre>;
}

const changeColumns: WebAAdminColumn<ChangeRow>[] = [
  { label: "ลำดับ", width: "8%", render: (item) => item.sequence + 1 },
  { label: "ตาราง", width: "12%", render: (item) => item.modelName },
  { label: "การทำงาน", width: "12%", render: (item) => item.action },
  { label: "Record ID", width: "16%", render: (item) => <span className={`${wrappedCode} font-mono`}>{item.recordId ?? "หลายรายการ"}</span> },
  { label: "ก่อนแก้", width: "26%", render: (item) => <ChangeValue value={item.beforeData} /> },
  { label: "หลังแก้", width: "26%", render: (item) => <ChangeValue value={item.afterData} /> },
];

function pageQuery({ page, pageSize }: PageRequest) {
  return `page=${page}&pageSize=${pageSize}`;
}

export default function GatpatImportsPage() {
  const [year, setYear] = useState(String(new Date().getFullYear() + 543));
  const [onsiteRound, setOnsiteRound] = useState("MORNING");
  const [simulatedRound, setSimulatedRound] = useState("AFTERNOON");
  const [examDate, setExamDate] = useState("");
  const [files, setFiles] = useState<Record<string, File | null>>({ locations: null, onsite: null, simulated: null });
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(firstPage);
  const [changesPage, setChangesPage] = useState(firstPage);

  const history = useAdminTablePage<PageResult<HistoryRow>>(
    `/api/gatpat/admin/imports?${pageQuery(historyPage)}`,
    "โหลดประวัติการนำเข้าไม่สำเร็จ",
  );
  const changes = useAdminTablePage<PageResult<ChangeRow>>(
    preview ? `/api/gatpat/admin/imports/previews/${encodeURIComponent(preview.previewId)}/changes?${pageQuery(changesPage)}` : null,
    "โหลดรายการเปลี่ยนแปลงไม่สำเร็จ",
  );

  function changeFile(key: string, event: ChangeEvent<HTMLInputElement>) {
    setFiles((current) => ({ ...current, [key]: event.target.files?.[0] ?? null }));
    setPreview(null);
    setMessage("");
  }

  async function submit(mode: "preview" | "apply") {
    if (mode === "apply" && !preview) return;
    if (mode === "apply" && !window.confirm("ยืนยันนำเข้าข้อมูลตามไฟล์ที่ preview แล้วหรือไม่? ระบบจะอัปเดตรายการที่ตรงกันและเพิ่มรายการใหม่")) return;
    setBusy(true); setMessage("");
    const form = new FormData();
    form.set("academicYear", year);
    form.set("onsiteRound", onsiteRound);
    form.set("simulatedRound", simulatedRound);
    if (examDate) form.set("examDate", examDate);
    for (const key of ["locations", "onsite", "simulated"]) if (files[key]) form.set(key, files[key] as File);
    try {
      const response = mode === "preview"
        ? await fetch("/api/gatpat/admin/imports/preview", { method: "POST", body: form })
        : await fetch("/api/gatpat/admin/imports/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ previewId: preview?.previewId }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "นำเข้าข้อมูลไม่สำเร็จ");
      if (mode === "preview") {
        setPreview(body);
        setChangesPage((current) => ({ ...current, page: 1 }));
      } else {
        setPreview(null);
        setHistoryPage((current) => ({ ...current, page: 1 }));
        history.reload();
      }
      setMessage(mode === "preview" ? "Preview เสร็จแล้ว ยังไม่มีการบันทึกข้อมูล" : "นำเข้าข้อมูลเสร็จแล้ว");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "เกิดข้อผิดพลาด");
    } finally { setBusy(false); }
  }

  async function rollBack(item: HistoryRow) {
    if (!window.confirm("ยืนยันย้อนกลับรายการนี้? หากข้อมูลถูกแก้ภายหลัง ระบบจะปฏิเสธเพื่อป้องกันการทับข้อมูล")) return;
    setRollingBackId(item.id);
    setMessage("");
    try {
      const response = await fetch(`/api/gatpat/admin/imports/${encodeURIComponent(item.id)}/rollback`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "ย้อนกลับการนำเข้าไม่สำเร็จ");
      setMessage("ย้อนกลับการนำเข้าแล้ว");
      history.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ย้อนกลับการนำเข้าไม่สำเร็จ");
    } finally {
      setRollingBackId(null);
    }
  }

  const historyColumns: WebAAdminColumn<HistoryRow>[] = [
    { label: "ชื่อไฟล์", width: "33%", render: (item) => <span className="font-medium [overflow-wrap:anywhere]">{importHistoryFilename(item.originalName)}</span> },
    { label: "ปีการศึกษา", width: "12%", render: (item) => item.academicYear ? `พ.ศ. ${item.academicYear}` : "—" },
    { label: "ผลการนำเข้า", width: "21%", render: (item) => `${item.successCount}/${item.rowCount} แถว · ${item.changeCount} การเปลี่ยนแปลง` },
    { label: "เวลานำเข้า", width: "18%", render: (item) => bangkokTimestamp.format(new Date(item.uploadedAt)) },
    { label: "การทำรายการ", width: "16%", render: (item) => (
      item.rolledBackAt ? <span className="text-dark-6">ย้อนกลับแล้ว</span> : item.changeCount > 0 ? (
        <button type="button" disabled={rollingBackId !== null || busy} className="rounded border border-red-700 px-3 py-2 text-sm text-red-800 dark:text-red-300 disabled:opacity-50" onClick={() => void rollBack(item)}>
          {rollingBackId === item.id ? "กำลังย้อนกลับ…" : "ย้อนกลับ"}
        </button>
      ) : "—"
    ) },
  ];

  const fileSummaries: ReadonlyArray<readonly [string, ImportSummary | null]> = preview?.result ? [
    ["ไฟล์สถานที่", preview.result.locations],
    ["ไฟล์ Onsite", preview.result.onsite],
    ["ไฟล์ Simulated", preview.result.simulated],
  ] : [];
  const summaries = fileSummaries.filter((entry): entry is readonly [string, ImportSummary] => Boolean(entry[1]));

  return (
    <>
      <p className="text-sm font-medium text-primary">ระบบสมัครสอบ · เว็บ A</p><h1 className="mt-1 text-2xl font-bold text-dark dark:text-white">นำเข้าข้อมูล Excel</h1>
      <div className="mt-5 rounded-xl border border-amber/20 bg-amber/5 p-4 text-sm leading-6 text-dark-6">
        Preview นี้รัน parser จริงภายใน transaction แล้วย้อนรายการฐานข้อมูลทั้งหมดก่อนตอบกลับ ระบบเก็บประวัติเดิมและไม่ soft-delete รายการที่หายจากไฟล์อัตโนมัติ
      </div>
      <div className="mt-5 grid gap-4 rounded-xl border border-stroke bg-white p-5 shadow-1 dark:border-stroke-dark dark:bg-gray-dark">
        <label className="grid max-w-xs gap-2 text-sm">ปีการศึกษา (พ.ศ.)<input className="rounded border p-3" type="number" min="2500" value={year} onChange={(event) => { setYear(event.target.value); setPreview(null); }} /></label>
        <div className="grid gap-4 sm:grid-cols-3"><label className="grid gap-2 text-sm">รอบสอบ Onsite<AdminSelect value={onsiteRound} onChange={(value) => { setOnsiteRound(value); setPreview(null); }} options={[{ value: "MORNING", label: "เช้า" }, { value: "AFTERNOON", label: "บ่าย" }]} ariaLabel="รอบสอบ Onsite" /></label><label className="grid gap-2 text-sm">รอบสอบจำลอง<AdminSelect value={simulatedRound} onChange={(value) => { setSimulatedRound(value); setPreview(null); }} options={[{ value: "MORNING", label: "เช้า" }, { value: "AFTERNOON", label: "บ่าย" }]} ariaLabel="รอบสอบจำลอง" /></label><label className="grid gap-2 text-sm">วันที่สอบ<ThaiDatePicker label="วันที่สอบ" value={examDate} onChange={(date) => { setExamDate(date); setPreview(null); }} /></label></div>
        {[["locations", "ไฟล์สนามสอบ"], ["onsite", "ไฟล์ผู้สมัคร Onsite"], ["simulated", "ไฟล์สอบจำลอง"]].map(([key, label]) => <label key={key} className="grid gap-2 text-sm">{label}<input className="rounded border p-2" type="file" accept=".xlsx,.csv" onChange={(event) => changeFile(key, event)} />{files[key] && <span className="text-xs text-slate-500">{files[key]?.name}</span>}</label>)}
        <div className="flex flex-wrap gap-3">
          <button disabled={busy || !Object.values(files).some(Boolean)} onClick={() => submit("preview")} className="rounded-lg border border-primary px-5 py-3 font-semibold text-primary disabled:opacity-50">{busy ? "กำลังประมวลผล…" : "ตรวจสอบ Preview"}</button>
          <button disabled={busy || !preview} onClick={() => submit("apply")} className="rounded-lg bg-primary px-5 py-3 font-semibold text-white disabled:opacity-50">ยืนยันนำเข้า</button>
        </div>
      </div>
      {message && <p role="status" className="mt-4 rounded border bg-white p-4">{message}</p>}
      {summaries.length > 0 && <section className="mt-6 space-y-4"><h2 className="text-xl font-semibold">ผลการวิเคราะห์ไฟล์</h2>{summaries.map(([label, summary]) => <article key={label} className="rounded-xl border bg-white p-5">
        <h3 className="font-semibold">{label} · {summary.fileId}</h3><p className="mt-2 text-sm">อ่าน {summary.rowCount} แถว · สำเร็จ {summary.successCount} · ผิดพลาด {summary.failedCount}</p>
        {!!summary.warnings?.length && <ul className="mt-3 list-disc pl-5 text-sm text-amber-800">{summary.warnings.map((warning: string, index: number) => <li key={index}>{warning}</li>)}</ul>}
        {!!summary.errors?.length && <ul className="mt-3 max-h-56 list-disc overflow-auto pl-5 text-sm text-red-800">{summary.errors.slice(0, 100).map((error: string, index: number) => <li key={index}>{error}</li>)}</ul>}
      </article>)}</section>}
      {preview && <section className="mt-6 rounded-xl border bg-white p-5"><h2 className="text-xl font-semibold">รายการเปลี่ยนแปลงก่อนยืนยัน</h2><p className="mt-2 text-sm">ทั้งหมด {preview.changes.total} รายการ · Preview ใช้ได้ถึง {new Date(preview.expiresAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</p><div className="mt-3 flex flex-wrap gap-2">{Object.entries(preview.changes.counts).map(([key, count]) => <span key={key} className="rounded-full bg-slate-100 px-3 py-1 text-sm">{key}: {count}</span>)}</div><p className="mt-3 text-sm text-slate-600">รายละเอียดรายแถวและค่าก่อน/หลังถูกเก็บใน change journal สำหรับตรวจสอบ ระบบจะไม่ใช้ Preview ที่หมดอายุหรือถูกใช้ไปแล้ว</p></section>}
      {preview && <section className="mt-4 space-y-3">
        <h3 className="font-semibold">รายละเอียดการเปลี่ยนแปลง</h3>
        {changes.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{changes.error}</p>}
        <WebAAdminTable
          caption="รายละเอียดการเปลี่ยนแปลง"
          rows={changes.data?.items ?? []}
          columns={changeColumns}
          getRowKey={(item) => item.id}
          loading={changes.loading}
          emptyMessage="ไม่พบการเปลี่ยนแปลงใน Preview นี้"
          pagination={{
            meta: changes.data?.meta ?? { ...changesPage, total: 0, totalPages: 1 },
            onPageChange: (page) => setChangesPage((current) => ({ ...current, page })),
            onPageSizeChange: (pageSize) => setChangesPage({ page: 1, pageSize }),
          }}
        />
      </section>}
      <section className="mt-8 space-y-3">
        <h2 className="text-xl font-semibold">ประวัติการนำเข้า</h2>
        {history.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{history.error}</p>}
        <WebAAdminTable
          caption="ประวัติการนำเข้า"
          rows={history.data?.items ?? []}
          columns={historyColumns}
          getRowKey={(item) => item.id}
          loading={history.loading}
          emptyMessage="ไม่พบประวัติการนำเข้า"
          pagination={{
            meta: history.data?.meta ?? { ...historyPage, total: 0, totalPages: 1 },
            onPageChange: (page) => setHistoryPage((current) => ({ ...current, page })),
            onPageSizeChange: (pageSize) => setHistoryPage({ page: 1, pageSize }),
          }}
        />
      </section>
    </>
  );
}
