"use client";

import { LuEye, LuPencil, LuTrash2 } from "react-icons/lu";
import WebBAdminClientReference from "./WebBAdminClientReference";
import WebBAdminInput from "./WebBAdminInput";
import { Badge, Button, Panel } from "./WebBAdminPrimitives";
import WebBAdminTable, {
  adminTableCellClass,
  adminTableHeadClass,
} from "./WebBAdminTable";
import { Section } from "./admin/AdminSection";
import AdminSelect from "@/components/ui/AdminSelect";
import type {
  DemoExamSet,
  DemoProduct,
  DemoSolution,
} from "./admin/admin-domain-types";
import type { SolutionDraftState } from "./admin/AdminModals";
import { confirmWebBAction } from "./confirm";
import { toast } from "react-toastify";
import {
  deleteAdminSolutionApi,
  isLiveWebbAdmin,
  updateAdminSolutionActionApi,
} from "./admin/webb-admin-api";
import { getAdminLiveListStatus, resolveAdminLiveListMessage } from "./admin/admin-live-list-state";

const td = adminTableCellClass;
const th = adminTableHeadClass;

type WebBAdminSolutionsScreenModel = {
  activeScreen: string;
  loading: boolean;
  error: string;
  setSolutionDraft: import("react").Dispatch<
    import("react").SetStateAction<SolutionDraftState | null>
  >;
  selectedExamProduct: DemoProduct | null;
  availableProducts: DemoProduct[];
  availableExamSets: DemoExamSet[];
  selectedExamProductId: string;
  setSelectedExamProductId: (value: string) => void;
  setSelectedExamSetId: (value: string) => void;
  embedded: boolean;
  selectedExamSet: DemoExamSet | null;
  scopedSolutions: DemoSolution[];
  setSelectedSolutionDetail: import("react").Dispatch<
    import("react").SetStateAction<DemoSolution | null>
  >;
  setSolutions: (
    next: DemoSolution[] | ((current: DemoSolution[]) => DemoSolution[]),
  ) => void;
  logAction: (
    action: string,
    target: string,
    notice?: "success" | "info" | "none",
  ) => void;
};

export default function WebBAdminSolutionsScreen({
  model,
}: {
  model: WebBAdminSolutionsScreenModel;
}) {
  const {
    activeScreen,
    loading,
    error,
    setSolutionDraft,
    selectedExamProduct,
    availableProducts,
    availableExamSets,
    selectedExamProductId,
    setSelectedExamProductId,
    setSelectedExamSetId,
    embedded,
    selectedExamSet,
    scopedSolutions,
    setSelectedSolutionDetail,
    setSolutions,
    logAction,
  } = model;
  const liveStatus = getAdminLiveListStatus({ rows: scopedSolutions, loading, error });
  const solutionStatus = (solution: DemoSolution) => solution.status ?? (solution.active ? "RELEASED" : "DRAFT");
  const solutionStatusLabel = (solution: DemoSolution) => {
    const status = solutionStatus(solution);
    return status === "RELEASED" ? "เผยแพร่" : status === "RETIRED" ? "ถอนเผยแพร่" : "Draft";
  };
  return (
    <Section
      id="solutions"
      title="สื่อเฉลยสำหรับผู้เรียน"
      detail="จัดการ PDF / วิดีโอที่ผู้เรียนเปิดดูได้ตามสิทธิ์หลังสอบ"
      action={
        activeScreen === "exam-management" || isLiveWebbAdmin() ? (
          <Button
            onClick={() =>
              setSolutionDraft({
                draftKey: crypto.randomUUID(),
                name: "",
                questionNumber: "",
                kind: "Video",
                access: "หลังส่งข้อสอบ",
                videoUrl: "",
                videoMode: "url",
                videoFile: null,
                videoObjectId: "",
                videoSha256: "",
                videoMimeType: "",
                videoName: "",
                fileSelected: false,
                pdfFile: null,
                pdfObjectId: "",
                pdfSha256: "",
                duration: "",
                summary: "",
                tutor: "",
                tutorAvatar: "",
                tutorCredential: "",
                tutorBio: "",
                pdfName: "",
                lineUrl: "",
                facebookUrl: "",
                instagramUrl: "",
                tiktokUrl: "",
                youtubeUrl: "",
              })
            }
          >
            ＋ เพิ่มสื่อเฉลย
          </Button>
        ) : undefined
      }
    >
      <Panel>
        {isLiveWebbAdmin() && !embedded && (
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">
              สินค้า
              <AdminSelect
                ariaLabel="เลือกสินค้าเพื่อจัดการสื่อเฉลย"
                value={selectedExamProductId}
                onChange={setSelectedExamProductId}
                options={availableProducts.map((product) => ({ value: product.id, label: product.name }))}
                placeholder="เลือกสินค้า"
              />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              ชุดข้อสอบ
              <AdminSelect
                ariaLabel="เลือกชุดข้อสอบเพื่อจัดการสื่อเฉลย"
                value={selectedExamSet?.id || ""}
                onChange={setSelectedExamSetId}
                options={availableExamSets.map((set) => ({
                  value: set.id,
                  label: `ชุด ${set.name}${set.parts?.length ? ` · ${set.parts.length} พาร์ท` : ""}`,
                }))}
                placeholder="เลือกชุดข้อสอบ"
              />
            </label>
          </div>
        )}
        {isLiveWebbAdmin() && scopedSolutions.length > 0 && liveStatus === "loading" && (
          <p role="status" className="mb-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">กำลังโหลดข้อมูลจาก WebB API…</p>
        )}
        {isLiveWebbAdmin() && scopedSolutions.length > 0 && liveStatus === "error" && (
          <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">โหลดข้อมูลจาก WebB API ไม่สำเร็จ: {error}</p>
        )}
        {selectedExamProduct && !embedded && !isLiveWebbAdmin() && (
          <div className="mb-4">
            <WebBAdminClientReference
              productId={selectedExamProduct.id}
              examSet={selectedExamSet?.name || "A"}
              trial={false}
              section="solutions"
            />
          </div>
        )}
        <WebBAdminTable
          rows={scopedSolutions}
          getSearchText={(solution) =>
            [
              solution.id,
              solution.name,
              solution.product,
              solution.questionNumber || "",
              solution.kind,
              solution.access,
              solutionStatusLabel(solution),
            ].join(" ")
          }
          ariaLabel="ตารางสื่อเฉลย"
          searchPlaceholder="ค้นหาสื่อเฉลยหรือชุดข้อสอบ"
          emptyMessage={resolveAdminLiveListMessage(liveStatus, error, "ยังไม่มีสื่อเฉลยของชุดนี้")}
        >
          {(pageSolutions) => (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr>
                    {[
                      "เนื้อหา",
                      "ชุดข้อสอบ",
                      "รูปแบบ",
                      "สิทธิ์ผู้เข้าถึง",
                      "สถานะ",
                      "จัดการ",
                    ].map((h) => (
                      <th className={th} key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageSolutions.map((solution) => (
                    <tr key={solution.id}>
                      <td className={td}>
                        <b>{solution.name}</b>
                        <small className="mt-1 block text-xs text-slate-400">
                          {solution.id}
                        </small>
                      </td>
                      <td className={td}>{solution.product}</td>
                      <td className={td}>{solution.kind === "Video" ? `Video · ${solution.videoObjectId ? "อัปโหลด" : "URL"}` : solution.kind}</td>
                      <td className={td}>{solution.access}</td>
                      <td className={td}>
                        <Badge tone={solutionStatus(solution) === "RELEASED" ? "green" : "gray"}>
                          {solutionStatusLabel(solution)}
                        </Badge>
                      </td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-2">
                          {solutionStatus(solution) !== "RETIRED" && <Button
                            variant="outline"
                            onClick={async () => {
                              if (isLiveWebbAdmin()) {
                                try {
                                  await updateAdminSolutionActionApi(
                                    solution.id,
                                    solution.active ? "retire" : "release",
                                  );
                                } catch (cause) {
                                  toast.error(
                                    cause instanceof Error
                                      ? cause.message
                                      : "ไม่สามารถเปลี่ยนสถานะสื่อเฉลยได้",
                                  );
                                  return;
                                }
                              }
                              setSolutions((current) =>
                                current.map((item) =>
                                  item.id === solution.id
                                    ? { ...item, active: !item.active, status: solution.active ? "RETIRED" : "RELEASED" }
                                    : item,
                                ),
                              );
                              logAction(
                                solution.active
                                  ? "พักสื่อเฉลย"
                                  : "เผยแพร่สื่อเฉลย",
                                solution.id,
                                "none",
                              );
                              toast.success(solution.active ? "พักสื่อเฉลยแล้ว" : "เผยแพร่สื่อเฉลยแล้ว");
                            }}
                          >
                            {solution.active ? "พักเผยแพร่" : "เผยแพร่"}
                          </Button>}
                          {(activeScreen === "exam-management" || isLiveWebbAdmin()) && (
                            <>
                              {solution.kind === "Video" && (
                                <Button
                                  variant="outline"
                                  ariaLabel={`ดูรายละเอียดผู้เรียน ${solution.name}`}
                                  title="ดูรายละเอียดผู้เรียน"
                                  onClick={() => setSelectedSolutionDetail(solution)}
                                >
                                  <LuEye aria-hidden="true" className="size-4" />
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                ariaLabel={`แก้ไข ${solution.name}`}
                                title={`แก้ไข ${solution.name}`}
                                onClick={() =>
                                  setSolutionDraft({
                                    id: solution.id,
                                    draftKey: crypto.randomUUID(),
                                    status: solutionStatus(solution),
                                    name: solution.name,
                                    questionNumber: String(
                                      solution.questionNumber || "",
                                    ),
                                    kind: solution.kind,
                                    access: solution.access,
                                    videoUrl: solution.videoUrl || "",
                                    videoMode: solution.videoObjectId ? "upload" : "url",
                                    videoFile: null,
                                    videoObjectId: solution.videoObjectId || "",
                                    videoSha256: solution.videoSha256 || "",
                                    videoMimeType: solution.videoMimeType || "",
                                    videoName: solution.videoName || "",
                                    fileSelected: Boolean(solution.pdfObjectId),
                                    pdfFile: null,
                                    pdfObjectId: solution.pdfObjectId || "",
                                    pdfSha256: solution.pdfSha256 || "",
                                    duration: solution.duration || "",
                                    summary: solution.summary || "",
                                    tutor: solution.tutor || "",
                                    tutorAvatar: solution.tutorAvatar || "",
                                    tutorCredential:
                                      solution.tutorCredential || "",
                                    tutorBio: solution.tutorBio || "",
                                    pdfName: solution.pdfName || "",
                                    lineUrl: solution.lineUrl || "",
                                    facebookUrl: solution.facebookUrl || "",
                                    instagramUrl: solution.instagramUrl || "",
                                    tiktokUrl: solution.tiktokUrl || "",
                                    youtubeUrl: solution.youtubeUrl || "",
                                  })
                                }
                              >
                                <LuPencil
                                  aria-hidden="true"
                                  className="size-4"
                                />
                              </Button>
                              <Button
                                variant="outline"
                                ariaLabel={`ลบ ${solution.name}`}
                                title={`ลบ ${solution.name}`}
                                onClick={async () => {
                                  const confirmed = await confirmWebBAction({
                                    title: "ลบสื่อเฉลยนี้หรือไม่?",
                                    text: solution.name,
                                    confirmText: "ลบสื่อเฉลย",
                                  });
                                  if (!confirmed) return;
                                  try {
                                    if (isLiveWebbAdmin()) await deleteAdminSolutionApi(solution.id);
                                  } catch (error) {
                                    toast.error(error instanceof Error ? error.message : "ลบสื่อเฉลยไม่สำเร็จ");
                                    return;
                                  }
                                  setSolutions((current) =>
                                    current.filter(
                                      (item) => item.id !== solution.id,
                                    ),
                                  );
                                  logAction("ลบสื่อเฉลย", solution.id);
                                }}
                              >
                                <LuTrash2
                                  aria-hidden="true"
                                  className="size-4"
                                />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </WebBAdminTable>
        {activeScreen !== "exam-management" && !isLiveWebbAdmin() && (
          <label className="mt-4 grid gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 p-5 text-center text-sm">
            <b>เพิ่ม PDF / วิดีโอ</b>
            <span className="text-xs text-slate-500">
              เก็บเฉพาะชื่อไฟล์และชนิดสื่อในหน้าจอนี้ ·
              ไม่อัปโหลดและยังไม่เปลี่ยนสื่อที่ Client เปิดดู
            </span>
            <WebBAdminInput
              type="file"
              accept="application/pdf,video/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setSolutions((current) => [
                  ...current,
                  {
                    id: `SOL-${String(Date.now()).slice(-3)}`,
                    name: file.name,
                    product: `${selectedExamProduct?.name || "TGAT"} · ชุด ${selectedExamSet?.name || "A"}`,
                    kind: file.type.includes("video") ? "Video" : "PDF",
                    access: "หลังส่งข้อสอบ",
                    active: false,
                  },
                ]);
                logAction("เพิ่มไฟล์สื่อ", file.name);
              }}
              className="mx-auto max-w-full text-xs"
            />
          </label>
        )}
      </Panel>
    </Section>
  );
}
