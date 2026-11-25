"use client";

import Image from "next/image";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { LuPlus, LuTrash2, LuX } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import WebBAdminDemo from "./WebBAdminDemo";
import WebBAdminInput from "./WebBAdminInput";
import WebBModalPortal from "./WebBModalPortal";
import { inputClass, primaryButton, secondaryButton } from "./admin/catalog-styles";
import {
  getTgatDefaultChoiceCount,
  type PartModalState,
} from "./admin/catalog-view-model";
import type {
  CatalogFamily,
  CatalogSet,
  CatalogSubject,
} from "./webb-exam-catalog-data";

type WebBPartModalModel = {
  partModal: PartModalState | null;
  setPartModal: Dispatch<SetStateAction<PartModalState | null>>;
  selected: CatalogFamily | undefined;
  selectedSubject: CatalogSubject | undefined;
  selectedSet: CatalogSet;
  isTgatA: boolean;
  managedPartProductId: string | undefined;
  savePartModal: (event: FormEvent<HTMLFormElement>) => void;
  lockTgatAnswerRows: boolean;
};

function getScoringOptions(familyId?: string, partName = "") {
  const norm = partName.toLowerCase();
  if (familyId === "alevel") {
    return [
      { value: "single", label: "ปรนัยคำตอบเดียว" },
      { value: "numeric", label: "ระบายตัวเลข" },
      { value: "multiple", label: "เลือกตอบเชิงซ้อน" },
    ];
  }
  if (familyId === "tpat1" || norm.includes("tpat1") || norm.includes("กสพท")) {
    return [
      { value: "single", label: "ปรนัยคำตอบเดียว" },
      { value: "linked", label: "เชื่อมโยงความสัมพันธ์" },
      { value: "weighted", label: "คะแนนลดหลั่น" },
    ];
  }
  return [
    { value: "single", label: "คำตอบเดี่ยว" },
    { value: "weighted", label: "คะแนนลดหลั่น" },
    { value: "multiple", label: "เลือกหลายคำตอบ" },
    { value: "linked", label: "คำตอบสัมพันธ์กัน" },
    { value: "numeric", label: "ระบายตัวเลข" },
  ];
}

function getAnswerPlaceholder(type = "single") {
  switch (type) {
    case "weighted":
      return "เช่น 1=1.00, 2=0.75, 3=0.50, 4=0.25";
    case "multiple":
      return "เช่น 1, 3";
    case "linked":
      return "เช่น 1/2";
    case "numeric":
      return "เช่น 45.5";
    default:
      return "เช่น 1";
  }
}

export default function WebBPartModal({ model }: { model: WebBPartModalModel }) {
  const { partModal, setPartModal, selected, selectedSubject, selectedSet, isTgatA, managedPartProductId, savePartModal, lockTgatAnswerRows } = model;
  return <>
{partModal && (
        <WebBModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPartModal(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="catalog-part-modal-title"
              className={`flex ${partModal.mode === "manage" ? "h-[94vh] max-h-[94vh] w-full max-w-[96vw] xl:max-w-[1600px] 2xl:max-w-[1720px]" : "max-h-[94vh] w-full max-w-5xl"} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  {partModal.mode === "manage" ? (
                    <div>
                      {/* <div className="flex items-center gap-2">
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">
                          {selected?.name}
                          {selectedSubject ? ` · ${selectedSubject.name}` : ""} · ชุด {selectedSet?.name}
                          {partModal.part ? ` · ${partModal.part}` : ""}
                        </span>
                      </div> */}
                      <h2
                        id="catalog-part-modal-title"
                        className="mt-1 text-lg font-bold text-slate-900"
                      >
                        คลังข้อสอบและเฉลยคำตอบ
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        จัดการไฟล์ข้อสอบ เวอร์ชัน และเฉลยคำตอบที่ใช้ตรวจคะแนนก่อนเผยแพร่
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs font-semibold text-indigo-700">
                        {selected?.name}
                        {selectedSubject ? ` · ${selectedSubject.name}` : ""} · ชุด{" "}
                        {selectedSet?.name}
                      </p>
                      <h2
                        id="catalog-part-modal-title"
                        className="mt-1 text-lg font-bold"
                      >
                        {partModal.mode === "add"
                          ? "สร้างพาร์ท / วิชา"
                          : isTgatA
                            ? `แก้ไขชื่อพาร์ทและติวเตอร์ · ${partModal.part}`
                            : `แก้ไข ${partModal.part}`}
                      </h2>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPartModal(null)}
                  className={secondaryButton}
                  aria-label="ปิดหน้าต่าง"
                >
                  <LuX aria-hidden="true" className="size-4" />
                </button>
              </div>
              <div className={partModal.mode === "manage" ? "flex-1 min-h-0 overflow-hidden flex flex-col p-4 sm:p-5" : "min-h-0 overflow-y-auto p-4"}>
                {isTgatA && partModal.mode === "manage" ? (
                  managedPartProductId ? (() => {
                    const targetPartRef = selectedSet?.partRefs?.find((p) => p.title === partModal.part || p.code === partModal.part || p.id === partModal.part);
                    const targetPartId = targetPartRef?.id || (partModal.part?.match(/^TGAT([123])\b/i) ? `tgat${partModal.part.match(/^TGAT([123])\b/i)![1]}-part` : undefined);
                    return (
                      <WebBAdminDemo
                        key={`${selectedSet.id}:${managedPartProductId}:${targetPartId || partModal.part}`}
                        activeScreen="exam-management"
                        initialExamTab="content"
                        initialProductId={managedPartProductId}
                        initialSetId={selectedSet.id}
                        initialPartId={targetPartId}
                        embedded
                      />
                    );
                  })() : (
                    <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                      พาร์ทนี้ยังไม่มี Product ที่ผูกกับ Exam Set จึงยังเพิ่มไฟล์ข้อสอบไม่ได้
                      แก้ชื่อพาร์ทและข้อมูลติวเตอร์ได้จากปุ่มแก้ไขในตาราง
                    </p>
                  )
                ) : (
                  <form onSubmit={savePartModal} className="space-y-4">
                    {partModal.mode !== "manage" && (
                      <label className="block text-sm font-semibold">
                        ชื่อพาร์ท / วิชา
                        <WebBAdminInput
                          autoFocus
                          value={partModal.name}
                          onChange={(event) =>
                            setPartModal({
                              ...partModal,
                              name: event.target.value,
                              error: undefined,
                            })
                          }
                          className={`mt-2 ${inputClass}`}
                          placeholder="เช่น พาร์ทการคิดวิเคราะห์"
                        />
                      </label>
                    )}
                    {partModal.mode === "edit" && partModal.tutorDraft && (
                      <section className="space-y-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                        <div>
                          <h3 className="font-bold text-slate-900">ข้อมูลติวเตอร์ประจำรายการ</h3>
                          <p className="mt-1 text-xs text-slate-600">แก้ไขข้อมูลติวเตอร์ของ {partModal.part} พร้อมชื่อพาร์ทในฟอร์มเดียวกัน</p>
                        </div>
                        {partModal.tutorDraft ? (
                          <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="text-sm font-semibold">
                            ชื่อติวเตอร์
                            <WebBAdminInput
                              value={partModal.tutorDraft.tutor}
                              onChange={(event) => setPartModal({
                                ...partModal,
                                tutorDraft: { ...partModal.tutorDraft!, tutor: event.target.value },
                              })}
                              className={`mt-1 ${inputClass}`}
                              placeholder="ชื่อที่แสดงบนหน้า Client"
                            />
                          </label>
                          <label className="text-sm font-semibold">
                            วุฒิการศึกษา / มหาวิทยาลัย
                            <WebBAdminInput
                              value={partModal.tutorDraft.education || ""}
                              onChange={(event) => setPartModal({
                                ...partModal,
                                tutorDraft: { ...partModal.tutorDraft!, education: event.target.value },
                              })}
                              className={`mt-1 ${inputClass}`}
                              placeholder="เช่น ครุศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย"
                            />
                          </label>
                          <label className="text-sm font-semibold sm:col-span-2">
                            รูปโปรไฟล์ติวเตอร์
                            <div className="mt-1 flex flex-wrap items-center gap-3">
                              {partModal.tutorDraft.image && (
                                <Image
                                  src={partModal.tutorDraft.image}
                                  alt={partModal.tutorDraft.tutor || "รูปติวเตอร์"}
                                  width={48}
                                  height={48}
                                  unoptimized
                                  className="size-12 rounded-full object-cover"
                                />
                              )}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                aria-label="เลือกรูปโปรไฟล์ติวเตอร์"
                                aria-describedby="wb-part-tutor-upload-hint"
                                className="block max-w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold file:text-indigo-700"
                                onChange={(event) => {
                                  const file = event.target.files?.[0];
                                  if (!file) return;
                                  const reader = new FileReader();
                                  reader.onload = () => {
                                    if (typeof reader.result === "string") {
                                      setPartModal((current) => current?.tutorDraft
                                        ? { ...current, tutorDraft: { ...current.tutorDraft, image: reader.result as string } }
                                        : current);
                                    }
                                  };
                                  reader.readAsDataURL(file);
                                }}
                              />
                            </div>
                            <small id="wb-part-tutor-upload-hint" className="wb-image-upload-hint mt-1">WebP · ไม่เกิน 2 MB</small>
                          </label>
                          <label className="text-sm font-semibold sm:col-span-2">
                            หัวข้อหลัก
                            <WebBAdminInput
                              value={partModal.tutorDraft.experience || ""}
                              onChange={(event) => setPartModal({
                                ...partModal,
                                tutorDraft: { ...partModal.tutorDraft!, experience: event.target.value },
                              })}
                              className={`mt-1 ${inputClass}`}
                              placeholder="เช่น ประสบการณ์สอน 5 ปี"
                            />
                          </label>
                        </div>
                        <div>
                          <p className="mb-2 text-sm font-semibold">หัวข้อย่อย (3 รายการ)</p>
                          <div className="grid gap-2 sm:grid-cols-3">
                            {[0, 1, 2].map((index) => (
                              <WebBAdminInput
                                key={index}
                                aria-label={`หัวข้อย่อยติวเตอร์ ${index + 1}`}
                                value={partModal.tutorDraft!.bullets[index] || ""}
                                onChange={(event) => {
                                  const bullets = [...partModal.tutorDraft!.bullets];
                                  bullets[index] = event.target.value;
                                  setPartModal({
                                    ...partModal,
                                    tutorDraft: { ...partModal.tutorDraft!, bullets },
                                  });
                                }}
                                className={inputClass}
                                placeholder={`หัวข้อย่อย ${index + 1}`}
                              />
                            ))}
                          </div>
                        </div>
                          </>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-white p-4">
                            <p className="text-sm text-slate-600">
                              รายการนี้ยังไม่มีข้อมูลติวเตอร์
                            </p>
                            <button
                              type="button"
                              onClick={() => setPartModal({
                                ...partModal,
                                tutorDraft: {
                                  id: partModal.tutorId || `${selected?.id || "category"}-${selectedSubject?.id || "set"}-${partModal.part || "part"}`,
                                  title: partModal.name || partModal.part || "",
                                  tutor: "",
                                  image: "",
                                  education: "",
                                  experience: "",
                                  bullets: ["", "", ""],
                                },
                              })}
                              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                            >
                              <LuPlus className="size-4" aria-hidden="true" />
                              เพิ่มข้อมูลติวเตอร์
                            </button>
                          </div>
                        )}
                      </section>
                    )}
                    {!isTgatA && (
                      <>
                        <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs leading-5 text-indigo-900">
                          ข้อมูลตัวอย่างสำหรับโครงสร้างอนาคต ตั้งค่าข้อสอบ ไฟล์
                          และสถานะได้โดยไม่เปิดบริการฝั่งผู้เรียน
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {(
                            [
                              ["questionCount", "จำนวนข้อ"],
                              ["durationMinutes", "เวลาสอบ (นาที)"],
                              ["choiceCount", "จำนวนตัวเลือก"],
                              ["scoreMaximum", "คะแนนเต็ม"],
                            ] as const
                          ).map(([key, label]) => (
                            <label key={key} className="text-sm font-semibold">
                              {label}
                              {key === "choiceCount" && selected?.id === "tgat" && (
                                <small className="mt-1 block font-normal text-slate-500">
                                  ค่าเริ่มต้น {getTgatDefaultChoiceCount(partModal.part)} ตัวเลือก · เพิ่มได้สูงสุด 10
                                </small>
                              )}
                              {key === "choiceCount" && selected?.id === "tgat" ? (
                                <div className="mt-1">
                                  <AdminSelect
                                    value={
                                      partModal.choiceCount ||
                                      String(getTgatDefaultChoiceCount(partModal.part))
                                    }
                                    onChange={(value) =>
                                      setPartModal({
                                        ...partModal,
                                        choiceCount: value,
                                        error: undefined,
                                      })
                                    }
                                    options={Array.from(
                                      {
                                        length:
                                          11 -
                                          getTgatDefaultChoiceCount(partModal.part),
                                      },
                                      (_, index) => {
                                        const count =
                                          getTgatDefaultChoiceCount(partModal.part) +
                                          index;
                                        return {
                                          value: String(count),
                                          label: `${count} ตัวเลือก`,
                                        };
                                      },
                                    )}
                                    ariaLabel="จำนวนตัวเลือก"
                                  />
                                </div>
                              ) : (
                                <WebBAdminInput
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={partModal[key]}
                                  onChange={(event) =>
                                    setPartModal({
                                      ...partModal,
                                      [key]: event.target.value,
                                      error: undefined,
                                    })
                                  }
                                  className={`mt-1 ${inputClass}`}
                                  placeholder="ยังไม่กำหนด"
                                />
                              )}
                            </label>
                          ))}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="text-sm font-semibold">
                            ไฟล์ข้อสอบ
                            <WebBAdminInput
                              value={partModal.examFileName}
                              onChange={(event) =>
                                setPartModal({
                                  ...partModal,
                                  examFileName: event.target.value,
                                })
                              }
                              className={`mt-1 ${inputClass}`}
                              placeholder="เช่น TPAT1-set-A.pdf"
                            />
                          </label>
                          <label className="text-sm font-semibold">
                            ไฟล์เฉลย
                            <WebBAdminInput
                              value={partModal.answerFileName}
                              onChange={(event) =>
                                setPartModal({
                                  ...partModal,
                                  answerFileName: event.target.value,
                                })
                              }
                              className={`mt-1 ${inputClass}`}
                              placeholder="เช่น TPAT1-set-A-solution.pdf"
                            />
                          </label>
                        </div>
                        <label className="block max-w-sm text-sm font-semibold">
                          สถานะเนื้อหา
                          <div className="mt-1">
                            <AdminSelect
                              value={partModal.contentStatus}
                              onChange={(value) =>
                                setPartModal({
                                  ...partModal,
                                  contentStatus:
                                    value as PartModalState["contentStatus"],
                                })
                              }
                              options={["Draft", "รอตรวจ", "เผยแพร่"].map(
                                (value) => ({ value, label: value }),
                              )}
                              ariaLabel="สถานะเนื้อหา"
                            />
                          </div>
                        </label>
                        <section className="space-y-3 rounded-xl border border-slate-200 p-4">
                          <div>
                            <h3 className="font-bold">เฉลยรายข้อ</h3>
                            <p className="mt-1 text-xs text-slate-500">
                              เพิ่มคำตอบและคะแนนของแต่ละข้อ ·
                              บันทึกเป็นข้อมูลจำลองของประเภทสอบนี้
                            </p>
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-slate-200">
                            <table className="w-full min-w-[520px] text-left text-sm">
                              <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                                <tr>
                                  <th className="px-3 py-2.5">ข้อ</th>
                                  <th className="px-3 py-2.5 min-w-[160px]">รูปแบบคำตอบ</th>
                                  <th className="px-3 py-2.5">คำตอบ</th>
                                  <th className="px-3 py-2.5">คะแนน</th>
                                  {!lockTgatAnswerRows && (
                                    <th className="px-3 py-2.5 text-right">
                                      จัดการ
                                    </th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {partModal.answers.map((answer, index) => (
                                  <tr key={index}>
                                    <td className="px-3 py-2.5 font-semibold">
                                      {index + 1}
                                    </td>
                                    <td className="px-3 py-2.5 min-w-[160px]">
                                      <AdminSelect
                                        value={answer.type || "single"}
                                        onChange={(val) =>
                                          setPartModal({
                                            ...partModal,
                                            answers: partModal.answers.map(
                                              (item, itemIndex) =>
                                                itemIndex === index
                                                  ? { ...item, type: val }
                                                  : item,
                                            ),
                                          })
                                        }
                                        options={getScoringOptions(
                                          selected?.id,
                                          partModal.part || partModal.name,
                                        )}
                                        ariaLabel={`รูปแบบคำตอบข้อ ${index + 1}`}
                                      />
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <WebBAdminInput
                                        aria-label={`เฉลยข้อ ${index + 1}`}
                                        value={answer.value}
                                        onChange={(event) =>
                                          setPartModal({
                                            ...partModal,
                                            answers: partModal.answers.map(
                                              (item, itemIndex) =>
                                                itemIndex === index
                                                  ? {
                                                    ...item,
                                                    value: event.target.value,
                                                  }
                                                  : item,
                                            ),
                                            error: undefined,
                                          })
                                        }
                                        className={inputClass}
                                        placeholder={getAnswerPlaceholder(
                                          answer.type || "single",
                                        )}
                                      />
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <WebBAdminInput
                                        aria-label={`คะแนนข้อ ${index + 1}`}
                                        type="number"
                                        min="0"
                                        step="0.25"
                                        value={answer.score}
                                        onChange={(event) =>
                                          setPartModal({
                                            ...partModal,
                                            answers: partModal.answers.map(
                                              (item, itemIndex) =>
                                                itemIndex === index
                                                  ? {
                                                    ...item,
                                                    score: event.target.value,
                                                  }
                                                  : item,
                                            ),
                                            error: undefined,
                                          })
                                        }
                                        className="w-24 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                                      />
                                    </td>
                                    {!lockTgatAnswerRows && (
                                      <td className="px-3 py-2.5 text-right">
                                        <button
                                          type="button"
                                          aria-label={`ลบเฉลยข้อ ${index + 1}`}
                                          title={`ลบเฉลยข้อ ${index + 1}`}
                                          onClick={() =>
                                            setPartModal({
                                              ...partModal,
                                              answers: partModal.answers.filter(
                                                (_, itemIndex) =>
                                                  itemIndex !== index,
                                              ),
                                            })
                                          }
                                          className="inline-flex size-10 items-center justify-center rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50"
                                        >
                                          <LuTrash2
                                            aria-hidden="true"
                                            className="size-4"
                                          />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                ))}
                                {partModal.answers.length === 0 && (
                                  <tr>
                                    <td
                                      colSpan={lockTgatAnswerRows ? 4 : 5}
                                      className="px-3 py-5 text-center text-xs text-slate-500"
                                    >
                                      ยังไม่มีเฉลยรายข้อ
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() =>
                                setPartModal({
                                  ...partModal,
                                  answers: [
                                    ...partModal.answers,
                                    { value: "", score: "1", type: "single" },
                                  ],
                                  error: undefined,
                                })
                              }
                              className={secondaryButton}
                            >
                              <LuPlus
                                aria-hidden="true"
                                className="mr-1.5 inline size-4"
                              />
                              เพิ่มเฉลยรายข้อ
                            </button>
                            {partModal.answers.length > 0 && !lockTgatAnswerRows && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `ต้องการลบเฉลยทั้งหมด ${partModal.answers.length} ข้อหรือไม่?`,
                                    )
                                  ) {
                                    setPartModal({
                                      ...partModal,
                                      answers: [],
                                      error: undefined,
                                    });
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                title="ลบเฉลยทั้งหมด"
                                aria-label="ลบเฉลยทั้งหมด"
                              >
                                <LuTrash2 aria-hidden="true" className="size-4" />
                                <span>ลบทั้งหมด</span>
                              </button>
                            )}
                          </div>
                        </section>
                      </>
                    )}
                    {partModal.error && (
                      <p
                        role="alert"
                        className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
                      >
                        {partModal.error}
                      </p>
                    )}
                    <div className="flex justify-end border-t border-slate-100 pt-4">
                      <button type="submit" className={primaryButton}>
                        บันทึกข้อมูล
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>
          </div>
        </WebBModalPortal>
      )}
</>;
}
