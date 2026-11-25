"use client";

import AdminSelect from "@/components/ui/AdminSelect";
import { formatThaiDateTimeValue } from "../data";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";
import type { DemoAttempt } from "./admin-domain-types";

export default function AdminAttemptsScreen({ scopedAttempts, attemptStatusFilter, setAttemptStatusFilter, onDetail, onPause, searchQuery, onSearchQueryChange, serverPagination }: {
  scopedAttempts: DemoAttempt[];
  attemptStatusFilter: string;
  setAttemptStatusFilter: (value: string) => void;
  onDetail: (attempt: DemoAttempt) => void;
  onPause: (attempt: DemoAttempt) => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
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
          id="attempts"
          title="ประวัติการเข้าสอบ"
          detail="ดูสถานะ เวลา คะแนน และเหตุผิดปกติของการสอบจำลอง"
        >
          <Panel>
            <WebBAdminTable
              rows={scopedAttempts}
              getSearchText={(attempt) =>
                [
                  attempt.id,
                  attempt.student,
                  attempt.username,
                  attempt.product,
                  attempt.status,
                  attempt.score,
                ].join(" ")
              }
              ariaLabel="ตารางประวัติการสอบ"
              searchPlaceholder="ค้นหารหัสสอบ ผู้เรียน ชุดข้อสอบ หรือสถานะ"
              emptyMessage="ยังไม่มีประวัติการเข้าสอบของชุดนี้"
              searchQuery={searchQuery}
              onSearchQueryChange={onSearchQueryChange}
              serverPagination={serverPagination}
              resetKey={attemptStatusFilter}
              toolbar={
                <div className="min-w-44">
                  <AdminSelect
                    value={attemptStatusFilter}
                    onChange={setAttemptStatusFilter}
                    ariaLabel="กรองสถานะประวัติสอบ"
                    options={[
                      "ทั้งหมด",
                      "รอเริ่มสอบ",
                      "กำลังสอบ",
                      "ส่งแล้ว",
                      "ผิดปกติ",
                      "ยกเลิก",
                    ].map((value) => ({ value, label: value }))}
                  />
                </div>
              }
            >
              {(pageAttempts) => (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-left">
                    <thead>
                      <tr>
                        {[
                          "Attempt",
                          "ผู้เรียน",
                          "ชุดข้อสอบ",
                          "เริ่มสอบ",
                          "สถานะ",
                          "คะแนน",
                          "การทำงาน",
                        ].map((h) => (
                          <th className={th} key={h}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageAttempts.map((attempt) => (
                        <tr key={attempt.id}>
                          <td className={`${td} font-mono text-xs`}>
                            {attempt.id}
                          </td>
                          <td className={td}>{attempt.student}</td>
                          <td className={td}>{attempt.product}</td>
                          <td className={td}>
                            {formatThaiDateTimeValue(attempt.started)}
                          </td>
                          <td className={td}>
                            <Badge
                              tone={
                                attempt.status === "ส่งแล้ว"
                                  ? "green"
                                  : attempt.status === "ผิดปกติ"
                                    ? "red"
                                    : "amber"
                              }
                            >
                              {attempt.status}
                            </Badge>
                          </td>
                          <td className={td}>{attempt.score}</td>
                          <td className={td}>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                onClick={() => onDetail(attempt)}
                              >
                                ดู Log
                              </Button>
                              {attempt.status === "ผิดปกติ" && attempt.resultPublished !== false && (
                                <Button
                                  onClick={() => onPause(attempt)}
                                >
                                  พักผลสอบ
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {scopedAttempts.length === 0 && (
                        <tr>
                          <td
                            className={`${td} py-8 text-center text-slate-500`}
                            colSpan={7}
                          >
                            ยังไม่มีประวัติการเข้าสอบของชุดนี้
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
