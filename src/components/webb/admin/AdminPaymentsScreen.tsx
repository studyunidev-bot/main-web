"use client";

import type { ReactNode } from "react";
import AdminSelect from "@/components/ui/AdminSelect";
import { formatThaiDateTimeValue } from "../data";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";

export type AdminWebhookEvent = {
  id: string;
  order: string;
  type: string;
  status: string;
  received: string;
};

export default function AdminPaymentsScreen({
  orderTabs, paymentProvider, checkPaymentProvider, webhookEvents,
  filteredWebhookEvents, webhookTypeFilter, setWebhookTypeFilter,
  webhookStatusFilter, setWebhookStatusFilter, onRecheck,
}: {
  orderTabs: ReactNode;
  paymentProvider: string;
  checkPaymentProvider: () => void;
  webhookEvents: AdminWebhookEvent[];
  filteredWebhookEvents: AdminWebhookEvent[];
  webhookTypeFilter: string;
  setWebhookTypeFilter: (value: string) => void;
  webhookStatusFilter: string;
  setWebhookStatusFilter: (value: string) => void;
  onRecheck: (eventId: string) => void;
}) {
  return (
        <Section
          id="payments"
          title="คำสั่งซื้อและการชำระเงิน"
          detail="ดู Payment Reference, สถานะ Provider และจำลองการตรวจซ้ำแบบ idempotent"
          action={orderTabs}
          actionEnabledWhenReadOnly
        >
          <Panel>
            <div className="mb-4 flex flex-wrap items-end gap-3 xl:flex-nowrap">
              <div className="min-w-44 self-center">
                <b>ผู้ให้บริการที่เลือก</b>
                <p className="mt-1 text-sm font-semibold text-slate-700">{paymentProvider}</p>
              </div>
              <Button variant="outline" onClick={checkPaymentProvider}>
                ตรวจการเชื่อมต่อ
              </Button>
              <div className="flex min-w-[250px] flex-1 items-center gap-2 text-sm text-slate-600">
                  <span className="shrink-0">ประเภทเหตุการณ์</span>
                  <AdminSelect
                    value={webhookTypeFilter}
                    onChange={setWebhookTypeFilter}
                    options={[
                      "ทั้งหมด",
                      ...Array.from(
                        new Set(webhookEvents.map((event) => event.type)),
                      ),
                    ].map((value) => ({ value, label: value }))}
                    ariaLabel="กรองประเภทเหตุการณ์"
                    className="min-w-0 flex-1"
                  />
              </div>
              <div className="flex min-w-[190px] flex-1 items-center gap-2 text-sm text-slate-600">
                  <span className="shrink-0">สถานะ</span>
                  <AdminSelect
                    value={webhookStatusFilter}
                    onChange={setWebhookStatusFilter}
                    options={[
                      "ทั้งหมด",
                      ...Array.from(
                        new Set(webhookEvents.map((event) => event.status)),
                      ),
                    ].map((value) => ({ value, label: value }))}
                    ariaLabel="กรองสถานะ Webhook"
                    className="min-w-0 flex-1"
                  />
              </div>
            </div>
            <div className="overflow-x-auto">
              <WebBAdminTable
                rows={filteredWebhookEvents}
                getSearchText={(event) =>
                  [event.id, event.order, event.type, event.status].join(" ")
                }
                ariaLabel="ตาราง Webhook"
                hideSearch
                resetKey={webhookTypeFilter + webhookStatusFilter}
                emptyMessage="ไม่พบเหตุการณ์ตามตัวกรองนี้"
              >
                {(pageEvents) => (
                  <table className="w-full min-w-[800px] text-left">
                    <thead>
                      <tr>
                        {[
                          "Event ID",
                          "Order",
                          "Event",
                          "ได้รับเมื่อ",
                          "สถานะ",
                          "การทำงาน",
                        ].map((x) => (
                          <th className={th} key={x}>
                            {x}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageEvents.map((event) => (
                        <tr key={event.id}>
                          <td className={`${td} font-mono text-xs`}>
                            {event.id}
                          </td>
                          <td className={td}>{event.order}</td>
                          <td className={td}>{event.type}</td>
                          <td className={td}>
                            {formatThaiDateTimeValue(event.received)}
                          </td>
                          <td className={td}>
                            <Badge
                              tone={
                                event.status === "ประมวลผลแล้ว"
                                  ? "green"
                                  : "amber"
                              }
                            >
                              {event.status}
                            </Badge>
                          </td>
                          <td className={td}>
                            <Button
                              variant="outline"
                              onClick={() => onRecheck(event.id)}
                            >
                              ตรวจซ้ำ
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {filteredWebhookEvents.length === 0 && (
                        <tr>
                          <td
                            className={`${td} py-8 text-center text-slate-500`}
                            colSpan={6}
                          >
                            ไม่พบเหตุการณ์ตามตัวกรองนี้
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </WebBAdminTable>
            </div>
            <p className="mt-4 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-900">
              ระบบจริงควรตรวจ Signature, Reference, Order, Amount และสถานะจาก
              Provider ก่อนเปิดสิทธิ์สอบ โดย Webhook
              ที่ส่งซ้ำต้องไม่สร้างสิทธิ์ซ้ำ
            </p>
          </Panel>
        </Section>

  );
}
