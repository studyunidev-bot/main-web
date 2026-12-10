"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import WebAAdminTable, { type WebAPageMeta } from "@/components/Gatpat/WebAAdminTable";
import { useAdminTablePage } from "@/components/Gatpat/useAdminTablePage";
import { enrollmentStatusLabel } from "../../student/application-display";
import AdminSelect from "../AdminSelect";

type Enrollment = { id: string; academicYear: number; examRound: string; status: "DRAFT" | "REGISTERED" | "PAID" | "CANCELLED"; barcode: string; eventName: string; nationalId: string; studentName: string; location: string; province: string; updatedAt: string };
type Result = { items: Enrollment[]; meta: WebAPageMeta };
const card = "rounded-xl border border-stroke bg-white shadow-1 dark:border-stroke-dark dark:bg-gray-dark";
const statuses: Enrollment["status"][] = ["DRAFT", "REGISTERED", "PAID", "CANCELLED"];
const statusOptions = statuses.map((value) => ({ value, label: enrollmentStatusLabel[value] }));

export default function GatpatEnrollmentsPage() {
  const initialQuery = useSearchParams().get("q") ?? "";
  const [query, setQuery] = useState(initialQuery); const [search, setSearch] = useState(initialQuery); const [year, setYear] = useState(""); const [status, setStatus] = useState(""); const [page, setPage] = useState(1); const [pageSize, setPageSize] = useState(10); const [notice, setNotice] = useState(""); const [busyId, setBusyId] = useState("");
  const params = new URLSearchParams({ q: search, page: String(page), pageSize: String(pageSize) });
  if (/^\d{4}$/.test(year)) params.set("academicYear", year);
  if (status) params.set("status", status);
  const { data: result, loading, error, reload } = useAdminTablePage<Result>(`/api/gatpat/admin/enrollments?${params}`, "โหลดใบสมัครไม่สำเร็จ");
  async function update(row: Enrollment, next: Enrollment["status"]) {
    if (next === "CANCELLED" && !window.confirm(`ยืนยันยกเลิกใบสมัครของ ${row.studentName} (${row.barcode}) หรือไม่?`)) return;
    setBusyId(row.id); setNotice("");
    try { const response = await fetch(`/api/gatpat/admin/enrollments/${encodeURIComponent(row.id)}/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: next }) }); const body = await response.json(); if (!response.ok) throw new Error(body.message || "เปลี่ยนสถานะไม่สำเร็จ"); if (page > 1 && status && result?.items.length === 1) setPage(page - 1); else reload(); setNotice("อัปเดตสถานะใบสมัครแล้ว"); }
    catch (error) { setNotice(error instanceof Error ? error.message : "เปลี่ยนสถานะไม่สำเร็จ"); }
    finally { setBusyId(""); }
  }

  return <div className="space-y-5"><div><p className="text-sm font-medium text-primary">ระบบสมัครสอบ · เว็บ A</p><h1 className="mt-1 text-2xl font-bold text-dark dark:text-white">ใบสมัครและสถานะ</h1><p className="mt-1 text-sm text-dark-6">ตรวจใบสมัครทั้งหมดและจัดการสถานะตามสิทธิ์ของเจ้าหน้าที่</p></div>
    {(notice || error) && <p role="status" className="rounded-lg border border-stroke bg-white p-3 text-sm text-dark-6 dark:border-stroke-dark dark:bg-gray-dark">{error || notice}</p>}
    <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(query); }} className={`${card} grid gap-3 p-4 md:grid-cols-[minmax(240px,1fr)_150px_190px_auto]`}><input className="rounded-lg border border-stroke px-3 py-2 text-sm dark:border-stroke-dark dark:bg-dark-2" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาชื่อ เลขประจำตัว หรือบาร์โค้ด"/><input className="rounded-lg border border-stroke px-3 py-2 text-sm dark:border-stroke-dark dark:bg-dark-2" inputMode="numeric" value={year} onChange={(event) => { setYear(event.target.value.replace(/\D/g, "").slice(0, 4)); setPage(1); }} placeholder="ปี พ.ศ."/><AdminSelect value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "", label: "ทุกสถานะ" }, ...statusOptions]} ariaLabel="กรองสถานะใบสมัคร"/><button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">ค้นหา</button></form>
    <section className="space-y-2">
      <h2 className="font-semibold text-dark dark:text-white">รายการใบสมัคร</h2>
      <WebAAdminTable
        caption="รายการใบสมัคร"
        rows={result?.items ?? []}
        getRowKey={(row) => row.id}
        loading={loading}
        emptyMessage="ไม่พบใบสมัคร"
        pagination={{
          meta: result?.meta ?? { page, pageSize, total: 0, totalPages: 1 },
          onPageChange: setPage,
          onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
        }}
        columns={[
          { label: "ผู้สมัคร", width: "18%", render: (row) => <>
            <p className="font-semibold">{row.studentName}</p>
            <p className="mt-1 font-mono text-xs text-dark-6">{row.nationalId}</p>
          </> },
          { label: "กิจกรรม / ปี / รอบ", width: "19%", render: (row) => <>
            {row.eventName}<p className="mt-1 text-xs text-dark-6">พ.ศ. {row.academicYear.toLocaleString("th-TH")} · {row.examRound}</p>
          </> },
          { label: "สนามสอบ", width: "15%", render: (row) => <>
            {row.location || "—"}<p className="mt-1 text-xs text-dark-6">{row.province}</p>
          </> },
          { label: "บาร์โค้ด", width: "12%", render: (row) => <span className="font-mono">{row.barcode}</span> },
          { label: "สถานะ", width: "22%", render: (row) => (
            <AdminSelect ariaLabel={`สถานะ ${row.barcode}`} disabled={busyId === row.id} value={row.status} onChange={(value) => void update(row, value as Enrollment["status"])} options={statusOptions} />
          ) },
          { label: "อัปเดตล่าสุด", render: (row) => <span className="text-xs text-dark-6">{new Date(row.updatedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</span> },
        ]}
      />
    </section>
  </div>;
}
