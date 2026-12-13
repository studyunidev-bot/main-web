"use client";

import { useContext, useEffect, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  LuDownload,
  LuEye,
  LuPencil,
  LuPlus,
  LuTags,
  LuTrash2,
  LuX,
} from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import WebBModalPortal from "./WebBModalPortal";
import { confirmWebBAction } from "./confirm";
import { AdminSwitch } from "./WebBAdminPrimitives";
import { fetchAdminExamPartControlsApi, setAdminExamPartAvailabilityApi, type AdminExamPartControls } from "./admin/webb-admin-api";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { inputClass, primaryButton, secondaryButton } from "./admin/catalog-styles";
import { getCatalogSetOffer, isCatalogSetOnSale, type CatalogFamily,
  type CatalogSet,
  type CatalogSubject,
  type CatalogPartSettings,
} from "./webb-exam-catalog-data";
import type { SetManagementTab } from "./admin/catalog-view-model";
import CatalogSetSettingsForm, { type CatalogSetSettingsInput } from "./admin/CatalogSetSettingsForm";
import CatalogSubjectNames from "./admin/CatalogSubjectNames";
import { SUBJECT_CATALOG_FAMILY_CODES } from "./catalog-family-list";
import { WebBAdminPermissionsContext, WebBAdminRoleKeyContext } from "./WebBAdminAccess";

export type ScoreCategoryEditorData = {
  partId: string;
  partTitle: string;
  categories: { id: string; name: string; position: number }[];
};

export type ExamSetDetailModalModel = {
  isSetPage: boolean;
  selected: CatalogFamily;
  selectableSubjects: CatalogSubject[];
  selectedSubject: CatalogSubject | undefined;
  selectedSet: CatalogSet | undefined;
  dialogRef: RefObject<HTMLDivElement | null>;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
  closeModal: () => void;
  openFamilyContentEditor: (family: CatalogFamily) => void;
  canEdit: boolean;
  flowText: (flow: any) => string;
  setSubjectId: Dispatch<SetStateAction<string>>;
  setSetId: Dispatch<SetStateAction<string>>;
  sets: CatalogSet[];
  selectedSetIds: string[];
  setSelectedSetIds: Dispatch<SetStateAction<string[]>>;
  salesAction: "pause-selected" | "open-selected" | "";
  setSalesAction: Dispatch<SetStateAction<"pause-selected" | "open-selected" | "">>;
  applySalesAction: () => void;
  removeItem: (id: string) => Promise<void>;
  refreshCatalog: (requireReadback?: boolean) => Promise<void>;
  message: string;
  managementTab: SetManagementTab;
  partIssues: ReadonlyMap<string, string>;
  openPartModal: (mode: "add" | "edit" | "manage", part?: string) => void;
  openExamPreview: (partName: string) => void;
  downloadCsvData: (filename: string, headers: string[], rows: (string | number)[][]) => void;
  onSaveSetSettings: (input: CatalogSetSettingsInput) => Promise<void>;
  onLoadScoreCategories: (partTitle: string) => Promise<ScoreCategoryEditorData>;
  onSaveScoreCategories: (input: ScoreCategoryEditorData) => Promise<void>;
  onAddSet?: () => void;
  onEditSet?: (set: CatalogSet) => void;
  onDeleteSet?: (set: CatalogSet) => void;
};

export default function ExamSetDetailModal({
  model,
}: {
  model: ExamSetDetailModalModel;
}) {
  const {
    isSetPage,
    selected,
    selectableSubjects,
    selectedSubject,
    selectedSet,
    dialogRef,
    closeButtonRef,
    closeModal,
    openFamilyContentEditor,
    canEdit,
    flowText,
    setSubjectId,
    setSetId,
    sets,
    selectedSetIds,
    setSelectedSetIds,
    salesAction,
    setSalesAction,
    applySalesAction,
    removeItem,
    refreshCatalog,
    message,
    managementTab,
    partIssues,
    openPartModal,
    openExamPreview,
    downloadCsvData,
    onSaveSetSettings,
    onLoadScoreCategories,
    onSaveScoreCategories,
    onAddSet,
    onEditSet,
    onDeleteSet,
  } = model;

  const [scoreCategoryEditor, setScoreCategoryEditor] = useState<ScoreCategoryEditorData | null>(null);
  const [subjectNamesFamilyId, setSubjectNamesFamilyId] = useState<string>();
  const roleKey = useContext(WebBAdminRoleKeyContext);
  const permissions = useContext(WebBAdminPermissionsContext);
  const canCreateSubjects = roleKey === "super-admin" || permissions.exams?.add === true;
  const familyCode = selected.code?.toUpperCase().replaceAll("-", "") ?? "";
  const isSubjectFamily = SUBJECT_CATALOG_FAMILY_CODES.includes(familyCode);
  const canChangeDuration = roleKey === "super-admin" || (permissions.exams?.edit === true && permissions.exams?.publish === true);
  const hasSubjectDuration = familyCode === "TPAT" || familyCode === "NETSAT";
  const canEditSubjectDuration = hasSubjectDuration && canChangeDuration;
  const canManageSubjects = (canEdit || canCreateSubjects || canEditSubjectDuration) && !!selected.dbId && isSubjectFamily;
  const showingSubjectNames = canManageSubjects && subjectNamesFamilyId === selected.dbId;
  const [scoreCategoryDraft, setScoreCategoryDraft] = useState<ScoreCategoryEditorData["categories"]>([]);
  const [scoreCategoryLoading, setScoreCategoryLoading] = useState(false);
  const [scoreCategorySaving, setScoreCategorySaving] = useState(false);
  const [scoreCategoryError, setScoreCategoryError] = useState("");
  const [partControls, setPartControls] = useState<{
    set: CatalogSet;
    parts: Map<string, AdminExamPartControls> | null;
  }>();
  const [savingPartAvailability, setSavingPartAvailability] = useState(false);
  const selectedSetControls = partControls?.set === selectedSet ? partControls : undefined;

  useEffect(() => {
    if (!isSetPage || managementTab !== "content" || !selectedSet?.parts.length) return;
    let active = true;
    void fetchAdminExamPartControlsApi(selectedSet.id).then((parts) => {
      if (active) setPartControls({
        set: selectedSet,
        parts: new Map(parts.map((part) => [part.partId, part])),
      });
    }).catch(() => {
      if (active) setPartControls({ set: selectedSet, parts: null });
    });
    return () => { active = false; };
  }, [isSetPage, managementTab, selectedSet]);

  async function togglePartAvailability(part: AdminExamPartControls, title: string) {
    if (!canEdit || !selectedSet || savingPartAvailability) return;
    setSavingPartAvailability(true);
    try {
      if (part.enabled && !await confirmWebBAction({
        title: "ปิดพาร์ทนี้หรือไม่?",
        text: part.dependentOffers.length
          ? `${title} จะถูกซ่อนจากหน้าบ้าน และจะถูกนำออกจากรายการที่ผู้ซื้อใหม่ได้รับในแพ็กเกจ ${part.dependentOffers.map((offer) => offer.name).join(" · ")}`
          : `${title} จะถูกซ่อนจากหน้าบ้าน พาร์ทนี้ยังไม่มีแพ็กเกจที่ผูกอยู่`,
        confirmText: "ปิดพาร์ท",
      })) return;

      const updated = await setAdminExamPartAvailabilityApi(selectedSet.id, part.partId, !part.enabled, part.dependentOffers.map((offer) => offer.id));
      setPartControls((current) => current?.set === selectedSet && current.parts ? {
        ...current,
        parts: new Map(current.parts).set(part.partId, { ...part, enabled: updated.enabled }),
      } : current);
      toast.success(updated.enabled ? "เปิดพาร์ทแล้ว" : "ปิดพาร์ทแล้ว");
      await refreshCatalog();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "เปลี่ยนสถานะพาร์ทไม่สำเร็จ");
      await refreshCatalog();
    } finally {
      setSavingPartAvailability(false);
    }
  }

  async function openScoreCategoryManager(partTitle: string) {
    setScoreCategoryEditor({ partId: "", partTitle, categories: [] });
    setScoreCategoryDraft([]);
    setScoreCategoryError("");
    setScoreCategoryLoading(true);
    try {
      const data = await onLoadScoreCategories(partTitle);
      setScoreCategoryEditor(data);
      setScoreCategoryDraft(data.categories.map((category) => ({ ...category })));
    } catch (error) {
      setScoreCategoryError(error instanceof Error ? error.message : "โหลดหมวดคะแนนไม่สำเร็จ");
    } finally {
      setScoreCategoryLoading(false);
    }
  }

  async function saveScoreCategoryManager() {
    if (!scoreCategoryEditor || scoreCategoryLoading) return;
    const categories = scoreCategoryDraft.map((category, index) => ({
      ...category,
      name: category.name.trim(),
      position: index + 1,
    }));
    if (categories.some((category) => !category.name)) {
      setScoreCategoryError("กรอกชื่อหมวดคะแนนให้ครบก่อนบันทึก");
      return;
    }
    if (new Set(categories.map((category) => category.name.toLocaleLowerCase())).size !== categories.length) {
      setScoreCategoryError("ชื่อหมวดคะแนนต้องไม่ซ้ำกัน");
      return;
    }
    setScoreCategorySaving(true);
    setScoreCategoryError("");
    try {
      await onSaveScoreCategories({ ...scoreCategoryEditor, categories });
      setScoreCategoryEditor(null);
    } catch (error) {
      setScoreCategoryError(error instanceof Error ? error.message : "บันทึกหมวดคะแนนไม่สำเร็จ");
    } finally {
      setScoreCategorySaving(false);
    }
  }

  return (
    <>
          <WebBModalPortal enabled={!isSetPage}>
            <div
              className={
                isSetPage
                  ? "space-y-5"
                  : "fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:p-4"
              }
              onMouseDown={(event) => {
                if (!isSetPage && event.target === event.currentTarget)
                  closeModal();
              }}
            >
              <div
                ref={dialogRef}
                role={isSetPage ? undefined : "dialog"}
                aria-modal={isSetPage ? undefined : true}
                aria-labelledby={isSetPage ? undefined : "catalog-dialog-title"}
                className={
                  isSetPage
                    ? "space-y-5"
                    : "flex h-full w-full max-w-6xl flex-col overflow-hidden bg-slate-50 shadow-2xl sm:h-[min(92vh,900px)] sm:rounded-2xl"
                }
              >
                {!isSetPage && (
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
                        disabled={!canEdit && !(familyCode === "ALEVEL" && canChangeDuration)}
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
                )}
                <div
                  className={
                    isSetPage
                      ? "space-y-5"
                      : "min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6"
                  }
                >
                  {message && !isSetPage && (
                    <div
                      role="status"
                      className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"
                    >
                      {message}
                    </div>
                  )}

                  <section
                    aria-label={`จัดการ ${selected.name}`}
                    className="space-y-5 "
                  >
                    {!isSetPage && selected.flow === "subject-first" && (
                      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-bold"> เลือกวิชาย่อย</h3>
                            <p className="mt-1 text-xs text-slate-500">
                              เลือกหนึ่งวิชาเพื่อดูชุดสอบที่อยู่ภายใน
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {canManageSubjects && (
                              <button
                                type="button" className={`${secondaryButton} inline-flex items-center gap-1.5`}
                                aria-expanded={showingSubjectNames} aria-controls="catalog-subject-names"
                                onClick={() => setSubjectNamesFamilyId(showingSubjectNames ? undefined : selected.dbId)}
                              >
                                <LuPencil className="size-4" aria-hidden="true" /> จัดการวิชาย่อย
                              </button>
                            )}
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                              {selectableSubjects.length} วิชา
                            </span>
                          </div>
                        </div>

                        {showingSubjectNames && selected.dbId && (
                          <CatalogSubjectNames key={selected.dbId} familyId={selected.dbId} canCreate={canCreateSubjects} canEdit={canEdit}
                            hasSubjectDuration={hasSubjectDuration} canEditDuration={canEditSubjectDuration}
                            onSaved={async () => {
                              setSelectedSetIds([]);
                              await refreshCatalog(true);
                            }} />
                        )}

                        <div className="overflow-x-auto rounded-xl border border-slate-200">
                          <table className="w-full min-w-[600px] table-fixed text-left text-sm">
                            <thead className="bg-slate-50 text-xs font-bold text-slate-500">
                              <tr>
                                <th className="w-[30%] px-3 py-3">วิชามาตรฐาน</th>
                                <th className="w-[25%] px-3 py-3">
                                  ชุดสอบ
                                </th>
                                <th className="w-[20%] px-3 py-3">สถานะข้อมูล</th>
                                <th className="w-[25%] px-3 py-3 text-right">
                                  การทำงาน
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {selectableSubjects.map((subject) => {
                                const active = selectedSubject?.id === subject.id;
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
                                      {subject.sets.length} ชุด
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
                              {selectableSubjects.length === 0 && (
                                <tr>
                                  <td
                                    colSpan={4}
                                    className="px-4 py-8 text-center text-sm text-slate-500"
                                  >
                                    ยังไม่มีวิชาย่อย{canCreateSubjects && " เปิดจัดการวิชาย่อยเพื่อเพิ่มรายการ"}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {!isSetPage &&
                      (selected.flow === "set-first" || selectedSubject) && (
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
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => onAddSet?.()}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#211d4f] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#332e71]"
                                  title="เพิ่มชุดสอบใหม่"
                                >
                                  <LuPlus className="size-3.5" />
                                  <span>เพิ่มชุดสอบ</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const headers = ["ชื่อชุด", "พาร์ท/วิชาย่อย", "ชื่อแพ็กเกจรวม", "สถานะขาย"];
                                  const rows = sets.map((s) => {
                                    const offer = getCatalogSetOffer(s);
                                    const isOnSale = isCatalogSetOnSale(offer);
                                    return [
                                      `ชุด ${s.name}`,
                                      s.parts.join(" · ") || "ไม่มีพาร์ทย่อย",
                                      offer?.name || "—",
                                      offer?.saleBlockedByPart ? "พักขาย · ปิดทุกพาร์ทในแพ็กเกจ" : isOnSale ? "เปิดขายแล้ว" : "ยังไม่เปิดขาย",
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
                              {/* <span
                                className={`rounded-full px-3 py-1.5 text-xs font-bold ${selected.status === "open" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
                              >
                                {selected.status === "open"
                                  ? "หมวดเปิดขาย"
                                  : "หมวดยังไม่เปิดขาย"}
                              </span> */}
                            </div>
                          </div>
                          <div className="overflow-x-auto rounded-xl border border-slate-200">
                            <table className="w-full min-w-[690px] table-fixed text-left text-sm">
                              <thead className="bg-slate-50 text-xs font-bold text-slate-500">
                                <tr>
                                  <th className="w-[6%] px-3 py-3">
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
                                  <th className="w-[14%] px-3 py-3">ชุดสอบ</th>
                                  <th className="w-[30%] px-3 py-3">
                                    พาร์ท / รายวิชา
                                  </th>
                                  <th className="w-[14%] px-3 py-3">สถานะ</th>
                                  <th className="w-[24%] px-3 py-3 text-right">
                                    การทำงาน
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {sets.map((set) => {
                                  const offer = getCatalogSetOffer(set);
                                  const isOnSale = isCatalogSetOnSale(offer);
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
                                      <td className="px-3 py-3">
                                        <span
                                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isOnSale ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                                        >
                                          {offer?.saleBlockedByPart ? "พักขาย · ปิดทุกพาร์ทในแพ็กเกจ" : isOnSale
                                            ? "เปิดขายแล้ว"
                                            : "ยังไม่เปิดขาย"}
                                        </span>
                                      </td>
                                      <td className="px-3 py-3 text-right">
                                        <div className="flex items-center justify-end gap-1.5">
                                          <Link
                                            href={`/webb/admin/exam-catalog/${encodeURIComponent(selected.id)}/${encodeURIComponent(set.id)}`}
                                            className={primaryButton}
                                          >
                                            จัดการชุดนี้
                                          </Link>
                                          {canEdit && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => onEditSet?.(set)}
                                                className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:bg-slate-50 hover:text-indigo-600"
                                                title={`แก้ไขข้อมูลชุด ${set.name}`}
                                                aria-label={`แก้ไขข้อมูลชุด ${set.name}`}
                                              >
                                                <LuPencil className="size-4" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => onDeleteSet?.(set)}
                                                className={`inline-flex size-9 items-center justify-center rounded-xl border ${
                                                  set.hasReferences
                                                    ? "border-slate-200 bg-slate-50 text-slate-400 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                                                    : "border-slate-200 bg-white text-rose-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                                                }`}
                                                title={
                                                  set.hasReferences
                                                    ? `ชุด ${set.name} มีข้อมูลในระบบ (ตรวจสอบเพื่อปิดใช้งาน)`
                                                    : `ลบชุด ${set.name}`
                                                }
                                                aria-label={
                                                  set.hasReferences
                                                    ? `ชุด ${set.name} มีข้อมูลในระบบ`
                                                    : `ลบชุด ${set.name}`
                                                }
                                              >
                                                <LuTrash2 className="size-4" />
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                                {sets.length === 0 && (
                                  <tr>
                                    <td
                                      colSpan={5}
                                      className="px-4 py-8 text-center text-sm text-slate-500"
                                    >
                                      ยังไม่มีชุดสอบ กด “เพิ่มชุดสอบ”
                                      เพื่อเริ่มต้น
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                    {isSetPage && selectedSet && (
                      <div className="space-y-4">
                        {managementTab === "content" && (
                          <div className="">
                            {selectedSet.primaryOffer?.state !== "trial" && <div className="mb-5">
                              <CatalogSetSettingsForm
                                set={selectedSet}
                                canEdit={canEdit}
                                onSave={onSaveSetSettings}
                                onPreview={selectedSet.parts.length ? () => openExamPreview(selectedSet.parts[0]) : undefined}
                              />
                            </div>}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <h3 className="font-bold">
                                เนื้อหาในชุด {selectedSet.name}
                              </h3>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openPartModal("add")}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#211d4f] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#332e71]"
                                >
                                  <LuPlus className="size-4" />
                                  <span>สร้างพาร์ท / วิชา</span>
                                </button>
                              )}
                            </div>
                            {selectedSetControls?.parts === null && (
                              <p role="alert" className="mt-2 text-sm text-rose-700">โหลดสถานะเปิด–ปิดพาร์ทไม่สำเร็จ กรุณาโหลดหน้าใหม่</p>
                            )}
                            <>
                              <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                                <table className="w-full min-w-[900px] text-left text-sm">
                                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                                    <tr>
                                      <th className="px-4 py-3">พาร์ท / วิชา</th>
                                      <th className="px-4 py-3">สถานะ</th>
                                      <th className="px-4 py-3">จำนวนข้อ</th>
                                      <th className="px-4 py-3">PDF</th>
                                      <th className="px-4 py-3 text-right">
                                        จัดการ
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {selectedSet.parts.map((part, index) => {
                                      const partId = selectedSet.partRefs?.[index]?.id;
                                      const controls = partId ? selectedSetControls?.parts?.get(partId) : undefined;
                                      const contentStatus = selectedSet.partSummaries?.[part]?.status ?? "ไม่ทราบ";
                                      const issue = partId ? partIssues.get(partId) : undefined;
                                      return (
                                        <tr key={partId ?? part}>
                                          <td className="px-4 py-3 font-semibold">
                                            {part}
                                            {issue && (
                                              <div className="mt-1 flex max-w-xs flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs font-normal text-amber-900">
                                                <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold">ต้องแก้</span>
                                                <span>{issue}</span>
                                              </div>
                                            )}
                                          </td>
                                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                                            {controls?.enabled === false ? (
                                              <span className="inline-flex rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">ปิดใช้งาน</span>
                                            ) : partId && !selectedSetControls ? "กำลังโหลด…" : controls ? contentStatus : "ไม่ทราบ"}
                                          </td>
                                          <td className="px-4 py-3 text-xs text-slate-600">{selectedSet.partSummaries?.[part]?.questionCount ?? "ไม่ทราบ"}</td>
                                          <td className="px-4 py-3 text-xs text-slate-600">{selectedSet.partSummaries?.[part]?.pdf ?? "ไม่ทราบ"}</td>
                                          <td className="px-4 py-3">
                                            <div className="flex items-center justify-end gap-2">
                                              <div className="w-20 shrink-0">
                                                {controls && (
                                                  <AdminSwitch
                                                    checked={controls.enabled}
                                                    disabled={!canEdit || savingPartAvailability}
                                                    ariaLabel={`เปิดหรือปิดพาร์ท ${part}`}
                                                    label={controls.enabled ? "เปิด" : "ปิด"}
                                                    onChange={() => void togglePartAvailability(controls, part)}
                                                  />
                                                )}
                                              </div>
                                              {canEdit && (
                                                <button
                                                  type="button"
                                                  onClick={() => void openScoreCategoryManager(part)}
                                                  aria-label={`จัดการหมวดคะแนน ${part}`}
                                                  title={`จัดการหมวดคะแนน ${part}`}
                                                  className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-indigo-200 bg-white px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                                                >
                                                  <LuTags aria-hidden="true" className="size-3.5" />
                                                  หมวดคะแนน
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  openPartModal("manage", part)
                                                }
                                                className={`${primaryButton} inline-flex h-10 items-center justify-center whitespace-nowrap`}
                                              >
                                                จัดการ
                                              </button>

                                              {canEdit && (
                                                <>
                                                  <button
                                                    type="button"
                                                    aria-label={`แก้ไขชื่อและข้อมูลติวเตอร์ ${part}`}
                                                    title={`แก้ไขชื่อและข้อมูลติวเตอร์ ${part}`}
                                                    onClick={() =>
                                                      openPartModal("edit", part)
                                                    }
                                                    className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                                  >
                                                    <LuPencil
                                                      aria-hidden="true"
                                                      className="size-3.5"
                                                    />
                                                  </button>
                                                  <div className="size-10 shrink-0">
                                                    {partId && controls?.deletionBlockedReason === null && (
                                                      <button
                                                        type="button"
                                                        aria-label={`ลบ ${part}`}
                                                        title={`ลบ ${part}`}
                                                        onClick={() => void removeItem(partId)}
                                                        className="inline-flex size-10 items-center justify-center rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50"
                                                      >
                                                        <LuTrash2 aria-hidden="true" className="size-4" />
                                                      </button>
                                                    )}
                                                  </div>
                                                </>
                                              )}
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                    {selectedSet.parts.length === 0 && (
                                      <tr>
                                        <td
                                          colSpan={5}
                                          className="px-4 py-6 text-center text-slate-500"
                                        >
                                          ยังไม่มีพาร์ทข้อสอบ
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </>
                          </div>
                        )}


                      </div>
                    )}

                    {!isSetPage && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
                        <div>
                          <b className="text-sm">สถานะการขายชุดสอบในหมวด {selected.name}</b>
                          <p className="mt-1 text-xs text-slate-500">
                            คำสั่งนี้ใช้ตั้งค่าเปิดหรือพักการขายชุดที่เลือก ดูสถานะสั่งซื้อจริงได้จากหน้าภาพรวมของชุดสอบ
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
                                      value as typeof salesAction,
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
                    )}
                  </section>



                </div>
              </div>
            </div>
          </WebBModalPortal>
      {scoreCategoryEditor && (
        <WebBModalPortal>
          <div className="fixed inset-0 z-[10020] flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget && !scoreCategorySaving) setScoreCategoryEditor(null);
          }}>
            <section role="dialog" aria-modal="true" aria-labelledby="exam-set-category-title" className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="exam-set-category-title" className="text-lg font-bold">จัดการหมวดคะแนน</h2>
                  <p className="mt-1 text-xs text-slate-600">{selected?.name} · ชุด {selectedSet?.name} · {scoreCategoryEditor.partTitle}</p>
                  <p className="mt-1 text-xs text-slate-500">เพิ่มหรือแก้หมวดไว้ก่อนได้ แล้วเลือกหมวดให้แต่ละข้อในหน้าจัดการเฉลย</p>
                </div>
                <button type="button" onClick={() => setScoreCategoryEditor(null)} disabled={scoreCategorySaving} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50" aria-label="ปิดหน้าจัดการหมวดคะแนน">
                  <LuX aria-hidden="true" className="size-5" />
                </button>
              </div>
              {scoreCategoryError && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{scoreCategoryError}</p>}
              <div className="mt-4 max-h-[55vh] space-y-2 overflow-y-auto">
                {scoreCategoryLoading && <p role="status" className="rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-600">กำลังโหลดหมวดคะแนน…</p>}
                {!scoreCategoryLoading && scoreCategoryDraft.length === 0 && <p className="rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-600">ยังไม่มีหมวด เพิ่มหมวดที่ต้องการใช้กับพาร์ทนี้</p>}
                {scoreCategoryDraft.map((category, index) => (
                  <div key={category.id} className="flex items-center gap-2">
                    <input value={category.name} onChange={(event) => setScoreCategoryDraft((current) => current.map((item) => item.id === category.id ? { ...item, name: event.target.value } : item))} aria-label={`ชื่อหมวดคะแนน ${index + 1}`} placeholder="เช่น Speaking Skill" disabled={scoreCategoryLoading || scoreCategorySaving} className={`min-w-0 flex-1 ${inputClass}`} />
                    <button type="button" onClick={() => setScoreCategoryDraft((current) => current.filter((item) => item.id !== category.id).map((item, position) => ({ ...item, position: position + 1 })))} disabled={scoreCategorySaving} className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-50" aria-label={`ลบหมวด ${category.name || index + 1}`} title={`ลบหมวด ${category.name || index + 1}`}>
                      <LuTrash2 aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setScoreCategoryDraft((current) => [...current, { id: `category-${safeRandomUUID()}`, name: "", position: current.length + 1 }])} disabled={scoreCategoryLoading || scoreCategorySaving} className={secondaryButton}>
                  <LuPlus aria-hidden="true" className="mr-1 inline size-4" />เพิ่มหมวด
                </button>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setScoreCategoryEditor(null)} disabled={scoreCategorySaving} className={secondaryButton}>ยกเลิก</button>
                  <button type="button" onClick={() => void saveScoreCategoryManager()} disabled={scoreCategoryLoading || scoreCategorySaving} className={primaryButton}>{scoreCategorySaving ? "กำลังบันทึก…" : "บันทึกหมวด"}</button>
                </div>
              </div>
            </section>
          </div>
        </WebBModalPortal>
      )}
    </>
  );
}
