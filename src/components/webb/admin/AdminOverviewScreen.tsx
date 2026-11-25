"use client";

import Link from "next/link";
import {
  LuArrowUpRight,
  LuCreditCard,
  LuFileCheck2,
  LuLifeBuoy,
} from "react-icons/lu";
import { formatBaht } from "../data";
import WebBDashboardMetrics from "../WebBDashboardMetrics";
import { Badge, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";
import { isPendingExamRequest } from "./request-model";
import type { DemoAttempt, DemoProduct, DemoTicket } from "./admin-domain-types";
import type { DemoOrder, DemoStudent } from "./admin-types";

export default function AdminOverviewScreen({
  orders,
  students,
  tickets,
  pendingTicketCount,
  pendingOrderCount,
  heldResultCount,
  attempts,
  products,
  onOrderDetail,
}: {
  orders: DemoOrder[];
  students: DemoStudent[];
  tickets: DemoTicket[];
  pendingTicketCount?: number | null;
  pendingOrderCount?: number | null;
  heldResultCount?: number | null;
  attempts: DemoAttempt[];
  products: DemoProduct[];
  onOrderDetail: (order: DemoOrder) => void;
}) {
  return (
    <Section
      id="overview"
      title=""
      detail=""
      actionEnabledWhenReadOnly
    >
      <WebBDashboardMetrics
        orders={orders}
        students={students}
        onOrderDetail={onOrderDetail}
      />
      <div className="mt-4">
        <Panel>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">รายการที่ควรตรวจสอบ</h3>
              <p className="mt-1 text-xs text-slate-500">ติดตามรายการที่รอดำเนินการจากแต่ละส่วน</p>
            </div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">งานค้าง</span>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            {([
              [
                "คำร้องขอสอบใหม่",
                pendingTicketCount === undefined
                  ? tickets.filter((t) => isPendingExamRequest(t.status)).length
                  : pendingTicketCount,
                "/webb/admin/exam-management?tab=access",
                "คำร้องจากผู้เรียนที่รอตรวจสอบ",
                LuLifeBuoy,
              ],
              [
                "ชำระเงินรอยืนยัน",
                pendingOrderCount === undefined
                  ? orders.filter((o) => o.status === "รอชำระ").length
                  : pendingOrderCount,
                "/webb/admin/orders",
                "คำสั่งซื้อที่ยังไม่ยืนยันการชำระ",
                LuCreditCard,
              ],
              [
                "ผลสอบที่พักการเผยแพร่",
                heldResultCount === undefined
                  ? attempts.filter((a) => a.status === "ผิดปกติ").length
                  : heldResultCount,
                "/webb/admin/exam-management?tab=results",
                "ผลสอบที่ต้องตรวจสอบก่อนเผยแพร่",
                LuFileCheck2,
              ],
            ] as [string, number, string, string, typeof LuLifeBuoy][]).map(([label, value, href, hint, Icon]) => (
              <Link
                key={String(label)}
                href={String(href)}
                className="group flex min-h-32 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-indigo-600 text-white shadow-sm">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-slate-800 group-hover:text-indigo-700">{label}</span>
                  <span className="mt-1 block text-xs leading-5 text-slate-500">{hint}</span>
                </span>
                <span className="text-right">
                  <b className="block text-2xl font-extrabold tabular-nums text-slate-900">{value ?? "—"}</b>
                  <span className="text-[11px] text-slate-400">รายการ</span>
                </span>
                <LuArrowUpRight className="size-4 shrink-0 text-slate-300 transition-colors group-hover:text-indigo-600" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </Panel>
      </div>
      <Panel>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold">ชุดข้อสอบที่เปิดขาย</h3>
          <Link
            href="/webb/admin/exam-catalog"
            className="text-sm font-semibold text-indigo-700"
          >
            จัดการชุดสอบ
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {products.map((product) => (
            <div
              key={product.id}
              className="rounded-xl border border-slate-100 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <b className="text-sm">{product.name}</b>
                <Badge
                  tone={product.status === "เปิดขาย" ? "green" : "gray"}
                >
                  {product.status}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                <b className="text-slate-700">ผู้เรียนชำระ {product.payPrice === undefined ? "ยังไม่ระบุ" : formatBaht(product.payPrice)}</b>
                <span className="mt-1 block">ราคาสินค้า {formatBaht(product.price)} · {product.version}</span>
              </p>
            </div>
          ))}
        </div>
      </Panel>
    </Section>
  );
}

