"use client";

import { useEffect, useState, type FormEvent } from "react";
import WebBAdminInput from "../WebBAdminInput";
import { Button } from "../WebBAdminPrimitives";

export default function TgatDisplaySettings({ canEdit, familyId, familyName }: { canEdit: boolean; familyId: string; familyName: string }) {
  const [duration, setDuration] = useState("");
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch(`/api/webb/catalog/family-display/${encodeURIComponent(familyId)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || "โหลดค่ากลางไม่สำเร็จ");
    return result;
  }
  function apply(result: { data?: { durationMinutes: number; questionCount: number } }) {
    setDuration(result.data ? String(result.data.durationMinutes) : "");
    setCount(result.data ? String(result.data.questionCount) : "");
  }
  useEffect(() => {
    let active = true;
    void load().then((result) => {
      if (active) { apply(result); setLoadFailed(false); }
    }).catch(() => {
      if (active) { setLoadFailed(true); setMessage("โหลดค่ากลางไม่สำเร็จ กรุณาเปิดหน้านี้ใหม่"); }
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [familyId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/webb/catalog/family-display/${encodeURIComponent(familyId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ durationMinutes: Number(duration), questionCount: Number(count) }) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "บันทึกไม่สำเร็จ");
      apply(await load());
      setMessage("บันทึกค่ากลางแล้ว");
    } catch (error) { setMessage(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ"); }
    finally { setBusy(false); }
  }
  return <form onSubmit={save} className="mt-5 grid gap-3 border-t border-slate-200 pt-4">
    <h3 className="font-bold">ค่ากลาง {familyName} สำหรับหน้าซื้อข้อสอบ</h3>
    <p className="text-xs text-slate-500">ใช้แสดงทุกชุด โดยไม่เปลี่ยนเวลาสอบหรือจำนวนข้อของแต่ละชุด</p>
    <label className="grid gap-1 text-sm">เวลา (นาที)<WebBAdminInput type="number" min="1" max="1440" step="1" required value={duration} onChange={(event) => setDuration(event.target.value)} disabled={!canEdit || busy} /></label>
    <label className="grid gap-1 text-sm">จำนวนข้อ<WebBAdminInput type="number" min="1" max="10000" step="1" required value={count} onChange={(event) => setCount(event.target.value)} disabled={!canEdit || busy} /></label>
    {message && <p role="status" className="text-sm">{message}</p>}
    <Button type="submit" disabled={!canEdit || busy || loadFailed}>{busy ? "กำลังดำเนินการ…" : "บันทึกค่ากลาง"}</Button>
  </form>;
}
