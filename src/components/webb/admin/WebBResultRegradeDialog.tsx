"use client";

import { useContext, useEffect, useState } from "react";
import { LuCalculator, LuRotateCcw, LuX } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { WebBAdminPermissionsContext, WebBAdminRoleKeyContext } from "../WebBAdminAccess";
import WebBAdminInput from "../WebBAdminInput";
import { Button } from "../WebBAdminPrimitives";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import WebBModalPortal from "../WebBModalPortal";
import { webbAdminRequest } from "./webb-admin-api";
import type {
  WebbResultRegradeBlocker, WebbResultRegradePreview, WebbResultRegradeReceipt, WebbResultRegradeRequest,
  WebbResultRegradeScore, WebbResultRegradeSettings, WebbResultRegradeVersion,
} from "./result-regrade-contract";

const endpoint = "/api/webb/admin/results/regrade";
type Confirmation = Extract<WebbResultRegradeRequest, { action: "apply" | "undo" }>;
type PreviewRequest = Extract<WebbResultRegradeRequest, { action: "preview" | "preview-undo" }>;
const message = (error: unknown) => error instanceof Error ? error.message : "ไม่สามารถดำเนินการได้";
const scoreLabel = ({ totalScore, maxScore }: WebbResultRegradeScore) => `${totalScore.toLocaleString("th-TH", { maximumFractionDigits: 4 })} / ${maxScore}`;
const rankLabel = ({ rankPosition, rankTotal }: WebbResultRegradeScore) => rankPosition === null ? "—" : `${rankPosition} / ${rankTotal}`;

async function request<T>(body: WebbResultRegradeRequest) {
  const response = await webbAdminRequest<{ ok: true; data: T }>(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return response.data;
}

function Blockers({ rows }: { rows: WebbResultRegradeBlocker[] }) {
  return rows.length ? <ul role="alert" className="list-disc space-y-1 rounded-lg bg-amber-50 py-3 pl-8 pr-3 text-sm text-amber-950">
    {rows.map(({ message, resultId, attemptRef }) => <li key={resultId ?? message}>{attemptRef ? `${attemptRef} · ` : ""}{message}</li>)}
  </ul> : null;
}

function Dialog({ preferredVersionId, onClose }: { preferredVersionId: string | null; onClose: (changed: boolean) => void }) {
  const [versions, setVersions] = useState<WebbResultRegradeVersion[] | null>(null);
  const [versionId, setVersionId] = useState("");
  const [settings, setSettings] = useState<WebbResultRegradeSettings | null>(null);
  const [weights, setWeights] = useState<Record<string, Record<string, string>>>({});
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<WebbResultRegradePreview | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [receipt, setReceipt] = useState<WebbResultRegradeReceipt | null>(null);
  const [changed, setChanged] = useState(false);
  const [settingsRefresh, setSettingsRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void webbAdminRequest<{ ok: true; data: WebbResultRegradeVersion[] }>(endpoint, { signal: controller.signal }).then((result) => {
      setVersions(result.data);
      if (preferredVersionId && result.data.some(({ id }) => id === preferredVersionId)) setVersionId(preferredVersionId);
    }).catch((error) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [preferredVersionId]);

  useEffect(() => {
    if (!versionId) return;
    const controller = new AbortController();
    void webbAdminRequest<{ ok: true; data: WebbResultRegradeSettings }>(
      `${endpoint}?${new URLSearchParams({ examVersionId: versionId })}`, { signal: controller.signal },
    ).then((result) => setSettings(result.data))
      .catch((error) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [versionId, settingsRefresh]);

  function clearPreview() {
    setPreview(null);
    setConfirmation(null);
    setReceipt(null);
    setError("");
  }

  function selectVersion(next: string) {
    if (next === versionId) return;
    clearPreview();
    setSettings(null);
    setWeights({});
    setReason("");
    setVersionId(next);
  }

  async function showPreview(undoId?: string) {
    if (busy) return;
    clearPreview();
    setBusy(true);
    try {
      const categoryWeights = Object.fromEntries(Object.entries(weights).map(([partId, entries]) => [
        partId, Object.fromEntries(Object.entries(entries).map(([id, value]) => [id, Number(value)])),
      ]));
      const intent: PreviewRequest = undoId
        ? { action: "preview-undo", examVersionId: versionId, reason: reason.trim(), regradeId: undoId }
        : { action: "preview", examVersionId: versionId, reason: reason.trim(), categoryWeights };
      const result = await request<WebbResultRegradePreview>(intent);
      setPreview(result);
      if (result.previewHash) {
        const shared = { examVersionId: versionId, reason: intent.reason, previewHash: result.previewHash, operationId: safeRandomUUID() };
        setConfirmation(undoId ? { ...shared, action: "undo", regradeId: undoId } : { ...shared, action: "apply", categoryWeights });
      }
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }

  async function confirm() {
    if (busy || !confirmation) return;
    setBusy(true);
    setError("");
    try {
      setReceipt(await request<WebbResultRegradeReceipt>(confirmation));
      setChanged(true);
      setConfirmation(null);
      setPreview(null);
      setSettings(null);
      setWeights({});
      setReason("");
      setSettingsRefresh((value) => value + 1);
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }

  const editable = !busy && Boolean(settings && !settings.blockers.length);
  const weightsReady = Object.keys(weights).length > 0 && Object.values(weights).every((entries) =>
    Object.values(entries).every((value) => Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) <= 100_000));
  return (
    <WebBModalPortal>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6">
        <section role="dialog" aria-modal="true" aria-labelledby="webb-result-regrade-title"
          className="max-h-[92vh] w-full max-w-4xl space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="webb-result-regrade-title" className="text-lg font-bold">คำนวณคะแนนสอบย้อนหลัง</h2>
            <Button variant="outline" disabled={busy} ariaLabel="ปิดหน้าคำนวณคะแนนย้อนหลัง"
              title="ปิดหน้าคำนวณคะแนนย้อนหลัง" onClick={() => onClose(changed)}><LuX aria-hidden="true" /></Button>
          </div>
          <div>
            <p className="mb-1 text-sm font-semibold">Version ข้อสอบที่ชำระเงิน</p>
            <AdminSelect value={versionId} onChange={selectVersion} ariaLabel="เลือก Version ข้อสอบที่ชำระเงิน"
              disabled={busy || !versions?.length} placeholder="เลือก Version"
              options={(versions ?? []).map(({ id, label }) => ({ value: id, label }))} />
          </div>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {!error && (!versions || (versionId && !settings)) && <p role="status" className="text-sm text-slate-500">กำลังโหลดข้อมูล…</p>}
          {versions?.length === 0 && <p className="text-sm text-slate-500">ยังไม่มี Version ที่มีผลสอบแบบชำระเงิน</p>}
          {receipt && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
            บันทึกคะแนนแล้ว {receipt.updated} รายการ · {receipt.id}
          </p>}
          {settings && <>
            <Blockers rows={settings.blockers} />
            {settings.parts.length === 0 && !settings.blockers.length && <p className="text-sm text-slate-600">Version นี้ไม่มีหมวดคะแนนที่ใช้คำนวณย้อนหลังได้</p>}
            {settings.parts.map((part) => (
              <fieldset key={part.partId} className="rounded-xl border border-slate-200 p-3" disabled={!editable}>
                <legend className="px-1 text-sm font-semibold">{part.title} · คะแนนเต็มพาร์ท {part.maxScore}</legend>
                <label className="flex items-center gap-2 text-sm">
                  <WebBAdminInput type="checkbox" checked={Object.hasOwn(weights, part.partId)} onChange={(event) => {
                    const checked = event.target.checked;
                    clearPreview();
                    setWeights((current) => {
                      const next = { ...current };
                      if (checked) next[part.partId] = Object.fromEntries(part.categories.map(({ id, maxScore }) => [id, maxScore?.toString() ?? ""]));
                      else delete next[part.partId];
                      return next;
                    });
                  }} />
                  คำนวณคะแนนพาร์ทนี้ใหม่
                </label>
                {Object.hasOwn(weights, part.partId) && <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {part.categories.map(({ id, title }) => <label key={id} className="text-sm">
                    {title}
                    <WebBAdminInput type="number" inputMode="decimal" min={0} max={100_000} step="any"
                      value={weights[part.partId][id]} onChange={(event) => {
                        const value = event.target.value;
                        clearPreview();
                        setWeights((current) => ({ ...current, [part.partId]: { ...current[part.partId], [id]: value } }));
                      }} />
                  </label>)}
                </div>}
              </fieldset>
            ))}
            <label className="block text-sm font-semibold">
              เหตุผล
              <WebBAdminInput value={reason} maxLength={500} disabled={!editable} onChange={(event) => {
                clearPreview();
                setReason(event.target.value);
              }} />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={!editable || !reason.trim() || !weightsReady} onClick={() => void showPreview()}>
                <LuCalculator aria-hidden="true" className="mr-2" /> ดูคะแนนและอันดับจำลอง
              </Button>
              {settings.latestRegrade && <Button variant="outline" disabled={!editable || !reason.trim()}
                onClick={() => void showPreview(settings.latestRegrade!.id)}>
                <LuRotateCcw aria-hidden="true" className="mr-2" /> ดูผลจำลองการย้อนคืนล่าสุด
              </Button>}
            </div>
            {settings.latestRegrade && <p className="break-words text-sm text-slate-600">
              ล่าสุด {new Date(settings.latestRegrade.createdAt).toLocaleString("th-TH")} · {settings.latestRegrade.reason}
            </p>}
          </>}
          {busy && <p role="status" className="text-sm text-slate-500">กำลังตรวจสอบผลสอบ…</p>}
          {preview && <>
            <Blockers rows={preview.blockers} />
            {preview.rows.length > 0 && <>
              <p className="text-sm text-slate-700">ผลจำลองเปลี่ยนคะแนนหรือรายละเอียดคะแนน {preview.updated} รายการ</p>
              <WebBAdminTable rows={preview.rows} ariaLabel="คะแนนและอันดับก่อนและหลัง" searchPlaceholder="ค้นหารหัสรอบสอบหรือรหัสผลสอบ"
                resetKey={preview.previewHash ?? ""} hideCsvExport getSearchText={({ attemptRef, resultId }) => `${attemptRef} ${resultId}`}>
                {(rows) => <table className="w-full">
                  <thead><tr>{["รอบสอบ", "คะแนนเดิม", "คะแนนใหม่", "อันดับเดิม", "อันดับใหม่"].map((title) =>
                    <th key={title} className={th} scope="col">{title}</th>)}</tr></thead>
                  <tbody>{rows.map(({ resultId, attemptRef, before, after }) => <tr key={resultId}>
                    <td className={td}>{attemptRef}</td><td className={td}>{scoreLabel(before)}</td><td className={td}>{scoreLabel(after)}</td>
                    <td className={td}>{rankLabel(before)}</td><td className={td}>{rankLabel(after)}</td>
                  </tr>)}</tbody>
                </table>}
              </WebBAdminTable>
              {confirmation && <Button disabled={busy} onClick={() => void confirm()}>
                {confirmation.action === "undo" ? <LuRotateCcw aria-hidden="true" className="mr-2" /> : <LuCalculator aria-hidden="true" className="mr-2" />}
                {confirmation.action === "undo" ? "ยืนยันย้อนคืนคะแนน" : "ยืนยันบันทึกคะแนนใหม่"}
              </Button>}
            </>}
          </>}
        </section>
      </div>
    </WebBModalPortal>
  );
}

export default function WebBResultRegradeDialog({ preferredVersionId }: { preferredVersionId: string | null }) {
  const permissions = useContext(WebBAdminPermissionsContext);
  const roleKey = useContext(WebBAdminRoleKeyContext);
  const [open, setOpen] = useState(false);
  if (roleKey !== "super-admin" && permissions.results?.edit !== true) return null;
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}><LuCalculator aria-hidden="true" className="mr-2" /> คำนวณคะแนนย้อนหลัง</Button>
    {open && <Dialog preferredVersionId={preferredVersionId} onClose={(changed) => {
      setOpen(false);
      if (changed) window.location.reload();
    }} />}
  </>;
}
