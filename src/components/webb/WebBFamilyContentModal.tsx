"use client";

import Image from "next/image";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { LuX } from "react-icons/lu";
import { WEBB_MOCK_IMAGE } from "./data";
import WebBAdminInput from "./WebBAdminInput";
import WebBModalPortal from "./WebBModalPortal";
import type { CatalogFamily } from "./webb-exam-catalog-data";
import { inputClass, primaryButton, secondaryButton } from "./admin/catalog-styles";
import {
  compressCoverImage,
  type FamilyContentDraft,
} from "./admin/catalog-view-model";

type WebBFamilyContentModalModel = {
  familyContentDraft: FamilyContentDraft | null;
  setFamilyContentDraft: Dispatch<SetStateAction<FamilyContentDraft | null>>;
  saveFamilyContent: (event: FormEvent<HTMLFormElement>) => void;
  familyContentSaving: boolean;
  canEditManagedDuration: boolean;
  familyVisibility?: CatalogFamily["visibility"];
  publishTgatFamily: () => Promise<void>;
};

export default function WebBFamilyContentModal({ model }: { model: WebBFamilyContentModalModel }) {
  const { familyContentDraft, setFamilyContentDraft, saveFamilyContent, familyContentSaving, canEditManagedDuration, familyVisibility, publishTgatFamily } = model;
  const canEditDuration = !familyContentDraft?.hasSeparateDuration || canEditManagedDuration;
  const canPublishFamily = canEditManagedDuration && (familyVisibility === "DRAFT" || familyVisibility === "COMING_SOON");
  return <>
{familyContentDraft && (
        <WebBModalPortal>
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setFamilyContentDraft(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="family-content-title"
              className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            >
              <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 id="family-content-title" className="text-lg font-bold text-slate-900">
                    แก้ไขข้อมูลหน้าบ้าน · {familyContentDraft.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {familyContentDraft.isAlevel
                      ? "ข้อมูลและเวลาสอบต่อวิชาที่บันทึกจะแสดงบนหน้าบ้าน"
                      : familyContentDraft.isTgat || familyContentDraft.hasSeparateDuration
                        ? "ข้อมูลที่บันทึกจะแสดงบนหน้าบ้าน"
                        : "ข้อมูลตัวอย่างจะบันทึกในเบราว์เซอร์นี้และแสดงบนหน้าบ้าน"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFamilyContentDraft(null)}
                  aria-label="ปิดหน้าต่างแก้ไข"
                  title="ปิดหน้าต่าง"
                  className="inline-flex rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                >
                  <LuX aria-hidden="true" className="size-4" />
                </button>
              </header>
              <form onSubmit={saveFamilyContent} className="space-y-4 p-5">
                {familyContentDraft.isTgat && familyVisibility && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-sm text-slate-700" role="status">
                      สถานะหมวด TGAT · {familyVisibility === "AVAILABLE" ? "เผยแพร่แล้ว" : "ยังไม่เผยแพร่สำหรับการสั่งซื้อ"}
                    </p>
                    {canPublishFamily && (
                      <button type="button" className={secondaryButton} disabled={familyContentSaving}
                        onClick={() => void publishTgatFamily()}>
                        เผยแพร่หมวด TGAT
                      </button>
                    )}
                  </div>
                )}
                <label className="block text-sm font-semibold text-slate-700">
                  ชื่อหมวดวิชา
                  <WebBAdminInput
                    autoFocus
                    value={familyContentDraft.name}
                    onChange={(event) =>
                      setFamilyContentDraft({
                        ...familyContentDraft,
                        name: event.target.value,
                        error: undefined,
                      })
                    }
                    className={`mt-1.5 ${inputClass}`}
                    placeholder="เช่น TGAT"
                  />
                </label>
                <label className="block text-sm font-semibold text-slate-700">
                  คำอธิบายสั้นบนการ์ดหน้าบ้าน
                  <WebBAdminInput
                    value={familyContentDraft.homeSubtitle}
                    onChange={(event) =>
                      setFamilyContentDraft({
                        ...familyContentDraft,
                        homeSubtitle: event.target.value,
                      })
                    }
                    className={`mt-1.5 ${inputClass}`}
                    placeholder="เช่น ความถนัดทั่วไป"
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-[1.2fr_.8fr]">
                  <label className="block text-sm font-semibold text-slate-700">
                    รูปปกหมวดวิชา
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      aria-label={`เลือกรูปปก ${familyContentDraft.name}`}
                      aria-describedby="wb-family-cover-upload-hint"
                      className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:font-semibold file:text-indigo-700"
                      onChange={async (event) => {
                        const file = event.currentTarget.files?.[0];
                        if (!file) return;
                        try {
                          const homeCoverImage = await compressCoverImage(file);
                          setFamilyContentDraft((current) =>
                            current
                              ? { ...current, homeCoverImage, error: undefined }
                              : current,
                          );
                        } catch (error) {
                          setFamilyContentDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  error:
                                    error instanceof Error
                                      ? error.message
                                      : "อ่านไฟล์รูปภาพไม่สำเร็จ",
                                }
                              : current,
                          );
                        }
                      }}
                    />
                  </label>
                  <div className="space-y-1">
                    <Image
                      src={familyContentDraft.homeCoverImage || WEBB_MOCK_IMAGE}
                      alt={`ตัวอย่างรูปปก ${familyContentDraft.name}`}
                      width={640}
                      height={360}
                      unoptimized
                      className="h-28 w-full rounded-xl border border-slate-200 object-cover"
                    />
                    <small id="wb-family-cover-upload-hint" className="wb-image-upload-hint">WebP · ไม่เกิน 8 MB</small>
                  </div>
                </div>
                <label className="block text-sm font-semibold text-slate-700">
                  รายละเอียดหน้าแนะนำวิชา
                  <textarea
                    value={familyContentDraft.detailDescription}
                    onChange={(event) =>
                      setFamilyContentDraft({
                        ...familyContentDraft,
                        detailDescription: event.target.value,
                      })
                    }
                    rows={5}
                    className={`mt-1.5 ${inputClass}`}
                    placeholder="กรอกรายละเอียดที่จะแสดงเมื่อผู้เรียนกดดูรายละเอียด"
                  />
                </label>
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <h3 className="font-bold">ค่ากลาง {familyContentDraft.name}{familyContentDraft.isTgat || familyContentDraft.isAlevel ? "" : " สำหรับหน้าซื้อข้อสอบ"}</h3>
                  <p className="text-xs text-slate-500">{familyContentDraft.isTgat
                    ? "ใช้เวลานี้กับการสอบจริงและ Preview ที่เริ่มใหม่ทุกชุด TGAT จำนวนข้อใช้แสดงบนหน้าซื้อข้อสอบ"
                    : familyContentDraft.isAlevel ? "ใช้เวลาเดียวกันทุกวิชา A-Level สำหรับการสอบที่เริ่มใหม่และการแสดงบนหน้าบ้าน จำนวนข้อใช้แสดงบนหน้าซื้อข้อสอบ"
                    : familyContentDraft.hasSeparateDuration ? "จำนวนข้อใช้แสดงบนหน้าซื้อข้อสอบ"
                      : "ใช้แสดงทุกชุด โดยไม่เปลี่ยนเวลาสอบหรือจำนวนข้อของแต่ละชุด"}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {(!familyContentDraft.hasSeparateDuration || familyContentDraft.isAlevel) && <label className="grid min-w-0 gap-1 text-sm">
                      {familyContentDraft.isAlevel ? "เวลาสอบต่อวิชา (นาที)" : "เวลา (นาที)"}
                      <WebBAdminInput type="number" min="1" max="1440" step="1" value={familyContentDraft.displayDuration}
                        required={canEditDuration && familyContentDraft.isAlevel}
                        readOnly={!canEditDuration}
                        disabled={familyContentDraft.displayLoading || familyContentDraft.displayLoadError}
                        onChange={(event) => setFamilyContentDraft({ ...familyContentDraft, displayDuration: event.target.value, error: undefined })} />
                    </label>}
                    <label className="grid gap-1 text-sm">จำนวนข้อ<WebBAdminInput type="number" min="1" max="10000" step="1" value={familyContentDraft.displayCount} disabled={familyContentDraft.displayLoading || familyContentDraft.displayLoadError} onChange={(event) => setFamilyContentDraft({ ...familyContentDraft, displayCount: event.target.value, error: undefined })} /></label>
                  </div>
                  {familyContentDraft.displayLoading && <p role="status" className="text-sm">กำลังโหลดค่ากลาง…</p>}
                  {familyContentDraft.displayLoadError && <p role="alert" className="text-sm text-rose-700">โหลดค่ากลางไม่สำเร็จ กรุณาเปิดหน้านี้ใหม่</p>}
                </div>
                {familyContentDraft.error && (
                  <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {familyContentDraft.error}
                  </p>
                )}
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setFamilyContentDraft(null)}
                    className={secondaryButton}
                  >
                    ยกเลิก
                  </button>
                  <button type="submit" className={primaryButton} disabled={familyContentSaving || familyContentDraft.displayLoading || familyContentDraft.displayLoadError}>
                    {familyContentSaving ? "กำลังบันทึก…" : "บันทึกข้อมูล"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        </WebBModalPortal>
      )}
</>;
}
