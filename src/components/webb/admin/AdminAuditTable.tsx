"use client";

import { LuTriangleAlert } from "react-icons/lu";
import { formatThaiDateTimeValue } from "../data";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";

export type AdminAuditLog = { time: string; actor: string; action: string; target: string };

export function describeAction(action: string) {
  const names: Record<string, string> = {
    "Updated WebB Exam Set": "แก้ไขชุดข้อสอบ",
    "Deleted WebB Exam Set": "ลบชุดข้อสอบ",
    "Opened WebB Offer Sale": "เปิดขายแพ็กเกจ",
    "Paused WebB Offer Sale": "พักการขายแพ็กเกจ",
  };
  return names[action] || action;
}

export default function AdminAuditTable({
  logs,
  resetKey,
  total,
  page,
  limit,
  totalPages,
  onPageChange,
  onLimitChange,
}: {
  logs: AdminAuditLog[];
  resetKey: string;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
}) {
  return (
    <WebBAdminTable
      rows={logs}
      getSearchText={(log) => [log.time, log.actor, log.action, log.target].join(" ")}
      ariaLabel="ตาราง Audit Log"
      hideSearch
      hideCsvExport
      emptyMessage="ไม่พบประวัติตามตัวกรองนี้"
      resetKey={resetKey}
      pageSize={limit}
      serverPagination={{
        totalItems: total,
        pageSize: limit,
        page: page - 1,
        pageCount: Math.max(1, totalPages),
        onPageChange: (nextPage) => onPageChange(nextPage + 1),
        onPageSizeChange: onLimitChange,
      }}
    >
      {(pageLogs) => (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead>
              <tr>
                {["วันและเวลา", "ผู้ดำเนินการ", "เหตุการณ์", "รายการที่เกี่ยวข้อง", "สถานะบันทึก"].map((label) => (
                  <th className={th} key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageLogs.map((log, index) => (
                <tr key={`${log.time}-${index}`}>
                  <td className={td}>{formatThaiDateTimeValue(log.time)}</td>
                  <td className={td}>{log.actor}</td>
                  <td className={td}>
                    {log.action.includes("[อันตราย]") ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                        <LuTriangleAlert className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                        {log.action}
                      </span>
                    ) : <span className="font-semibold text-slate-800">{describeAction(log.action)}</span>}
                  </td>
                  <td className={td}><details className="text-xs"><summary className="cursor-pointer font-semibold text-indigo-700">ดูรหัสรายการ</summary><code className="mt-1 block break-all rounded bg-slate-50 p-2 text-slate-600">{log.target}</code></details></td>
                  <td className={td}><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">บันทึกแล้ว</span></td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td className={`${td} py-8 text-center text-slate-500`} colSpan={5}>
                    ไม่พบประวัติตามตัวกรองนี้
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </WebBAdminTable>
  );
}
