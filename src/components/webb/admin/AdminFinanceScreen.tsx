"use client";

import { formatThaiDate, toDateInputValue } from "../data";
import WebBThaiDatePicker from "../WebBThaiDatePicker";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import WebBTrendChart, { type TrendMetric, type TrendPoint } from "../WebBTrendChart";
import { AdminScreenContext, Section } from "./AdminSection";
import { WebBAdminRoleContext } from "../WebBAdminAccess";
import type { DemoOrder } from "./admin-types";
import { downloadAdminOrdersCsv, fetchAdminFinanceApi, fetchAdminOrdersApi, isLiveWebbAdmin, type AdminFinanceData } from "./webb-admin-api";
import { useContext, useEffect, useState } from "react";
import { webbBangkokDay } from "@/server/webb/dashboard-reporting";

const money = (n: number) => `${n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท`;
const financeLifecycleLabels = {
  cancelledAfterPayment: "ยกเลิกหลังมีประวัติชำระ",
  cancelledWithoutPaymentRecord: "ยกเลิกโดยไม่พบประวัติชำระ",
  refunded: "บิลสถานะคืนเงินแล้ว",
  refundPendingSettlement: "อนุมัติคืนเงิน รอดำเนินการ",
  simulatedPaid: "ยอดชำระ Demo แสดงแยกจากรายได้",
} satisfies Record<keyof AdminFinanceData["lifecycle"], string>;

export default function AdminFinanceScreen({
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  exportOrders,
  financeChartData,
  financeChartMetrics,
  dateFilteredOrders,
  onOrderDetail,
  liveMode = false,
}: {
  fromDate: string;
  setFromDate: (value: string) => void;
  toDate: string;
  setToDate: (value: string) => void;
  exportOrders: () => void;
  financeChartData: TrendPoint[];
  financeChartMetrics: TrendMetric[];
  dateFilteredOrders: DemoOrder[];
  onOrderDetail: (order: DemoOrder) => void;
  liveMode?: boolean;
}) {
  const { screen, rolePermissions } = useContext(AdminScreenContext);
  const role = useContext(WebBAdminRoleContext);
  const readLiveFinance = liveMode && isLiveWebbAdmin() && (screen === "finance" || screen === "all") &&
    (role === "Super Admin" || rolePermissions[role]?.finance?.view === true);
  const [liveFinance, setLiveFinance] = useState<AdminFinanceData | null>(null);
  const [liveOrders, setLiveOrders] = useState<DemoOrder[]>([]);
  const [livePage, setLivePage] = useState(0);
  const [livePageSize, setLivePageSize] = useState(10);
  const [liveOrderSearch, setLiveOrderSearch] = useState("");
  const [liveOrderTotal, setLiveOrderTotal] = useState(0);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [financeError, setFinanceError] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState("");

  useEffect(() => {
    if (!readLiveFinance) return;
    let active = true;
    setLiveFinance(null);
    setFinanceLoading(true);
    setFinanceError("");
    void fetchAdminFinanceApi({ from: fromDate || undefined, to: toDate || undefined }).then(({ data }) => {
      if (active) setLiveFinance(data);
    }).catch((error) => {
      if (active) setFinanceError(error instanceof Error ? error.message : "โหลดรายงานการเงินจาก WebB ไม่สำเร็จ");
    }).finally(() => { if (active) setFinanceLoading(false); });
    return () => { active = false; };
  }, [fromDate, readLiveFinance, toDate]);

  useEffect(() => {
    if (!readLiveFinance) return;
    let active = true;
    setLiveLoading(true);
    setLiveError("");
    const timer = window.setTimeout(() => {
      void fetchAdminOrdersApi({ from: fromDate || undefined, to: toDate || undefined,
        q: liveOrderSearch.trim() || undefined, page: livePage + 1, limit: livePageSize }).then((orders) => {
        if (!active) return;
        setLiveOrders(orders.data);
        setLiveOrderTotal(orders.pagination.total);
        const lastPage = Math.max(0, orders.pagination.totalPages - 1);
        if (livePage > lastPage) setLivePage(lastPage);
      }).catch((error) => {
        if (!active) return;
        setLiveOrders([]);
        setLiveOrderTotal(0);
        setLiveError(error instanceof Error ? error.message : "โหลดคำสั่งซื้อจาก WebB ไม่สำเร็จ");
      }).finally(() => { if (active) setLiveLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [fromDate, readLiveFinance, liveOrderSearch, livePage, livePageSize, toDate]);

  async function downloadReport() {
    if (!liveMode) { exportOrders(); return; }
    try {
      await downloadAdminOrdersCsv({ from: fromDate, to: toDate, q: liveOrderSearch.trim() });
    } catch (error) {
      setLiveError(error instanceof Error ? error.message : "ส่งออกรายงานการเงินไม่สำเร็จ");
    }
  }

  const effectiveFinanceChartData: TrendPoint[] = liveMode
    ? (liveFinance?.byDay || []).map(({ day, states }) => ({
        day,
        paidOrders: states.PAID?.count || 0,
        paidBaseAmount: states.PAID?.baseAmount || 0,
        paidChargedAmount: states.PAID?.chargedAmount || 0,
      }))
    : financeChartData;
  const paid = liveFinance?.states.PAID || { count: 0, baseAmount: 0, chargedAmount: 0 };
  const effectiveFinanceChartMetrics: TrendMetric[] = liveMode ? [
    { id: "paidOrders", label: "จำนวนคำสั่งซื้อที่ชำระแล้ว", color: "#0d9488", axis: "count", value: liveFinance ? paid.count.toLocaleString("th-TH") : "—", defaultSelected: true },
    { id: "paidBaseAmount", label: "ราคาสินค้าของคำสั่งซื้อที่ชำระแล้ว", color: "#2563eb", axis: "money", value: liveFinance ? money(paid.baseAmount) : "—" },
    { id: "paidChargedAmount", label: "ยอดเรียกเก็บที่บันทึกในคำสั่งซื้อที่ชำระแล้ว", color: "#9333ea", axis: "money", value: liveFinance ? money(paid.chargedAmount) : "—", defaultSelected: true },
  ] : financeChartMetrics;
  const effectiveOrders = liveMode ? liveOrders : dateFilteredOrders;

  return (
        <Section
          id="finance"
          title=""
          detail=""
          actionEnabledWhenReadOnly
          actionFullWidth
          action={
            <Panel>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="mr-auto text-base font-bold text-slate-900">
                  รายงานการเงิน
                </h3>
                <span className="text-xs font-semibold text-slate-500">
                  ช่วงวันที่
                </span>
                <WebBThaiDatePicker
                  label="ตั้งแต่วันที่"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(date) => { setLivePage(0); setFromDate(date); }}
                  className="!min-w-0 w-36 [&_.wb-flatpickr-label]:sr-only"
                />
                <span className="text-slate-400">–</span>
                <WebBThaiDatePicker
                  label="ถึงวันที่"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(date) => { setLivePage(0); setToDate(date); }}
                  className="!min-w-0 w-36 [&_.wb-flatpickr-label]:sr-only"
                />
                <Button
                  variant="outline"
                  onClick={() => {
                    const today = liveMode ? webbBangkokDay(new Date()) : toDateInputValue(new Date());
                    setLivePage(0);
                    setFromDate(`${today.slice(0, 7)}-01`);
                    setToDate(today);
                  }}
                >
                  เดือนนี้
                </Button>
                <Button variant="outline" onClick={() => void downloadReport()}>
                  ดาวน์โหลด CSV
                </Button>
              </div>
            </Panel>
          }
        >
          <Panel>
            {readLiveFinance && <p className="mb-3 text-xs text-slate-500">
              สรุปตามวันเปิดบิล (เวลาไทย) และสถานะปัจจุบัน ยอดของบิลยกเลิกแสดงยอดเรียกเก็บเดิม ส่วนยอดคืนเงินแสดงตามสถานะในระบบ
            </p>}
            <WebBTrendChart
              data={effectiveFinanceChartData}
              metrics={effectiveFinanceChartMetrics}
              ariaLabel="กราฟแนวโน้มรายงานการเงินตามช่วงวันที่"
            />
            {readLiveFinance && liveFinance && (
              <dl className="my-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="สรุปสถานะบิลและการคืนเงิน">
                {(Object.keys(financeLifecycleLabels) as (keyof typeof financeLifecycleLabels)[]).map((key) => {
                  const { count, amount } = liveFinance.lifecycle[key];
                  return <div key={key} className="rounded-xl border border-slate-200 p-3">
                    <dt className="text-xs font-semibold text-slate-600">{financeLifecycleLabels[key]}</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">{count.toLocaleString("th-TH")} บิล · {money(amount)}</dd>
                  </div>;
                })}
              </dl>
            )}

            {(liveLoading || financeLoading) && <p role="status" className="mb-3 text-sm text-slate-500">กำลังอ่านรายงานการเงินจาก WebB…</p>}
            {[financeError, liveError].filter(Boolean).map((error, index) => <p key={index} role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>)}
            <div className="mt-5">
              <WebBAdminTable
                rows={effectiveOrders}
                getSearchText={(order) =>
                  [
                    order.ref,
                    order.student,
                    order.product,
                    order.method,
                    order.status,
                  ].join(" ")
                }
                ariaLabel="ตารางรายการรายงานการเงิน"
                searchPlaceholder="ค้นหาคำสั่งซื้อ ผู้เรียน หรือสินค้า"
                searchQuery={liveMode ? liveOrderSearch : undefined}
                onSearchQueryChange={liveMode ? (value) => { setLivePage(0); setLiveOrderSearch(value); } : undefined}
                hideCsvExport={liveMode}
                serverPagination={liveMode ? {
                  totalItems: liveOrderTotal, pageSize: livePageSize, page: livePage,
                  pageCount: Math.max(1, Math.ceil(liveOrderTotal / livePageSize)),
                  onPageChange: setLivePage, onPageSizeChange: (size) => { setLivePage(0); setLivePageSize(size); },
                } : undefined}
                emptyMessage="ไม่พบรายการในช่วงวันที่นี้"
                resetKey={fromDate + toDate + liveOrderSearch}
              >
                {(financeRows) => (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[760px] table-fixed text-left xl:min-w-0">
                      <colgroup>
                        <col className="w-[14%]" />
                        <col className="w-[17%]" />
                        <col className="w-[29%]" />
                        <col className="w-[16%]" />
                        <col className="w-[12%]" />
                        <col className="w-[12%]" />
                      </colgroup>
                      <thead>
                        <tr>
                          {[
                            "วันที่",
                            "เลขคำสั่งซื้อ",
                            "ผู้เรียน / รายการ",
                            "ยอดเรียกเก็บ",
                            "สถานะ",
                            "รายละเอียด",
                          ].map((heading) => (
                            <th className={th} key={heading}>
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {financeRows.map((order) => {
                          return (
                            <tr key={order.ref}>
                              <td className={td}>
                                {formatThaiDate(order.day)}
                              </td>
                              <td className={td}>
                                <b className="block max-w-[180px] truncate font-mono text-xs" title={order.ref}>{order.ref}</b>
                              </td>
                              <td className={td}>
                                <b className="block truncate">{order.student}</b>
                                <small className="mt-1 block truncate text-xs text-slate-500">
                                  {order.product}
                                </small>
                              </td>
                              <td className={`${td} whitespace-nowrap font-semibold`}>{money(order.charged)}</td>
                              <td className={td}>
                                <Badge
                                  tone={
                                    order.status === "สำเร็จ"
                                      ? "green"
                                      : order.status === "รอชำระ"
                                        ? "amber"
                                        : "gray"
                                  }
                                >
                                  {order.method?.includes("Demo") ? `${order.status} (Demo)` : order.status}
                                </Badge>
                              </td>
                              <td className={td}>
                                <Button
                                  variant="outline"
                                  onClick={() =>
                                    onOrderDetail(order)
                                  }
                                >
                                  ดูรายการ
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                        {effectiveOrders.length === 0 && (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-8 text-center text-sm text-slate-500"
                            >
                              ไม่พบรายการในช่วงวันที่นี้
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </WebBAdminTable>
            </div>
          </Panel>
        </Section>
  );
}
