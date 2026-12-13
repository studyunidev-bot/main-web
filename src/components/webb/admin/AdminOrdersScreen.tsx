"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { LuScrollText } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import { formatBaht, formatThaiDate } from "../data";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import WebBThaiDatePicker from "../WebBThaiDatePicker";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";
import type { DemoOrder } from "./admin-types";

export default function AdminOrdersScreen({
  orderTabs, exportOrders, fromDate, setFromDate, toDate, setToDate,
  orderQuery, setOrderQuery, orderStatusFilter, setOrderStatusFilter,
  filteredOrders, orders, onDetail, onSetStatus, onRefund, allowMutations = true, allowRefund = allowMutations, dataError = "",
  serverPagination,
}: {
  orderTabs: ReactNode;
  exportOrders: () => void;
  fromDate: string;
  setFromDate: (value: string) => void;
  toDate: string;
  setToDate: (value: string) => void;
  orderQuery: string;
  setOrderQuery: (value: string) => void;
  orderStatusFilter: string;
  setOrderStatusFilter: (value: string) => void;
  filteredOrders: DemoOrder[];
  orders: DemoOrder[];
  onDetail: (order: DemoOrder) => void;
  onSetStatus: (order: DemoOrder, status: DemoOrder["status"]) => void;
  onRefund: (order: DemoOrder) => void | Promise<void>;
  allowMutations?: boolean;
  allowRefund?: boolean;
  dataError?: string;
  serverPagination?: {
    totalItems: number;
    pageSize: number;
    page: number;
    pageCount: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
}) {
  return (
        <Section
          id="orders"
          title="คำสั่งซื้อและการชำระเงิน"
          detail="ค้นหาและตรวจสอบสถานะคำสั่งซื้อ และเปลี่ยนสถานะคำสั่งซื้อ"
          action={
            <div className="flex flex-nowrap items-center gap-2">
              {orderTabs}
              <Link href="/webb/admin/audit" title="ดูประวัติการดำเนินการ (Audit Log)">
                <Button variant="outline" className="flex items-center gap-1.5 text-xs text-slate-700">
                  <LuScrollText className="h-4 w-4 text-slate-500" />
                  ประวัติการดำเนินการ (Audit Log)
                </Button>
              </Link>
              <Button variant="outline" onClick={exportOrders}>
                ดาวน์โหลด CSV
              </Button>
            </div>
          }
          actionEnabledWhenReadOnly
        >
          <Panel>
            {dataError && <p role="alert" className="mb-3 text-rose-700">{dataError}</p>}
            <div className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(176px,1fr)_minmax(176px,1fr)_minmax(0,1.6fr)_minmax(120px,1fr)]">
              <WebBThaiDatePicker
                label="ตั้งแต่วันที่"
                value={fromDate}
                max={toDate || undefined}
                onChange={setFromDate}
                className="min-w-0"
              />
              <WebBThaiDatePicker
                label="ถึงวันที่"
                value={toDate}
                min={fromDate || undefined}
                onChange={setToDate}
                className="min-w-0"
              />
              <WebBAdminInput
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="ค้นหาผู้เรียน เลขคำสั่งซื้อ หรือชุดสอบ"
                className="min-w-0"
              />
              <label className="grid min-w-0 gap-1.5">
                <span className="text-[13px] font-bold text-slate-800">สถานะ</span>
                <AdminSelect
                  value={orderStatusFilter}
                  onChange={setOrderStatusFilter}
                  options={[
                    "ทั้งหมด",
                    "รอชำระ",
                    "สำเร็จ",
                    "หมดอายุ",
                    "ยกเลิก",
                    "ไม่สำเร็จ",
                    "คืนเงินแล้ว",
                  ].map((value) => ({ value, label: value }))}
                  ariaLabel="กรองสถานะคำสั่งซื้อ"
                  className="min-w-0"
                />
              </label>
            </div>
            <WebBAdminTable
              rows={filteredOrders}
              getSearchText={(order) =>
                [
                  order.ref,
                  order.student,
                  order.product,
                  order.method,
                  order.status,
                ].join(" ")
              }
              ariaLabel="ตารางคำสั่งซื้อและการชำระเงิน"
              hideSearch
              emptyMessage="ไม่พบคำสั่งซื้อในช่วงเวลาและตัวกรองนี้"
              resetKey={orderStatusFilter + fromDate + toDate}
              serverPagination={serverPagination}
            >
              {(pageOrders) => (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left">
                    <thead>
                      <tr>
                        <th className={`${th} w-48 whitespace-nowrap`}>เลขที่ / วันที่</th>
                        <th className={`${th} min-w-[220px]`}>ผู้เรียน / สินค้า</th>
                        <th className={`${th} whitespace-nowrap`}>ราคาสินค้า</th>
                        <th className={`${th} whitespace-nowrap`}>ยอดชำระ</th>
                        <th className={`${th} whitespace-nowrap`}>สถานะ</th>
                        <th className={`${th} min-w-[280px] whitespace-nowrap`}>จัดการ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageOrders.map((order) => (
                        <tr key={order.canonicalId || `fixture:${order.ref}`}>
                          <td className={`${td} align-top`}>
                            <b
                              className="block max-w-[170px] truncate font-mono text-xs text-slate-800"
                              title={order.ref}
                            >
                              {order.ref}
                            </b>
                            <small className="mt-1 block text-xs text-slate-400">
                              {formatThaiDate(order.day)}
                            </small>
                          </td>
                          <td className={`${td} align-top`}>
                            <div className="font-medium text-slate-900">{order.student}</div>
                            <small className="mt-1 block text-xs text-slate-500">
                              {order.product}
                            </small>
                          </td>
                          <td className={`${td} align-top whitespace-nowrap`}>{formatBaht(order.base)}</td>
                          <td className={`${td} align-top whitespace-nowrap`}>
                            {formatBaht(order.charged)}
                            {order.method?.includes("Demo") && (
                              <small className="mt-1 block text-xs text-slate-500">{order.method}</small>
                            )}
                          </td>
                          <td className={`${td} align-top whitespace-nowrap`}>
                            <Badge
                              tone={
                                order.status === "สำเร็จ"
                                  ? "green"
                                  : order.status === "รอชำระ"
                                    ? "amber"
                                    : order.status === "คืนเงินแล้ว"
                                      ? "red"
                                      : order.status === "ไม่สำเร็จ" ||
                                          order.status === "ยกเลิก"
                                        ? "red"
                                        : "gray"
                              }
                            >
                              {order.status}
                            </Badge>
                          </td>
                          <td className={`${td} align-top`}>
                            <div className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
                              <Button
                                variant="outline"
                                className="min-h-8 px-2.5 py-1 text-xs"
                                onClick={() => onDetail(order)}
                              >
                                รายละเอียด
                              </Button>
                              {allowMutations && order.status === "รอชำระ" && (
                                <>
                                  <Button
                                    variant="danger"
                                    className="min-h-8 px-2.5 py-1 text-xs"
                                    onClick={() => onSetStatus(order, "หมดอายุ")}
                                  >
                                    หมดอายุ
                                  </Button>
                                  <Button
                                    variant="outline"
                                    className="min-h-8 px-2.5 py-1 text-xs"
                                    onClick={() => onSetStatus(order, "ยกเลิก")}
                                  >
                                    ยกเลิก
                                  </Button>
                                  <Button
                                    variant="danger"
                                    className="min-h-8 px-2.5 py-1 text-xs"
                                    onClick={() => onSetStatus(order, "ไม่สำเร็จ")}
                                  >
                                    ชำระไม่ผ่าน
                                  </Button>
                                </>
                              )}
                              {allowRefund && order.status === "สำเร็จ" && (
                                <Button
                                  variant="danger"
                                  className="min-h-8 px-2.5 py-1 text-xs"
                                  onClick={() => onRefund(order)}
                                >
                                  ยกเลิกบิล
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredOrders.length === 0 && (
                        <tr>
                          <td
                            className={`${td} py-8 text-center text-slate-500`}
                            colSpan={7}
                          >
                            {orders.length
                              ? "ไม่พบคำสั่งซื้อตามคำค้นหรือช่วงวันที่นี้"
                              : "ยังไม่มีคำสั่งซื้อ"}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </WebBAdminTable>
          </Panel>
        </Section>

  );
}
