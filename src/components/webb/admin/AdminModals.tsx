"use client";

import { useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { LuLoaderCircle, LuUser, LuX } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import { formatBaht, formatThaiDate } from "../data";
import type { DemoPurchase } from "../demo-store";
import { getExamPlan } from "../exam-documents";
import WebBAdminInput from "../WebBAdminInput";
import { Button } from "../WebBAdminPrimitives";
import WebBAdminTextarea from "../WebBAdminTextarea";
import WebBModalPortal from "../WebBModalPortal";
import type {
  DemoAttempt,
  DemoExamSet,
  DemoProduct,
  DemoSolution,
} from "./admin-domain-types";
import type { DemoOrder, DemoStudent } from "./admin-types";
import { paysoFeeBreakdown } from "./order-model";
import { MAX_SOLUTION_VIDEO_BYTES } from "../solution-video-upload-contract";
import type { ConvertedSolutionVideo, SolutionVideoConversionMode } from "./convert-solution-video";
import type { SolutionVideoUploadProgress } from "./webb-admin-api";

const adminSecondaryButtonClass =
  "rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50";

export type AdminDetailModalValue =
  | { type: "student"; value: DemoStudent }
  | { type: "order"; value: DemoOrder }
  | { type: "product"; value: DemoProduct }
  | { type: "attempt"; value: DemoAttempt }
  | null;

export type SolutionDraftState = {
  id?: string;
  draftKey?: string;
  status?: "DRAFT" | "RELEASED" | "RETIRED";
  name: string;
  questionNumber?: string;
  kind: string;
  access: string;
  videoUrl?: string;
  videoMode?: "url" | "upload";
  videoFile?: File | null;
  videoUploadProgress?: SolutionVideoUploadProgress;
  videoObjectId?: string;
  videoSha256?: string;
  videoMimeType?: string;
  videoName?: string;
  fileSelected: boolean;
  pdfFile?: File | null;
  pdfObjectId?: string;
  pdfSha256?: string;
  lineUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  tiktokUrl?: string;
  youtubeUrl?: string;
  duration: string;
  summary: string;
  tutor: string;
  tutorAvatar?: string;
  tutorCredential: string;
  tutorBio: string;
  pdfName: string;
};

export function AdminDetailModal({
  detail,
  onClose,
}: {
  detail: AdminDetailModalValue;
  onClose: () => void;
}) {
  if (!detail) return null;
  const isDemoOrder = detail.type === "order" && detail.value.method?.includes("Demo");
  return (
    <WebBModalPortal>
      <div
        className="fixed inset-0 z-[9999] grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="webb-detail-title"
          className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Web-B
              </p>
              <h2
                id="webb-detail-title"
                className="mt-1 text-xl font-bold text-slate-900"
              >
                {detail.type === "student"
                  ? "ข้อมูลผู้เรียน"
                  : detail.type === "order"
                    ? "รายละเอียดคำสั่งซื้อ"
                    : detail.type === "product"
                      ? "ตัวอย่างชุดข้อสอบ"
                      : "บันทึกการเข้าสอบ"}
              </h2>
            </div>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="ปิดหน้าต่างรายละเอียด"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xl text-slate-600 hover:bg-slate-200"
            >
              <LuX aria-hidden="true" className="size-4" />
            </button>
          </div>
          {detail.type === "student" ? (
            <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["รหัสผู้เรียน", detail.value.id],
                ["ชื่อ", detail.value.name],
                ["อีเมล", detail.value.email],
                ["ระดับ", detail.value.grade],
                ["โรงเรียน", detail.value.school],
                ["สมัครเมื่อ", formatThaiDate(detail.value.joined)],
                ["สถานะ", detail.value.status],
                ["สิทธิ์สอบ", `${detail.value.entitlements} ชุด`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : detail.type === "order" ? (
            <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["เลขคำสั่งซื้อ", detail.value.ref],
                ["ผู้เรียน", detail.value.student],
                ["สินค้า", detail.value.product],
                ["ราคาสินค้า", formatBaht(detail.value.base)],
                [isDemoOrder ? "ยอดชำระจำลอง" : "ยอดเรียกเก็บรวม Payso", formatBaht(detail.value.charged)],
                ...(!isDemoOrder ? [
                  ["ส่วนเพิ่มในยอดชำระ", formatBaht(detail.value.charged - detail.value.base)],
                  ["ค่าบริการ Payso ก่อน VAT", formatBaht(paysoFeeBreakdown(detail.value).feeBeforeVat)],
                  ["VAT 7% ของค่าบริการ", formatBaht(paysoFeeBreakdown(detail.value).vat)],
                  ["ยอดรับสุทธิ", formatBaht(detail.value.charged - paysoFeeBreakdown(detail.value).totalDeduction)],
                ] : []),
                ["ช่องทางชำระ", detail.value.method || "—"],
                ["วันที่", formatThaiDate(detail.value.day)],
                ["สถานะ", detail.value.status],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : detail.type === "product" ? (
            <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["ชื่อชุดข้อสอบ", detail.value.name],
                ["เวอร์ชัน", detail.value.version],
                ["เนื้อหา", detail.value.parts],
                ["ราคาสินค้า", formatBaht(detail.value.price)],
                ["ยอดเรียกเก็บรวม Payso", detail.value.payPrice === undefined ? "ยังไม่ระบุ" : formatBaht(detail.value.payPrice)],
                ["สถานะขาย", detail.value.status],
                ["สถานะเนื้อหา", detail.value.contentStatus || "Draft"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                    {value}
                  </dd>
                </div>
              ))}
              <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 sm:col-span-2">
                {getExamPlan(detail.value.id, "A").hasSuppliedExam
                  ? "มีไฟล์ข้อสอบชุด A พร้อมตรวจ"
                  : "ยังไม่มีไฟล์ข้อสอบชุด A"}
              </p>
            </dl>
          ) : (
            <>
              <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  ["รหัสการสอบ", detail.value.id],
                  ["ผู้เข้าสอบ", detail.value.student],
                  ["ชุดข้อสอบ", detail.value.product],
                  ["เวลาเริ่ม", detail.value.started],
                  ["สถานะ", detail.value.status],
                  ["คะแนน", detail.value.score],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <section className="mt-5 rounded-xl border border-slate-200 p-4">
                <h3 className="font-bold">Log การสอบ</h3>
                <p className="mt-1 text-xs text-slate-500">
                  เหตุการณ์ที่บันทึกระหว่างการสอบรอบนี้
                </p>
                <ol className="mt-3 space-y-3">
                  {(detail.value.events?.length
                    ? detail.value.events
                    : [
                      {
                        time: detail.value.started,
                        action: "บันทึกประวัติการสอบ",
                        detail:
                          detail.value.status +
                          " · " +
                          detail.value.score,
                      },
                    ]
                  ).map((event, index) => (
                    <li
                      key={index}
                      className="flex gap-3 border-l-2 border-slate-200 pl-3"
                    >
                      <span className="mt-1 size-2 shrink-0 rounded-full bg-[#211d4f]" />
                      <div>
                        <b className="text-sm">{event.action}</b>
                        <p className="mt-0.5 text-sm text-slate-600">
                          {event.detail}
                        </p>
                        <small className="text-xs text-slate-400">
                          {event.time}
                        </small>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
          <div className="mt-6 flex justify-end">
            <Button variant="outline" onClick={onClose}>
              ปิด
            </Button>
          </div>
        </section>
      </div>
    </WebBModalPortal>
  );
}

export function AdminEntitlementGrantModal({
  open,
  onClose,
  selectedExamProduct,
  selectedExamSet,
  students,
  entitlementStudentId,
  setEntitlementStudentId,
  newEntitlementStatus,
  setNewEntitlementStatus,
  onGrant,
}: {
  open: boolean;
  onClose: () => void;
  selectedExamProduct: DemoProduct | null;
  selectedExamSet: DemoExamSet | null;
  students: DemoStudent[];
  entitlementStudentId: string;
  setEntitlementStudentId: Dispatch<SetStateAction<string>>;
  newEntitlementStatus: DemoPurchase["examStatus"];
  setNewEntitlementStatus: Dispatch<SetStateAction<DemoPurchase["examStatus"]>>;
  onGrant: (
    student: DemoStudent,
    productId: string,
    examSet: string,
    examStatus: DemoPurchase["examStatus"],
  ) => void;
}) {
  if (!open) return null;
  return (
    <WebBModalPortal>
      <div
        className="fixed inset-0 z-[9999] grid place-items-center bg-slate-950/75 p-4 backdrop-blur-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="webb-grant-entitlement-title"
          className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-amber-700">
                สิทธิ์สอบ · {selectedExamProduct?.name || "ชุดข้อสอบ"} · ชุด{" "}
                {selectedExamSet?.name || "A"}
              </p>
              <h2
                id="webb-grant-entitlement-title"
                className="mt-1 text-xl font-bold text-slate-900"
              >
                เพิ่มสิทธิ์ให้ผู้เรียน
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                เลือกบัญชีผู้เรียนและสถานะเริ่มต้นของสิทธิ์
              </p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="ปิดหน้าต่างเพิ่มสิทธิ์"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xl text-slate-600 hover:bg-slate-200"
            >
              <LuX aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div className="mt-5 grid gap-4">
            <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
              ผู้เรียน
              <AdminSelect
                value={entitlementStudentId}
                onChange={setEntitlementStudentId}
                ariaLabel="เลือกบัญชีผู้เรียน"
                placeholder="ค้นหาชื่อหรืออีเมลผู้เรียน"
                options={students
                  .filter((student) => student.status === "ใช้งาน")
                  .map((student) => ({
                    value: student.id,
                    label: `${student.name} · ${student.email}`,
                  }))}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
              สถานะสิทธิ์หลังเพิ่ม
              <AdminSelect
                value={newEntitlementStatus}
                onChange={(value) =>
                  setNewEntitlementStatus(
                    value as DemoPurchase["examStatus"],
                  )
                }
                ariaLabel="เลือกสถานะสิทธิ์สอบ"
                options={[
                  { value: "available", label: "พร้อมสอบ" },
                  { value: "in-progress", label: "กำลังสอบ" },
                  { value: "submitted", label: "ส่งข้อสอบแล้ว" },
                  { value: "interrupted", label: "รอตรวจสอบ" },
                ]}
              />
            </label>
            <div className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              <b className="text-slate-800">สิทธิ์จะผูกกับรายการนี้</b>
              <p>
                {selectedExamProduct?.name || "ชุดข้อสอบ"} · ชุด{" "}
                {selectedExamSet?.name || "A"} · บัญชีที่เลือก
              </p>
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button
              disabled={
                !students.some(
                  (student) =>
                    student.id === entitlementStudentId &&
                    student.status === "ใช้งาน",
                )
              }
              onClick={() => {
                const student = students.find(
                  (row) =>
                    row.id === entitlementStudentId &&
                    row.status === "ใช้งาน",
                );
                if (student && selectedExamProduct)
                  onGrant(
                    student,
                    selectedExamProduct.id,
                    selectedExamSet?.name || "A",
                    newEntitlementStatus,
                  );
              }}
            >
              ยืนยันเพิ่มสิทธิ์
            </Button>
          </div>
        </section>
      </div>
    </WebBModalPortal>
  );
}

function SolutionVideoConversionDialog({ progress }: { progress: number }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="solution-video-conversion-title"
      aria-describedby="solution-video-conversion-hint"
      onCancel={(event) => event.preventDefault()}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/65"
    >
      <div className="flex items-center gap-3">
        <LuLoaderCircle aria-hidden="true" className="size-5 shrink-0 text-indigo-600 motion-safe:animate-spin" />
        <h2 id="solution-video-conversion-title" className="font-bold">กำลังแปลงวิดีโอบนเครื่อง</h2>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <progress aria-label="ความคืบหน้าการแปลงวิดีโอ" max={100} value={progress} className="h-2 w-full min-w-0 accent-indigo-600" />
        <span aria-hidden="true" className="min-w-10 text-right text-sm tabular-nums">{progress}%</span>
      </div>
      <p id="solution-video-conversion-hint" className="mt-3 text-sm text-slate-600">เปิดแท็บนี้ไว้จนกว่าจะแปลงเสร็จ</p>
    </dialog>
  );
}

export function AdminSolutionModals({
  activeScreen,
  solutionDraft,
  setSolutionDraft,
  saveSolutionDraft,
  maxQuestion,
  selectedSolutionDetail,
  setSelectedSolutionDetail,
}: {
  activeScreen: string;
  solutionDraft: SolutionDraftState | null;
  setSolutionDraft: Dispatch<SetStateAction<SolutionDraftState | null>>;
  saveSolutionDraft: (event: FormEvent<HTMLFormElement>) => Promise<unknown>;
  maxQuestion: number | undefined;
  selectedSolutionDetail: DemoSolution | null;
  setSelectedSolutionDetail: Dispatch<SetStateAction<DemoSolution | null>>;
}) {
  const [savingVideo, setSavingVideo] = useState(false);
  const savingVideoRef = useRef(false);
  const [conversionProgress, setConversionProgress] = useState<number | null>(null);
  const [conversionError, setConversionError] = useState("");
  const [conversionMode, setConversionMode] = useState<SolutionVideoConversionMode>("balanced");
  const conversionController = useRef<AbortController | null>(null);
  const convertedVideo = useRef<ConvertedSolutionVideo | null>(null);
  const [originalVideo, setOriginalVideo] = useState<File | null>(null);
  const editorOpen = Boolean(solutionDraft);
  const formLocked = savingVideo || conversionProgress !== null;

  useEffect(() => {
    if (!editorOpen) return;
    return () => {
      const active = conversionController.current;
      conversionController.current = null;
      active?.abort();
      void convertedVideo.current?.release();
      convertedVideo.current = null;
      setConversionProgress(null);
      setConversionError("");
      setConversionMode("balanced");
      setOriginalVideo(null);
    };
  }, [editorOpen]);

  function selectVideo(file: File) {
    void convertedVideo.current?.release();
    convertedVideo.current = null;
    setOriginalVideo(null);
    setConversionError("");
    setSolutionDraft((current) => current && {
      ...current, kind: "Video", videoFile: file, videoName: file.name, videoUploadProgress: undefined,
    });
  }

  async function convertSelectedVideo() {
    const source = solutionDraft?.videoFile;
    if (!source || conversionController.current || savingVideoRef.current) return;
    const controller = new AbortController();
    conversionController.current = controller;
    setConversionProgress(0);
    setConversionError("");
    try {
      const { convertSolutionVideo } = await import("./convert-solution-video");
      const result = await convertSolutionVideo(source, conversionMode, controller.signal, (progress) => {
        if (conversionController.current === controller) setConversionProgress(progress);
      });
      if (conversionController.current !== controller || controller.signal.aborted) {
        await result.release();
        return;
      }
      convertedVideo.current = result;
      setOriginalVideo(source);
      setSolutionDraft((current) => current?.videoMode === "upload" && current.videoFile === source ? {
        ...current, videoFile: result.file, videoName: result.file.name, videoUploadProgress: undefined,
      } : current);
    } catch (cause) {
      if (conversionController.current !== controller || controller.signal.aborted) return;
      const message = cause instanceof DOMException && cause.name === "QuotaExceededError"
        ? "พื้นที่จัดเก็บของเบราว์เซอร์ไม่พอสำหรับไฟล์ที่แปลง"
        : cause instanceof Error ? cause.message : "แปลงไฟล์วิดีโอไม่สำเร็จ";
      setConversionError(message);
    } finally {
      if (conversionController.current === controller) {
        conversionController.current = null;
        setConversionProgress(null);
      }
    }
  }

  useEffect(() => {
    if (!formLocked) return;
    const keepEditorOpen = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", keepEditorOpen, true);
    return () => window.removeEventListener("keydown", keepEditorOpen, true);
  }, [formLocked]);

  function closeSolutionDraft() {
    if (savingVideoRef.current || conversionController.current) return;
    setSolutionDraft(null);
  }

  async function submitSolution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingVideoRef.current || conversionController.current) return;
    if (solutionDraft?.videoMode !== "upload" || !solutionDraft.videoFile) {
      await saveSolutionDraft(event);
      return;
    }
    savingVideoRef.current = true;
    setSavingVideo(true);
    try { await saveSolutionDraft(event); }
    finally {
      savingVideoRef.current = false;
      setSavingVideo(false);
    }
  }

  const uploadProgress = solutionDraft?.videoUploadProgress;
  const remainingSeconds = uploadProgress?.remainingSeconds;
  const remainingTime = remainingSeconds == null ? "" : remainingSeconds < 60
    ? `${remainingSeconds} วินาที`
    : `${Math.ceil(remainingSeconds / 60)} นาที`;

  return (
    <>
      {solutionDraft && (
        <WebBModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeSolutionDraft();
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="solution-draft-title"
              className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 id="solution-draft-title" className="text-lg font-bold">
                  {solutionDraft.id
                    ? "แก้ไขสื่อเฉลย"
                    : "เพิ่มสื่อเฉลย"}
                </h2>
                <button
                  type="button"
                  onClick={closeSolutionDraft}
                  disabled={formLocked}
                  className="rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50"
                  aria-label="ปิดหน้าต่าง"
                >
                  <LuX aria-hidden="true" className="size-4" />
                </button>
              </div>
              <form onSubmit={submitSolution} className="mt-4">
                <fieldset disabled={formLocked} className="m-0 min-w-0 space-y-4 border-0 p-0 disabled:pointer-events-none">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    ชื่อสื่อ / หัวข้อเฉลย
                    <WebBAdminInput
                      value={solutionDraft.name}
                      placeholder="เช่น TGAT1 การสื่อสารภาษาอังกฤษ"
                      onChange={(event) =>
                        setSolutionDraft({
                          ...solutionDraft,
                          name: event.target.value,
                        })
                      }
                      required
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                    />
                  </label>
                </div>
                <fieldset className="rounded-xl border border-slate-200 p-3">
                  <legend className="px-1 text-sm font-semibold">คลิปวิดีโอ</legend>
                  <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <WebBAdminInput type="radio" name="solution-video-mode" checked={(solutionDraft.videoMode || "url") === "url"} onChange={() => setSolutionDraft({
                        ...solutionDraft, videoMode: "url",
                      })} /> URL
                    </label>
                    <label className="flex items-center gap-2">
                      <WebBAdminInput type="radio" name="solution-video-mode" checked={solutionDraft.videoMode === "upload"} onChange={() => setSolutionDraft({
                        ...solutionDraft, videoMode: "upload",
                      })} /> อัปโหลดไฟล์
                    </label>
                  </div>
                  {(solutionDraft.videoMode || "url") === "url" ? (
                    <label key="video-url" className="mt-3 block text-sm font-semibold">
                      ลิงก์คลิปวิดีโอ (URL)
                      <WebBAdminInput type="url" placeholder="https://www.youtube.com/watch?v=... หรือ URL วิดีโอ"
                        value={solutionDraft.videoUrl || ""}
                        onChange={(event) => setSolutionDraft({ ...solutionDraft, videoUrl: event.target.value, kind: event.target.value.trim() ? "Video" : solutionDraft.kind })}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" />
                    </label>
                  ) : (
                    <div key="video-upload" className="mt-3 space-y-2">
                      <label className="block text-sm font-semibold">
                        อัปโหลดวิดีโอ MP4 หรือ WebM (ไม่เกิน 2 GB)
                        <WebBAdminInput type="file" accept="video/mp4,video/webm,.mp4,.webm"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) selectVideo(file);
                            event.target.value = "";
                          }}
                          className="mt-1 block w-full rounded-xl border border-slate-200 p-2 text-sm" />
                      </label>
                      {solutionDraft.videoObjectId && !solutionDraft.videoFile && <span className="mt-1 block text-xs text-slate-600">ไฟล์ปัจจุบัน: {solutionDraft.videoName || "วิดีโอที่อัปโหลด"}</span>}
                      {solutionDraft.videoFile && <p className="break-all text-xs text-slate-600">
                        {solutionDraft.videoFile.name}
                        {!originalVideo && ` · ${(solutionDraft.videoFile.size / 1_000_000).toFixed(1)} MB`}
                      </p>}
                      {originalVideo && solutionDraft.videoFile && <p className="text-xs text-slate-600">
                        ก่อนแปลง {(originalVideo.size / 1_000_000).toFixed(1)} MB · หลังแปลง {(solutionDraft.videoFile.size / 1_000_000).toFixed(1)} MB
                      </p>}
                      {solutionDraft.videoFile && !originalVideo && (
                        <fieldset className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                          <legend className="mb-1 text-xs font-semibold">คุณภาพหลังแปลง</legend>
                          <label className="flex items-center gap-2">
                            <WebBAdminInput type="radio" name="solution-video-conversion-mode"
                              checked={conversionMode === "balanced"} onChange={() => setConversionMode("balanced")} />
                            สมดุล (สูงสุด 1080p)
                          </label>
                          <label className="flex items-center gap-2">
                            <WebBAdminInput type="radio" name="solution-video-conversion-mode"
                              checked={conversionMode === "fast"} onChange={() => setConversionMode("fast")} />
                            อัปโหลดเร็ว (สูงสุด 720p)
                          </label>
                        </fieldset>
                      )}
                      {conversionProgress === null && solutionDraft.videoFile && (
                        <div className="flex flex-wrap items-center gap-2">
                          {originalVideo ? <Button type="button" variant="outline" onClick={() => selectVideo(originalVideo)}>
                            ใช้ไฟล์ต้นฉบับ
                          </Button> : <Button type="button" variant="outline" onClick={() => void convertSelectedVideo()}>
                            แปลงก่อนอัปโหลด
                          </Button>}
                          {originalVideo ? <p role="status" className="text-xs text-slate-600">แปลงเสร็จแล้ว กดบันทึกเพื่ออัปโหลด</p>
                            : solutionDraft.videoFile.size > MAX_SOLUTION_VIDEO_BYTES && (
                              <p className="text-xs text-slate-600">ไฟล์นี้เกิน 2 GB กรุณาแปลงก่อนอัปโหลด</p>
                            )}
                        </div>
                      )}
                      {conversionError && <p role="alert" className="text-sm text-red-700">{conversionError}</p>}
                    </div>
                  )}
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    ระยะเวลาวิดีโอ
                    <WebBAdminInput
                      placeholder="เช่น 32:10 นาที"
                      value={solutionDraft.duration}
                      onChange={(event) =>
                        setSolutionDraft({
                          ...solutionDraft,
                          duration: event.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    ไฟล์ PDF เฉลย
                    <WebBAdminInput
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file && file.type === "application/pdf")
                          setSolutionDraft({
                            ...solutionDraft,
                            name: solutionDraft.name || file.name,
                            kind: solutionDraft.videoUrl?.trim() || solutionDraft.videoFile || solutionDraft.videoObjectId ? "Video" : "PDF",
                            fileSelected: true,
                            pdfFile: file,
                            pdfName: file.name,
                          });
                      }}
                      className="mt-1 block w-full rounded-xl border border-slate-200 p-2 text-sm"
                    />
                  </label>
                </div>
                {solutionDraft.pdfObjectId && !solutionDraft.pdfFile && (
                  <p className="text-xs text-slate-600">มีไฟล์ PDF แนบอยู่แล้ว · เลือกไฟล์ใหม่เมื่อต้องการแทนที่</p>
                )}
                <label className="block text-sm font-semibold">
                  สรุปประเด็นเฉลย
                  <WebBAdminTextarea
                    value={solutionDraft.summary}
                    placeholder="เช่น วิดีโอนี้อธิบายแนวคิดและวิธีวิเคราะห์โจทย์ของหัวข้อนี้ พร้อมเทคนิคการตัดตัวเลือก"
                    onChange={(event) =>
                      setSolutionDraft({
                        ...solutionDraft,
                        summary: event.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                    rows={2}
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    ติวเตอร์
                    <WebBAdminInput
                      value={solutionDraft.tutor}
                      placeholder="เช่น ติวเตอร์แมว"
                      onChange={(event) =>
                        setSolutionDraft({
                          ...solutionDraft,
                          tutor: event.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    รูปโปรไฟล์ติวเตอร์
                    <div className="mt-1 flex items-center gap-3">
                      {solutionDraft.tutorAvatar ? (
                        <div className="relative size-11 shrink-0 overflow-hidden rounded-full border border-slate-200 shadow-sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={solutionDraft.tutorAvatar}
                            alt="รูปติวเตอร์"
                            className="size-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSolutionDraft({
                                ...solutionDraft,
                                tutorAvatar: "",
                              })
                            }
                            className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 hover:opacity-100 transition-opacity"
                            title="ลบรูป"
                            aria-label="ลบรูปติวเตอร์"
                          >
                            <LuX className="size-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                          <LuUser className="size-5" />
                        </div>
                      )}
                      <WebBAdminInput
                        type="file"
                        accept="image/*"
                        aria-describedby="wb-solution-tutor-upload-hint"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = (e) => {
                            const result = e.target?.result as string;
                            if (!result) return;
                            const img = new Image();
                            img.onload = () => {
                              const canvas = document.createElement("canvas");
                              const maxSize = 160;
                              let width = img.width;
                              let height = img.height;
                              if (width > height) {
                                if (width > maxSize) {
                                  height = Math.round((height * maxSize) / width);
                                  width = maxSize;
                                }
                              } else {
                                if (height > maxSize) {
                                  width = Math.round((width * maxSize) / height);
                                  height = maxSize;
                                }
                              }
                              canvas.width = width;
                              canvas.height = height;
                              const ctx = canvas.getContext("2d");
                              ctx?.drawImage(img, 0, 0, width, height);
                              const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.85);
                              setSolutionDraft({
                                ...solutionDraft,
                                tutorAvatar: compressedDataUrl,
                              });
                            };
                            img.src = result;
                          };
                          reader.readAsDataURL(file);
                        }}
                        className="block w-full rounded-xl border border-slate-200 p-2 text-sm"
                      />
                    </div>
                    <small id="wb-solution-tutor-upload-hint" className="wb-image-upload-hint mt-1">เช่น JPG, PNG หรือ WebP · ระบบย่อด้านยาวไม่เกิน 160 px</small>
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-semibold">
                    คุณวุฒิ / ประสบการณ์
                    <WebBAdminInput
                      value={solutionDraft.tutorCredential}
                      placeholder="เช่น ครุศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย · ประสบการณ์สอน 5 ปี"
                      onChange={(event) =>
                        setSolutionDraft({
                          ...solutionDraft,
                          tutorCredential: event.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                    />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {([
                    ["lineUrl", "LINE", solutionDraft.lineUrl],
                    ["facebookUrl", "Facebook", solutionDraft.facebookUrl],
                    ["instagramUrl", "Instagram", solutionDraft.instagramUrl],
                    ["tiktokUrl", "TikTok", solutionDraft.tiktokUrl],
                    ["youtubeUrl", "YouTube", solutionDraft.youtubeUrl],
                  ] as const).map(([key, label, value]) => (
                    <label key={key} className="block text-sm font-semibold">
                      {label}
                      <WebBAdminInput
                        type="url"
                        value={value || ""}
                        placeholder={`ลิงก์ ${label} (HTTPS)`}
                        onChange={(event) => setSolutionDraft({ ...solutionDraft, [key]: event.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                      />
                    </label>
                  ))}
                </div>
                <label className="block text-sm font-semibold">
                  ประวัติผู้สอน
                  <WebBAdminTextarea
                    value={solutionDraft.tutorBio}
                    placeholder="เช่น ติวเตรียมสอบ TGAT และแนะนำเทคนิควิเคราะห์โจทย์"
                    onChange={(event) =>
                      setSolutionDraft({
                        ...solutionDraft,
                        tutorBio: event.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                    rows={2}
                  />
                </label>
                {savingVideo && <p role="status" className="text-sm text-slate-600">
                  {uploadProgress?.percent === 100
                    ? "กำลังรวมไฟล์และบันทึกสื่อเฉลย…"
                    : uploadProgress
                      ? `กำลังอัปโหลดวิดีโอ ${uploadProgress.percent}%${remainingTime && ` · เหลือประมาณ ${remainingTime}`}`
                      : "กำลังเตรียมบันทึกสื่อเฉลย…"}
                </p>}
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={closeSolutionDraft}
                  >
                    ยกเลิก
                  </Button>
                  <Button type="submit" disabled={formLocked}>บันทึก</Button>
                </div>
                </fieldset>
              </form>
            </section>
            {conversionProgress !== null && <SolutionVideoConversionDialog progress={conversionProgress} />}
          </div>
        </WebBModalPortal>
      )}
      {selectedSolutionDetail && (
        <WebBModalPortal>
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setSelectedSolutionDetail(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="solution-preview-title"
              className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-bold text-indigo-700">
                    ตัวอย่างหน้าต่างสื่อเฉลยของผู้เรียน
                  </p>
                  <h2
                    id="solution-preview-title"
                    className="mt-1 text-xl font-extrabold"
                  >
                    {selectedSolutionDetail.name}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {selectedSolutionDetail.product}
                    {selectedSolutionDetail.questionNumber ? ` · ข้อ ${selectedSolutionDetail.questionNumber}` : ""}
                    {selectedSolutionDetail.duration ? ` · ${selectedSolutionDetail.duration}` : " · 32:10 นาที"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSolutionDetail(null)}
                  aria-label="ปิดรายละเอียดสื่อเฉลย"
                  title="ปิด"
                  className={adminSecondaryButtonClass}
                >
                  <LuX aria-hidden="true" className="size-4" />
                </button>
              </div>
              <div className="mt-5 space-y-4">
                {selectedSolutionDetail.videoUrl && (
                  <article className="rounded-xl bg-slate-900 p-4 text-white">
                    <p className="text-xs text-amber-400 font-semibold">ลิงก์คลิปวิดีโอเฉลย</p>
                    <a
                      href={selectedSolutionDetail.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 block text-sm font-bold text-amber-200 underline break-all hover:text-white"
                    >
                      {selectedSolutionDetail.videoUrl}
                    </a>
                  </article>
                )}
                <article className="rounded-xl bg-slate-50 p-4">
                  <h3 className="font-bold">สรุปประเด็นเฉลย</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-700">
                    {selectedSolutionDetail.summary ||
                      "วิดีโอนี้อธิบายแนวคิดและวิธีวิเคราะห์โจทย์ของหัวข้อนี้ พร้อมเทคนิคการตัดตัวเลือก"}
                  </p>
                </article>
                <article className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center gap-3 mb-2">
                    {selectedSolutionDetail.tutorAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selectedSolutionDetail.tutorAvatar}
                        alt={selectedSolutionDetail.tutor || "ติวเตอร์"}
                        className="size-12 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : null}
                    <div>
                      <h3 className="font-bold">ผู้สอน</h3>
                      <p className="text-sm font-semibold text-slate-900">
                        {selectedSolutionDetail.tutor || "ติวเตอร์แมว"}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600">
                    {selectedSolutionDetail.tutorCredential ||
                      "ครุศาสตร์ จุฬาลงกรณ์มหาวิทยาลัย · ประสบการณ์สอน 5 ปี"}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {selectedSolutionDetail.tutorBio ||
                      "ติวเตรียมสอบ TGAT และแนะนำเทคนิควิเคราะห์โจทย์"}
                  </p>
                </article>
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold text-slate-500">ลิงก์ช่องทางติดตามที่ตั้งค่า</p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {([
                      ["LINE", selectedSolutionDetail.lineUrl],
                      ["Facebook", selectedSolutionDetail.facebookUrl],
                      ["Instagram", selectedSolutionDetail.instagramUrl],
                      ["TikTok", selectedSolutionDetail.tiktokUrl],
                      ["YouTube", selectedSolutionDetail.youtubeUrl],
                    ] as const).map(([channel, href]) => href ? (
                      <li key={channel}>{channel}: <a className="break-all text-indigo-700 underline" href={href} target="_blank" rel="noreferrer">{href}</a></li>
                    ) : null)}
                  </ul>
                </div>
              </div>
            </section>
          </div>
        </WebBModalPortal>
      )}
    </>
  );
}
