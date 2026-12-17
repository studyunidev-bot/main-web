"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import AdminSelect from "@/components/ui/AdminSelect";
import { useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { LuPlus, LuTrash2, LuEye, LuTags, LuX } from "react-icons/lu";
import WebBExam from "./WebBExam";
import WebBAdminClientReference from "./WebBAdminClientReference";
import { WebBAdminPermissionsContext, WebBAdminRoleKeyContext } from "./WebBAdminAccess";
import WebBAdminInput from "./WebBAdminInput";
import { Badge, Button, Panel } from "./WebBAdminPrimitives";
import WebBAdminTable, {
  adminTableCellClass,
  adminTableHeadClass,
} from "./WebBAdminTable";
import WebBTGAT3AnswerKeyManager from "./WebBTGAT3AnswerKeyManager";
import { Section } from "./admin/AdminSection";
import AdminExamVersionPanel from "./admin/AdminExamVersionPanel";
import AdminTrialExamDraftFields, { type TrialDraftEditor } from "./admin/AdminTrialExamDraftFields";
import AdminTrialExamEditorPanel, { AdminTrialExamNameField } from "./admin/AdminTrialExamEditorPanel";
import { TrialExamEditorContext } from "./admin/TrialExamEditorContext";
import { examScoringProfiles, isExamScoringProfile, requiresProfileCategories, type ExamScoringProfile } from "./admin/exam-scoring-profiles";
import { adminExamResponseModes, describeCategoryScoringIssue, validateAdminExamPartSettings, type AdminExamPartAnswer, type AdminExamPartSettings } from "./admin/admin-exam-part-settings-contract";
import { toAuthoredPdfAnswer, toAuthoredPdfAnswers } from "./admin/authored-pdf-answer";
import { getExamVersion, publishExamVersionRecord, refreshExamVersionList, refreshExamVersions, type ExamVersionWarning } from "./admin/exam-version-store";
import { fetchAdminExamPartsApi, fetchAdminExamPartSettingsApi, fetchAdminExamContentStatusApi, isLiveWebbAdmin, renameAdminTrialExamApi, saveAndActivateAdminExamContentApi, trialExamRenamedEvent } from "./admin/webb-admin-api";
import { getTrialDisplayTitle } from "./trial-display-title";
import { IndexedDbExamArtifactStorage } from "./exam-artifact-storage";
import { buildAdminArtifactPreviewUrl } from "./admin/admin-artifact-preview-url";
import type {
  DemoAnswerScoringRule,
  DemoExamDocument,
  DemoExamSectionSetting,
  DemoExamSet,
  DemoProduct,
  DemoAdmin,
} from "./admin/admin-domain-types";
import {
  getExamQuestionDetails,
  getExamResponseDetails,
  type ExamPlan,
} from "./exam-documents";
import { DEFAULT_TRIAL_EXAM_DURATION_MINUTES } from "@/server/webb/trial-duration-setting";
import { type TGAT3AnswerRule } from "./tgat3-scoring";
import { isProductBoundToExamSet } from "./admin/admin-catalog-selection";

const td = adminTableCellClass;
const th = adminTableHeadClass;
const MANAGE_SCORE_CATEGORIES = "__manage_score_categories__";

type WebBAdminContentScreenModel = {
  activeScreen: string;
  embedded: boolean;
  hideSetPartSettings: boolean;
  selectedExamProduct: DemoProduct | null;
  selectedExamSet: DemoExamSet | null;
  sectionSettingsDraft: DemoExamSectionSetting | null;
  settingsParts: NonNullable<DemoExamSet["parts"]>;
  settingsPartId: string;
  setSelectedLiveSettingsPartId: import("react").Dispatch<import("react").SetStateAction<string>>;
  saveSectionSettings: (showSuccessToast?: boolean) => Promise<boolean>;
  setSectionSettingsDraft: import("react").Dispatch<
    import("react").SetStateAction<DemoExamSectionSetting | null>
  >;
  hasActiveAttempt: (productName: string) => boolean;
  getManagedExamPlan: (
    productId: string,
    examSet?: string,
    mappedPartIds?: readonly string[],
  ) => ExamPlan;
  selectedDocumentPartId: string;
  setSelectedDocumentPartId: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  setPendingExamFile: import("react").Dispatch<
    import("react").SetStateAction<File | null>
  >;
  pendingExamFile: File | null;
  saveExamDocument: (examVersionId?: string) => Promise<string | void>;
  examDocuments: DemoExamDocument[];
  setExamDocuments: (
    next:
      | DemoExamDocument[]
      | ((current: DemoExamDocument[]) => DemoExamDocument[]),
  ) => void;
  setExamSets: (
    next: DemoExamSet[] | ((current: DemoExamSet[]) => DemoExamSet[]),
  ) => void;
  setProducts: (
    next: DemoProduct[] | ((current: DemoProduct[]) => DemoProduct[]),
  ) => void;
  logAction: (
    action: string,
    target: string,
    notice?: "success" | "info" | "none",
  ) => void;
  answerKeyProductId: string;
  selectedTgatPartIndex: number;
  tgatQuestionRanges: { id: string; start: number; end: number }[];
  isTgat3Product: boolean;
  tgat3Rules: TGAT3AnswerRule[];
  answerKeyQuestionNumberOffset: number;
  answerKeyPlan: ExamPlan;
  answerEntryLocked: boolean;
  setTgat3Rules: (
    next:
      | TGAT3AnswerRule[]
      | ((current: TGAT3AnswerRule[]) => TGAT3AnswerRule[]),
  ) => void;
  setAnswerKey: (next: string[] | ((current: string[]) => string[])) => void;
  setAnswerScoringRules: (
    next:
      | DemoAnswerScoringRule[]
      | ((current: DemoAnswerScoringRule[]) => DemoAnswerScoringRule[]),
  ) => void;
  setReviewedAnswers: (
    next:
      | Record<string, boolean>
      | ((current: Record<string, boolean>) => Record<string, boolean>),
  ) => void;
  answerKey: string[];
  reviewedAnswers: Record<string, boolean>;
  answerScoringRules: DemoAnswerScoringRule[];
  showPartialScoreColumn: boolean;
  answerKeySetName: string;
  admins: DemoAdmin[];
  canAddVersion: boolean;
  canEditVersion: boolean;
  canReviewVersion: boolean;
  canPublishVersion: boolean;
  activeRole: string;
};

const initialTrialPartSettings: DemoExamSectionSetting = {
  id: "", title: "", questionCount: 0, questionStart: 1,
  durationMinutes: DEFAULT_TRIAL_EXAM_DURATION_MINUTES,
  choiceCount: 4, scoreMaximum: 100, responseMode: "single",
};

export default function WebBAdminContentScreen({ model }: { model: WebBAdminContentScreenModel }) {
  const trialEditor = useContext(TrialExamEditorContext);
  if (model.activeScreen === "trial-exams" && trialEditor?.creation) {
    return (
      <AdminTrialExamDraftFields {...trialEditor.creation} editor={WebBAdminContentEditor} model={model}
        onCancel={() => trialEditor.setCreation(null)} />
    );
  }
  return <WebBAdminContentEditor model={model} />;
}

function WebBAdminContentEditor({ model, draft }: { model: WebBAdminContentScreenModel; draft?: TrialDraftEditor }) {
  const [draftSettings, setDraftSettings] = useState<DemoExamSectionSetting | null>(null);
  const [draftPdf, setDraftPdf] = useState<File | null>(null);
  const [draftAnswerKey, setDraftAnswerKey] = useState<string[]>([]);
  const [draftScoring, setDraftScoring] = useState<DemoAnswerScoringRule[]>([]);
  const [draftReviewed, setDraftReviewed] = useState<Record<string, boolean>>({});
  const {
    activeScreen,
    embedded,
    selectedExamProduct: savedProduct,
    selectedExamSet: savedSet,
    sectionSettingsDraft: savedPartSettings,
    settingsParts: savedParts,
    settingsPartId: savedPartId,
    setSelectedLiveSettingsPartId,
    saveSectionSettings,
    setSectionSettingsDraft: setSavedPartSettings,
    hasActiveAttempt,
    getManagedExamPlan,
    selectedDocumentPartId,
    setSelectedDocumentPartId,
    setPendingExamFile: setSavedPendingPdf,
    pendingExamFile: savedPendingPdf,
    saveExamDocument,
    examDocuments,
    setExamDocuments,
    setExamSets,
    setProducts,
    logAction,
    answerKeyProductId: savedAnswerProductId,
    selectedTgatPartIndex,
    tgatQuestionRanges,
    isTgat3Product: savedIsTgat3Product,
    tgat3Rules,
    answerKeyQuestionNumberOffset,
    answerKeyPlan: savedAnswerPlan,
    answerEntryLocked: savedAnswerEntryLocked,
    setTgat3Rules,
    setAnswerKey: setSavedAnswerKey,
    setAnswerScoringRules: setSavedScoring,
    setReviewedAnswers: setSavedReviewed,
    answerKey: savedAnswerKey,
    reviewedAnswers: savedReviewed,
    answerScoringRules: savedScoring,
    answerKeySetName,
    admins,
    canAddVersion,
    canEditVersion,
    canPublishVersion,
    canReviewVersion,
    activeRole,
  } = model;
  const selectedExamProduct = draft ? null : savedProduct;
  const selectedExamSet = draft ? null : savedSet;
  const sectionSettingsDraft = draft ? draftSettings ?? initialTrialPartSettings : savedPartSettings;
  const settingsParts = draft ? [] : savedParts;
  const settingsPartId = draft ? "" : savedPartId;
  const pendingExamFile = draft ? draftPdf : savedPendingPdf;
  const setPendingExamFile = draft ? setDraftPdf : setSavedPendingPdf;
  const updateSectionSettingsDraft = draft ? setDraftSettings : setSavedPartSettings;
  const updateAnswerKey = draft ? setDraftAnswerKey : setSavedAnswerKey;
  const updateAnswerScoringRules = draft ? setDraftScoring : setSavedScoring;
  const setReviewedAnswers = draft ? setDraftReviewed : setSavedReviewed;
  const answerKey = draft ? draftAnswerKey : savedAnswerKey;
  const reviewedAnswers = draft ? draftReviewed : savedReviewed;
  const answerScoringRules = draft ? draftScoring : savedScoring;
  const permissions = useContext(WebBAdminPermissionsContext);
  const roleKey = useContext(WebBAdminRoleKeyContext);
  const canSaveDraftContent = roleKey === "super-admin" || permissions.exams?.publish === true;
  const answerEntryLocked = draft ? draft.saving || !canSaveDraftContent : savedAnswerEntryLocked;
  const isTgat3Product = !draft && savedIsTgat3Product;
  const answerKeyProductId = draft ? "" : savedAnswerProductId;
  const draftPart = draftSettings ?? initialTrialPartSettings;
  const answerKeyPlan: ExamPlan = draft ? {
    sourceSet: draft.name, hasSuppliedExam: false,
    questionCount: draftPart.questionCount, durationMinutes: draftPart.durationMinutes,
    sections: [{
      id: "", title: "", questionStart: draftPart.questionStart ?? 1, answerIndexStart: 0,
      questionCount: draftPart.questionCount, durationMinutes: draftPart.durationMinutes,
      choiceCount: draftPart.choiceCount, examPdf: "", solutionPdf: "",
    }],
  } : savedAnswerPlan;

  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [showTrialVersionEditor, setShowTrialVersionEditor] = useState(false);
  const [livePartDefinitions, setLivePartDefinitions] = useState<Awaited<ReturnType<typeof fetchAdminExamPartsApi>>>([]);
  const [liveVersions, setLiveVersions] = useState<Awaited<ReturnType<typeof refreshExamVersions>>>([]);
  const [liveVersionsLoading, setLiveVersionsLoading] = useState(false);
  const [livePartsError, setLivePartsError] = useState("");
  const [liveVersionsError, setLiveVersionsError] = useState("");
  const versionScope = JSON.stringify([selectedExamSet?.id, selectedExamProduct?.id]);
  const [versionDiagnostics, setVersionDiagnostics] = useState<{ scope: string; warnings: ExamVersionWarning[] } | null>(null);
  const versionWarnings = versionDiagnostics?.scope === versionScope ? versionDiagnostics.warnings : [];
  const activeVersionWarnings = versionWarnings.filter((warning) => warning.isActive);
  const [pdfInputKey, setPdfInputKey] = useState(0);
  const partScope = `${selectedExamSet?.id ?? ""}:${settingsPartId ?? ""}`;
  const waitingForPartSettings = isLiveWebbAdmin() && Boolean(selectedExamSet?.id && settingsPartId)
    && sectionSettingsDraft?.id !== settingsPartId;
  const [savingAnswers, setSavingAnswers] = useState(false);
  const trialProduct = activeScreen === "trial-exams" ? selectedExamProduct : null;
  const trialOfferId = trialProduct?.offerId;
  const trialTitle = trialProduct ? getTrialDisplayTitle(trialProduct.name, trialProduct.examSetName) : "";
  const editableTrialOfferId = isLiveWebbAdmin() && trialProduct?.offerStatus !== "RETIRED" &&
    (roleKey === "super-admin" || permissions.exams?.edit === true) ? trialOfferId : undefined;
  const [trialNameDraft, setTrialNameDraft] = useState<{ offerId: string; value: string } | null>(null);
  const [trialPartEdit, setTrialPartEdit] = useState<{ scope: string } | null>(null);
  const trialName = trialNameDraft?.offerId === trialOfferId ? trialNameDraft?.value ?? trialTitle : trialTitle;
  const trialRename = editableTrialOfferId && trialName.trim() !== trialTitle
    ? { offerId: editableTrialOfferId, name: trialName.trim() }
    : null;
  const shouldSavePart = !trialRename || Boolean(pendingExamFile) || trialPartEdit?.scope === partScope;
  const saveBlocked = savingAnswers || trialRename?.name === "" ||
    (shouldSavePart && (answerEntryLocked || waitingForPartSettings || !sectionSettingsDraft));

  function markTrialPartEdited() {
    if (activeScreen === "trial-exams") setTrialPartEdit({ scope: partScope });
  }
  const setSectionSettingsDraft: WebBAdminContentScreenModel["setSectionSettingsDraft"] = (next) => {
    markTrialPartEdited();
    updateSectionSettingsDraft(next);
  };
  const setAnswerKey: WebBAdminContentScreenModel["setAnswerKey"] = (next) => {
    markTrialPartEdited();
    updateAnswerKey(next);
  };
  const setAnswerScoringRules: WebBAdminContentScreenModel["setAnswerScoringRules"] = (next) => {
    markTrialPartEdited();
    updateAnswerScoringRules(next);
  };
  const [partSaveStatus, setPartSaveStatus] = useState<{ scope: string; state: "draft" | "published" | "error"; reason: string } | null>(null);
  const saveStatus = partSaveStatus?.scope === partScope ? partSaveStatus : null;
  const draftSavedLabel = `บันทึกฉบับร่าง${sectionSettingsDraft?.id === settingsPartId ? ` ${sectionSettingsDraft.title}` : ""}แล้ว`;
  const [savedDraftPdf, setSavedDraftPdf] = useState<{ scope: string; url: string } | null>(null);
  const draftPdfUrl = savedDraftPdf?.scope === partScope ? savedDraftPdf.url : "";
  if (useInputsChanged(selectedExamSet?.id, settingsPartId, partScope)) {
    setPartSaveStatus(null);
    setSavedDraftPdf(null);
  }
  useEffect(() => {
    let active = true;

    if (isLiveWebbAdmin() && selectedExamSet?.id && settingsPartId) {
      void fetchAdminExamContentStatusApi(selectedExamSet.id, settingsPartId)
        .then((value) => {
          if (!active) return;
          setSavedDraftPdf({ scope: partScope, url: value.draftPdfUrl });
          setPartSaveStatus(value.hasDraft ? { scope: partScope, state: "draft", reason: value.reason } : value.published ? { scope: partScope, state: "published", reason: "" } : null);
        })
        .catch(() => { if (active) setPartSaveStatus({ scope: partScope, state: "error", reason: "โหลดสถานะพาร์ทไม่สำเร็จ กรุณาโหลดหน้าใหม่" }); });
    }
    return () => { active = false; };
  }, [selectedExamSet?.id, settingsPartId, partScope]);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryModalDraft, setCategoryModalDraft] = useState<NonNullable<DemoExamSectionSetting["categories"]>>([]);
  const [profileDraft, setProfileDraft] = useState<ExamScoringProfile>("authored");
  const [categoryScoringDraft, setCategoryScoringDraft] = useState(false);
  const [categoryAssignmentDraft, setCategoryAssignmentDraft] = useState<Array<string | undefined>>([]);
  const [categoryRange, setCategoryRange] = useState({ start: "", end: "", categoryId: "" });
  const [categoryError, setCategoryError] = useState("");
  const [categoryTargetQuestionIndex, setCategoryTargetQuestionIndex] = useState<number | null>(null);
  const selectedSetPlan = selectedExamProduct && selectedExamSet
    ? getManagedExamPlan(selectedExamProduct.id, selectedExamSet.name, selectedExamSet.sectionIds)
    : null;
  const liveUploadParts = useMemo(() => {
    if (!selectedExamProduct) return [];
    const required = new Set((selectedExamProduct.requiredPartIds || []).map((id) => id.trim().toLocaleLowerCase()));
    return livePartDefinitions
      .filter((part) => required.has(part.id.toLocaleLowerCase()) || required.has(part.code.toLocaleLowerCase()))
      .sort((left, right) => left.position - right.position);
  }, [livePartDefinitions, selectedExamProduct]);
  const selectedLivePartId = liveUploadParts.some((part) => part.id === selectedDocumentPartId)
    ? selectedDocumentPartId
    : liveUploadParts.length === 1 ? liveUploadParts[0].id : "";
  const livePdfDrafts = useMemo(() => {
    const requiredIds = new Set(liveUploadParts.map((part) => part.id.toLocaleLowerCase()));
    return liveVersions.filter((version) => {
      const parts = version.manifest.parts || [];
      return version.manifest.status === "draft" && parts.length === requiredIds.size &&
        parts.every((part) => part.contentMode === "pdf") &&
        parts.every((part) => requiredIds.has(part.partId.toLocaleLowerCase()));
    });
  }, [liveUploadParts, liveVersions]);
  const selectedLiveVersion = liveVersions.find((version) => version.manifest.examVersionId === selectedVersionId) || null;
  const currentPartId = livePartDefinitions.find((part) => part.id === settingsPartId || part.code === settingsPartId)?.id || settingsPartId;
  const currentPartArtifact = selectedLiveVersion?.manifest.artifacts.find((artifact) => artifact.partId === currentPartId);
  const selectedVersionStatusLabel = selectedLiveVersion
    ? {
        draft: "Draft · ยังไม่เผยแพร่",
        review: "รอตรวจ",
        published: "เผยแพร่",
        retired: "เลิกใช้",
      }[selectedLiveVersion.manifest.status]
    : "";
  const [trialPreviewOpen, setTrialPreviewOpen] = useState(false);
  function openTrialPreview() {
    if (selectedExamSet) setTrialPreviewOpen(true);
  }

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
  const validSelection = Boolean(isProductInSet && selectedExamSet && !selectedExamSet.id.includes(":"));
  if (useInputsChanged(selectedExamSet?.id, selectedExamProduct?.id, validSelection, activeScreen)) {
    setLivePartsError("");
    setLiveVersionsError(selectedExamSet && selectedExamProduct && !selectedExamSet.id.includes(":") && !isProductInSet
      ? "Product และ Exam Set ที่เลือกไม่มีความสัมพันธ์ใน WebB Catalog" : "");
    setLiveVersionsLoading(validSelection);
    setVersionDiagnostics(null);
    setSelectedVersionId("");
    setLiveVersions([]);
  }
  if (useInputsChanged(selectedExamSet?.id, selectedExamSet?.parts, validSelection)) {
    setLivePartDefinitions(validSelection && selectedExamSet?.parts ? selectedExamSet.parts.map((part) => ({
      ...part, examSetId: selectedExamSet.id, settings: part.settings ?? null,
    })) : []);
  }
  const boundSetId = selectedExamSet?.id;
  const boundProductId = selectedExamProduct?.id;
  const hasCatalogParts = Boolean(selectedExamSet?.parts?.length);
  useEffect(() => {
    if (!validSelection || !boundSetId || !boundProductId) return;
    let active = true;
    if (!hasCatalogParts) {
      void fetchAdminExamPartsApi(boundSetId).then((parts) => {
        if (active) setLivePartDefinitions(parts);
      }).catch((error) => {
        if (active) setLivePartsError(error instanceof Error ? error.message : "โหลดพาร์ทจาก WebB API ไม่สำเร็จ");
      });
    }
    void refreshExamVersionList(boundSetId, boundProductId).then(({ versions, invalidVersions: invalid }) => {
      if (active) {
        setLiveVersions(versions);
        setVersionDiagnostics({ scope: versionScope, warnings: invalid });
        const reversed = [...versions].reverse();
        const newestInvalidRevision = Math.max(0, ...invalid.map((row) => row.revision));
        const newestValidRevision = Math.max(0, ...versions.map((row) => row.revision));
        const preferredDraft = newestInvalidRevision >= newestValidRevision ? undefined : activeScreen === "trial-exams"
          ? reversed[0]
          : reversed.find((v) => v.manifest.status === "draft" && v.manifest.parts?.some((p) => p.contentMode === "pdf")) ||
            reversed.find((v) => v.manifest.status === "draft") ||
            reversed[0];
        if (preferredDraft) {
          setSelectedVersionId(preferredDraft.manifest.examVersionId);
          if (boundProductId === "tgat3" && preferredDraft.content?.tgat3Rules?.length) {
            setTgat3Rules([...preferredDraft.content.tgat3Rules]);
          }
        }
      }
    }).catch((error) => {
      if (active) setLiveVersionsError(error instanceof Error ? error.message : "โหลด Draft Version จาก WebB API ไม่สำเร็จ");
    }).finally(() => {
      if (active) setLiveVersionsLoading(false);
    });
    return () => { active = false; };
  }, [boundSetId, boundProductId, validSelection, hasCatalogParts, activeScreen, versionScope, setTgat3Rules]);

  useEffect(() => {
    if (!selectedDocumentPartId || !liveUploadParts.some((part) => part.id === selectedDocumentPartId)) {
      setSelectedDocumentPartId(liveUploadParts.length === 1 ? liveUploadParts[0].id : "");
    }
  }, [liveUploadParts, selectedDocumentPartId, setSelectedDocumentPartId]);

  async function publishSelectedVersion(document?: DemoExamDocument) {
    try {
      if (!canPublishVersion || answerEntryLocked) throw new Error("บทบาทนี้ไม่มีสิทธิ์เผยแพร่ Version ในขณะนี้");
      if (!selectedExamProduct || !selectedExamSet || !selectedVersionId) throw new Error("เลือก Draft Version ของ Exam Set ก่อนเผยแพร่");
      const record = getExamVersion(selectedVersionId);
      if (!record || record.productId !== selectedExamProduct.id || record.manifest.examSetId !== selectedExamSet.id) {
        throw new Error("Version ไม่ตรงกับ Product และ Exam Set ที่เลือก");
      }
      if (document?.artifactRef && !record.manifest.artifacts.some((artifact) => artifact.id === document.artifactRef?.id)) {
        throw new Error("ไฟล์นี้ยังไม่ได้ผูกกับ Draft Version ที่เลือก");
      }
      if (document && document.examVersionId !== selectedVersionId) {
        throw new Error("ไฟล์นี้ผูกกับ Exam Version อื่น กรุณาเลือก Version ที่ตรงกัน");
      }
      const expectedParts = selectedSetPlan?.sections.map((section) => section.id) ?? [];
      const published = await publishExamVersionRecord(selectedVersionId, new IndexedDbExamArtifactStorage(), expectedParts);
      const artifactIds = new Set(published.manifest.artifacts.map((artifact) => artifact.id));
      const legacySetA = selectedExamSet.id === `${selectedExamProduct.id}:A` && selectedExamSet.name === "A";
      setExamDocuments((current) => current.map((item) => item.productId === selectedExamProduct.id &&
        (item.examSetId === selectedExamSet.id || (!item.examSetId && legacySetA && item.examSet === selectedExamSet.name)) &&
        item.examVersionId === selectedVersionId &&
        item.artifactRef && artifactIds.has(item.artifactRef.id) ? { ...item, status: "เผยแพร่" } : item));
      setExamSets((current) => current.map((item) => item.id === selectedExamSet.id ? { ...item, contentStatus: "เผยแพร่" } : item));
      setProducts((current) => current.map((item) =>
        item.id === selectedExamProduct.id &&
          (!item.examSetId || item.examSetId === selectedExamSet.id) &&
          (!selectedExamProduct.offerId || !item.offerId || item.offerId === selectedExamProduct.offerId)
          ? { ...item, contentStatus: "เผยแพร่" }
          : item,
      ));
      logAction("เผยแพร่ Exam Version", `${selectedExamProduct.name} · ${published.manifest.versionLabel}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "เผยแพร่ Exam Version ไม่สำเร็จ");
    }
  }

  function handleDocumentPublication(document: DemoExamDocument) {
    if (document.status !== "เผยแพร่") { void publishSelectedVersion(document); return; }
    setExamDocuments((current) => current.map((item) => item.id === document.id ? { ...item, status: "รอตรวจ" } : item));
    if (!document.trial) {
      const legacySetA = !document.examSetId && document.examSet === "A" && document.productId;
      const hasPublishedDocument = examDocuments.some((item) => item.id !== document.id && item.productId === document.productId &&
        (document.examSetId ? item.examSetId === document.examSetId : Boolean(legacySetA && !item.examSetId && item.examSet === document.examSet)) &&
        !item.trial && item.status === "เผยแพร่");
      setExamSets((current) => current.map((item) => (document.examSetId
        ? item.id === document.examSetId
        : Boolean(legacySetA && item.id === `${document.productId}:A`))
        ? { ...item, contentStatus: hasPublishedDocument ? "เผยแพร่" : "รอตรวจ" } : item));
      setProducts((current) => current.map((item) => item.id === document.productId
        ? { ...item, contentStatus: hasPublishedDocument ? "เผยแพร่" : "รอตรวจ" } : item));
    }
    logAction("พักไฟล์ข้อสอบ", `${document.productName} · ${document.name}`);
  }

  async function previewPdfDocument(document: DemoExamDocument) {
    if (document.url) {
      window.open(document.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (document.examVersionId && document.artifactRef?.id) {
      const url = buildAdminArtifactPreviewUrl(document.examVersionId, document.artifactRef.id);
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    if (document.artifactRef) {
      try {
        const blob = await new IndexedDbExamArtifactStorage().read(document.artifactRef);
        if (blob) {
          const objectUrl = URL.createObjectURL(blob);
          window.open(objectUrl, "_blank", "noopener,noreferrer");
          return;
        }
      } catch (err) {
        console.error("Preview failed from IndexedDb", err);
      }
    }
    toast.info(`เปิดดูตัวอย่างไฟล์ ${document.name}`);
  }

  const selectedProductSection = answerKeyPlan.sections.find((section) =>
    section.id.toLocaleLowerCase() === selectedExamProduct?.id.toLocaleLowerCase(),
  );
  const maxAllowedQuestions = sectionSettingsDraft?.questionCount || selectedProductSection?.questionCount || 0;

  const handleAddAnswerItem = () => {
    if (maxAllowedQuestions > 0 && answerKey.length >= maxAllowedQuestions) {
      toast.warning(`เพิ่มได้สูงสุด ${maxAllowedQuestions} ข้อ ตามจำนวนข้อที่ตั้งค่าไว้`);
      return;
    }
    const nextIndex = answerKey.length;
    const defaultMode = (sectionSettingsDraft?.responseMode || "single") as DemoAnswerScoringRule["responseType"];
    setAnswerKey((prev) => [...prev, isLiveWebbAdmin() ? "" : "1"]);
    setAnswerScoringRules((prev) => [
      ...prev,
      {
        responseType: defaultMode,
        maxScore: 1,
        partialScore: 0,
      },
    ]);
    if (isTgat3Product) {
      const nextNum = tgat3Rules.length > 0 ? Math.max(...tgat3Rules.map((r) => r.questionNumber)) + 1 : nextIndex + 1;
      setTgat3Rules((prev) => [
        ...prev,
        {
          id: `q_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          questionNumber: nextNum,
          choiceCount: answerKeyPlan.sections[0]?.choiceCount || 4,
          partId: "part1",
          partTitle: "1. การสร้างคุณค่าและนวัตกรรม",
          responseType: "single",
          maxScore: 1.0,
          singleCorrectChoice: "1",
        },
      ]);
    }
    setReviewedAnswers((prev) => ({
      ...prev,
      [nextIndex]: false,
    }));
    toast.success(`เพิ่มเฉลยข้อที่ ${nextIndex + 1} แล้ว`);
  };

  const handleDeleteAnswerItem = (indexToDelete: number) => {
    setAnswerKey((prev) => prev.filter((_, idx) => idx !== indexToDelete));
    setAnswerScoringRules((prev) => prev.filter((_, idx) => idx !== indexToDelete));
    setReviewedAnswers((prev) => {
      const next: Record<string, boolean> = {};
      Object.entries(prev).forEach(([key, val]) => {
        const num = Number(key);
        if (num < indexToDelete) next[num] = val;
        else if (num > indexToDelete) next[num - 1] = val;
      });
      return next;
    });
    toast.info(`ลบเฉลยข้อที่ ${indexToDelete + 1} แล้ว`);
  };

  const handleDeleteAllAnswers = () => {
    if (answerEntryLocked) return;
    if (isTgat3Product) {
      if (tgat3Rules.length === 0 && answerKey.length === 0) return;
      const count = tgat3Rules.length || answerKey.length;
      if (!window.confirm(`ต้องการลบเฉลยทั้งหมด ${count} ข้อหรือไม่?`)) return;
      setTgat3Rules([]);
      setAnswerKey([]);
      setAnswerScoringRules([]);
      setReviewedAnswers({});
      toast.info("ลบเฉลยทั้งหมดแล้ว");
      return;
    }
    if (answerKey.length === 0) return;
    if (!window.confirm(`ต้องการลบเฉลยทั้งหมด ${answerKey.length} ข้อหรือไม่?`)) return;
    setAnswerKey([]);
    setAnswerScoringRules([]);
    setReviewedAnswers({});
    toast.info("ลบเฉลยทั้งหมดแล้ว");
  };

  const collectTgat3Answers = () => toAuthoredPdfAnswers(tgat3Rules, answerScoringRules.map((rule) => rule.categoryId));

  const saveAndActivateLivePart = async (options?: { answers?: AdminExamPartAnswer[]; pdf?: File | null }) => {
    if (!selectedExamSet?.id || !settingsPartId || sectionSettingsDraft?.id !== settingsPartId) throw new Error("เลือกชุดสอบและพาร์ทก่อนบันทึก");
    const selectedPdf = options?.pdf === undefined ? pendingExamFile : options.pdf;
    const draft = sectionSettingsDraft;
    const previous = await fetchAdminExamPartSettingsApi(selectedExamSet.id, settingsPartId);
    const savedAnswers = previous?.answers ?? [];
    const answers = options?.answers ?? (isTgat3Product ? collectTgat3Answers() : answerKey.length
      ? answerKey.map((value, index) => ({
          value: String(value),
          score: typeof answerScoringRules[index]?.maxScore === "number"
            ? answerScoringRules[index].maxScore
            : savedAnswers[index]?.score ?? 1,
          type: answerScoringRules[index]?.responseType || savedAnswers[index]?.type || draft.responseMode,
          categoryId: answerScoringRules[index] ? answerScoringRules[index].categoryId : savedAnswers[index]?.categoryId,
        }))
      : savedAnswers);
    const questionCount = draft.questionCount || previous?.questionCount || answers.length;
    const saved = await saveAndActivateAdminExamContentApi(selectedExamSet.id, settingsPartId, {
      questionCount,
      questionStart: draft.questionStart ?? previous?.questionStart ?? 0,
      durationMinutes: draft.durationMinutes || previous?.durationMinutes || 0,
      choiceCount: draft.choiceCount || previous?.choiceCount || 0,
      scoreMaximum: draft.scoreMaximum || previous?.scoreMaximum || 0,
      responseMode: (draft.responseMode || previous?.responseMode || "single") as "single" | "multiple" | "linked",
      categories: draft.categories ?? previous?.categories ?? [],
      scoringProfile: draft.scoringProfile ?? previous?.scoringProfile,
      categoryScoring: draft.categoryScoring ?? previous?.categoryScoring,
      hideMultipleAnswerLabels: draft.hideMultipleAnswerLabels ?? previous?.hideMultipleAnswerLabels,
      answers,
    }, selectedPdf);
    setPendingExamFile(null);
    setPdfInputKey((value) => value + 1);
    setPartSaveStatus(saved.state === "draft"
      ? { scope: partScope, state: "draft", reason: saved.partReason }
      : { scope: partScope, state: "published", reason: "" });
    window.dispatchEvent(new Event("webb-content-saved"));
    if (saved.state === "draft") {
      if (selectedPdf) {
        setSavedDraftPdf({
          scope: partScope,
          url: `/api/webb/admin/exam-sets/${encodeURIComponent(selectedExamSet.id)}/content-save?${new URLSearchParams({ pdfPartId: settingsPartId })}`,
        });
      }
      return saved;
    }
    setSavedDraftPdf((current) => current?.scope === partScope ? null : current);
    if (selectedExamProduct?.id) {
      try {
        const { versions, invalidVersions } = await refreshExamVersionList(selectedExamSet.id, selectedExamProduct.id, saved.versionId);
        setVersionDiagnostics({ scope: versionScope, warnings: invalidVersions });
        const savedVersion = versions.find((version) => version.manifest.examVersionId === saved.versionId);
        if (!savedVersion) {
          setLiveVersionsError("บันทึกแล้ว แต่โหลด Version กลับมาไม่พบ กรุณาลองโหลดรายการใหม่");
          return saved;
        }
        const shouldRetainPdf = Boolean(selectedPdf || selectedLiveVersion?.manifest.artifacts.length);
        if (shouldRetainPdf && savedVersion.manifest.artifacts.length === 0) {
          setLiveVersions(versions);
          setLiveVersionsError("บันทึกแล้ว แต่ไม่พบ PDF ใน Version ที่อ่านกลับมา กรุณาตรวจสอบรายการ PDF");
          return saved;
        }
        setLiveVersions(versions);
        setSelectedVersionId(saved.versionId);
        setLiveVersionsError("");
        void fetchAdminExamPartsApi(selectedExamSet.id).then((parts) => {
          setLivePartDefinitions(parts);
        }).catch(() => {});
      } catch (error) {
        setLiveVersionsError(error instanceof Error ? error.message : "โหลด Version หลังบันทึกไม่สำเร็จ");
      }
    }
    return saved;
  };

  const showSaveResult = (saved: Awaited<ReturnType<typeof saveAndActivateLivePart>>) => {
    if (saved.state === "draft") {
      toast.info(draftSavedLabel);
    } else toast.success("บันทึกและปรับใช้ข้อสอบแล้ว");
  };

  const saveExistingPartSettings = async () => {
    if (!isLiveWebbAdmin()) return saveSectionSettings();
    try {
      showSaveResult(await saveAndActivateLivePart());
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "บันทึกข้อสอบไม่สำเร็จ");
      return false;
    }
  };

  function getAnswersToSave() {
    const answersToSave = isTgat3Product ? collectTgat3Answers() : answerKey.map((value, index) => ({
      value: String(value),
      score: typeof answerScoringRules[index]?.maxScore === "number" ? answerScoringRules[index].maxScore : 1,
      type: answerScoringRules[index]?.responseType || "single",
      ...(answerScoringRules[index]?.categoryId ? { categoryId: answerScoringRules[index].categoryId } : {}),
    }));
    const categoriesToSave = sectionSettingsDraft?.categories || [];
    if (categoriesToSave.length > 0) {
      const normalizedNames = categoriesToSave.map((category) => category.name.trim().toLocaleLowerCase());
      if (normalizedNames.some((name) => !name)) {
        throw new Error("กรอกชื่อหมวดคะแนนให้ครบก่อนบันทึกเฉลย");
      }
      if (new Set(normalizedNames).size !== normalizedNames.length) {
        throw new Error("ชื่อหมวดคะแนนต้องไม่ซ้ำกัน");
      }
    }
    return answersToSave;
  }

  async function saveNewTrial() {
    if (!draft || draft.saving) return;
    let settings: AdminExamPartSettings | null = null;
    if (draftSettings || draftPdf || draftAnswerKey.length > 0) {
      try {
        const { id, title, ...fields } = draftPart;
        const answers = getAnswersToSave();
        if (answers.length > fields.questionCount) {
          toast.warn("จำนวนเฉลยมากกว่าจำนวนข้อที่ตั้งไว้");
          return;
        }
        settings = validateAdminExamPartSettings({ ...fields, answers });
        if (!settings) {
          toast.warn("ตรวจจำนวนข้อ เลขเริ่มต้น จำนวนตัวเลือก และคะแนนเต็มก่อนบันทึก");
          return;
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "บันทึกเฉลยไม่สำเร็จ");
        return;
      }
    }

    const content = settings;
    await draft.onSave(async (saved) => {
      if (!content) return;
      const firstPart = saved.parts[0];
      if (!firstPart) throw new Error("ไม่พบพาร์ทของชุดทดลองที่บันทึก");
      await saveAndActivateAdminExamContentApi(saved.examSetId, firstPart.id, content, draftPdf);
      window.dispatchEvent(new Event("webb-content-saved"));
    });
  }

  const saveExamPart = async () => {
    if (isLiveWebbAdmin()) {
      const productMatchesSet = isProductBoundToExamSet(selectedExamProduct, selectedExamSet);
      const partBelongsToSet = Boolean(
        selectedExamSet?.parts?.some((part) => part.id === settingsPartId),
      );
      if (!productMatchesSet || !partBelongsToSet) {
        throw new Error("เลือก Product, Exam Set และ Part ที่สัมพันธ์กันก่อนบันทึกเฉลย");
      }
    }
    const answersToSave = getAnswersToSave();
    if (isLiveWebbAdmin() && selectedExamSet?.id && settingsPartId) {
      const saved = await saveAndActivateLivePart({ answers: answersToSave, pdf: pendingExamFile });
      showSaveResult(saved);
    }
    if (!isLiveWebbAdmin()) setAnswerKey([...answerKey]);
    logAction("บันทึกเฉลย", `${selectedExamProduct?.name || "TGAT1"} ชุด ${answerKeySetName}`, "none");
    if (!isLiveWebbAdmin()) toast.success("บันทึกเฉลยและเกณฑ์คะแนนแล้ว");
  };

  const handleSaveAnswers = async () => {
    if (saveBlocked) return;
    setSavingAnswers(true);
    let partSaved = false;
    try {
      if (shouldSavePart) {
        await saveExamPart();
        partSaved = true;
        setTrialPartEdit((current) => current === trialPartEdit ? null : current);
      }
      if (trialRename) {
        const { data } = await renameAdminTrialExamApi(trialRename.offerId, trialRename.name);
        window.dispatchEvent(new CustomEvent(trialExamRenamedEvent, { detail: data }));
        setTrialNameDraft((current) => current === trialNameDraft ? null : current);
        toast.success("บันทึกชื่อชุดทดลองแล้ว");
      }
    } catch (error) {
      const failure = error instanceof Error ? error.message : "กรุณาลองใหม่";
      toast.error(partSaved ? `บันทึกเนื้อหาข้อสอบแล้ว · ${failure}` : failure);
    } finally {
      setSavingAnswers(false);
    }
  };

  const settingsPart = selectedExamSet?.parts?.find((part) => part.id === settingsPartId);
  const settingsForDisplay = sectionSettingsDraft ?? (
    isLiveWebbAdmin() && settingsPart
      ? {
        id: settingsPart.id, title: settingsPart.title, questionCount: 0, questionStart: 1,
        durationMinutes: selectedExamSet?.usesTgatDuration ? (selectedExamSet.durationMinutes ?? 0) : 0,
        choiceCount: 4, scoreMaximum: 0, responseMode: "single",
      }
      : null
  );
  const categorySettings = sectionSettingsDraft || settingsForDisplay;
  const categoryQuestionStart = categorySettings?.questionStart ?? 1;
  const categoryQuestionCount = Math.min(categorySettings?.questionCount ?? 0, isTgat3Product ? tgat3Rules.length : answerKey.length);
  const categoryAssignmentCounts = new Map<string, number>();
  for (const categoryId of categoryAssignmentDraft) {
    if (categoryId) categoryAssignmentCounts.set(categoryId, (categoryAssignmentCounts.get(categoryId) ?? 0) + 1);
  }
  const categoryScoringIssue = sectionSettingsDraft?.categoryScoring ? describeCategoryScoringIssue({
    ...sectionSettingsDraft,
    questionStart: categoryQuestionStart,
    responseMode: sectionSettingsDraft.responseMode as AdminExamPartSettings["responseMode"],
    answers: isTgat3Product ? collectTgat3Answers() : answerKey.map((value, index) => ({
      value, score: answerScoringRules[index]?.maxScore ?? 1, categoryId: answerScoringRules[index]?.categoryId,
    })),
  }) : null;
  const categoryOptions = [
    { value: "", label: (categorySettings?.categories || []).length ? "เลือกหมวด" : "ยังไม่มีหมวด" },
    ...(categorySettings?.categories || []).map((category) => ({ value: category.id, label: category.name })),
    { value: MANAGE_SCORE_CATEGORIES, label: "จัดการหมวด…" },
  ];

  function openCategoryManager(targetQuestionIndex: number | null = null) {
    if (!categorySettings) return;
    setCategoryTargetQuestionIndex(targetQuestionIndex);
    setCategoryModalDraft((categorySettings.categories || []).map((category) => ({ ...category })));
    setProfileDraft(categorySettings.scoringProfile ?? "authored");
    setCategoryScoringDraft(categorySettings.categoryScoring === true);
    setCategoryAssignmentDraft(Array.from({ length: categoryQuestionCount }, (_, index) => answerScoringRules[index]?.categoryId));
    setCategoryRange({ start: "", end: "", categoryId: "" });
    setCategoryError("");
    setCategoryModalOpen(true);
  }

  function assignCategoryRange() {
    const start = Number(categoryRange.start);
    const end = Number(categoryRange.end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < categoryQuestionStart || end < start ||
      end >= categoryQuestionStart + categoryAssignmentDraft.length) {
      setCategoryError("ระบุช่วงเลขข้อที่มีเฉลยในพาร์ทนี้");
      return;
    }
    if (!categoryModalDraft.some((category) => category.id === categoryRange.categoryId && category.name.trim())) {
      setCategoryError("เลือกหมวดคะแนนสำหรับช่วงข้อ");
      return;
    }
    setCategoryAssignmentDraft((current) => current.map((id, index) =>
      index + categoryQuestionStart >= start && index + categoryQuestionStart <= end ? categoryRange.categoryId : id,
    ));
    setCategoryError("");
  }

  function applyCategoryManager() {
    if (!categorySettings) return;
    const categories = categoryModalDraft.map((category, index) => ({
      ...category,
      name: category.name.trim(),
      position: index + 1,
    }));
    if (categories.some((category) => !category.name)) {
      setCategoryError("กรอกชื่อหมวดคะแนนให้ครบก่อนบันทึก");
      return;
    }
    const names = categories.map((category) => category.name.toLocaleLowerCase());
    if (new Set(names).size !== names.length) {
      setCategoryError("ชื่อหมวดคะแนนต้องไม่ซ้ำกัน");
      return;
    }
    if (categories.some(({ maxScore }) => maxScore !== undefined && (!Number.isFinite(maxScore) || maxScore <= 0 || maxScore > 100_000))) {
      setCategoryError("คะแนนเต็มหมวดต้องมากกว่า 0 และไม่เกิน 100,000");
      return;
    }
    const previousIds = new Set((categorySettings.categories || []).map((category) => category.id));
    const newlyAdded = categories.filter((category) => !previousIds.has(category.id));
    const latestAdded = newlyAdded[newlyAdded.length - 1];
    const validIds = new Set(categories.map((category) => category.id));
    setSectionSettingsDraft({ ...categorySettings, categories, scoringProfile: profileDraft, categoryScoring: categoryScoringDraft });
    const assignments = categoryAssignmentDraft.map((id) => id && validIds.has(id) ? id : undefined);
    const targetIndex = categoryTargetQuestionIndex ?? (categoryScoringDraft ? -1 : assignments.findIndex((id) => !id));
    if (latestAdded && targetIndex >= 0 && targetIndex < assignments.length &&
      categoryAssignmentDraft[targetIndex] === answerScoringRules[targetIndex]?.categoryId) {
      assignments[targetIndex] = latestAdded.id;
    }
    setAnswerScoringRules((current) => current.map((rule, index) => {
      const categoryId = index < assignments.length ? assignments[index] : rule.categoryId;
      return { ...rule, categoryId: categoryId && validIds.has(categoryId) ? categoryId : undefined };
    }));
    setCategoryTargetQuestionIndex(null);
    setCategoryModalOpen(false);
  }

  function chooseAnswerCategory(categoryId: string, update: (id: string | undefined) => void, questionIndex: number) {
    if (categoryId === MANAGE_SCORE_CATEGORIES) {
      openCategoryManager(questionIndex);
      return;
    }
    update(categoryId || undefined);
  }
  const usesCombinedSave = ["trial-exams", "real-exams", "exam-management"].includes(activeScreen);
  const contentSaveLabel = usesCombinedSave ? "บันทึกทั้งหมด" : "บันทึกเฉลย";
  const contentSaveButton = (
    <Button disabled={saveBlocked} onClick={handleSaveAnswers}>
      {contentSaveLabel}
    </Button>
  );
  const answerToolbar = (
    <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
      <Button variant="outline" onClick={() => openCategoryManager()} disabled={!categorySettings || answerEntryLocked} className="inline-flex items-center gap-1.5">
        <LuTags aria-hidden="true" className="size-4" /> จัดการหมวด
      </Button>

      <Button onClick={handleAddAnswerItem} disabled={answerEntryLocked || (maxAllowedQuestions > 0 && answerKey.length >= maxAllowedQuestions)} className="inline-flex items-center gap-1.5" title={maxAllowedQuestions > 0 ? `เพิ่มเฉลยได้ถึง ${maxAllowedQuestions} ข้อตามจำนวนข้อของพาร์ท` : "เพิ่มเฉลยรายข้อ"}>
        <LuPlus className="size-4" aria-hidden="true" />เพิ่มเฉลยรายข้อ
      </Button>
      <Button variant="outline" onClick={handleDeleteAllAnswers} disabled={answerEntryLocked || answerKey.length === 0} className="inline-flex items-center gap-1.5 border-rose-200 text-rose-600" title="ลบเฉลยทั้งหมด" aria-label="ลบเฉลยทั้งหมด">
        <LuTrash2 className="size-4" aria-hidden="true" />ลบทั้งหมด
      </Button>
      {!usesCombinedSave && contentSaveButton}
    </div>
  );
  const usesSetDuration = activeScreen === "trial-exams" || selectedExamSet?.usesTgatDuration;
  const previewButton = sectionSettingsDraft && (
    <button
      type="button"
      disabled={Boolean(draft)}
      onClick={openTrialPreview}
      aria-label="Preview ข้อสอบ"
      title={draft ? "บันทึกชุดทดลองก่อนเปิด Preview" : "พรีวิวข้อสอบชุดนี้ตามโครงสร้างและ PDF จริง"}
      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <LuEye aria-hidden="true" className="size-4" />
      Preview ข้อสอบ
    </button>
  );
  const partPicker = isLiveWebbAdmin() && settingsParts.length > 1 && (
    <label className="mt-3 grid max-w-xl gap-1 text-xs font-semibold">
      พาร์ท / วิชาที่กำลังตั้งค่า
      <AdminSelect
        value={settingsPartId}
        onChange={(value) => { setPendingExamFile(null); setPdfInputKey((key) => key + 1); setSelectedLiveSettingsPartId(value); }}
        ariaLabel="เลือกพาร์ทหรือวิชาที่จะตั้งค่า"
        options={settingsParts.map((part) => ({ value: part.id, label: activeScreen === "trial-exams" ? part.title : `${part.code} · ${part.title}` }))}
      />
    </label>
  );
  const partSettingsFields = sectionSettingsDraft && (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:contents">
        <label className="grid gap-1 text-xs font-semibold">
          จำนวนข้อ
          <WebBAdminInput
            disabled={Boolean(draft && answerEntryLocked)}
            type="number"
            min="1"
            value={sectionSettingsDraft.questionCount}
            onChange={(event) =>
              setSectionSettingsDraft({
                ...sectionSettingsDraft,
                questionCount: Number(event.target.value),
              })
            }
            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          เริ่มเลขข้อสอบที่
          <WebBAdminInput
            disabled={Boolean(draft && answerEntryLocked)}
            type="number"
            min="1"
            value={sectionSettingsDraft.questionStart}
            onChange={(event) => setSectionSettingsDraft({
              ...sectionSettingsDraft,
              questionStart: Number(event.target.value),
            })}
            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
          />
        </label>
        {!usesSetDuration && <label className="grid gap-1 text-xs font-semibold">
          เวลาสอบ (นาที)
          <WebBAdminInput
            disabled={Boolean(draft && answerEntryLocked)}
            type="number"
            min="1"
            value={sectionSettingsDraft.durationMinutes}
            onChange={(event) =>
              setSectionSettingsDraft({
                ...sectionSettingsDraft,
                durationMinutes: Number(event.target.value),
              })
            }
            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
          />
        </label>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:contents">
        <label className="grid gap-1 text-xs font-semibold">
          จำนวนตัวเลือก
          <small className="font-normal text-slate-500">
            ค่าเริ่มต้น{" "}
            4{" "}
            ตัวเลือก · เพิ่มได้สูงสุด 10
          </small>
          <AdminSelect
            disabled={Boolean(draft && answerEntryLocked)}
            value={String(sectionSettingsDraft.choiceCount)}
            onChange={(value) =>
              setSectionSettingsDraft({
                ...sectionSettingsDraft,
                choiceCount: Number(value),
              })
            }
            ariaLabel="จำนวนตัวเลือกของพาร์ท"
            options={Array.from(
              {
                length:
                  11 -
                  4,
              },
              (_, index) => {
                const count =
                  4 + index;
                return {
                  value: String(count),
                  label: `${count} ตัวเลือก`,
                };
              },
            )}
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          คะแนนเต็ม
          <WebBAdminInput
            disabled={Boolean(draft && answerEntryLocked)}
            type="number"
            min="1"
            value={sectionSettingsDraft.scoreMaximum}
            onChange={(event) =>
              setSectionSettingsDraft({
                ...sectionSettingsDraft,
                scoreMaximum: Number(event.target.value),
              })
            }
            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
          />
        </label>
      </div>
    </>
  );

  const changeTrialName = editableTrialOfferId && !savingAnswers
    ? (value: string) => setTrialNameDraft({ offerId: editableTrialOfferId, value })
    : undefined;
  const resetTrialName = changeTrialName ? () => setTrialNameDraft(null) : undefined;

  return (
    <Section
      id="content"
      title={activeScreen === "trial-exams" ? "" : "คลังข้อสอบและเฉลยคำตอบ"}
      detail={
        activeScreen === "trial-exams"
          ? undefined
          : "จัดการไฟล์ข้อสอบ เวอร์ชัน และเฉลยคำตอบที่ใช้ตรวจคะแนนก่อนบันทึกใช้กับนักเรียน"
      }
    >
      <div
        className={
          embedded ? "flex-1 min-h-0 flex flex-col h-full" : "space-y-4"
        }
      >
        {isLiveWebbAdmin() && liveVersionsLoading && (
          <p role="status" className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">กำลังโหลด Exam Versions จาก WebB API…</p>
        )}
        {isLiveWebbAdmin() && liveVersionsError && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">โหลด Exam Versions ไม่สำเร็จ: {liveVersionsError}</p>
        )}
        {isLiveWebbAdmin() && activeVersionWarnings.length > 0 && (
          <div role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p className="font-semibold">เวอร์ชันที่ใช้งานตรวจสอบไม่ผ่าน</p>
            {activeVersionWarnings.map(({ id, revision, reason }) => <p key={id}>Revision {revision} · {reason}</p>)}
          </div>
        )}
        {isLiveWebbAdmin() && !liveVersionsLoading && !liveVersionsError && selectedExamSet && selectedExamProduct && liveVersions.length === 0 && activeVersionWarnings.length === 0 && (
          <p role="status" className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
            {versionWarnings.length > 0 ? "ยังไม่มีเวอร์ชันที่ผ่านการตรวจสอบในชุดข้อสอบนี้" : "ยังไม่มี Exam Versions ในชุดข้อสอบนี้"}
          </p>
        )}
        {(draft || (trialProduct && selectedExamSet && selectedSetPlan && editableTrialOfferId)) && (
          <div>
            <Button type="button" variant="outline" disabled={Boolean(draft)} onClick={() => setShowTrialVersionEditor((open) => !open)}>
              {showTrialVersionEditor ? "ปิดตัวแก้ไขโจทย์ Structured" : "จัดการโจทย์ Structured"}
            </Button>
            {showTrialVersionEditor && trialProduct && selectedExamSet && selectedSetPlan && (trialProduct.offerStatus === "ACTIVE" ? (
              <p className="mt-2 text-sm text-slate-600">ปิดใช้งานหน้าบ้านก่อนแก้โจทย์ Structured ในฉบับร่าง</p>
            ) : (
              <AdminExamVersionPanel key={selectedExamSet.id}
                product={trialProduct} set={selectedExamSet} plan={selectedSetPlan} documents={examDocuments}
                answerKey={answerKey} scoring={answerScoringRules} tgat3Rules={tgat3Rules}
                admins={admins} activeRole={activeRole} canAdd={canAddVersion} canEdit={canEditVersion}
                canReview={canReviewVersion} canPublish={canPublishVersion} selectedVersionId={selectedVersionId}
                onSelectVersion={setSelectedVersionId} onPublish={publishSelectedVersion}
              />
            ))}
          </div>
        )}
        {selectedExamProduct && !embedded && activeScreen !== "trial-exams" && (
          <WebBAdminClientReference
            productId={selectedExamProduct.id}
            examSet={selectedExamSet?.name || ""}
            trial={activeScreen === "trial-exams"}
            section="content"
            liveProduct={selectedExamProduct}
            liveSet={selectedExamSet}
          />
        )}
        {!embedded && (trialProduct || draft ? (
          <AdminTrialExamEditorPanel
            description="บันทึกชื่อชุดทดลอง การตั้งค่า เฉลย และไฟล์ PDF ที่เลือกพร้อมกัน"
            name={draft ? draft.name : trialName}
            onNameChange={draft ? draft.onNameChange : changeTrialName}
            onNameReset={resetTrialName}
            nameInvalid={trialRename?.name === ""}
            nameRequired={Boolean(draft)}
            saving={draft?.saving ?? savingAnswers}
            lockFields={draft?.saving}
            saveDisabled={draft ? !draft.name.trim() : saveBlocked}
            onSave={draft ? () => void saveNewTrial() : () => void handleSaveAnswers()}
            actions={<>
              {draft && <Button type="button" variant="outline" onClick={draft.onCancel}>กลับรายการ</Button>}
              {previewButton}
            </>}
            beforeName={draft ? undefined : partPicker}
            settings={partSettingsFields}
          >
            {draft?.error && <p role="alert" className="mt-2 text-sm text-red-700">{draft.error}</p>}
          </AdminTrialExamEditorPanel>
        ) : sectionSettingsDraft && (
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">{activeScreen === "trial-exams" ? "คลังข้อสอบและเฉลยคำตอบ" : `ตั้งค่าโครงสร้าง ${sectionSettingsDraft.title}`}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {usesCombinedSave
                    ? "บันทึกการตั้งค่า เฉลย และไฟล์ PDF ที่เลือกของพาร์ทนี้พร้อมกัน"
                    : "ใช้ปุ่มด้านบนบันทึกโครงสร้าง · PDF และเฉลยบันทึกในส่วนของตัวเอง"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewButton}
                {usesCombinedSave ? contentSaveButton : (
                  <Button disabled={waitingForPartSettings || savingAnswers} onClick={saveExistingPartSettings}>บันทึกการตั้งค่า</Button>
                )}
              </div>
            </div>
            {partPicker}
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-5">{partSettingsFields}</div>
          </Panel>
        ))}
        {!embedded &&
          selectedExamProduct &&
          hasActiveAttempt(selectedExamProduct.name) && (
            <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              มีผู้เข้าสอบอยู่ ·
              ล็อกการแก้เฉลยและเผยแพร่ชั่วคราวสำหรับผู้ดูแลทั่วไป · Super Admin
              ยังแก้เฉลยรายข้อได้
            </p>
          )}
        <div
          className={
            embedded
              ? activeScreen === "trial-exams" ? "flex-1 min-h-0 flex flex-col gap-5 overflow-y-auto" : "flex-1 min-h-0 flex flex-col lg:flex-row gap-5 overflow-hidden"
              : activeScreen === "trial-exams"
                ? "grid gap-4 xl:grid-cols-[0.8fr_1.2fr]"
                : "grid gap-4 xl:grid-cols-[1.1fr_.9fr]"
          }
        >
          {embedded && (
            <div
              className={`w-full ${activeScreen === "trial-exams" ? "lg:w-full xl:w-full h-auto" : "lg:w-[400px] xl:w-[420px] h-full overflow-y-auto"} shrink-0 space-y-4 pr-1.5`}
            >
              {settingsForDisplay && (
                <Panel>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold">
                        {activeScreen === "trial-exams"
                          ? "คลังข้อสอบและเฉลยคำตอบ"
                          : `ตั้งค่าโครงสร้าง ${settingsForDisplay.title}`}
                      </h3>

                    </div>
                    {usesCombinedSave && (
                      <div className="flex items-center gap-2">
                        {activeScreen === "trial-exams" && <button
                          type="button"
                          onClick={openTrialPreview}
                          aria-label="Preview ข้อสอบ"
                          title="Preview PDF ข้อสอบของ Part นี้"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        ><LuEye aria-hidden="true" className="size-4" />Preview ข้อสอบ</button>}
                        {contentSaveButton}
                      </div>
                    )}
                  </div>
                  {isLiveWebbAdmin() && settingsParts.length > 1 && (
                    embedded ? (
                      <div className="mt-3 flex items-center gap-2 text-xs">

                      </div>
                    ) : (
                      <label className="mt-3 grid gap-1 text-xs font-semibold">
                        พาร์ท / วิชาที่กำลังตั้งค่า
                        <AdminSelect
                          value={settingsPartId}
                          onChange={(value) => { setPendingExamFile(null); setPdfInputKey((key) => key + 1); setSelectedLiveSettingsPartId(value); }}
                          ariaLabel="เลือกพาร์ทหรือวิชาที่จะตั้งค่า"
                          options={settingsParts.map((part) => ({ value: part.id, label: activeScreen === "trial-exams" ? part.title : `${part.code} · ${part.title}` }))}
                        />
                      </label>
                    )
                  )}
                  <div className={`mt-4 grid grid-cols-1 gap-3 ${trialProduct ? "lg:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))] lg:items-end" : "lg:grid-cols-4"}`}>
                    {trialProduct && <AdminTrialExamNameField
                      value={trialName} onChange={changeTrialName} onReset={resetTrialName}
                      onCommit={changeTrialName ? () => void handleSaveAnswers() : undefined}
                      invalid={trialRename?.name === ""}
                    />}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:contents">
                      <label className="grid gap-1 text-xs font-semibold">
                        จำนวนข้อ
                        <WebBAdminInput
                          type="number"
                          min="1"
                          value={settingsForDisplay.questionCount || ""}
                          onChange={(event) =>
                            setSectionSettingsDraft({
                              ...settingsForDisplay,
                              questionCount: Number(event.target.value),
                            })
                          }
                          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-semibold">
                        เริ่มเลขข้อสอบที่
                        <WebBAdminInput
                          type="number"
                          min="1"
                          value={settingsForDisplay.questionStart || ""}
                          onChange={(event) => setSectionSettingsDraft({
                            ...settingsForDisplay,
                            questionStart: Number(event.target.value),
                          })}
                          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
                        />
                      </label>
                      {!usesSetDuration && <label className="grid gap-1 text-xs font-semibold">
                        เวลาสอบ (นาที)
                        <WebBAdminInput
                          type="number"
                          min="1"
                          value={settingsForDisplay.durationMinutes || ""}
                          onChange={(event) =>
                            setSectionSettingsDraft({
                              ...settingsForDisplay,
                              durationMinutes: Number(event.target.value),
                            })
                          }
                          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
                        />
                      </label>}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:contents">
                      <label className="grid gap-1 text-xs font-semibold">
                        จำนวนตัวเลือก
                        <AdminSelect
                          value={String(settingsForDisplay.choiceCount || "")}
                          onChange={(value) =>
                            setSectionSettingsDraft({
                              ...settingsForDisplay,
                              choiceCount: Number(value),
                            })
                          }
                          ariaLabel="จำนวนตัวเลือกของพาร์ท"
                          options={Array.from(
                            {
                              length:
                                11 -
                                4,
                            },
                            (_, index) => {
                              const count =
                                4 + index;
                              return {
                                value: String(count),
                                label: `${count} ตัวเลือก`,
                              };
                            },
                          )}
                        />
                      </label>
                      <label className="grid gap-1 text-xs font-semibold">
                        คะแนนเต็ม
                        <WebBAdminInput
                          type="number"
                          min="1"
                          value={settingsForDisplay.scoreMaximum || ""}
                          onChange={(event) =>
                            setSectionSettingsDraft({
                              ...settingsForDisplay,
                              scoreMaximum: Number(event.target.value),
                            })
                          }
                          className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
                        />
                      </label>
                    </div>
                  </div>
                </Panel>
              )}

              {selectedExamProduct &&
                hasActiveAttempt(selectedExamProduct.name) && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                    มีผู้เข้าสอบอยู่ ·
                    ล็อกการแก้เฉลยและเผยแพร่ชั่วคราวสำหรับผู้ดูแลทั่วไป · Super
                    Admin ยังแก้เฉลยรายข้อได้
                  </p>
                )}

              {(embedded || !isLiveWebbAdmin()) && (activeScreen !== "trial-exams" || embedded) && (
                <Panel>
                  <div
                    className={`mt-2 grid gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 ${activeScreen === "trial-exams" ? "p-2" : "gap-3 p-4"}`}
                  >
                    <div>
                      <b className="text-sm">
                        {activeScreen === "trial-exams"
                          ? "เพิ่มเอกสารข้อสอบ PDF"
                          : `ชุด ${selectedExamSet?.name || "ไม่พบชุด"} · เพิ่มเอกสารข้อสอบ PDF`}
                      </b>
                      <p className="mt-1 text-xs text-slate-500">
                        {usesCombinedSave
                          ? `เลือกไฟล์ PDF แล้วกด “${contentSaveLabel}”`
                          : "เลือกไฟล์ PDF เพื่ออัปโหลดเอกสาร"}
                      </p>
                    </div>
                    <label className="grid gap-2 rounded-lg bg-white p-3 text-sm">
                      <span className="font-semibold">
                        เลือกไฟล์ PDF ข้อสอบ
                      </span>
                      <WebBAdminInput
                        key={pdfInputKey}
                        type="file"
                        accept="application/pdf,.pdf"
                        disabled={savingAnswers}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          if (
                            file.type !== "application/pdf" &&
                            !file.name.toLowerCase().endsWith(".pdf")
                          ) {
                            toast.error("รองรับเฉพาะไฟล์ PDF");
                            event.target.value = "";
                            return;
                          }
                          setPendingExamFile(file);
                          toast.info(`เลือกไฟล์ ${file.name} แล้ว`);
                        }}
                        className="max-w-full text-xs"
                      />
                      {pendingExamFile && (
                        <small className="text-emerald-700">
                          พร้อมบันทึก: {pendingExamFile.name} ·{" "}
                          {(pendingExamFile.size / 1024).toFixed(0)} KB
                        </small>
                      )}
                    </label>

                    {isLiveWebbAdmin() && (selectedLiveVersion || draftPdfUrl) && (
                      <div className="space-y-2 " aria-label="ไฟล์ PDF ที่อ่านกลับจาก API">
                        {draftPdfUrl ? (
                          <a className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-center text-xs font-semibold text-indigo-700 hover:bg-indigo-50" href={draftPdfUrl} target="_blank" rel="noopener noreferrer">เปิดดู PDF ฉบับร่าง</a>
                        ) : !currentPartArtifact || !selectedLiveVersion ? (
                          <p role="status" className="rounded-lg px-3 py-2 text-xs text-slate-600">พาร์ทนี้ยังไม่มี PDF ที่บันทึกสำเร็จ</p>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg text-xs">
                            <a className="shrink-0 w-full rounded-lg border border-slate-300 text-center px-3 py-2 font-semibold text-indigo-700 hover:bg-indigo-50" href={buildAdminArtifactPreviewUrl(selectedLiveVersion.manifest.examVersionId, currentPartArtifact.id)} target="_blank" rel="noopener noreferrer">เปิดดู PDF</a>
                          </div>
                        )}
                      </div>
                    )}
                    {!isLiveWebbAdmin() && examDocuments.filter(
                      (document) =>
                        document.productId === selectedExamProduct?.id &&
                        document.examSet === selectedExamSet?.name &&
                        Boolean(document.trial) ===
                        (activeScreen === "trial-exams"),
                    ).length > 0 && (
                        <div className="space-y-2 border-t border-slate-200 pt-3">
                          <b className="text-xs text-slate-600">เอกสารในรายการ</b>
                          {examDocuments
                            .filter(
                              (document) =>
                                document.productId === selectedExamProduct?.id &&
                                document.examSet === selectedExamSet?.name &&
                                Boolean(document.trial) ===
                                (activeScreen === "trial-exams"),
                            )
                            .map((document) => (
                              <div
                                key={document.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-sm"
                              >
                                <div className="min-w-0">
                                  <b className="block truncate">
                                    {document.name}
                                  </b>
                                  <small className="text-slate-500">
                                    {document.trial
                                      ? document.productName
                                      : `${document.productName} · ชุด ${document.examSet}`}
                                    {document.sectionTitle
                                      ? ` · ${document.sectionTitle}`
                                      : ""}{" "}
                                    · {(document.size / 1024).toFixed(0)} KB ·{" "}
                                    {document.addedAt}
                                  </small>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button variant="outline" onClick={() => void previewPdfDocument(document)}>เปิดดู PDF</Button>
                                  <Badge
                                    tone={
                                      document.status === "เผยแพร่"
                                        ? "green"
                                        : "amber"
                                    }
                                  >
                                    {document.status}
                                  </Badge>
                                  <Button
                                    variant={
                                      document.status === "เผยแพร่"
                                        ? "outline"
                                        : "primary"
                                    }
                                    onClick={() => handleDocumentPublication(document)}
                                  >
                                    {document.status === "เผยแพร่"
                                      ? "พักเผยแพร่"
                                      : "เผยแพร่"}
                                  </Button>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                  </div>
                </Panel>
              )}

              {!usesCombinedSave && !isLiveWebbAdmin() && <div className="pt-2">
                <Button
                  className="w-full py-3 text-sm font-bold shadow-sm"
                  disabled={waitingForPartSettings || savingAnswers}
                  onClick={async () => {
                    const productSetBound = Boolean(
                      selectedExamProduct && selectedExamSet &&
                      isProductBoundToExamSet(selectedExamProduct, selectedExamSet) &&
                      (activeScreen !== "trial-exams" || selectedExamProduct.examSetId === selectedExamSet.id),
                    );
                    if (pendingExamFile && !productSetBound) {
                      toast.error("เลือก Product และ Exam Set ที่สัมพันธ์กันก่อนบันทึก PDF");
                      return;
                    }
                    if (isLiveWebbAdmin()) {
                      try {
                        showSaveResult(await saveAndActivateLivePart({ pdf: pendingExamFile }));
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "บันทึกข้อสอบไม่สำเร็จ");
                      }
                      return;
                    }
                    if (!(await saveSectionSettings(!pendingExamFile))) return;
                    if (pendingExamFile) {
                      const versionId = await saveExamDocument(selectedVersionId || undefined);
                      if (versionId) {
                        setSelectedVersionId(versionId);
                        if (isLiveWebbAdmin() && selectedExamSet && selectedExamProduct) {
                          try {
                            setLiveVersions(await refreshExamVersions(selectedExamSet.id, selectedExamProduct.id));
                          } catch (error) {
                            setLiveVersionsError(error instanceof Error ? error.message : "โหลด Version หลังบันทึก PDF ไม่สำเร็จ");
                          }
                        }
                      }
                    }
                  }}
                >
                  {pendingExamFile
                    ? "บันทึกโครงสร้างและ PDF"
                    : "บันทึกโครงสร้าง"}
                </Button>
              </div>}
            </div>
          )}
          {!embedded && (
            <Panel>
              <div
                className={`mt-4 grid gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 ${activeScreen === "trial-exams" ? "p-2" : "gap-3 p-4"}`}
              >
                <div>
                  <b className="text-sm">
                    {activeScreen === "trial-exams"
                      ? "เพิ่มเอกสารข้อสอบ PDF"
                      : `ชุด ${selectedExamSet?.name || "ไม่พบชุด"} · เพิ่มเอกสารข้อสอบ PDF`}
                  </b>
                  <p className="mt-1 text-xs text-slate-500">
                    เลือกไฟล์ PDF เพื่ออัปโหลดเอกสาร
                  </p>
                </div>
                <label className="grid gap-2 rounded-lg bg-white p-3 text-sm">
                  <span className="font-semibold">เลือกไฟล์ PDF ข้อสอบ</span>
                  <WebBAdminInput
                    key={pdfInputKey}
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={savingAnswers || Boolean(draft && answerEntryLocked)}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      if (
                        file.type !== "application/pdf" &&
                        !file.name.toLowerCase().endsWith(".pdf")
                      ) {
                        toast.error("รองรับเฉพาะไฟล์ PDF");
                        event.target.value = "";
                        return;
                      }
                      setPendingExamFile(file);
                      toast.info(`เลือกไฟล์ ${file.name} แล้ว`);
                    }}
                    className="max-w-full text-xs"
                  />
                  {pendingExamFile && (
                    <small className="text-emerald-700">
                      พร้อมบันทึก: {pendingExamFile.name} ·{" "}
                      {(pendingExamFile.size / 1024).toFixed(0)} KB
                    </small>
                  )}
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">

                  {!usesCombinedSave && <Button
                    disabled={!pendingExamFile || waitingForPartSettings || savingAnswers}
                    onClick={async () => {
                      if (isLiveWebbAdmin()) {
                        try {
                          showSaveResult(await saveAndActivateLivePart({ pdf: pendingExamFile }));
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : "บันทึก PDF ไม่สำเร็จ");
                        }
                        return;
                      }
                      const versionId = await saveExamDocument(selectedVersionId);
                      if (!versionId) return;
                      setSelectedVersionId(versionId);
                      if (!isLiveWebbAdmin() || !selectedExamSet || !selectedExamProduct) return;
                      const savedVersion = getExamVersion(versionId);
                      if (savedVersion) {
                        setLiveVersions((current) => {
                          const exists = current.some((version) => version.manifest.examVersionId === versionId);
                          return exists
                            ? current.map((version) => version.manifest.examVersionId === versionId ? savedVersion : version)
                            : [...current, savedVersion];
                        });
                        setLiveVersionsError("");
                        return;
                      }
                      try {
                        setLiveVersions(await refreshExamVersions(selectedExamSet.id, selectedExamProduct.id));
                        setLiveVersionsError("");
                      } catch (error) {
                        setLiveVersionsError(error instanceof Error ? error.message : "โหลด Version หลังบันทึก PDF ไม่สำเร็จ");
                      }
                    }}
                  >
                    บันทึก PDF
                  </Button>}
                </div>
                {isLiveWebbAdmin() && selectedLiveVersion && (
                  <div className="space-y-2 border-t border-slate-200 pt-3" aria-label="ไฟล์ PDF ที่อ่านกลับจาก API">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <b className="text-slate-700">{activeScreen === "trial-exams" ? "PDF ในชุดทดลอง" : `PDF ใน Version ที่เลือก · ${selectedVersionStatusLabel}`}</b>
                      <span className="text-slate-500">อ่านกลับจาก WebB API · {currentPartArtifact ? 1 : 0} ไฟล์</span>
                    </div>
                    {!currentPartArtifact ? (
                      <p role="status" className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">พาร์ทนี้ยังไม่มี PDF ที่บันทึกสำเร็จ</p>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-xs">
                        <a className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 font-semibold text-indigo-700 hover:bg-indigo-50" href={buildAdminArtifactPreviewUrl(selectedLiveVersion.manifest.examVersionId, currentPartArtifact.id)} target="_blank" rel="noopener noreferrer">เปิดดู PDF</a>
                      </div>
                    )}
                  </div>
                )}
                {!isLiveWebbAdmin() && examDocuments.filter(
                  (document) =>
                    document.productId === selectedExamProduct?.id &&
                    document.examSet === selectedExamSet?.name &&
                    Boolean(document.trial) ===
                    (activeScreen === "trial-exams"),
                ).length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <b className="text-xs text-slate-600">เอกสารในรายการ</b>
                      {examDocuments
                        .filter(
                          (document) =>
                            document.productId === selectedExamProduct?.id &&
                            document.examSet === selectedExamSet?.name &&
                            Boolean(document.trial) ===
                            (activeScreen === "trial-exams"),
                        )
                        .map((document) => (
                          <div
                            key={document.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-sm"
                          >
                            <div className="min-w-0">
                              <b className="block truncate">{document.name}</b>
                              <small className="text-slate-500">
                                {document.trial
                                  ? document.productName
                                  : `${document.productName} · ชุด ${document.examSet}`}
                                {document.sectionTitle
                                  ? ` · ${document.sectionTitle}`
                                  : ""}{" "}
                                · {(document.size / 1024).toFixed(0)} KB ·{" "}
                                {document.addedAt}
                              </small>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button variant="outline" onClick={() => void previewPdfDocument(document)}>เปิดดู PDF</Button>
                              <Badge
                                tone={
                                  document.status === "เผยแพร่"
                                    ? "green"
                                    : "amber"
                                }
                              >
                                {document.status}
                              </Badge>
                              <Button
                                variant={
                                  document.status === "เผยแพร่"
                                    ? "outline"
                                    : "primary"
                                }
                                onClick={() => handleDocumentPublication(document)}
                              >
                                {document.status === "เผยแพร่"
                                  ? "พักเผยแพร่"
                                  : "เผยแพร่"}
                              </Button>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
              </div>
            </Panel>
          )}
          <div
            className={
              embedded
                ? "flex-1 min-w-0 h-full overflow-hidden flex flex-col"
                : "min-w-0"
            }
          >
            <Panel
              className={
                embedded ? "h-full flex flex-col min-h-0 overflow-hidden" : ""
              }
            >
              <div className="shrink-0 flex flex-col gap-3 border-b border-slate-100 pb-3">
                <div className="min-w-0 w-full">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="font-bold">
                      {activeScreen === "trial-exams"
                        ? "เฉลยรายข้อ"
                        : `เฉลยรายข้อ ชุด ${selectedExamSet?.name || "ไม่พบชุด"}`}
                    </h3>
                    {(waitingForPartSettings || savingAnswers) ? (
                      <p role="status" className="text-right text-xs font-semibold text-slate-600">
                        {savingAnswers ? "กำลังบันทึก…" : "รอข้อมูลพาร์ทให้พร้อมก่อนบันทึก"}
                      </p>
                    ) : isLiveWebbAdmin() && activeScreen !== "trial-exams" && saveStatus && <p role="status" className={`shrink-0 text-right text-xs font-semibold ${saveStatus.state === "error" || saveStatus.reason ? "text-amber-700" : "text-emerald-700"}`}>
                      {saveStatus.state === "draft" ? [draftSavedLabel, saveStatus.reason].filter(Boolean).join(" · ")
                        : saveStatus.state === "published" ? "เผยแพร่แล้ว" : saveStatus.reason}
                    </p>}
                  </div>

                </div>

                {categoryScoringIssue && <p role="status" className="text-xs font-semibold text-amber-800">{categoryScoringIssue}</p>}
                {isTgat3Product && answerToolbar}
              </div>

              <div
                className={
                  embedded ? "flex-1 min-h-0 overflow-y-auto mt-3 pr-1" : "pt-2"
                }
              >
                {isTgat3Product ? (
                  <div>
                    <WebBTGAT3AnswerKeyManager
                      key={`${selectedExamSet?.id ?? ""}:${settingsPartId}`}
                      rules={tgat3Rules}
                      categoryOptions={categoryOptions}
                      categoryIds={Object.fromEntries(tgat3Rules.map((rule, index) => [rule.id, answerScoringRules[index]?.categoryId || ""]))}
                      onCategoryChange={(ruleId, categoryId) => {
                        const ruleIndex = tgat3Rules.findIndex((rule) => rule.id === ruleId);
                        if (ruleIndex < 0) return;
                        setAnswerScoringRules((current) => current.map((rule, index) => index === ruleIndex
                          ? { ...rule, categoryId } : rule));
                      }}
                      onManageCategories={openCategoryManager}
                      questionNumberOffset={answerKeyQuestionNumberOffset}
                      choiceCount={answerKeyPlan.sections[0]?.choiceCount || 4}
                      disabled={answerEntryLocked}
                      onChange={(newRules) => {
                        setTgat3Rules(
                          newRules.map((rule) => ({
                            ...rule,
                            choiceCount:
                              answerKeyPlan.sections[0]?.choiceCount || 4,
                          })),
                        );
                        const nextAnswers = newRules.map((rule) => toAuthoredPdfAnswer(rule).value);
                        setAnswerKey(nextAnswers);
                        setAnswerScoringRules((current) => newRules.map((r) => {
                          const oldIndex = tgat3Rules.findIndex((oldRule) => oldRule.id === r.id);
                          return {
                            responseType: (r.responseType === "weighted"
                              ? "single"
                              : r.responseType) as DemoAnswerScoringRule["responseType"],
                            maxScore: r.maxScore,
                            partialScore:
                              r.responseType === "multiple" ? 0.25 : 0,
                            ...(oldIndex >= 0 && current[oldIndex]?.categoryId
                              ? { categoryId: current[oldIndex].categoryId }
                              : {}),
                          };
                        }));
                        const nextReviewed: Record<string, boolean> = {};
                        newRules.forEach((r, idx) => {
                          nextReviewed[String(idx)] = !!r.isReviewed;
                        });
                        setReviewedAnswers(nextReviewed);
                      }}
                    />
                  </div>
                ) : (
                  <>

                    <WebBAdminTable
                      toolbar={answerToolbar}
                      toolbarBeforeSearch
                      compactToolbar
                      rows={answerKey.map((answer, index) => ({
                        answer,
                        index,
                        question: {
                          ...getExamQuestionDetails(answerKeyPlan, index),
                          questionNumber:
                            getExamQuestionDetails(answerKeyPlan, index)
                              .questionNumber + (isLiveWebbAdmin() ? 0 : answerKeyQuestionNumberOffset),
                        },
                        section: answerKeyPlan.sections.find(
                          (item) =>
                            index >= item.answerIndexStart &&
                            index < item.answerIndexStart + item.questionCount,
                        ),
                      }))}
                      getSearchText={(row) =>
                        [
                          row.question.questionNumber,
                          row.section?.title,
                          row.answer,
                          answerScoringRules[row.index]?.responseType,
                        ].join(" ")
                      }
                      ariaLabel="ตารางเฉลยรายข้อ"
                      pageSize={20}
                      emptyMessage="ยังไม่มีเฉลยในชุดนี้"
                      searchPlaceholder="ค้นหาข้อหรือคำตอบ"
                    >
                      {(pageAnswers) => (
                        <div className="w-full min-w-0">
                          <table className="w-full table-fixed text-left">
                            <colgroup>
                              <col className="w-[10%]" />
                              <col className="w-[30%]" />
                              <col className="w-[23%]" />
                              <col className="w-[22%]" />
                              <col className="w-[15%]" />
                            </colgroup>
                            <thead>
                              <tr>
                                {[
                                  activeScreen === "trial-exams" ? "ข้อ" : "พาร์ท / ข้อ",
                                  "หมวดคะแนน",
                                  "รูปแบบตอบ",
                                  "เฉลย",
                                  "จัดการ",
                                ].map((x) => (
                                  <th className={`${th} whitespace-normal px-2 py-2`} key={x}>
                                    {x}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {pageAnswers.map(
                                ({ answer, index: i, question, section }) => {
                                  const rule = answerScoringRules[i] || {
                                    responseType: "single" as const,
                                    maxScore: 1,
                                    partialScore: 0,
                                  };
                                  const isTgat3 =
                                    answerKeyProductId === "tgat3" ||
                                    section?.id === "tgat3";
                                  const responseDetails =
                                    getExamResponseDetails(answerKeyPlan, i);
                                  const updateRule = (
                                    change: Partial<DemoAnswerScoringRule>,
                                  ) => {
                                    setAnswerScoringRules((current) =>
                                      current.map((currentRule, index) =>
                                        index === i
                                          ? { ...currentRule, ...change }
                                          : currentRule,
                                      ),
                                    );
                                    setReviewedAnswers((current) => ({
                                      ...current,
                                      [i]: false,
                                    }));
                                  };
                                  return (
                                    <tr key={i}>
                                      <td className={`${td} min-w-0 px-2 py-2`}>
                                        {section && activeScreen !== "trial-exams" && (
                                          <small className="mb-1 block text-[10px] text-slate-500">
                                            {section.id.toUpperCase()}
                                          </small>
                                        )}
                                        {question.questionNumber}
                                      </td>
                                      <td className={`${td} min-w-0 px-2 py-2`}>
                                        <AdminSelect value={rule.categoryId || ""} disabled={answerEntryLocked}
                                          onChange={(categoryId) => chooseAnswerCategory(categoryId, (nextId) => updateRule({ categoryId: nextId }), i)}
                                          ariaLabel={`หมวดคะแนนข้อ ${question.questionNumber}`}
                                          options={categoryOptions}
                                          className="w-full min-w-0 text-xs" />
                                      </td>
                                      <td className={`${td} min-w-0 px-2 py-2`}>
                                        <AdminSelect
                                          value={rule.responseType}
                                          disabled={answerEntryLocked}
                                          onChange={(val) => {
                                            updateRule({
                                              responseType: val as DemoAnswerScoringRule["responseType"],
                                              partialScore: val === "multiple" ? 0.25 : 0,
                                            });
                                          }}
                                          ariaLabel={`รูปแบบตอบข้อ ${question.questionNumber}`}
                                          options={adminExamResponseModes.map(({ value, label }) => ({
                                            value,
                                            label: value === "single" ? "คำตอบเดี่ยว" : value === "multiple" ? "เลือกหลายคำตอบ" : "ข้อเชื่อมโยง",
                                          }))}
                                          className="w-full min-w-0 text-xs"
                                        />
                                        {isTgat3 && responseDetails.linkedQuestionNumber && (
                                          <small className="mt-1 block text-[10px] text-slate-500">
                                            เชื่อมกับข้อ{" "}
                                            {
                                              responseDetails.linkedQuestionNumber
                                            }
                                          </small>
                                        )}
                                      </td>
                                      <td className={`${td} min-w-0 px-2 py-2`}>
                                        {rule.responseType !== "single" ? (
                                          <WebBAdminInput
                                            value={answer}
                                            disabled={answerEntryLocked}
                                            onChange={(event) => {
                                              setAnswerKey((current) =>
                                                current.map(
                                                  (currentAnswer, index) =>
                                                    index === i
                                                      ? event.target.value
                                                      : currentAnswer,
                                                ),
                                              );
                                              setReviewedAnswers((current) => ({
                                                ...current,
                                                [i]: false,
                                              }));
                                            }}
                                            aria-label={`เฉลยข้อ ${question.questionNumber}`}
                                            placeholder={
                                              rule.responseType === "linked"
                                                ? "เช่น 1/4 หรือ 4/3"
                                                : "เช่น 1,2,4"
                                            }
                                            className="w-full min-w-0 rounded-lg border border-slate-200 px-2 py-2 text-sm disabled:bg-slate-100"
                                          />
                                        ) : (
                                          <AdminSelect
                                            value={
                                              (
                                                {
                                                  A: "1",
                                                  B: "2",
                                                  C: "3",
                                                  D: "4",
                                                  E: "5",
                                                } as Record<string, string>
                                              )[answer] || answer
                                            }
                                            disabled={answerEntryLocked}
                                            options={Array.from(
                                              {
                                                length: question.choiceCount,
                                              },
                                              (_, index) => String(index + 1),
                                            ).map((value) => ({
                                              value,
                                              label: value,
                                            }))}
                                            onChange={(value) => {
                                              setAnswerKey((current) =>
                                                current.map(
                                                  (currentAnswer, index) =>
                                                    index === i
                                                      ? value
                                                      : currentAnswer,
                                                ),
                                              );
                                              setReviewedAnswers((current) => ({
                                                ...current,
                                                [i]: false,
                                              }));
                                            }}
                                            ariaLabel={`เฉลยข้อ ${question.questionNumber}`}
                                            className="w-full min-w-0"
                                          />
                                        )}
                                      </td>
                                      <td className={`${td} px-2 py-2 text-center`}>
                                        <button
                                          type="button"
                                          disabled={answerEntryLocked}
                                          onClick={() => handleDeleteAnswerItem(i)}
                                          className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 transition-colors"
                                          title={`ลบเฉลยข้อ ${question.questionNumber}`}
                                          aria-label={`ลบเฉลยข้อ ${question.questionNumber}`}
                                        >
                                          <LuTrash2 className="size-4" aria-hidden="true" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                },
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </WebBAdminTable>
                  </>
                )}
              </div>
            </Panel>
          </div>
        </div>
      </div>

      {categoryModalOpen && categorySettings && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[10010] flex items-center justify-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCategoryModalOpen(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="score-category-modal-title" className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="score-category-modal-title" className="text-lg font-bold">จัดการหมวดคะแนน</h2>
                <p className="mt-1 text-xs text-slate-600">{selectedExamProduct?.name} · ชุด {selectedExamSet?.name} · {categorySettings.title}</p>
                <p className="mt-1 text-xs text-slate-500">กด “{contentSaveLabel}” เพื่อบันทึกหมวดคะแนนและเฉลยของพาร์ทนี้</p>
              </div>
              <button type="button" onClick={() => setCategoryModalOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="ปิดหน้าจัดการหมวด">
                <LuX aria-hidden="true" className="size-5" />
              </button>
            </div>
            <div className="mt-4 max-h-[55vh] space-y-2 overflow-y-auto p-1">
              {isLiveWebbAdmin() && <label className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <WebBAdminInput type="checkbox" disabled={requiresProfileCategories(profileDraft)} checked={categoryScoringDraft}
                  onChange={(event) => setCategoryScoringDraft(event.target.checked)} />
                คิดคะแนนตามคะแนนเต็มของหมวด
              </label>}
              {isLiveWebbAdmin() && <label className="mb-3 block text-sm font-semibold">
                เกณฑ์ตรวจชุดจำลองก่อนเผยแพร่
                <AdminSelect ariaLabel="เกณฑ์ตรวจชุดจำลองก่อนเผยแพร่" value={profileDraft}
                  options={[{ value: "authored", label: "ตามค่าที่กำหนดในชุดสอบ" },
                    ...Object.entries(examScoringProfiles).map(([value, profile]) => ({ value, label: profile.label }))]}
                  onChange={(value) => {
                    if (!isExamScoringProfile(value)) return;
                    setProfileDraft(value);
                    if (requiresProfileCategories(value)) setCategoryScoringDraft(true);
                  }} />
              </label>}
              {categoryModalDraft.length === 0 && <p className="rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-600">ยังไม่มีหมวด เพิ่มชื่อหมวดตามโครงสร้างจริงของข้อสอบนี้</p>}
              {categoryModalDraft.map((category, index) => (
                <div key={category.id} className="flex flex-wrap items-center gap-2">
                  <WebBAdminInput value={category.name} autoFocus={index === categoryModalDraft.length - 1 && !category.name}
                    aria-label={`ชื่อหมวดคะแนน ${index + 1}`} placeholder="เช่น Speaking Skill"
                    maxLength={120} className="min-w-32 flex-1"
                    onChange={(event) => setCategoryModalDraft((current) => current.map((item) => item.id === category.id ? { ...item, name: event.target.value } : item))} />
                  {categoryScoringDraft && <>
                    <WebBAdminInput type="number" min="0" max="100000" step="any" value={category.maxScore ?? ""}
                      aria-label={`คะแนนเต็มหมวด ${index + 1}`} placeholder="คะแนนเต็ม" className="w-24"
                      onChange={(event) => {
                        const maxScore = event.target.value === "" ? undefined : event.target.valueAsNumber;
                        setCategoryModalDraft((current) => current.map((item) => item.id === category.id ? { ...item, maxScore } : item));
                      }} />
                    <span className="w-12 text-center text-xs text-slate-600">{categoryAssignmentCounts.get(category.id) ?? 0} ข้อ</span>
                  </>}
                  <button type="button" onClick={() => setCategoryModalDraft((current) => current.filter((item) => item.id !== category.id).map((item, position) => ({ ...item, position: position + 1 })))}
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50"
                    aria-label={`ลบหมวด ${category.name || index + 1}`} title={`ลบหมวด ${category.name || index + 1}`}>
                    <LuTrash2 aria-hidden="true" className="size-4" />
                  </button>
                </div>
              ))}
              {categoryScoringDraft && <>
                <p className="py-2 text-xs text-slate-600">คะแนนเต็มรวม {Number(categoryModalDraft.reduce((total, category) => total + (category.maxScore ?? 0), 0).toFixed(8))} / {categorySettings.scoreMaximum}</p>
                <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-semibold">กำหนดหมวดให้ช่วงข้อ</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <WebBAdminInput type="number" min={categoryQuestionStart} aria-label="จากข้อ" placeholder="จากข้อ" value={categoryRange.start}
                      onChange={(event) => setCategoryRange({ ...categoryRange, start: event.target.value })} />
                    <WebBAdminInput type="number" min={categoryQuestionStart} aria-label="ถึงข้อ" placeholder="ถึงข้อ" value={categoryRange.end}
                      onChange={(event) => setCategoryRange({ ...categoryRange, end: event.target.value })} />
                    <AdminSelect value={categoryRange.categoryId} menuPortalZIndex={10011} onChange={(categoryId) => setCategoryRange({ ...categoryRange, categoryId })}
                      ariaLabel="หมวดคะแนนสำหรับช่วงข้อ" options={[{ value: "", label: "เลือกหมวด" }, ...categoryModalDraft.filter((category) => category.name.trim()).map((category) => ({ value: category.id, label: category.name }))]} />
                    <Button variant="outline" type="button" onClick={assignCategoryRange} disabled={!categoryAssignmentDraft.length}>กำหนดหมวด</Button>
                  </div>
                </fieldset>
              </>}
              {categoryError && <p role="alert" className="text-xs font-semibold text-rose-700">{categoryError}</p>}
            </div>
            <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
              <Button variant="outline" type="button" disabled={categoryModalDraft.length >= 100} onClick={() => setCategoryModalDraft((current) => [...current, { id: safeRandomUUID(), name: "", position: current.length + 1 }])}>
                <LuPlus aria-hidden="true" className="mr-1 size-4" /> เพิ่มหมวด
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" type="button" onClick={() => setCategoryModalOpen(false)}>ยกเลิก</Button>
                <Button type="button" onClick={applyCategoryManager}>ใช้รายการหมวด</Button>
              </div>
            </div>
          </section>
        </div>,
        document.body,
      )}

      {trialPreviewOpen && typeof document !== "undefined" && createPortal(
        <div
          className="wb-exam-preview-shell fixed inset-0 z-[10000] h-[100dvh] w-screen overflow-y-auto bg-white"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ข้อสอบ ${selectedExamProduct?.name || "ชุดทดลอง"}`}
        >
          <div className="sticky top-0 z-[10002] flex shrink-0 items-center justify-between border-b border-indigo-950 bg-[#211d4f] px-4 py-2.5 text-white shadow-md">
            <div className="flex items-center gap-2">
              <span className="rounded bg-indigo-500/30 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-indigo-200">
                Preview Mode
              </span>
              <span className="text-sm font-semibold">
                {selectedExamProduct?.name || "ข้อสอบชุดทดลอง"} · ชุด {selectedExamSet?.name || "A"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTrialPreviewOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition-colors cursor-pointer"
            >
              กลับหน้ารายการ
            </button>
          </div>
          <WebBExam
            key={`preview-${selectedExamSet?.id}`}
            product={{
              id: selectedExamProduct?.id || "",
              name: selectedExamProduct?.name || "",
              description: "ข้อสอบชุดทดลอง",
              parts: selectedExamProduct?.parts || "",
              price: 0,
              color: "#211d4f",
            }}
            examSet={selectedExamSet?.name || "A"}
            previewMode
            previewKind={activeScreen === "trial-exams" ? "trial" : "paid"}
            previewExamSetId={selectedExamSet?.id}
            trialPreviewAnswerTitle={trialTitle || undefined}
            onPreviewExit={() => setTrialPreviewOpen(false)}
          />
        </div>,
        document.body,
      )}
    </Section>
  );
}
