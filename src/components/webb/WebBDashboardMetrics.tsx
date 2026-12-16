"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LuCheck,
  LuChevronDown,
  LuChevronRight,
  LuDownload,
  LuFilter,
} from "react-icons/lu";
import WebBThaiDatePicker from "./WebBThaiDatePicker";
import WebBAdminTable from "./WebBAdminTable";
import { formatThaiDate, toDateInputValue } from "./data";
import WebBTrendChart, {
  type TrendMetric,
  type TrendPoint,
} from "./WebBTrendChart";
import {
  downloadAdminApplicantsCsv,
  downloadAdminOrdersCsv,
  fetchAdminDashboardApi,
  fetchAdminOrdersApi,
  fetchAdminStudentsApi,
  type AdminDashboardMetrics,
  type AdminOrdersQuery,
} from "./admin/webb-admin-api";
import { webbBangkokDay } from "@/server/webb/dashboard-reporting";
import { isWebbLiveMode } from "./webb-runtime-mode";
import type {
  DemoOrder as Order,
  DemoStudent as Student,
} from "./admin/admin-types";

type Metric = "gmv" | "units" | "sku" | "orders";
const metrics: { id: Metric; label: string; color: string }[] = [
  { id: "gmv", label: "GMV", color: "#0d9488" },
  { id: "units", label: "สินค้าที่ขายได้", color: "#2563eb" },
  { id: "sku", label: "คำสั่งซื้อ SKU", color: "#9333ea" },
  { id: "orders", label: "คำสั่งซื้อ", color: "#ea580c" },
];
const baht = (n: number) =>
  `${n.toLocaleString("th-TH", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} บาท`;
const applicantLoadingMessage = "กำลังโหลดข้อมูลผู้สมัครจากระบบ…";
const dashboardDatePickerClass = `
  !min-w-0 w-40 [&_.wb-flatpickr-label]:sr-only
  [&_.wb-flatpickr-control>input]:pl-2 [&_.wb-flatpickr-control>input]:pr-[60px]
  [&_.wb-flatpickr-clear]:right-7 [&_.wb-flatpickr-icon]:right-2 [&_.wb-flatpickr-icon]:size-4
`;
const inRange = (day: string, from: string, to: string) =>
  (!from || day >= from) && (!to || day <= to);
const family = (product: string) =>
  ["TGAT", "TPAT", "A-Level", "NETSAT"].find((name) =>
    product.toUpperCase().includes(name.toUpperCase()),
  ) || "อื่นๆ";
const values = (rows: Order[]) => {
  const paid = rows.filter((row) => row.status === "สำเร็จ");
  return {
    gmv: paid.reduce((sum, row) => sum + row.charged, 0),
    units: paid.length,
    sku: new Set(paid.map((row) => row.product)).size,
    orders: rows.length,
  };
};

export default function WebBDashboardMetrics({
  orders,
  students,
  onOrderDetail,
}: {
  orders: Order[];
  students: Student[];
  onOrderDetail: (order: Order) => void;
}) {
  const [to, setTo] = useState(() => webbBangkokDay(new Date()));
  const [from, setFrom] = useState(() => `${to.slice(0, 7)}-01`);
  const [compareFrom, setCompareFrom] = useState("");
  const [compareTo, setCompareTo] = useState("");
  const [dashboardReport, setDashboardReport] = useState<{
    current: { metrics: AdminDashboardMetrics; buckets: { day: string; gmv: number; units: number; sku: number; orders: number }[] };
    comparison: { metrics: AdminDashboardMetrics; buckets: { day: string; gmv: number; units: number; sku: number; orders: number }[] } | null;
  } | null>(null);
  const liveApi = isWebbLiveMode();
  if (useInputsChanged(liveApi, from, to, compareFrom, compareTo) && (liveApi)) {
    setDashboardReport(null);
  }
  useEffect(() => {
    if (!liveApi) return;
    let active = true;

    const query = {
      from,
      to,
      ...(compareFrom && compareTo ? { compareFrom, compareTo } : {}),
    };
    void fetchAdminDashboardApi(query).then((result) => {
      const report = result.data?.report;
      const metrics = report?.current?.metrics;
      if (!report || !Array.isArray(report.current?.buckets) || !metrics ||
        ![metrics.gmv, metrics.units, metrics.sku, metrics.orders].every((value) => Number.isFinite(value) && value >= 0)) {
        throw new Error("Dashboard report response is invalid");
      }
      if (active) setDashboardReport(report);
    }).catch(() => {
      if (!active) return;
      setDashboardReport(null);
    });
    return () => { active = false; };
  }, [liveApi, from, to, compareFrom, compareTo]);
  const [product, setProduct] = useState<AdminOrdersQuery["family"] | "">("");
  const [tableMode, setTableMode] = useState<"orders" | "applicants">("orders");
  const [liveOrderRows, setLiveOrderRows] = useState<Order[]>([]);
  const [liveOrderTotal, setLiveOrderTotal] = useState(0);
  const [liveOrderPageCount, setLiveOrderPageCount] = useState(1);
  const [liveOrderPage, setLiveOrderPage] = useState(0);
  const [liveOrderPageSize, setLiveOrderPageSize] = useState(10);
  const [liveOrderQuery, setLiveOrderQuery] = useState("");
  const [liveOrderLoading, setLiveOrderLoading] = useState(false);
  const [liveOrderError, setLiveOrderError] = useState("");
  const [liveApplicants, setLiveApplicants] = useState<{ rows: Student[]; total: number; pageCount: number }>({ rows: [], total: 0, pageCount: 1 });
  const [liveApplicantPage, setLiveApplicantPage] = useState(0);
  const [liveApplicantPageSize, setLiveApplicantPageSize] = useState(10);
  const [liveApplicantQuery, setLiveApplicantQuery] = useState("");
  const [liveApplicantLoading, setLiveApplicantLoading] = useState(true);
  const [liveApplicantError, setLiveApplicantError] = useState("");
  const [productMenuOpen, setProductMenuOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showFilters) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (
        filterRef.current &&
        !filterRef.current.contains(event.target as Node)
      ) {
        setShowFilters(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutside);
    return () => document.removeEventListener("mousedown", closeOnOutside);
  }, [showFilters]);
  const citizenIdFor = (name: string) => {
    const matches = students.filter((student) => student.name === name && student.citizenId);
    return matches.length === 1 ? matches[0].citizenId! : "ไม่มีข้อมูลเลขบัตร";
  };
  const current = orders.filter((row) => inRange(row.day, from, to));
  const previous =
    compareFrom && compareTo
      ? orders.filter((row) => inRange(row.day, compareFrom, compareTo))
      : [];
  const tableRows = useMemo(
    () => current.filter((row) => !product || family(row.product) === product),
    [current, product],
  );
  if (useInputsChanged(from, liveApi, liveOrderPage, liveOrderPageSize, liveOrderQuery, product, tableMode, to) && (liveApi && tableMode === "orders")) {
    setLiveOrderLoading(true);
    setLiveOrderError("");
  }
  useEffect(() => {
    if (!liveApi || tableMode !== "orders") return;
    let active = true;

    const timer = window.setTimeout(() => {
      void fetchAdminOrdersApi({
        from: from || undefined,
        to: to || undefined,
        q: liveOrderQuery.trim() || undefined,
        family: product || undefined,
        page: liveOrderPage + 1,
        limit: liveOrderPageSize,
      }).then((result) => {
        if (!active) return;
        setLiveOrderRows(result.data);
        setLiveOrderTotal(result.pagination.total);
        setLiveOrderPageCount(Math.max(1, result.pagination.totalPages));
      }).catch((error) => {
        if (!active) return;
        setLiveOrderRows([]);
        setLiveOrderTotal(0);
        setLiveOrderPageCount(1);
        setLiveOrderError(error instanceof Error ? error.message : "โหลดคำสั่งซื้อจาก WebB ไม่สำเร็จ");
      }).finally(() => { if (active) setLiveOrderLoading(false); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [from, liveApi, liveOrderPage, liveOrderPageSize, liveOrderQuery, product, tableMode, to]);
  if (useInputsChanged(from, liveOrderQuery, product, to)) setLiveOrderPage(0);
  if (useInputsChanged(liveApi, liveApplicantPage, liveApplicantPageSize, liveApplicantQuery, tableMode) && (liveApi && tableMode === "applicants")) {
    setLiveApplicantLoading(true);
    setLiveApplicantError("");
  }
  useEffect(() => {
    if (!liveApi || tableMode !== "applicants") return;
    let active = true;

    const timer = window.setTimeout(() => {
      void fetchAdminStudentsApi({
        scope: "dashboard",
        q: liveApplicantQuery,
        page: liveApplicantPage + 1,
        limit: liveApplicantPageSize,
      }).then(({ data, pagination }) => {
        if (!active) return;
        const pageCount = Math.max(1, pagination.totalPages);
        setLiveApplicants({ rows: data, total: pagination.total, pageCount });
        if (liveApplicantPage >= pageCount) setLiveApplicantPage(pageCount - 1);
      }).catch((error) => {
        if (!active) return;
        setLiveApplicants({ rows: [], total: 0, pageCount: 1 });
        setLiveApplicantError(error instanceof Error ? error.message : "โหลดข้อมูลผู้สมัครจาก WebB ไม่สำเร็จ");
      }).finally(() => { if (active) setLiveApplicantLoading(false); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [liveApi, liveApplicantPage, liveApplicantPageSize, liveApplicantQuery, tableMode]);
  const displayedOrders = liveApi ? liveOrderRows : tableRows;
  const displayedApplicants = liveApi ? liveApplicants.rows : students;
  const tableError = tableMode === "orders" ? liveOrderError : liveApplicantError;
  const tableLoading = tableMode === "orders" ? liveOrderLoading : liveApplicantLoading;
  const currentValues = liveApi ? dashboardReport?.current.metrics ?? null : values(current);
  const previousValues = liveApi ? dashboardReport?.comparison?.metrics ?? null : values(previous);
  const days =
    from && to && from <= to
      ? Array.from(
          {
            length:
              Math.floor(
                (new Date(`${to}T12:00:00`).getTime() -
                  new Date(`${from}T12:00:00`).getTime()) /
                  86400000,
              ) + 1,
          },
          (_, index) => {
            const date = new Date(`${from}T12:00:00`);
            date.setDate(date.getDate() + index);
            return toDateInputValue(date);
          },
        )
      : [];
  const compareDays =
    compareFrom && compareTo && compareFrom <= compareTo
      ? Array.from(
          {
            length:
              Math.floor(
                (new Date(`${compareTo}T12:00:00`).getTime() -
                  new Date(`${compareFrom}T12:00:00`).getTime()) /
                  86400000,
              ) + 1,
          },
          (_, index) => {
            const date = new Date(`${compareFrom}T12:00:00`);
            date.setDate(date.getDate() + index);
            return toDateInputValue(date);
          },
        )
      : [];
  const currentBuckets = new Map(dashboardReport?.current.buckets.map((bucket) => [bucket.day, bucket]) ?? []);
  const comparisonBuckets = new Map(dashboardReport?.comparison?.buckets.map((bucket) => [bucket.day, bucket]) ?? []);
  const chartData = liveApi
    ? dashboardReport ? days.map((day, index) => {
        const todayValues = currentBuckets.get(day) ?? { gmv: 0, units: 0, sku: 0, orders: 0 };
        const compareDay = compareDays[index];
        const priorValues = compareDay ? comparisonBuckets.get(compareDay) : undefined;
        return {
          day, compareDay, ...todayValues,
          compareGmv: priorValues?.gmv,
          compareUnits: priorValues?.units,
          compareSku: priorValues?.sku,
          compareOrders: priorValues?.orders,
        };
      }) : []
    : days.map((day, index) => {
        const todayValues = values(current.filter((row) => row.day === day));
        const priorValues = compareDays[index]
          ? values(previous.filter((row) => row.day === compareDays[index]))
          : null;
        return {
          day, compareDay: compareDays[index], ...todayValues,
          compareGmv: priorValues?.gmv,
          compareUnits: priorValues?.units,
          compareSku: priorValues?.sku,
          compareOrders: priorValues?.orders,
        };
      });
  const chartMetrics: TrendMetric[] = metrics.map((metric) => {
    const value = currentValues?.[metric.id];
    const previousValue = previousValues?.[metric.id];
    const hasComparison = Boolean(compareFrom && compareTo);
    return {
      ...metric,
      axis: metric.id === "gmv" ? "money" : "count",
      value: value === undefined ? "—" : metric.id === "gmv" ? baht(value) : value.toLocaleString("th-TH"),
      defaultSelected: metric.id === "gmv" || metric.id === "units",
      change: hasComparison
        ? previousValue && value !== undefined
          ? ((value - previousValue) / previousValue) * 100
          : undefined
        : undefined,
      ...(compareDays.length
        ? {
            comparisonKey: `compare${metric.id.charAt(0).toUpperCase()}${metric.id.slice(1)}`,
          }
        : {}),
    };
  });
  const download = async () => {
    if (liveApi) {
      const setError = tableMode === "orders" ? setLiveOrderError : setLiveApplicantError;
      setError("");
      try {
        if (tableMode === "orders") {
          await downloadAdminOrdersCsv({ from, to, q: liveOrderQuery.trim(), family: product || undefined }, "webb-dashboard-orders.csv");
        } else {
          await downloadAdminApplicantsCsv(liveApplicantQuery);
        }
      } catch (error) {
        setError(error instanceof Error ? error.message : "ส่งออกข้อมูลไม่สำเร็จ");
      }
      return;
    }
    const lines =
      tableMode === "orders"
        ? [
            [
              "วันที่",
              "เลขคำสั่งซื้อ",
              "ผู้สมัคร",
              "สินค้า",
              "ยอดเรียกเก็บ",
              "สถานะ",
            ],
            ...tableRows.map((row) => [
              row.day,
              row.ref,
              row.student,
              row.product,
              String(row.charged),
              row.status,
            ]),
          ]
        : [
            [
              "รหัสผู้สมัคร",
              "ชื่อผู้สมัคร",
              "เลขบัตรประชาชน",
              "อีเมล",
              "ระดับชั้น",
              "สถานะ",
            ],
            ...students.map((student) => [
              student.id,
              student.name,
              citizenIdFor(student.name),
              student.email,
              student.grade,
              student.status,
            ]),
          ];
    const csv =
      "\uFEFF" +
      lines
        .map((line) =>
          line.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","),
        )
        .join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "webb-dashboard.csv";
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="mr-auto">
          <h3 className="text-base font-bold text-slate-900">
            ภาพรวมแพลตฟอร์มฝึกสอบ
          </h3>
          {liveApi && <p className="text-xs text-slate-500">GMV คือยอดเรียกเก็บตามวันเปิดบิลของบิลที่ชำระแล้ว ยอดชำระ Demo แสดงในประวัติคำสั่งซื้อ</p>}
        </div>
        <span className="text-xs font-semibold text-slate-500">ช่วงวันที่</span>
        <WebBThaiDatePicker
          label="เริ่มต้น"
          value={from}
          max={to || undefined}
          onChange={setFrom}
          className={dashboardDatePickerClass}
        />
        <span className="text-slate-400">–</span>
        <WebBThaiDatePicker
          label="สิ้นสุด"
          value={to}
          min={from || undefined}
          onChange={setTo}
          className={dashboardDatePickerClass}
        />
        <span className="text-xs font-semibold text-slate-500">
          เปรียบเทียบ
        </span>
        <WebBThaiDatePicker
          label="เริ่มต้นเปรียบเทียบ"
          value={compareFrom}
          max={compareTo || undefined}
          onChange={setCompareFrom}
          className={dashboardDatePickerClass}
        />
        <span className="text-slate-400">–</span>
        <WebBThaiDatePicker
          label="สิ้นสุดเปรียบเทียบ"
          value={compareTo}
          min={compareFrom || undefined}
          onChange={setCompareTo}
          className={dashboardDatePickerClass}
        />
      </div>
      <WebBTrendChart
        data={chartData as TrendPoint[]}
        metrics={chartMetrics}
        ariaLabel="กราฟเส้นแสดงตัวชี้วัดตามช่วงวันที่ที่เลือก"
      />
      <div className="rounded-xl border border-slate-200 bg-white p-4" aria-busy={liveApi && tableLoading}>
        {liveApi && tableLoading && (tableMode === "orders" || displayedApplicants.length > 0) && (
          <p role="status" className="mb-3 text-sm text-slate-500">
            {tableMode === "orders" ? "กำลังโหลดคำสั่งซื้อจากระบบ…" : applicantLoadingMessage}
          </p>
        )}
        {liveApi && tableError && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{tableError}</p>}
        <WebBAdminTable
          rows={
            (tableMode === "orders" ? displayedOrders : displayedApplicants) as (
              | Order
              | Student
            )[]
          }
          toolbarBeforeSearch
          toolbar={
            <div className="flex shrink-0 flex-nowrap items-center gap-2">
              <b className="mr-1 whitespace-nowrap text-sm">
                {tableMode === "orders" ? "รายการคำสั่งซื้อ" : "รายการผู้สมัคร"}
              </b>
              <div ref={filterRef} className="relative">
                <button
                  type="button"
                  aria-expanded={showFilters}
                  onClick={() => setShowFilters(!showFilters)}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-semibold"
                >
                  <LuFilter /> ตัวกรอง
                </button>
                {showFilters && (
                  <div className="absolute left-0 top-[calc(100%+8px)] z-50 w-[min(340px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-xl">
                    <h4 className="border-b border-slate-200 pb-3 text-base font-bold">
                      ตัวกรอง
                    </h4>
                    <button
                      type="button"
                      aria-expanded={productMenuOpen}
                      onClick={() => setProductMenuOpen(!productMenuOpen)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left text-sm hover:bg-slate-50"
                    >
                      <span>
                        หมวดหมู่สินค้า
                        {product && (
                          <small className="ml-2 text-indigo-600">
                            {product}
                          </small>
                        )}
                      </span>
                      {productMenuOpen ? (
                        <LuChevronDown className="size-4 text-slate-400" />
                      ) : (
                        <LuChevronRight className="size-4 text-slate-400" />
                      )}
                    </button>
                    {productMenuOpen && (
                      <div className="mb-1 ml-3 border-l-2 border-indigo-100 pl-2">
                        {(["TGAT", "TPAT", "A-Level", "NETSAT"] as const).map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => {
                              setProduct(product === option ? "" : option);
                              setTableMode("orders");
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-50"
                          >
                            {option}
                            {product === option && (
                              <LuCheck className="size-4 text-indigo-600" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setTableMode("orders");
                        setShowFilters(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left text-sm hover:bg-slate-50"
                    >
                      คำสั่งซื้อ
                      <LuChevronRight className="size-4 text-slate-400" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTableMode("applicants");
                        setShowFilters(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left text-sm hover:bg-slate-50"
                    >
                      ผู้สมัคร
                      <LuChevronRight className="size-4 text-slate-400" />
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={download}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-sm"
              >
                <LuDownload /> ดาวน์โหลด CSV
              </button>
            </div>
          }
          onExportCsv={download}
          hideCsvExport
          searchQuery={liveApi ? (tableMode === "orders" ? liveOrderQuery : liveApplicantQuery) : undefined}
          onSearchQueryChange={liveApi ? (value) => {
            if (tableMode === "orders") {
              setLiveOrderPage(0);
              setLiveOrderQuery(value);
            } else {
              setLiveApplicantPage(0);
              setLiveApplicantQuery(value);
            }
          } : undefined}
          serverPagination={liveApi ? (tableMode === "orders" ? {
            totalItems: liveOrderTotal,
            pageSize: liveOrderPageSize,
            page: liveOrderPage,
            pageCount: liveOrderPageCount,
            onPageChange: setLiveOrderPage,
            onPageSizeChange: (pageSize) => { setLiveOrderPage(0); setLiveOrderPageSize(pageSize); },
          } : {
            totalItems: liveApplicants.total,
            pageSize: liveApplicantPageSize,
            page: liveApplicantPage,
            pageCount: liveApplicants.pageCount,
            onPageChange: setLiveApplicantPage,
            onPageSizeChange: (pageSize) => { setLiveApplicantPage(0); setLiveApplicantPageSize(pageSize); },
          }) : undefined}
          getSearchText={(row) =>
            "ref" in row
              ? `${row.ref} ${row.student} ${citizenIdFor(row.student)} ${row.product} ${row.status}`
              : `${row.id} ${row.name} ${row.citizenId || "ไม่มีข้อมูลเลขบัตร"} ${row.email} ${row.grade} ${row.status}`
          }
          ariaLabel={
            tableMode === "orders"
              ? "ตารางรายการคำสั่งซื้อ"
              : "ตารางรายการผู้สมัคร"
          }
          searchPlaceholder={
            tableMode === "orders"
              ? "ค้นหาคำสั่งซื้อ"
              : "ค้นหาผู้สมัคร ชื่อ หรือเลขบัตรประชาชน"
          }
          emptyMessage={
            liveApi && tableError
              ? "โหลดข้อมูลไม่สำเร็จ"
              : tableMode === "orders"
                ? "ไม่พบรายการคำสั่งซื้อ"
                : liveApi && liveApplicantLoading ? applicantLoadingMessage : "ไม่พบข้อมูลผู้สมัคร"
          }
          resetKey={`${from}${to}${product}${tableMode}${liveOrderQuery}`}
        >
          {(rows) =>
            tableMode === "orders" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50">
                      {[
                        "วันที่",
                        "เลขคำสั่งซื้อ",
                        "ผู้สมัคร",
                        "เลขบัตรประชาชน",
                        "สินค้า",
                        "ยอดเรียกเก็บ",
                        "สถานะ",
                        "รายละเอียด",
                      ].map((head) => (
                        <th key={head} className="p-3">
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(rows as unknown as Order[]).map((row) => (
                      <tr key={row.ref} className="border-b">
                        <td className="p-3">{formatThaiDate(row.day)}</td>
                        <td className="p-3 font-semibold">
                          <span className="block max-w-[180px] truncate font-mono text-xs" title={row.ref}>{row.ref}</span>
                        </td>
                        <td className="p-3">{row.student}</td>
                        <td className="p-3">{citizenIdFor(row.student)}</td>
                        <td className="p-3">{row.product}</td>
                        <td className="p-3">{baht(row.charged)}</td>
                        <td className="p-3">{row.status}</td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => onOrderDetail(row)}
                            className="rounded-lg border px-2 py-1"
                          >
                            ดูรายการ
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50">
                      {[
                        "รหัสผู้สมัคร",
                        "ชื่อผู้สมัคร",
                        "เลขบัตรประชาชน",
                        "อีเมล",
                        "ระดับชั้น",
                        "สถานะ",
                      ].map((head) => (
                        <th key={head} className="p-3">
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(rows as unknown as Student[]).map((row) => (
                      <tr key={row.id} className="border-b">
                        <td className="p-3">{row.id}</td>
                        <td className="p-3 font-semibold">{row.name}</td>
                        <td className="p-3">{row.citizenId || "ไม่มีข้อมูลเลขบัตร"}</td>
                        <td className="p-3">{row.email}</td>
                        <td className="p-3">{row.grade}</td>
                        <td className="p-3">{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </WebBAdminTable>
      </div>
    </div>
  );
}
