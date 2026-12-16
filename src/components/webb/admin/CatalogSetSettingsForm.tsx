"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useState, type FormEvent } from "react";
import { LuEye } from "react-icons/lu";
import { toast } from "react-toastify";
import WebBAdminInput from "../WebBAdminInput";
import { getCatalogSetOffer, type CatalogSet } from "../webb-exam-catalog-data";
import { primaryButton } from "./catalog-styles";

export type CatalogSetSettingsInput = { offerId: string | null; name: string; price: number; payPrice: number; durationMinutes?: number; warningMinutes: number };

export default function CatalogSetSettingsForm({ set, canEdit, onSave, onPreview }: {
  set: CatalogSet;
  canEdit: boolean;
  onSave: (input: CatalogSetSettingsInput) => Promise<void>;
  onPreview?: () => void;
}) {
  const offer = getCatalogSetOffer(set);
  const canSave = canEdit && Boolean(offer || set.primaryOffer?.state === "missing");
  const [name, setName] = useState(offer?.name || "");
  const [price, setPrice] = useState(String(offer?.price ?? ""));
  const [payPrice, setPayPrice] = useState(String(offer?.payPrice ?? offer?.price ?? ""));
  const [duration, setDuration] = useState(String(set.durationMinutes ?? ""));
  const durationManaged = set.usesTgatDuration || Boolean(set.durationSource);
  const shownDuration = durationManaged ? String(set.durationMinutes ?? "") : duration;
  const durationLimit = shownDuration || "1440";
  const [warningMinutes, setWarningMinutes] = useState(String(set.warningMinutes ?? 5));
  const [saving, setSaving] = useState(false);

  if (useInputsChanged(set.id, set.durationMinutes, set.warningMinutes, offer?.id, offer?.name, offer?.price, offer?.payPrice)) {
    setName(offer?.name || "");
    setPrice(String(offer?.price ?? ""));
    setPayPrice(String(offer?.payPrice ?? offer?.price ?? ""));
    setDuration(String(set.durationMinutes ?? ""));
    setWarningMinutes(String(set.warningMinutes ?? 5));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numericPrice = Number(price);
    const numericPayPrice = Number(payPrice);
    const numericDuration = Number(durationLimit);
    const numericWarningMinutes = Number(warningMinutes);
    if (!canSave || !name.trim() || !price.trim() || !payPrice.trim() || !Number.isInteger(numericPrice) || numericPrice < 0 || !Number.isInteger(numericPayPrice) || numericPayPrice < 0 || (!durationManaged && !shownDuration) || !Number.isInteger(numericDuration) || numericDuration < 1 || numericDuration > 1440 || !Number.isInteger(numericWarningMinutes) || numericWarningMinutes < 0 || numericWarningMinutes > numericDuration) {
      toast.error("กรอกชื่อแพ็กเกจ ราคา เวลาสอบรวม และเวลาแจ้งเตือนให้ถูกต้อง โดยเวลาแจ้งเตือนต้องไม่เกินเวลาสอบ");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        offerId: offer?.id ?? null, name: name.trim(), price: numericPrice, payPrice: numericPayPrice,
        ...(durationManaged ? {} : { durationMinutes: numericDuration }),
        warningMinutes: numericWarningMinutes,
      });
      toast.success("บันทึกการตั้งค่ากลางของชุดสอบแล้ว");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "บันทึกการตั้งค่าชุดสอบไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={(event) => void submit(event)} className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
    <h3 className="font-bold">การตั้งค่ากลางของชุด {set.name}</h3>
    <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(190px,2fr)_repeat(4,minmax(90px,1fr))_auto] xl:items-end">
      <label className="grid min-w-0 gap-1 text-sm font-semibold">ชื่อแพ็กเกจรวม<WebBAdminInput aria-label="ชื่อแพ็กเกจรวม" value={name} onChange={(event) => setName(event.target.value)} required /></label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">ราคา (บาท)<WebBAdminInput aria-label="ราคาชุดสอบ" type="number" min="0" step="1" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">ยอดชำระ (บาท)<WebBAdminInput aria-label="ยอดชำระชุดสอบ" type="number" min="0" step="1" value={payPrice} onChange={(event) => setPayPrice(event.target.value)} required /></label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold">
        เวลาสอบรวม (นาที)
        <WebBAdminInput
          aria-label="เวลาสอบรวม"
          aria-describedby={durationManaged ? "catalog-set-timing-source" : undefined}
          className="read-only:bg-slate-100 read-only:text-slate-600"
          type="number" min="1" max="1440" step="1" value={shownDuration}
          readOnly={durationManaged} onChange={(event) => setDuration(event.target.value)}
          required={!durationManaged}
        />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-semibold"> แจ้งเตือนเวลา (นาที)<WebBAdminInput aria-label="แจ้งเตือนเมื่อเหลือ (นาที)" type="number" min="0" max={durationLimit} step="1" value={warningMinutes} onChange={(event) => setWarningMinutes(event.target.value)} required /></label>
    <div className="flex flex-row items-center justify-end gap-2.5 flex-nowrap md:col-span-2 xl:col-span-1">
      {onPreview && (
        <button
          type="button"
          onClick={onPreview}
          aria-label={`Preview ข้อสอบชุด ${set.name}`}
          title={`Preview ข้อสอบชุด ${set.name} ทั้งหมด`}
          className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors shadow-sm cursor-pointer"
        >
          <LuEye aria-hidden="true" className="size-4" />
          Preview
        </button>
      )}
      <button
        type="submit"
        disabled={!canSave || saving}
        className={`${primaryButton} inline-flex shrink-0 whitespace-nowrap items-center justify-center`}
      >
        {saving ? "กำลังบันทึก…" : "บันทึกการตั้งค่าชุด"}
      </button>
    </div>
    {set.usesTgatDuration && <p id="catalog-set-timing-source" className="mt-2 text-xs text-slate-600">
      {set.hasTgatDuration ? "ใช้ค่ากลาง TGAT" : "ยังไม่ได้ตั้งค่ากลาง TGAT ระบบใช้เวลาที่บันทึกไว้"}
      {" · ตั้งค่าที่คลังข้อสอบ › TGAT › แก้ไขข้อมูลหน้าบ้าน"}
    </p>}
    {set.durationSource && <p id="catalog-set-timing-source" className="mt-2 text-xs text-slate-600">
      {set.durationSource === "ALEVEL"
        ? "แก้เวลาสอบกลางที่คลังข้อสอบ › A-Level › แก้ไขข้อมูลหน้าบ้าน"
        : "แก้เวลาสอบที่คลังข้อสอบ › จัดการวิชาย่อย › แก้ไขวิชา"}
    </p>}
    </div>
    {set.primaryOffer?.state === "ambiguous" && <p role="status" className="mt-2 text-sm text-amber-700">ยังระบุแพ็กเกจรวมของชุดนี้ไม่ได้ กรุณาตรวจสอบรายการที่ผูกกับชุดสอบ</p>}
  </form>;
}
