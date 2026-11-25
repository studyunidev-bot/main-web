"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import { LuX } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import WebBAdminInput from "./WebBAdminInput";
import WebBModalPortal from "./WebBModalPortal";
import { inputClass, primaryButton, secondaryButton } from "./admin/catalog-styles";
import type {
  CatalogFamily,
  CatalogSet,
  CatalogStatus,
  CatalogSubject,
} from "./webb-exam-catalog-data";

export type OfferModalState = {
  id?: string;
  productId?: string;
  name: string;
  price: string;
  payPrice: string;
  status: CatalogStatus;
  parts: string[];
  error?: string;
};

type WebBOfferModalModel = {
  offerModal: OfferModalState | null;
  setOfferModal: Dispatch<SetStateAction<OfferModalState | null>>;
  selected: CatalogFamily | undefined;
  selectedSubject: CatalogSubject | undefined;
  selectedSet: CatalogSet;
  saveOfferModal: (event: FormEvent<HTMLFormElement>) => void;
};

export default function WebBOfferModal({ model }: { model: WebBOfferModalModel }) {
  const { offerModal, setOfferModal, selected, selectedSubject, selectedSet, saveOfferModal } = model;
  return <>
    {offerModal && (
      <WebBModalPortal>
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOfferModal(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="catalog-offer-modal-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-indigo-700">
                  {selected?.name}
                  {selectedSubject ? ` · ${selectedSubject.name}` : ""} · ชุด{" "}
                  {selectedSet?.name} · แพ็กเกต
                </p>
                <h2
                  id="catalog-offer-modal-title"
                  className="mt-1 text-xl font-extrabold"
                >
                  {offerModal.id ? "แก้ไขแพ็กเกต" : "สร้างแพ็กเกต"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  กำหนดชื่อ เนื้อหา ราคาสินค้าจริง และยอดเรียกเก็บ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfferModal(null)}
                className={secondaryButton}
                aria-label="ปิดหน้าต่าง"
              >
                <LuX aria-hidden="true" className="size-4" />
              </button>
            </div>
            <form onSubmit={saveOfferModal} className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">
                ชื่อสินค้า / แพ็กเกต
                <WebBAdminInput
                  autoFocus
                  value={offerModal.name}
                  onChange={(event) =>
                    setOfferModal({
                      ...offerModal,
                      name: event.target.value,
                      error: undefined,
                    })
                  }
                  placeholder={
                    selected?.id === "tgat"
                      ? "เช่น Full TGAT หรือ TGAT2 + TGAT3"
                      : "เช่น แพ็กเกตครบทุกพาร์ท"
                  }
                  className={`mt-1.5 ${inputClass}`}
                />
              </label>
              <fieldset>
                <legend className="text-sm font-semibold">
                  เนื้อหาที่รวมในแพ็กเกต
                </legend>
                <p className="mt-1 text-xs text-slate-500">
                  เลือกพาร์ทหรือวิชาที่ผู้เรียนจะได้รับ
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {selectedSet?.parts.map((part) => (
                    <label
                      key={part}
                      className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-sm"
                    >
                      <WebBAdminInput
                        type="checkbox"
                        checked={offerModal.parts.includes(part)}
                        onChange={() =>
                          setOfferModal({
                            ...offerModal,
                            parts: offerModal.parts.includes(part)
                              ? offerModal.parts.filter((item) => item !== part)
                              : [...offerModal.parts, part],
                          })
                        }
                        className="mt-0.5"
                      />
                      <span>{part}</span>
                    </label>
                  ))}
                </div>
                {selectedSet?.parts.length === 0 && (
                  <p className="mt-2 text-xs text-amber-800">
                    เพิ่มพาร์ท / วิชาในเมนูข้อสอบและเฉลยก่อน
                    แล้วกลับมาเลือกเนื้อหาได้
                  </p>
                )}
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">
                  ราคาสินค้าจริง (บาท)
                  <WebBAdminInput
                    type="number"
                    min="0"
                    step="1"
                    value={offerModal.price}
                    onChange={(event) =>
                      setOfferModal({
                        ...offerModal,
                        price: event.target.value,
                        error: undefined,
                      })
                    }
                    className={`mt-1.5 ${inputClass}`}
                  />
                </label>
                <label className="block text-sm font-semibold">
                  ยอดเรียกเก็บรวม Payso (บาท)
                  <WebBAdminInput
                    type="number"
                    min="0"
                    step="1"
                    value={offerModal.payPrice}
                    onChange={(event) =>
                      setOfferModal({
                        ...offerModal,
                        payPrice: event.target.value,
                        error: undefined,
                      })
                    }
                    className={`mt-1.5 ${inputClass}`}
                  />
                </label>
              </div>

              <label className="block max-w-sm text-sm font-semibold">
                สถานะขาย
                <div className="mt-1.5">
                  <AdminSelect
                    value={offerModal.status}
                    onChange={(value) =>
                      setOfferModal({
                        ...offerModal,
                        status: value as CatalogStatus,
                      })
                    }
                    options={[
                      { value: "draft", label: "ยังไม่เปิดขาย" },
                      { value: "open", label: "เปิดขาย" },
                    ]}
                    ariaLabel="สถานะขาย"
                  />
                </div>
              </label>
              {offerModal.error && (
                <p
                  role="alert"
                  className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
                >
                  {offerModal.error}
                </p>
              )}
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setOfferModal(null)}
                  className={secondaryButton}
                >
                  ยกเลิก
                </button>
                <button type="submit" className={primaryButton}>
                  บันทึกแพ็กเกต
                </button>
              </div>
            </form>
          </section>
        </div>
      </WebBModalPortal>
    )}
  </>;
}
