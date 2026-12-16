"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useState, type FormEvent } from "react";
import { LuCircleAlert, LuFolderPlus, LuPencil, LuX } from "react-icons/lu";
import WebBModalPortal from "./WebBModalPortal";
import { inputClass, primaryButton, secondaryButton } from "./admin/catalog-styles";
import { getCatalogSetOffer, type CatalogFamily, type CatalogSet, type CatalogSubject } from "./webb-exam-catalog-data";

export type ExamSetFormModalProps = {
  isOpen: boolean;
  mode: "create" | "edit";
  family: CatalogFamily;
  subject?: CatalogSubject;
  initialSet?: CatalogSet | null;
  canOpenSale?: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    isActive: boolean;
    isOnSale: boolean;
  }) => Promise<void>;
};

export default function ExamSetFormModal({
  isOpen,
  mode,
  family,
  subject,
  initialSet,
  canOpenSale = true,
  onClose,
  onSubmit,
}: ExamSetFormModalProps) {
  const [name, setName] = useState("");
  const [isOnSale, setIsOnSale] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tgat = (family.code || family.id).toUpperCase() === "TGAT";
  const primaryOffer = initialSet ? getCatalogSetOffer(initialSet) : undefined;
  const savedOnSale = tgat ? primaryOffer?.status === "open" : initialSet?.offers.some((offer) => offer.status === "open") ?? false;

  if (useInputsChanged(isOpen, mode, initialSet, savedOnSale)) {
    if (isOpen) {
      if (mode === "edit" && initialSet) {
        setName(initialSet.name);
        setIsOnSale(savedOnSale);
      } else {
        setName("");
        setIsOnSale(false);
      }
      setError(null);
      setIsSubmitting(false);
    }
  }

  if (!isOpen) return null;

  const readiness = primaryOffer?.saleReadiness;
  const hasUnsavedSaleChange = isOnSale !== savedOnSale;
  const isPurchasable = !hasUnsavedSaleChange && isOnSale && readiness?.purchasable === true;
  let saleLabel = "ยังไม่เปิดขาย";
  let saleDescription = "นักเรียนยังสั่งซื้อชุดนี้ไม่ได้";
  if (hasUnsavedSaleChange) {
    saleLabel = "รอบันทึก";
    saleDescription = "บันทึกการแก้ไขเพื่ออัปเดตการตั้งค่าของชุดสอบ";
  } else if (isPurchasable) {
    saleLabel = "เปิดขายแล้ว";
    saleDescription = "นักเรียนสามารถสั่งซื้อชุดนี้ได้";
  } else if (isOnSale) {
    saleLabel = "ตั้งให้เปิดขายแล้ว · ยังซื้อไม่ได้";
    saleDescription = readiness?.reasons.join(" · ") || "ยังยืนยันสถานะสั่งซื้อไม่ได้ กรุณาตรวจสอบจากหน้าภาพรวม";
  } else if (tgat && !primaryOffer) {
    saleDescription = "ตั้งค่าแพ็กเกจหลักและเผยแพร่ข้อสอบก่อนเปิดขาย";
  } else if (!canOpenSale && !savedOnSale) {
    saleDescription = "ต้องมีสิทธิ์เผยแพร่ข้อสอบเพื่อเปิดขายชุด TGAT";
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("กรุณากรอกชื่อชุดสอบ");
      return;
    }
    if (trimmedName.length > 120) {
      setError("ชื่อชุดสอบต้องไม่เกิน 120 ตัวอักษร");
      return;
    }
    try {
      setIsSubmitting(true);
      setError(null);
      await onSubmit({
        name: trimmedName,
        isActive: isOnSale,
        isOnSale,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกข้อมูลชุดสอบไม่สำเร็จ");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <WebBModalPortal>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSubmitting) onClose();
        }}
      >
        <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-6 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-indigo-50 text-[#211d4f]">
                {mode === "create" ? <LuFolderPlus className="size-5" /> : <LuPencil className="size-5" />}
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {mode === "create" ? "เพิ่มชุดสอบใหม่" : `แก้ไขข้อมูลชุดสอบ (${initialSet?.name || ""})`}
                </h3>
                <p className="text-xs text-slate-500">
                  {family.name} {subject ? `· ${subject.name}` : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-50"
              aria-label="ปิดหน้าต่าง"
            >
              <LuX className="size-5" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4 p-6">
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                <LuCircleAlert className="size-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}



            <div>
              <label htmlFor="set-name-input" className="block text-xs font-bold text-slate-700">
                ชื่อชุดสอบ <span className="text-rose-500">*</span>
              </label>
              <input
                id="set-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="เช่น ชุด E, ชุดทดลอง 3 หรือ A"
                required
                disabled={isSubmitting}
                className={`mt-1.5 ${inputClass}`}
              />
              <p className="mt-1 text-[11px] text-slate-400">
                ชื่อที่ใช้แสดงให้นักเรียนและผู้ดูแลระบบเห็น เช่น “ชุด A” หรือ “ชุดทดลอง 2”
              </p>
            </div>

            {/* Switch Toggle for Sales Status */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="block text-xs font-bold text-slate-800">
                    สถานะการเปิดขายชุดสอบ
                  </span>
                  <p className="text-xs text-slate-500">
                    {saleDescription}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-2.5 py-1 text-center text-xs font-bold ${
                      isPurchasable
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {saleLabel}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isOnSale}
                    disabled={isSubmitting || (tgat && !primaryOffer) || (!canOpenSale && !savedOnSale)}
                    onClick={() => setIsOnSale(!isOnSale)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#211d4f] focus:ring-offset-2 disabled:opacity-50 ${
                      isOnSale ? "bg-emerald-600" : "bg-slate-300"
                    }`}
                    title={isOnSale ? "กดเพื่อปิดการขายชุดนี้" : "กดเพื่อเปิดขายชุดนี้"}
                    aria-label="ตั้งค่าเปิดขายชุดสอบ"
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        isOnSale ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className={secondaryButton}
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className={primaryButton}
              >
                {isSubmitting ? "กำลังบันทึก..." : mode === "create" ? "เพิ่มชุดสอบ" : "บันทึกการแก้ไข"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </WebBModalPortal>
  );
}
