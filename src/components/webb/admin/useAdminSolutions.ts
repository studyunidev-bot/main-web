"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { toast } from "react-toastify";
import type { DemoProduct, DemoExamSet, DemoSolution } from "./admin-domain-types";
import type { SolutionDraftState } from "./AdminModals";
import type { ExamPlan } from "../exam-documents";
import { initialSolutions } from "./admin-domain-fixtures";
import { useAdminMockData } from "./useAdminMockData";
import {
  fetchAdminSolutionsApi,
  saveAdminSolutionApi,
  updateAdminSolutionApi,
  uploadAdminSolutionPdfApi,
  uploadAdminSolutionVideoApi,
  updateAdminSolutionActionApi,
  isLiveWebbAdmin,
  type SolutionVideoUploadProgress,
} from "./webb-admin-api";
import { refreshExamVersions } from "./exam-version-store";
import { MAX_SOLUTION_VIDEO_BYTES, SOLUTION_VIDEO_TYPES } from "../solution-video-upload-contract";

export function useAdminSolutions({
  selectedExamProduct,
  selectedExamSet,
  examVersionId,
  preferPublished = false,
  enabled = true,
  catalogReady = true,
  catalogError = "",
}: {
  selectedExamProduct: DemoProduct | null;
  selectedExamSet: DemoExamSet | null;
  examVersionId?: string;
  preferPublished?: boolean;
  enabled?: boolean;
  catalogReady?: boolean;
  catalogError?: string;
}) {
  const isLive = isLiveWebbAdmin();

  // Mock store for demo mode
  const [mockSolutions, setMockSolutions] = useAdminMockData<DemoSolution[]>(
    "mock-solutions",
    initialSolutions,
    undefined,
    { livePolicy: "empty" },
  );

  const [liveSolutions, setLiveSolutions] = useState<DemoSolution[]>([]);
  const [loading, setLoading] = useState(isLive && enabled);
  const [error, setError] = useState("");
  const [resolvedVersionId, setResolvedVersionId] = useState(examVersionId ?? "");

  // Resolve the selected live catalog binding before requesting version or solution data.
  const isProductInSet = selectedExamProduct && selectedExamSet && (
      selectedExamSet.productId === selectedExamProduct.id ||
      selectedExamProduct.examSetId === selectedExamSet.id ||
      selectedExamSet.id === selectedExamProduct.id ||
      selectedExamSet.parts?.some(
        (p) =>
          p.id === selectedExamProduct.id ||
          p.code?.toLowerCase() === selectedExamProduct.id.toLowerCase() ||
          selectedExamProduct.requiredPartIds?.includes(p.id) ||
          selectedExamProduct.sectionIds?.includes(p.code),
      ));
  const selectionError = !isLive || !enabled || !catalogReady ? "" : catalogError ||
    (!selectedExamSet || !selectedExamProduct ? "ไม่พบ Product หรือ Exam Set จาก WebB Catalog" :
      !isProductInSet || selectedExamSet.id.includes(":") ? "Product และ Exam Set ที่เลือกไม่มีความสัมพันธ์ใน WebB Catalog" : "");
  const canLoad = isLive && enabled && catalogReady && !selectionError;
  if (useInputsChanged(isLive, enabled, catalogReady, catalogError, examVersionId, preferPublished, selectedExamProduct?.id, selectedExamProduct?.name, selectedExamSet?.id, selectedExamSet?.productId, selectedExamSet?.name, selectedExamSet?.version, canLoad)) {
    setError(selectionError);
    setLoading(isLive && enabled && (!catalogReady || canLoad));
    setResolvedVersionId(canLoad ? examVersionId ?? "" : "");
    setLiveSolutions([]);
  }
  useEffect(() => {
    if (!canLoad || !selectedExamProduct || !selectedExamSet) return;
    let active = true;
    void (async () => {
      try {
        const versions = examVersionId
          ? null
          : await refreshExamVersions(selectedExamSet.id, selectedExamProduct.id);
        if (!active) return;
        const newestFirst = [...(versions || [])].sort((left, right) => right.revision - left.revision);
        const targetVersionId = examVersionId || (preferPublished
          ? newestFirst.find((version) => version.manifest.status === "published")?.manifest.examVersionId ||
            newestFirst.find((version) => version.manifest.status === "draft")?.manifest.examVersionId
          : newestFirst.find((version) => version.manifest.status === "draft")?.manifest.examVersionId ||
            newestFirst.find((version) => version.manifest.status === "published")?.manifest.examVersionId) ||
          newestFirst[0]?.manifest.examVersionId;
        setResolvedVersionId(targetVersionId ?? "");
        if (!targetVersionId) return;
        const records = await fetchAdminSolutionsApi(targetVersionId);
        if (!active) return;
        const mapped: DemoSolution[] = records.map((rec) => {
            const c = (rec.content || {}) as Record<string, unknown>;
            return {
              id: rec.id,
              productId: selectedExamProduct?.id,
              examSet: selectedExamSet?.name || "A",
              version: selectedExamSet?.version,
              name: String(c.name || `เฉลยข้อ ${c.questionNumber || ""}`),
              product: selectedExamProduct?.name || "TGAT ความถนัดทั่วไป",
              kind: String(c.kind || "Video"),
              access: String(c.access || "หลังส่งข้อสอบ"),
              active: rec.status === "RELEASED",
              status: rec.status,
              pdfUrl: typeof c.pdfUrl === "string" ? c.pdfUrl : undefined,
              pdfObjectId: typeof c.pdfObjectId === "string" ? c.pdfObjectId : undefined,
              pdfSha256: typeof c.pdfSha256 === "string" ? c.pdfSha256 : undefined,
              videoUrl: typeof c.videoUrl === "string" ? c.videoUrl : undefined,
              videoObjectId: typeof c.videoObjectId === "string" ? c.videoObjectId : undefined,
              videoSha256: typeof c.videoSha256 === "string" ? c.videoSha256 : undefined,
              videoMimeType: typeof c.videoMimeType === "string" ? c.videoMimeType : undefined,
              videoName: typeof c.videoName === "string" ? c.videoName : undefined,
              questionNumber: typeof c.questionNumber === "number" ? c.questionNumber : undefined,
              duration: String(c.duration || ""),
              summary: String(c.summary || ""),
              tutor: String(c.tutor || ""),
              tutorAvatar: typeof c.tutorAvatar === "string" ? c.tutorAvatar : "",
              tutorCredential: String(c.tutorCredential || ""),
              tutorBio: String(c.tutorBio || ""),
              pdfName: String(c.pdfName || ""),
              social: String(c.social || ""),
              lineUrl: typeof c.lineUrl === "string" ? c.lineUrl : "",
              facebookUrl: typeof c.facebookUrl === "string" ? c.facebookUrl : "",
              instagramUrl: typeof c.instagramUrl === "string" ? c.instagramUrl : "",
              tiktokUrl: typeof c.tiktokUrl === "string" ? c.tiktokUrl : "",
              youtubeUrl: typeof c.youtubeUrl === "string" ? c.youtubeUrl : "",
            };
        });
        setLiveSolutions(mapped);
      } catch (cause: unknown) {
        if (!active) return;
        const message = cause instanceof Error ? cause.message : "โหลดสื่อเฉลยจากระบบไม่สำเร็จ";
        setError(message);
        toast.error(message);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isLive, enabled, catalogReady, catalogError, examVersionId, preferPublished, selectedExamProduct?.id, selectedExamProduct?.name, selectedExamSet?.id, selectedExamSet?.productId, selectedExamSet?.name, selectedExamSet?.version, canLoad]);

  const fallbackSolutions = mockSolutions && mockSolutions.length > 0 ? mockSolutions : initialSolutions;
  const solutions = isLive ? liveSolutions : fallbackSolutions;
  const setSolutions = (next: DemoSolution[] | ((current: DemoSolution[]) => DemoSolution[])) => {
    setLiveSolutions(next);
    if (!isLive) setMockSolutions(next);
  };

  const saveSolutionDraft = async ({
    event,
    solutionDraft,
    answerKeySetName,
    getManagedExamPlan,
    setSolutionDraft,
    logAction,
  }: {
    event: FormEvent<HTMLFormElement>;
    solutionDraft: SolutionDraftState | null;
    answerKeySetName: string;
    getManagedExamPlan: (productId: string, examSet?: string) => ExamPlan;
    setSolutionDraft: Dispatch<SetStateAction<SolutionDraftState | null>>;
    logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
  }) => {
    event.preventDefault();
    if (!solutionDraft || !selectedExamProduct) return;
    const questionNumber = solutionDraft.questionNumber && !isNaN(Number(solutionDraft.questionNumber))
      ? Number(solutionDraft.questionNumber)
      : undefined;

    if (!solutionDraft.name.trim()) {
      return toast.error("กรอกชื่อสื่อเฉลยก่อนบันทึก");
    }
    if (
      !solutionDraft.id &&
      !solutionDraft.pdfFile &&
      !solutionDraft.videoUrl?.trim() &&
      !solutionDraft.videoFile
    ) {
      return toast.error("ระบุลิงก์วิดีโอหรือเลือกไฟล์สื่อเฉลยก่อนบันทึก");
    }
    const videoMode = solutionDraft.videoMode || "url";
    const hasVideoSource = videoMode === "url"
      ? Boolean(solutionDraft.videoUrl?.trim())
      : Boolean(solutionDraft.videoFile || solutionDraft.videoObjectId);
    const savedKind = hasVideoSource ? "Video" : solutionDraft.pdfFile || solutionDraft.pdfObjectId ? "PDF" : solutionDraft.kind;
    if (videoMode === "upload" && !solutionDraft.videoFile && !solutionDraft.videoObjectId) {
      return toast.error("เลือกไฟล์วิดีโอก่อนบันทึก");
    }
    const videoFile = videoMode === "upload" ? solutionDraft.videoFile : null;
    if (videoFile && (!SOLUTION_VIDEO_TYPES.some((type) => type === videoFile.type) ||
      videoFile.size <= 0 || videoFile.size > MAX_SOLUTION_VIDEO_BYTES)) {
      return toast.error("เลือกวิดีโอ MP4 หรือ WebM ขนาดไม่เกิน 2 GB");
    }

    const targetVersionId = examVersionId || resolvedVersionId;
    if (isLive && !targetVersionId) {
      toast.error("ไม่พบ Exam Version สำหรับบันทึกสื่อเฉลย");
      return;
    }
    if (isLive && targetVersionId) {
      const setVideoProgress = (videoUploadProgress?: SolutionVideoUploadProgress) => {
        if (videoFile) setSolutionDraft((current) => current?.videoFile === videoFile
          ? { ...current, videoUploadProgress } : current);
      };
      try {
        const makeContent = (
          pdf?: { id: string; sha256: string; fileName: string },
          video?: { id: string; sha256: string; mimeType: string; fileName: string },
        ) => ({
            name: solutionDraft.name.trim(),
            questionNumber,
            kind: savedKind,
            access: solutionDraft.access,
            videoUrl: videoMode === "url" ? solutionDraft.videoUrl?.trim() || "" : "",
            ...(videoMode === "upload" && (video?.id || solutionDraft.videoObjectId) ? {
              videoObjectId: video?.id || solutionDraft.videoObjectId,
              videoSha256: video?.sha256 || solutionDraft.videoSha256,
              videoMimeType: video?.mimeType || solutionDraft.videoMimeType,
              videoName: video?.fileName || solutionDraft.videoName,
            } : {}),
            duration: solutionDraft.duration.trim(),
            summary: solutionDraft.summary.trim(),
            tutor: solutionDraft.tutor.trim(),
            tutorAvatar: solutionDraft.tutorAvatar || "",
            tutorCredential: solutionDraft.tutorCredential.trim(),
            tutorBio: solutionDraft.tutorBio.trim(),
            pdfName: pdf?.fileName || solutionDraft.pdfName || "",
            ...((pdf?.id || solutionDraft.pdfObjectId) ? {
              pdfObjectId: pdf?.id || solutionDraft.pdfObjectId,
              pdfSha256: pdf?.sha256 || solutionDraft.pdfSha256,
            } : {}),
            lineUrl: solutionDraft.lineUrl?.trim() || "",
            facebookUrl: solutionDraft.facebookUrl?.trim() || "",
            instagramUrl: solutionDraft.instagramUrl?.trim() || "",
            tiktokUrl: solutionDraft.tiktokUrl?.trim() || "",
            youtubeUrl: solutionDraft.youtubeUrl?.trim() || "",
          });
        let saved;
        if (solutionDraft.id) {
          const pdf = solutionDraft.pdfFile
            ? await uploadAdminSolutionPdfApi(solutionDraft.id, solutionDraft.pdfFile)
            : undefined;
          const video = videoFile ? await uploadAdminSolutionVideoApi(solutionDraft.id, videoFile, setVideoProgress) : undefined;
          saved = await updateAdminSolutionApi(solutionDraft.id, makeContent(pdf, video));
        } else {
          saved = await saveAdminSolutionApi({
            examVersionId: targetVersionId,
            partId: null,
            scopeKey: `solution:${solutionDraft.draftKey || crypto.randomUUID()}`,
            deferPublication: Boolean(solutionDraft.pdfFile || solutionDraft.videoFile),
            content: solutionDraft.videoFile ? { ...makeContent(), kind: "PDF" } : makeContent(),
          });
          if (solutionDraft.pdfFile || solutionDraft.videoFile) {
            const pdf = solutionDraft.pdfFile ? await uploadAdminSolutionPdfApi(saved.id, solutionDraft.pdfFile) : undefined;
            const video = videoFile ? await uploadAdminSolutionVideoApi(saved.id, videoFile, setVideoProgress) : undefined;
            saved = await updateAdminSolutionApi(saved.id, makeContent(pdf, video));
          }
        }

        const newSolution: DemoSolution = {
          id: saved.id,
          productId: selectedExamProduct.id,
          examSet: selectedExamSet?.name || answerKeySetName || "A",
          version: selectedExamSet?.version,
          name: solutionDraft.name.trim(),
          product: selectedExamProduct.name,
          kind: typeof saved.content.kind === "string" ? saved.content.kind : savedKind,
          access: solutionDraft.access,
          active: saved.status === "RELEASED",
          status: saved.status,
          questionNumber,
          videoUrl: typeof saved.content.videoUrl === "string" ? saved.content.videoUrl : "",
          videoObjectId: typeof saved.content.videoObjectId === "string" ? saved.content.videoObjectId : undefined,
          videoSha256: typeof saved.content.videoSha256 === "string" ? saved.content.videoSha256 : undefined,
          videoMimeType: typeof saved.content.videoMimeType === "string" ? saved.content.videoMimeType : undefined,
          videoName: typeof saved.content.videoName === "string" ? saved.content.videoName : undefined,
          duration: solutionDraft.duration,
          summary: solutionDraft.summary,
          tutor: solutionDraft.tutor,
          tutorAvatar: solutionDraft.tutorAvatar || "",
          tutorCredential: solutionDraft.tutorCredential,
          tutorBio: solutionDraft.tutorBio,
          pdfName: typeof saved.content.pdfName === "string" ? saved.content.pdfName : solutionDraft.pdfName,
          pdfObjectId: typeof saved.content.pdfObjectId === "string" ? saved.content.pdfObjectId : undefined,
          pdfSha256: typeof saved.content.pdfSha256 === "string" ? saved.content.pdfSha256 : undefined,
          pdfUrl: typeof saved.content.pdfSha256 === "string" ? `/api/webb/student/solutions/${encodeURIComponent(saved.id)}/pdf` : undefined,
          lineUrl: solutionDraft.lineUrl || "",
          facebookUrl: solutionDraft.facebookUrl || "",
          instagramUrl: solutionDraft.instagramUrl || "",
          tiktokUrl: solutionDraft.tiktokUrl || "",
          youtubeUrl: solutionDraft.youtubeUrl || "",
        };

        setLiveSolutions((current) => {
          const base = current;
          const index = base.findIndex((item) => item.id === saved.id || item.id === solutionDraft.id);
          if (index >= 0) {
            const next = [...base];
            next[index] = newSolution;
            return next;
          }
          return [newSolution, ...base];
        });

        toast.success(`บันทึกสื่อเฉลย "${solutionDraft.name.trim()}" สำเร็จ`);
        logAction("บันทึกสื่อเฉลย", `${selectedExamProduct.name} · ${solutionDraft.name.trim()}`, "none");
        setSolutionDraft(null);
        return;
      } catch (err: unknown) {
        toast.error(err instanceof Error && err.message ? err.message : "ไม่สามารถบันทึกสื่อเฉลยได้");
        return;
      } finally {
        setVideoProgress();
      }
    }

    // Save to local / state store so it immediately displays in table
    const newId = solutionDraft.id || `SOL-${Date.now()}`;
    const localNewSolution: DemoSolution = {
      id: newId,
      name: solutionDraft.name.trim(),
      questionNumber,
      product: selectedExamProduct.name,
      productId: selectedExamProduct.id,
      examSet: answerKeySetName || "A",
      version: selectedExamSet?.version,
      kind: solutionDraft.kind,
      access: solutionDraft.access,
      videoUrl: solutionDraft.videoUrl?.trim() || "",
      duration: solutionDraft.duration,
      summary: solutionDraft.summary,
      tutor: solutionDraft.tutor,
      tutorAvatar: solutionDraft.tutorAvatar || "",
      tutorCredential: solutionDraft.tutorCredential,
      tutorBio: solutionDraft.tutorBio,
      pdfName: solutionDraft.pdfName,
      lineUrl: solutionDraft.lineUrl || "",
      facebookUrl: solutionDraft.facebookUrl || "",
      instagramUrl: solutionDraft.instagramUrl || "",
      tiktokUrl: solutionDraft.tiktokUrl || "",
      youtubeUrl: solutionDraft.youtubeUrl || "",
      active: false,
    };

    setLiveSolutions((current) => {
      const base = current;
      const index = base.findIndex((item) => item.id === newId);
      if (index >= 0) {
        const next = [...base];
        next[index] = localNewSolution;
        return next;
      }
      return [localNewSolution, ...base];
    });

    setMockSolutions((current) => {
      const base = current.length > 0 ? current : initialSolutions;
      const index = base.findIndex((item) => item.id === newId);
      if (index >= 0) {
        const next = [...base];
        next[index] = localNewSolution;
        return next;
      }
      return [localNewSolution, ...base];
    });

    toast.success(`บันทึกสื่อเฉลย "${solutionDraft.name.trim()}" สำเร็จ`);
    logAction(solutionDraft.id ? "แก้ไขสื่อเฉลย" : "เพิ่มสื่อเฉลย", `${selectedExamProduct.name} · ${solutionDraft.name.trim()}`, "none");
    setSolutionDraft(null);
  };

  const togglePublishSolution = async (
    solution: DemoSolution,
    logAction: (action: string, target: string, tone?: "success" | "info" | "none") => void,
  ) => {
    if (isLive) {
      try {
        const nextAction = solution.active ? "retire" : "release";
        await updateAdminSolutionActionApi(solution.id, nextAction);
        setLiveSolutions((current) =>
          current.map((item) => (item.id === solution.id ? { ...item, active: !solution.active } : item)),
        );
        toast.success(solution.active ? "พักสื่อเฉลยแล้ว" : "เผยแพร่สื่อเฉลยแล้ว");
        logAction(solution.active ? "พักสื่อเฉลย" : "เผยแพร่สื่อเฉลย", solution.id, "none");
      } catch (err: unknown) {
        toast.error(err instanceof Error && err.message ? err.message : "ไม่สามารถเปลี่ยนสถานะสื่อเฉลยได้");
      }
      return;
    }

    // Mock Mode
    setMockSolutions((current) =>
      current.map((item) => (item.id === solution.id ? { ...item, active: !item.active } : item)),
    );
    logAction(solution.active ? "พักสื่อเฉลย" : "เผยแพร่สื่อเฉลย", solution.id);
  };

  return {
    solutions,
    setSolutions,
    loading,
    error,
    saveSolutionDraft,
    togglePublishSolution,
  };
}
