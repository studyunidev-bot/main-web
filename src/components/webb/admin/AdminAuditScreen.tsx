"use client";

import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import AdminSelect from "@/components/ui/AdminSelect";
import WebBAdminInput from "../WebBAdminInput";
import { Button, Panel } from "../WebBAdminPrimitives";
import { formatThaiDateTimeValue } from "../data";
import AdminAuditTable, { describeAction, type AdminAuditLog } from "./AdminAuditTable";
import { fetchAdminAuditApi } from "./webb-admin-api";
import { Section, useAdminSectionAccess } from "./AdminSection";

const defaultLimit = 10;

async function downloadAuditCsv(query: { q: string; actor: string; action: string }) {
  const logs: AdminAuditLog[] = [];
  let nextPage: number | null = 1;
  while (nextPage !== null) {
    const result = await fetchAdminAuditApi({ ...query, page: nextPage, limit: 500 });
    logs.push(...result.data);
    nextPage = result.nextPage;
  }
  const headings = ["วันเวลา", "ผู้ดำเนินการ", "การกระทำ", "รายการอ้างอิง"];
  const rows = logs.map((log) => [
    formatThaiDateTimeValue(log.time), log.actor, log.action, log.target,
  ]);
  const csv = [headings, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "webb-audit-log.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function AdminAuditScreen({ enabled = true }: { enabled?: boolean }) {
  const { canView } = useAdminSectionAccess("audit");
  const canReadAudit = enabled && canView;
  const [query, setQuery] = useState("");
  const [actorFilter, setActorFilter] = useState("ทั้งหมด");
  const [actionFilter, setActionFilter] = useState("ทั้งหมด");
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [actors, setActors] = useState<string[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(defaultLimit);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!canReadAudit) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setLoadError("");
      void fetchAdminAuditApi({
        q: query,
        actor: actorFilter,
        action: actionFilter,
        page,
        limit,
      }).then((result) => {
        if (!active) return;
        setLogs(result.data);
        setActors(result.filterOptions.actors);
        setActions(result.filterOptions.actions);
        setTotal(result.total);
        setPage(result.page);
        setLimit(result.limit);
        setTotalPages(result.totalPages);
      }).catch((error) => {
        if (!active) return;
        setLogs([]);
        setTotal(0);
        setTotalPages(0);
        setLoadError(error instanceof Error ? error.message : "โหลด Audit Log จาก WebB ไม่สำเร็จ");
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [canReadAudit, query, actorFilter, actionFilter, page, limit]);

  const updateSearch = (value: string) => {
    setQuery(value);
    setPage(1);
  };
  const updateActor = (value: string) => {
    setActorFilter(value);
    setPage(1);
  };
  const updateAction = (value: string) => {
    setActionFilter(value);
    setPage(1);
  };

  return (
    <Section
      id="audit"
      title="ประวัติการดำเนินการ"
      detail="ตรวจสอบว่าใครดำเนินการอะไร กับรายการใด และเมื่อไร จากบันทึกจริงของระบบ Webb"
      actionEnabledWhenReadOnly
      actionFullWidth
      childrenEnabledWhenReadOnly
      action={
        <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.2fr)_minmax(170px,.8fr)_minmax(190px,1fr)_auto] xl:w-auto">
          <WebBAdminInput
            value={query}
            onChange={(event) => updateSearch(event.target.value)}
            placeholder="ค้นหาผู้ดำเนินการหรือรายการ"
            aria-label="ค้นหา Audit Log"
            className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
          />
          <AdminSelect
            value={actorFilter}
            onChange={updateActor}
            options={["ทั้งหมด", ...actors].map((value) => ({ value, label: value }))}
            ariaLabel="กรองผู้ดำเนินการ"
            className="min-w-0"
          />
          <AdminSelect
            value={actionFilter}
            onChange={updateAction}
            options={["ทั้งหมด", ...actions].map((value) => ({ value, label: value === "ทั้งหมด" ? value : describeAction(value) }))}
            ariaLabel="กรองการกระทำ"
            className="min-w-0"
          />
          <Button variant="outline" onClick={() => void downloadAuditCsv({ q: query, actor: actorFilter, action: actionFilter }).catch((error) => {
            toast.error(error instanceof Error ? error.message : "ดาวน์โหลด Audit Log ไม่สำเร็จ");
          })}>
            ดาวน์โหลด CSV
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 md:grid-cols-3">
        <Panel className="!p-4"><p className="text-xs font-semibold text-slate-500">เหตุการณ์ตามตัวกรอง</p><p className="mt-1 text-2xl font-bold text-slate-900">{total.toLocaleString("th-TH")}</p></Panel>
        <Panel className="!p-4"><p className="text-xs font-semibold text-slate-500">หน้าที่กำลังดู</p><p className="mt-1 text-2xl font-bold text-slate-900">{page.toLocaleString("th-TH")} / {Math.max(1, totalPages).toLocaleString("th-TH")}</p></Panel>
        <Panel className="!p-4"><p className="text-xs font-semibold text-slate-500">เหตุการณ์ล่าสุดในหน้านี้</p><p className="mt-2 text-sm font-semibold text-slate-900">{logs[0] ? formatThaiDateTimeValue(logs[0].time) : "ยังไม่มีข้อมูล"}</p></Panel>
      </div>
      <Panel>
        {loadError ? <p role="alert">{loadError}</p>
          : canReadAudit && loading ? <p role="status">กำลังโหลดประวัติการดำเนินการ…</p>
          : (
            <AdminAuditTable
              logs={logs}
              resetKey={`${query}:${actorFilter}:${actionFilter}`}
              total={total}
              page={page}
              limit={limit}
              totalPages={totalPages}
              onPageChange={setPage}
              onLimitChange={(nextLimit) => { setLimit(nextLimit); setPage(1); }}
            />
          )}
      </Panel>
    </Section>
  );
}
