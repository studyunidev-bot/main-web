"use client";

import Image from "next/image";
import Link from "next/link";
import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from "react";
import { LuDownload, LuPencil, LuX } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import { WEBB_MOCK_IMAGE } from "../data";
import { downloadCsvData } from "../WebBAdminTable";
import WebBModalPortal from "../WebBModalPortal";
import {
  familyCanOpen,
  familySets,
  type CatalogFamily,
  type CatalogSet,
  type CatalogSubject,
} from "../webb-exam-catalog-data";
import { primaryButton, secondaryButton } from "./catalog-styles";
import { flowText } from "./catalog-view-model";

export type CatalogSalesAction =
  | "pause-selected"
  | "open-selected"
  | "";

export default function CatalogFamilyBrowser({
  families,
  selected,
  selectedSubject,
  sets,
  canEdit,
  openerRef,
  dialogRef,
  closeButtonRef,
  chooseFamily,
  closeModal,
  openFamilyContentEditor,
  message,
  setSubjectId,
  setSetId,
  selectedSetIds,
  setSelectedSetIds,
  salesAction,
  setSalesAction,
  applySalesAction,
}: {
  families: CatalogFamily[];
  selected: CatalogFamily | undefined;
  selectedSubject: CatalogSubject | undefined;
  sets: CatalogSet[];
  canEdit: boolean;
  openerRef: MutableRefObject<HTMLElement | null>;
  dialogRef: RefObject<HTMLDivElement | null>;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
  chooseFamily: (id: string) => void;
  closeModal: () => void;
  openFamilyContentEditor: (family: CatalogFamily) => void;
  message: string;
  setSubjectId: Dispatch<SetStateAction<string>>;
  setSetId: Dispatch<SetStateAction<string>>;
  selectedSetIds: string[];
  setSelectedSetIds: Dispatch<SetStateAction<string[]>>;
  salesAction: CatalogSalesAction;
  setSalesAction: Dispatch<SetStateAction<CatalogSalesAction>>;
  applySalesAction: () => void;
}) {
  return (
    <>
      <section
        aria-label="ประเภทสอบ"
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
      >
        {families.map((family) => {
          const openSetCount = familySets(family).filter((set) =>
            set.offers.some((offer) => offer.status === "open"),
          ).length;
          const statusLabel =
            family.id === "tgat" && openSetCount > 0
              ? `เปิดขายแล้ว ${openSetCount} ชุด`
              : family.status === "open"
                ? "เปิดการขาย"
                : "ยังไม่เปิดขาย";
          return (
            <div
              key={family.id}
              className={`relative rounded-2xl border bg-white px-4 pb-4 pt-5 shadow-sm ${selected?.id === family.id ? "border-indigo-500 ring-1 ring-indigo-200" : "border-slate-200 hover:border-indigo-300"}`}
            >
              <span
                className={`absolute right-4 top-0 z-10 -translate-y-1/2 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-sm ${family.status === "open" || openSetCount > 0 ? "border-emerald-200 bg-white text-emerald-700" : "border-slate-200 bg-white text-slate-500"}`}
              >
                {statusLabel}
              </span>
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={(event) => {
                    openerRef.current = event.currentTarget;
                    chooseFamily(family.id);
                  }}
                  aria-pressed={selected?.id === family.id}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <Image
                    src={family.homeCoverImage || WEBB_MOCK_IMAGE}
                    alt={`รูปปก ${family.name}`}
                    width={48}
                    height={36}
                    unoptimized
                    className="size-12 shrink-0 rounded-lg object-cover"
                  />
                  <b className="text-lg">{family.name}</b>
                </button>
              </div>
              <button
                type="button"
                onClick={(event) => {
                  openerRef.current = event.currentTarget;
                  chooseFamily(family.id);
                }}
                aria-pressed={selected?.id === family.id}
                className="mt-2 block w-full text-left"
              >
                <span className="mt-2 block text-xs leading-5 text-slate-600">
                  {flowText(family.flow)}
                </span>
              </button>
              <span className="mt-2 block text-xs text-slate-500">
                {familySets(family).length} ชุด ·{" "}
                {familySets(family).reduce(
                  (total, set) => total + set.offers.length,
                  0,
                )}{" "}
                แพ็กเกต
              </span>
            </div>
          );
        })}
      </section>

      {selected && (
        <WebBModalPortal enabled>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeModal();
            }}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal={true}
              aria-labelledby="catalog-dialog-title"
              className="flex h-full w-full max-w-6xl flex-col overflow-hidden bg-slate-50 shadow-2xl sm:h-[min(92vh,900px)] sm:rounded-2xl"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                <div>
                  <h2
                    id="catalog-dialog-title"
                    className="text-lg font-extrabold"
                  >
                    คลังข้อสอบ / {selected.name}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-slate-500">
                    รูปแบบการเลือก · {flowText(selected.flow)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openFamilyContentEditor(selected)}
                    disabled={!canEdit}
                    aria-label={`แก้ไขหน้าบ้าน ${selected.name}`}
                    title={`แก้ไขชื่อ รูปปก และรายละเอียด ${selected.name}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <LuPencil aria-hidden="true" className="size-4" />
                    แก้ไข
                  </button>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={closeModal}
                    className={secondaryButton}
                    aria-label={`ปิดรายละเอียด ${selected.name}`}
                  >
                    <LuX aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </div>
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                {message && (
                  <div
                    role="status"
                    className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"
                  >
                    {message}
                  </div>
                )}

                <section
                  aria-label={`จัดการ ${selected.name}`}
                  className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  {selected.flow === "subject-first" && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-bold"> เลือกวิชาย่อย</h3>
                          <p className="mt-1 text-xs text-slate-500">
                            เลือกหนึ่งวิชาเพื่อดูชุดสอบที่อยู่ภายใน
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                            {selected.subjects.length} วิชา
                          </span>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-[600px] table-fixed text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-bold text-slate-500">
                            <tr>
                              <th className="w-[30%] px-3 py-3">วิชามาตรฐาน</th>
                              <th className="w-[25%] px-3 py-3">
                                ชุด / แพ็กเกต
                              </th>
                              <th className="w-[20%] px-3 py-3">สถานะข้อมูล</th>
                              <th className="w-[25%] px-3 py-3 text-right">
                                การทำงาน
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selected.subjects.map((subject) => {
                              const active = selectedSubject?.id === subject.id;
                              const offers = subject.sets.reduce(
                                (count, set) => count + set.offers.length,
                                0,
                              );
                              return (
                                <tr
                                  key={subject.id}
                                  className={
                                    active
                                      ? "bg-indigo-50/70"
                                      : "bg-white hover:bg-slate-50"
                                  }
                                >
                                  <td className="px-3 py-3">
                                    <span className="inline-flex max-w-full rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800">
                                      {subject.name}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3 text-xs text-slate-600">
                                    {subject.sets.length} ชุด · {offers} แพ็กเกต
                                  </td>
                                  <td className="px-3 py-3">
                                    <span
                                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${subject.sets.length ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                                    >
                                      {subject.sets.length
                                        ? "มีชุดสอบ"
                                        : "ยังไม่มีชุด"}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSubjectId(subject.id);
                                        setSetId("");
                                        setSelectedSetIds([]);
                                      }}
                                      className={
                                        active
                                          ? primaryButton
                                          : secondaryButton
                                      }
                                    >
                                      {active ? "เลือกแล้ว" : "ดูชุดสอบ"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                            {selected.subjects.length === 0 && (
                              <tr>
                                <td
                                  colSpan={4}
                                  className="px-4 py-8 text-center text-sm text-slate-500"
                                >
                                  ยังไม่มีวิชาย่อย กด “เพิ่มวิชาย่อย”
                                  เพื่อเริ่มต้น
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {(selected.flow === "set-first" || selectedSubject) && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-bold">
                            {" "}
                            เลือกชุดสอบ
                            {selectedSubject
                              ? `ของ ${selectedSubject.name}`
                              : ""}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500">
                            แต่ละแถวคือหนึ่งชุด กด “จัดการชุดนี้”
                            เพื่อเปิดหน้าจัดการข้อสอบโดยตรง
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const headers = ["ชื่อชุด", "พาร์ท/วิชาย่อย", "จำนวนแพ็กเกต", "สถานะขาย"];
                              const rows = sets.map((s) => {
                                const openOffers = s.offers.filter((o) => o.status === "open").length;
                                return [
                                  `ชุด ${s.name}`,
                                  s.parts.join(" · ") || "ไม่มีพาร์ทย่อย",
                                  `${s.offers.length} แพ็กเกต`,
                                  openOffers ? `เปิด ${openOffers} แพ็กเกต` : "ยังไม่เปิดขาย",
                                ];
                              });
                              downloadCsvData(`exam_sets_${selected.id}_${new Date().toISOString().slice(0, 10)}`, headers, rows);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                            title="ดาวน์โหลด CSV รายการชุดสอบ"
                          >
                            <LuDownload className="size-3.5 text-slate-500" />
                            <span>ดาวน์โหลด CSV</span>
                          </button>
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                            {sets.length} ชุด
                          </span>
                        </div>
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-[690px] table-fixed text-left text-sm">
                          <thead className="bg-slate-50 text-xs font-bold text-slate-500">
                            <tr>
                              <th className="w-[8%] px-3 py-3">
                                <input
                                  type="checkbox"
                                  aria-label="เลือกทุกชุดสอบ"
                                  checked={
                                    sets.length > 0 &&
                                    sets.every((set) =>
                                      selectedSetIds.includes(set.id),
                                    )
                                  }
                                  disabled={!canEdit || sets.length === 0}
                                  onChange={(event) =>
                                    setSelectedSetIds(
                                      event.target.checked
                                        ? sets.map((set) => set.id)
                                        : [],
                                    )
                                  }
                                  className="size-4 accent-[#211d4f]"
                                />
                              </th>
                              <th className="w-[12%] px-3 py-3">ชุดสอบ</th>
                              <th className="w-[32%] px-3 py-3">
                                พาร์ท / รายวิชา
                              </th>
                              <th className="w-[14%] px-3 py-3">แพ็กเกต</th>
                              <th className="w-[14%] px-3 py-3">สถานะ</th>
                              <th className="w-[20%] px-3 py-3 text-right">
                                การทำงาน
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sets.map((set) => {
                              const openOffers = set.offers.filter(
                                (offer) => offer.status === "open",
                              ).length;
                              return (
                                <tr
                                  key={set.id}
                                  className="bg-white hover:bg-slate-50"
                                >
                                  <td className="px-3 py-3">
                                    <input
                                      type="checkbox"
                                      aria-label={`เลือกชุด ${set.name}`}
                                      checked={selectedSetIds.includes(set.id)}
                                      disabled={!canEdit}
                                      onChange={(event) =>
                                        setSelectedSetIds((current) =>
                                          event.target.checked
                                            ? [...current, set.id]
                                            : current.filter(
                                                (id) => id !== set.id,
                                              ),
                                        )
                                      }
                                      className="size-4 accent-[#211d4f]"
                                    />
                                  </td>
                                  <td className="px-3 py-3">
                                    <b>ชุด {set.name}</b>
                                  </td>
                                  <td className="px-3 py-3">
                                    <div className="flex flex-wrap gap-1">
                                      {set.parts.length ? (
                                        set.parts.map((part) => (
                                          <span
                                            key={part}
                                            className="inline-flex max-w-full rounded-full bg-violet-50 px-2 py-1 text-[11px] font-semibold leading-4 text-violet-800"
                                          >
                                            {part}
                                          </span>
                                        ))
                                      ) : (
                                        <span className="text-xs text-slate-400">
                                          ไม่มีพาร์ทย่อย
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 text-xs text-slate-600">
                                    {set.offers.length} แพ็กเกต
                                  </td>
                                  <td className="px-3 py-3">
                                    <span
                                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${openOffers ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                                    >
                                      {openOffers
                                        ? "เปิดขายแล้ว"
                                        : "ยังไม่เปิดขาย"}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3 text-right">
                                    <div className="flex items-center justify-end gap-2">
                                      <Link
                                        href={`/webb/admin/exam-catalog/${encodeURIComponent(selected.id)}/${encodeURIComponent(set.id)}`}
                                        className={primaryButton}
                                      >
                                        จัดการชุดนี้
                                      </Link>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                            {sets.length === 0 && (
                              <tr>
                                <td
                                  colSpan={6}
                                  className="px-4 py-8 text-center text-sm text-slate-500"
                                >
                                  ยังไม่มีชุดสอบในหมวดนี้
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
                    <div>
                      <b className="text-sm">สถานะหมวด {selected.name}</b>
                      <p className="mt-1 text-xs text-slate-500">
                        เปิดหมวดได้เมื่อมีแพ็กเกตที่เปิดอย่างน้อยหนึ่งรายการ ·
                        แพ็กเกตที่เป็นร่างยังเลือกไม่ได้
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedSetIds.length > 0 && (
                        <span
                          className="text-xs font-semibold text-slate-600"
                          aria-live="polite"
                        >
                          เลือก {selectedSetIds.length} ชุด
                        </span>
                      )}
                      {canEdit && (
                        <>
                          <div className="min-w-[250px]">
                            <AdminSelect
                              value={salesAction}
                              onChange={(value) =>
                                setSalesAction(
                                  value as CatalogSalesAction,
                                )
                              }
                              placeholder="เลือกคำสั่งสถานะการขาย"
                              ariaLabel="เลือกคำสั่งสถานะการขาย"
                              options={[
                                {
                                  value: "pause-selected",
                                  label: "พักการขายชุดที่เลือก",
                                },
                                {
                                  value: "open-selected",
                                  label: "เปิดขายชุดที่เลือก",
                                },
                              ]}
                            />
                          </div>
                          <button
                            type="button"
                            disabled={
                              !salesAction ||
                              selectedSetIds.length === 0
                            }
                            onClick={applySalesAction}
                            className={primaryButton}
                          >
                            นำไปใช้
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </WebBModalPortal>
      )}
    </>
  );
}

