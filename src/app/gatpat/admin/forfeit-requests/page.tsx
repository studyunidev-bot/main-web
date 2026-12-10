"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FiDownload, FiEdit2, FiEye, FiFileText, FiUsers, FiX } from "react-icons/fi";
import WebAAdminTable, { type WebAAdminColumn, type WebAPageMeta } from "@/components/Gatpat/WebAAdminTable";
import { useAdminTablePage } from "@/components/Gatpat/useAdminTablePage";
import AdminSelect from "../AdminSelect";

type RequestRow = {
  id: string;
  enrollmentId: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  reason: string;
  fullName: string;
  address: string;
  phone: string;
  submittedAt: string;
  processedAt: string | null;
  academicYear: number;
  examRound: string;
  barcode: string;
  sourceType: string;
  nationalId: string;
  studentName: string;
  location: string;
  province: string;
};

type RequestList = { items: RequestRow[]; meta: WebAPageMeta };
const endpoint = "/api/gatpat/admin/forfeit-requests";
const card = "rounded-xl border border-stroke bg-white shadow-1 dark:border-stroke-dark dark:bg-gray-dark";
const labels = { PENDING: "รอดำเนินการ", IN_PROGRESS: "กำลังดำเนินการ", COMPLETED: "สำเร็จ" };
const statusOptions = Object.entries(labels).map(([value, label]) => ({ value, label }));
const categoryOptions = [
  { value: "", label: "ทุกหมวดหมู่" },
  { value: "onsite-review", label: "Onsite Review" },
  { value: "simulated-exam", label: "สอบจำลอง" },
  { value: "other", label: "อื่น ๆ" },
];

function categoryOf(row: RequestRow) {
  return row.sourceType === "ONSITE_EXCEL" ? "onsite-review" : row.sourceType === "SIMULATED_EXCEL" ? "simulated-exam" : "other";
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" });
}

async function downloadExcel(params: URLSearchParams) {
  const [response, { default: ExcelJS }] = await Promise.all([
    fetch(`${endpoint}?${params}`, { cache: "no-store" }),
    import("exceljs"),
  ]);
  const rows = await response.json();
  if (!response.ok) throw new Error(rows.message || "ส่งออก Excel ไม่สำเร็จ");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("คำขอสละสิทธิ์");
  sheet.columns = [
    { header: "ชื่อผู้สมัคร", key: "name", width: 28 },
    { header: "เลขประจำตัว", key: "id", width: 18 },
    { header: "บาร์โค้ด", key: "barcode", width: 14 },
    { header: "หมวดหมู่", key: "category", width: 20 },
    { header: "กิจกรรม", key: "event", width: 34 },
    { header: "ปีการศึกษา", key: "year", width: 14 },
    { header: "รอบสอบ", key: "round", width: 16 },
    { header: "เหตุผล", key: "reason", width: 45 },
    { header: "ผู้ติดต่อ", key: "contact", width: 24 },
    { header: "โทรศัพท์", key: "phone", width: 18 },
    { header: "สนามสอบ", key: "location", width: 30 },
    { header: "วันที่ยื่น", key: "submitted", width: 24 },
    { header: "สถานะ", key: "status", width: 22 },
  ];
  for (const row of rows as RequestRow[]) {
    const category = categoryOf(row);
    sheet.addRow({
      name: row.studentName, id: row.nationalId, barcode: row.barcode, category,
      event: category === "onsite-review" ? "กิจกรรมติวเก็งข้อสอบ" : "กิจกรรมสอบจำลองเสมือนจริง",
      year: row.academicYear, round: row.examRound, reason: row.reason, contact: row.fullName,
      phone: row.phone, location: [row.location, row.province].filter(Boolean).join(" · "),
      submitted: formatDate(row.submittedAt), status: labels[row.status],
    });
  }
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E1B4B" } };
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `web-a-forfeit-${new Date().toISOString().slice(0, 10)}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function GatpatForfeitRequestsPage() {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ q: "", status: "", category: "" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<RequestRow | null>(null);
  const params = new URLSearchParams(filters);
  const pageParams = new URLSearchParams(params);
  pageParams.set("page", String(page));
  pageParams.set("pageSize", String(pageSize));
  const { data, loading, error, reload } = useAdminTablePage<RequestList>(`${endpoint}?${pageParams}`, "โหลดคำขอไม่สำเร็จ");
  const pendingSearch = search.trim() !== filters.q;

  useEffect(() => {
    const q = search.trim();
    if (q === filters.q) return;
    const timer = window.setTimeout(() => {
      setFilters((current) => ({ ...current, q }));
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, filters.q]);

  function changeFilter(key: "status" | "category", value: string) {
    setFilters((current) => ({ ...current, q: search.trim(), [key]: value }));
    setPage(1);
  }

  async function setStatus(row: RequestRow, status: RequestRow["status"]) {
    if (busyId || row.status === "COMPLETED" || row.status === status) return;
    if (status === "COMPLETED" && !window.confirm("ยืนยันปิดคำขอนี้ว่าสำเร็จหรือไม่? ใบสมัครที่เชื่อมอยู่จะถูกยกเลิก")) return;
    setBusyId(row.id);
    setNotice("");
    try {
      const response = await fetch(`${endpoint}/${encodeURIComponent(row.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "อัปเดตไม่สำเร็จ");
      setNotice("อัปเดตสถานะแล้ว");
      if (filters.status && data?.items.length === 1) {
        setPage((current) => current === page ? Math.max(1, current - 1) : current);
      }
      reload();
      setSelected((current) => current?.id === row.id ? { ...current, status, processedAt: body.processedAt } : current);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "เปลี่ยนสถานะไม่สำเร็จ");
    } finally {
      setBusyId("");
    }
  }

  async function exportExcel() {
    setExporting(true);
    setNotice("");
    try {
      await downloadExcel(params);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "ส่งออก Excel ไม่สำเร็จ");
    } finally {
      setExporting(false);
    }
  }

  const columns: WebAAdminColumn<RequestRow>[] = [
    {
      label: "ชื่อ / เลขประจำตัว",
      width: "19%",
      render: (row) => (
        <>
          <p className="font-semibold">{row.studentName}</p>
          <p className="mt-1 font-mono text-xs text-dark-6">{row.nationalId} · {row.barcode}</p>
        </>
      ),
    },
    {
      label: "ใบสมัคร / หมวดหมู่",
      width: "21%",
      render: (row) => (
        <>
          <p>{row.academicYear.toLocaleString("th-TH")} · {row.examRound}</p>
          <p className="mt-1 text-xs">{row.location || "ไม่ระบุสนาม"}{row.province ? ` · ${row.province}` : ""}</p>
          <p className="mt-1 text-xs text-dark-6">{categoryOf(row)}</p>
        </>
      ),
    },
    {
      label: "เหตุผล / ติดต่อ",
      width: "21%",
      render: (row) => (
        <>
          <p className="line-clamp-2">{row.reason}</p>
          <p className="mt-1 text-xs text-dark-6">{row.fullName} · {row.phone}</p>
        </>
      ),
    },
    { label: "วันที่ส่ง", width: "13%", render: (row) => <span className="text-xs">{formatDate(row.submittedAt)}</span> },
    {
      label: "สถานะ",
      width: "18%",
      render: (row) => (
        <>
          <p className="mb-1.5 inline-block rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{labels[row.status]}</p>
          <div className="flex min-w-0 items-center gap-1.5">
            <FiEdit2 aria-hidden="true" className="shrink-0 text-dark-6" />
            <AdminSelect
              ariaLabel="เปลี่ยนสถานะ"
              disabled={Boolean(busyId) || loading || row.status === "COMPLETED"}
              value={row.status}
              onChange={(value) => void setStatus(row, value as RequestRow["status"])}
              options={statusOptions}
              className="min-w-0 flex-1"
            />
          </div>
        </>
      ),
    },
    {
      label: "รายละเอียด",
      render: (row) => (
        <button type="button" onClick={() => setSelected(row)} aria-label="ดูรายละเอียด" title="ดูรายละเอียด" className="inline-flex size-10 max-w-full items-center justify-center rounded-lg border border-stroke text-base text-primary">
          <FiEye aria-hidden="true" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mt-1 text-2xl font-bold text-dark dark:text-white">คำขอสละสิทธิ์</h1>
          <p className="mt-1 text-sm text-dark-6">ตรวจสอบคำขอและเปลี่ยนสถานะรายใบสมัคร</p>
        </div>
        <button
          type="button"
          onClick={() => void exportExcel()}
          disabled={loading || pendingSearch || exporting || !data?.meta.total}
          title="ส่งออก Excel"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          <FiDownload aria-hidden="true" />
          {exporting ? "กำลังส่งออก…" : `ส่งออก Excel (${data?.meta.total ?? 0})`}
        </button>
      </div>
      {notice && <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-dark dark:text-white">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-red/20 bg-white p-3 text-sm text-red dark:bg-gray-dark">{error}</p>}
      <section className={`${card} grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,200px)_minmax(0,200px)]`}>
        <input
          className="min-w-0 rounded-lg border border-stroke px-3 py-2 text-sm dark:border-stroke-dark dark:bg-dark-2 dark:text-white"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="ค้นหาชื่อ เลขประจำตัว บาร์โค้ด หรือเหตุผล"
          aria-label="ค้นหาคำขอสละสิทธิ์"
        />
        <AdminSelect value={filters.status} onChange={(value) => changeFilter("status", value)} options={[{ value: "", label: "ทุกสถานะ" }, ...statusOptions]} ariaLabel="กรองสถานะ" />
        <AdminSelect value={filters.category} onChange={(value) => changeFilter("category", value)} options={categoryOptions} ariaLabel="กรองหมวดหมู่" />
      </section>
      <section aria-labelledby="forfeit-list-title" className="space-y-3">
        <h2 id="forfeit-list-title" className="font-semibold text-dark dark:text-white">รายการคำขอ</h2>
        <WebAAdminTable
          caption="รายการคำขอสละสิทธิ์"
          rows={data?.items ?? []}
          columns={columns}
          getRowKey={(row) => row.id}
          pagination={{
            meta: data?.meta ?? { page, pageSize, total: 0, totalPages: 1 },
            onPageChange: setPage,
            onPageSizeChange: (size) => { setPageSize(size); setPage(1); },
          }}
          loading={loading}
          emptyMessage="ไม่พบคำขอตามเงื่อนไข"
        />
      </section>
      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setSelected(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="forfeit-detail-title" className={`${card} max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6 [overflow-wrap:anywhere]`} onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-primary">รายละเอียดคำขอสละสิทธิ์</p>
                <h2 id="forfeit-detail-title" className="mt-1 text-xl font-bold text-dark dark:text-white">{selected.studentName} · {selected.nationalId}</h2>
              </div>
              <button type="button" onClick={() => setSelected(null)} title="ปิด" className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-stroke px-3 py-2 text-sm"><FiX aria-hidden="true" />ปิด</button>
            </div>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                ["ผู้ยื่นคำขอ", selected.fullName],
                ["สถานะ", labels[selected.status]],
                ["หมวดหมู่", categoryOf(selected)],
                ["บาร์โค้ด", selected.barcode],
                ["ปี / รอบสอบ", `${selected.academicYear.toLocaleString("th-TH")} · ${selected.examRound}`],
                ["สนามสอบ", [selected.location, selected.province].filter(Boolean).join(" · ")],
                ["ส่งคำขอเมื่อ", formatDate(selected.submittedAt)],
                ["อัปเดตล่าสุด", selected.processedAt ? formatDate(selected.processedAt) : "—"],
                ["เบอร์โทรศัพท์", selected.phone],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-gray-2 p-3 dark:bg-dark-2">
                  <dt className="text-xs text-dark-6">{label}</dt>
                  <dd className="mt-1 text-sm font-medium text-dark dark:text-white">{value || "—"}</dd>
                </div>
              ))}
              <div className="rounded-lg bg-gray-2 p-3 dark:bg-dark-2 sm:col-span-2">
                <dt className="text-xs text-dark-6">เหตุผล</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-dark dark:text-white">{selected.reason}</dd>
              </div>
              <div className="rounded-lg bg-gray-2 p-3 dark:bg-dark-2 sm:col-span-2">
                <dt className="text-xs text-dark-6">ที่อยู่ติดต่อ</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm text-dark dark:text-white">{selected.address || "—"}</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link title="ไปหน้าจัดการนักเรียน" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white" href={`/gatpat/admin/students?q=${encodeURIComponent(selected.nationalId)}`}>
                <FiUsers aria-hidden="true" />ไปหน้าจัดการนักเรียน
              </Link>
              <Link title="เปิดใบสมัครที่เกี่ยวข้อง" className="inline-flex items-center gap-2 rounded-lg border border-stroke px-4 py-2 text-sm font-semibold text-primary" href={`/gatpat/admin/enrollments?q=${encodeURIComponent(selected.barcode)}`}>
                <FiFileText aria-hidden="true" />เปิดใบสมัครที่เกี่ยวข้อง
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
