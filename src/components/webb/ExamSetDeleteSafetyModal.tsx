"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useState } from "react";
import { LuEyeOff, LuFileText, LuLayers, LuLock, LuPackage, LuShieldAlert, LuTrash2, LuTriangleAlert, LuX } from "react-icons/lu";
import WebBModalPortal from "./WebBModalPortal";
import { secondaryButton } from "./admin/catalog-styles";
import type { CatalogFamily, CatalogSet, CatalogSubject } from "./webb-exam-catalog-data";

export type ExamSetDeleteSafetyModalProps = {
  isOpen: boolean;
  set: CatalogSet | null;
  family: CatalogFamily;
  subject?: CatalogSubject;
  onClose: () => void;
  onConfirmDelete: (setId: string) => Promise<void>;
  onDeactivate: (setId: string) => Promise<void>;
};

export default function ExamSetDeleteSafetyModal({
  isOpen,
  set,
  family,
  subject,
  onClose,
  onConfirmDelete,
  onDeactivate,
}: ExamSetDeleteSafetyModalProps) {
  const [confirmInput, setConfirmInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (useInputsChanged(isOpen, set)) {
    if (isOpen) {
      setConfirmInput("");
      setError(null);
      setIsSubmitting(false);
    }
  }

  if (!isOpen || !set) return null;

  const hasActiveParts = (set.parts && set.parts.length > 0) || (set.referenceCounts?.parts ?? 0) > 0;
  const hasVersions = (set.referenceCounts?.versions ?? 0) > 0;
  const hasPurchases = (set.referenceCounts?.purchases ?? 0) > 0 || (set.referenceCounts?.orderItems ?? 0) > 0;
  const hasActiveOffers = set.offers?.some((o) => (o.parts && o.parts.length > 0) || o.status === "open") ?? false;

  const hasReferences = Boolean(
    set.hasReferences !== undefined
      ? set.hasReferences
      : hasActiveParts || hasVersions || hasPurchases || hasActiveOffers
  );

  const partsCount = set.parts?.length || set.referenceCounts?.parts || 0;
  const offersCount = set.offers?.filter((o) => (o.parts && o.parts.length > 0) || o.status === "open").length || 0;
  const versionsCount = set.referenceCounts?.versions || 0;
  const purchasesCount = set.referenceCounts?.purchases || set.referenceCounts?.orderItems || 0;

  const handleDelete = async () => {
    if (confirmInput.trim().toLowerCase() !== set.name.trim().toLowerCase()) {
      setError(`กรุณาพิมพ์ชื่อ "${set.name}" ให้ถูกต้องเพื่อยืนยันการลบ`);
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirmDelete(set.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ลบชุดสอบไม่สำเร็จ");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeactivate = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      await onDeactivate(set.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ปิดใช้งานชุดสอบไม่สำเร็จ");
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
          <div
            className={`flex items-center justify-between border-b px-6 py-4 ${
              hasReferences ? "border-amber-100 bg-amber-50/70" : "border-rose-100 bg-rose-50/70"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`flex size-9 items-center justify-center rounded-xl ${
                  hasReferences ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"
                }`}
              >
                {hasReferences ? <LuLock className="size-5" /> : <LuShieldAlert className="size-5" />}
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {hasReferences
                    ? "ไม่สามารถลบชุดสอบนี้ได้ (มีข้อมูลในระบบ)"
                    : `ยืนยันการลบชุดสอบ (${set.name})`}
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

          {/* Content */}
          <div className="space-y-4 p-6">
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                <LuTriangleAlert className="size-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {hasReferences ? (
              /* Case A: Cannot delete - show breakdown */
              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  ชุดสอบ <b className="text-slate-900">“ชุด {set.name}”</b> ไม่สามารถลบออกจากระบบได้
                  เนื่องจากมีข้อมูลผูกพันที่สำคัญและอาจส่งผลกระทบต่อระบบข้อสอบหรือนักเรียน:
                </p>

                {/* References Breakdown Grid */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                    <LuLayers className="mx-auto size-4 text-indigo-600" />
                    <span className="mt-1 block text-lg font-extrabold text-slate-800">{partsCount}</span>
                    <span className="text-[11px] text-slate-500">พาร์ทข้อสอบ</span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                    <LuPackage className="mx-auto size-4 text-emerald-600" />
                    <span className="mt-1 block text-lg font-extrabold text-slate-800">{offersCount}</span>
                    <span className="text-[11px] text-slate-500">แพ็กเกต/สินค้า</span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                    <LuFileText className="mx-auto size-4 text-violet-600" />
                    <span className="mt-1 block text-lg font-extrabold text-slate-800">{versionsCount}</span>
                    <span className="text-[11px] text-slate-500">เวอร์ชันข้อสอบ</span>
                  </div>
                </div>

                {set.parts && set.parts.length > 0 && (
                  <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">พาร์ทที่ผูกอยู่: </span>
                    {set.parts.join(", ")}
                  </div>
                )}

                <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs leading-5 text-indigo-900">
                  <span className="font-bold">แนวทางแนะนำสำหรับความปลอดภัยของข้อมูล:</span>
                  <p className="mt-1 text-indigo-800">
                    หากไม่ต้องการให้นักเรียนเห็นชุดสอบนี้ในระบบ ให้เลือก{" "}
                    <b>“ปิดใช้งาน / ซ่อนชุดสอบ”</b> หรือ <b>“ปิดการขาย”</b> ในหน้าจัดการสินค้า
                    ระบบจะซ่อนชุดนี้จากหน้าร้านโดยอัตโนมัติ และประวัติผลการสอบของนักเรียนจะไม่สูญหาย
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className={secondaryButton}
                  >
                    ปิดหน้าต่าง
                  </button>
                  <button
                    type="button"
                    onClick={handleDeactivate}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    <LuEyeOff className="size-4" />
                    {isSubmitting ? "กำลังดำเนินการ..." : "ปิดใช้งานชุดสอบนี้ (ซ่อนจากหน้าร้าน)"}
                  </button>
                </div>
              </div>
            ) : (
              /* Case B: Clean empty set - allow double confirmation delete */
              <div className="space-y-4">
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs leading-5 text-rose-900">
                  <p className="font-bold text-rose-800">คำเตือน: การกระทำนี้ไม่สามารถย้อนคืนได้</p>
                  <p className="mt-1">
                    คุณกำลังจะลบชุดสอบ <b>“ชุด {set.name}”</b> ออกจากระบบอย่างถาวร
                    (ชุดนี้ไม่มีพาร์ทและไม่มีแพ็กเกตผูกอยู่)
                  </p>
                </div>

                <div>
                  <label htmlFor="confirm-delete-input" className="block text-xs font-bold text-slate-700">
                    พิมพ์ชื่อชุดสอบ <span className="text-rose-600 font-mono">“{set.name}”</span> เพื่อยืนยันการลบ
                  </label>
                  <input
                    id="confirm-delete-input"
                    type="text"
                    value={confirmInput}
                    onChange={(e) => setConfirmInput(e.target.value)}
                    placeholder={set.name}
                    disabled={isSubmitting}
                    className="mt-1.5 w-full rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-sm font-mono text-slate-900 outline-none focus:border-rose-400"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className={secondaryButton}
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={
                      isSubmitting ||
                      confirmInput.trim().toLowerCase() !== set.name.trim().toLowerCase()
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    <LuTrash2 className="size-4" />
                    {isSubmitting ? "กำลังลบ..." : "ยืนยันลบชุดสอบถาวร"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </WebBModalPortal>
  );
}
