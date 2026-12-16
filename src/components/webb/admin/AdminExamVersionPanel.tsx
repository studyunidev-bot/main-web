"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useEffect, useState } from "react";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { toast } from "react-toastify";
import { LuCheck, LuExternalLink, LuFilePlus2, LuPencil, LuRotateCcw, LuTrash2, LuUpload } from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTable, { adminTableCellClass, adminTableHeadClass } from "../WebBAdminTable";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import type { DemoAdmin, DemoAnswerScoringRule, DemoExamDocument, DemoExamPart, DemoExamSet, DemoProduct } from "./admin-domain-types";
import type { ExamPlan } from "../exam-documents";
import type { ExamVersionPartSnapshot } from "../student/exam-version-contract";
import { requireAuthoredQuestionRefs } from "../exam-documents";
import type { TGAT3AnswerRule } from "../tgat3-scoring";
import { commitAdminQuestionImportApi, createAdminAnswerSlotApi, deleteAllAdminAnswerSlotsApi, deleteAdminAnswerSlotApi, fetchAdminAnswerSlotsApi, fetchAdminExamPartsApi, fetchAdminExamQuestionsApi, isLiveWebbAdmin, previewAdminQuestionImportApi, reviewAdminExamVersionApi, saveAdminExamQuestionsApi, updateAdminAnswerSlotApi, uploadAdminExamArtifactApi, type AdminAnswerSlot, type AdminAnswerSlotInput, type AdminStructuredQuestion, type AdminStructuredQuestionImport } from "./webb-admin-api";
import { buildAdminArtifactPreviewUrl } from "./admin-artifact-preview-url";
import { createExamVersionDraft, getLiveAdminUserId, listExamVersions, saveExamVersionDraftContent, refreshExamVersions, updateExamVersionDraft, type StoredExamVersion } from "./exam-version-store";

type Props = {
  product: DemoProduct;
  set: DemoExamSet;
  plan: ExamPlan;
  documents: readonly DemoExamDocument[];
  answerKey: readonly string[];
  scoring: readonly DemoAnswerScoringRule[];
  tgat3Rules: readonly TGAT3AnswerRule[];
  admins: readonly DemoAdmin[];
  activeRole: string;
  canAdd: boolean;
  canEdit: boolean;
  canReview: boolean;
  canPublish: boolean;
  selectedVersionId: string;
  onSelectVersion: (id: string) => void;
  onPublish: () => Promise<void>;
  hideSetPartSettings?: boolean;
};

type DraftRow = { questionId: string; value: string; responseType: DemoAnswerScoringRule["responseType"]; maxScore: number; partialScore: number; algorithm: string; config: string; categoryId: string };
type LegacyResponseType = Extract<AdminStructuredQuestion["content"], { schemaVersion: 1 }>["responseType"];
type DynamicResponseType = "single-choice" | "multiple-choice" | "numeric" | "short-text" | "linked" | "manual";

export default function AdminExamVersionPanel({ product, set, plan, documents, answerKey, scoring, tgat3Rules, admins, activeRole,
  canAdd, canEdit, canReview, canPublish, selectedVersionId, onSelectVersion, onPublish, hideSetPartSettings = false }: Props) {
  const [rows, setRows] = useState<StoredExamVersion[]>([]);
  const [label, setLabel] = useState("");
  const [reviewerId, setReviewerId] = useState("");
  const [draftRows, setDraftRows] = useState<DraftRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [parts, setParts] = useState<DemoExamPart[]>([]);
  const [partsLoading, setPartsLoading] = useState(false);
  const [partsError, setPartsError] = useState("");
  const [partModes, setPartModes] = useState<Record<string, "pdf" | "structured" | "">>({});
  const [authoredQuestions, setAuthoredQuestions] = useState<AdminStructuredQuestion[]>([]);
  const [questionPartId, setQuestionPartId] = useState("");
  const [questionOrdinal, setQuestionOrdinal] = useState(1);
  const [questionPrompt, setQuestionPrompt] = useState("");
  const [questionChoices, setQuestionChoices] = useState("");
  const [questionSchemaVersion, setQuestionSchemaVersion] = useState<1 | 2>(1);
  const [questionResponseType, setQuestionResponseType] = useState<LegacyResponseType>("single");
  const [dynamicResponseType, setDynamicResponseType] = useState<DynamicResponseType>("single-choice");
  const [numericPrecision, setNumericPrecision] = useState(2);
  const [numericTolerance, setNumericTolerance] = useState(0);
  const [manualRubricId, setManualRubricId] = useState("");
  const [linkedResponseIds, setLinkedResponseIds] = useState("response-1\nresponse-2");
  const [questionError, setQuestionError] = useState("");
  const [importJson, setImportJson] = useState("");
  const [importPreview, setImportPreview] = useState<{ valid: boolean; rowCount: number; issues: { row: number; code: string }[]; importHash: string } | null>(null);
  const [importError, setImportError] = useState("");
  const [answerSlots, setAnswerSlots] = useState<AdminAnswerSlot[]>([]);
  const [answerSlotPartId, setAnswerSlotPartId] = useState("");
  const [answerSlotKey, setAnswerSlotKey] = useState("");
  const [answerSlotOrdinal, setAnswerSlotOrdinal] = useState(1);
  const [answerSlotResponseType, setAnswerSlotResponseType] = useState<AdminAnswerSlotInput["responseType"]>("single");
  const [editingAnswerSlotId, setEditingAnswerSlotId] = useState("");
  const [answerSlotsLoading, setAnswerSlotsLoading] = useState(false);
  const [answerSlotsError, setAnswerSlotsError] = useState("");
  const [pdfPartId, setPdfPartId] = useState("");
  const [pendingPdf, setPendingPdf] = useState<File | null>(null);
  const selected = rows.find((row) => row.manifest.examVersionId === selectedVersionId);
  const productPartIds = new Set((product.requiredPartIds || []).map((id) => id.toLocaleLowerCase()));
  const versionPartDefinitions = productPartIds.size
    ? parts.filter((part) => productPartIds.has(part.id.toLocaleLowerCase()) || productPartIds.has(part.code.toLocaleLowerCase()))
    : parts;
  const selectedPdfParts = (selected?.manifest.parts || []).filter((part) => part.contentMode === "pdf");
  const selectedPdfPartIds = selectedPdfParts.map((part) => part.partId);
  const selectedPdfPartKey = selectedPdfPartIds.join("|");
  const liveReviewerId = isLiveWebbAdmin() ? getLiveAdminUserId() : "";
  const eligibleReviewers = isLiveWebbAdmin()
    ? (liveReviewerId ? [{ id: liveReviewerId, name: "ผู้ดูแลที่เข้าสู่ระบบ", role: activeRole, status: "ใช้งาน" as const }] : [])
    : admins.filter((admin) => admin.status === "ใช้งาน" && admin.role === activeRole);

  if (useInputsChanged(product.id, set.id) && (isLiveWebbAdmin())) {
    setPartsLoading(true);
    setPartsError("");
  }
  useEffect(() => {
    if (!isLiveWebbAdmin()) return;
    let active = true;

    void fetchAdminExamPartsApi(set.id).then((next) => {
      if (active) setParts(next);
    }).catch((error) => {
      if (!active) return;
      setParts([]);
      setPartsError(error instanceof Error ? error.message : "โหลด Parts จากฐานข้อมูล WebB ไม่สำเร็จ");
    }).finally(() => { if (active) setPartsLoading(false); });
    return () => { active = false; };
  }, [product.id, set.id]);

  if (answerSlotPartId !== (selectedPdfPartIds[0] || "") && !selectedPdfPartIds.includes(answerSlotPartId)) setAnswerSlotPartId(selectedPdfPartIds[0] || "");

  if (pdfPartId !== (selectedPdfPartIds[0] || "") && !selectedPdfPartIds.includes(pdfPartId)) setPdfPartId(selectedPdfPartIds[0] || "");

  if (useInputsChanged(selected?.manifest.examVersionId, selected?.manifest.status, selectedPdfPartKey, answerSlotPartId)) {
    const editable = isLiveWebbAdmin() && selected?.manifest.status === "draft" && selectedPdfPartIds.includes(answerSlotPartId);
    if (!editable) setAnswerSlots([]);
    setAnswerSlotsError("");
    setAnswerSlotsLoading(editable);
  }
  useEffect(() => {
    if (!isLiveWebbAdmin() || selected?.manifest.status !== "draft" || !selectedPdfPartIds.includes(answerSlotPartId)) return;
    let active = true;
    void fetchAdminAnswerSlotsApi(selected.manifest.examVersionId, answerSlotPartId).then((next) => {
      if (active) setAnswerSlots(next);
    }).catch((error) => {
      if (!active) return;
      setAnswerSlots([]);
      setAnswerSlotsError(error instanceof Error ? error.message : "โหลด Answer Slots จากฐานข้อมูล WebB ไม่สำเร็จ");
    }).finally(() => { if (active) setAnswerSlotsLoading(false); });
    return () => { active = false; };
  }, [selected?.manifest.examVersionId, selected?.manifest.status, selectedPdfPartKey, answerSlotPartId]);

  async function saveAnswerSlot() {
    if (!isLiveWebbAdmin() || !selected || selected.manifest.status !== "draft" || !selectedPdfPartIds.includes(answerSlotPartId))
      throw new Error("Answer Slots แก้ไขได้เฉพาะ Draft Version และ PDF Part ที่เลือก");
    const input: AdminAnswerSlotInput = { slotKey: answerSlotKey.trim(), ordinal: answerSlotOrdinal, responseType: answerSlotResponseType };
    if (!input.slotKey || !Number.isInteger(input.ordinal) || input.ordinal < 1) throw new Error("กรอก Slot Key และลำดับจำนวนเต็มตั้งแต่ 1 ขึ้นไป");
    if (editingAnswerSlotId) await updateAdminAnswerSlotApi(editingAnswerSlotId, selected.manifest.examVersionId, answerSlotPartId, input);
    else await createAdminAnswerSlotApi(selected.manifest.examVersionId, answerSlotPartId, input);
    const next = await fetchAdminAnswerSlotsApi(selected.manifest.examVersionId, answerSlotPartId);
    setAnswerSlots(next);
    setAnswerSlotKey("");
    setAnswerSlotOrdinal(Math.max(0, ...next.map((slot) => slot.ordinal)) + 1);
    setAnswerSlotResponseType("single");
    setEditingAnswerSlotId("");
    toast.success("บันทึก Answer Slot แล้ว");
  }

  async function removeAnswerSlot(slot: AdminAnswerSlot) {
    if (!isLiveWebbAdmin() || !selected || selected.manifest.status !== "draft" || slot.partId !== answerSlotPartId)
      throw new Error("ลบได้เฉพาะ Answer Slot ใน Draft PDF Part ที่เลือก");
    await deleteAdminAnswerSlotApi(slot.id, selected.manifest.examVersionId, answerSlotPartId);
    setAnswerSlots(await fetchAdminAnswerSlotsApi(selected.manifest.examVersionId, answerSlotPartId));
    toast.success("ลบ Answer Slot แล้ว");
  }

  async function removeAllAnswerSlots() {
    if (!isLiveWebbAdmin() || !selected || selected.manifest.status !== "draft" || !selectedPdfPartIds.includes(answerSlotPartId))
      throw new Error("ลบได้เฉพาะ Answer Slot ใน Draft PDF Part ที่เลือก");
    if (answerSlots.length === 0) return;
    if (!window.confirm(`ต้องการลบ Answer Slot ทั้งหมด ${answerSlots.length} รายการของ Part นี้หรือไม่?`)) return;
    await deleteAllAdminAnswerSlotsApi(selected.manifest.examVersionId, answerSlotPartId);
    setAnswerSlots(await fetchAdminAnswerSlotsApi(selected.manifest.examVersionId, answerSlotPartId));
    toast.success("ลบ Answer Slot ทั้งหมดแล้ว");
  }

  useEffect(() => {
    const refresh = async () => {
      try {
        const next = await refreshExamVersions(set.id, product.id);
        setRows(next);
        const requested = new URLSearchParams(window.location.search).get("version") || "";
        const selectedId = next.some((row) => row.manifest.examVersionId === requested)
          ? requested
          : [...next].reverse().find((row) => row.manifest.status === "draft")?.manifest.examVersionId ||
            next.at(-1)?.manifest.examVersionId || "";
        onSelectVersion(selectedId);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "อ่านประวัติ Version ไม่สำเร็จ");
      }
    };
    void refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("popstate", refresh);
    window.addEventListener("webb-admin-mock-updated", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("popstate", refresh);
      window.removeEventListener("webb-admin-mock-updated", refresh);
    };
  }, [product.id, set.id, onSelectVersion]);

  async function uploadDraftPdf() {
    if (!isLiveWebbAdmin() || !selected || selected.manifest.status !== "draft") {
      throw new Error("เลือก Draft Version ก่อนบันทึก PDF");
    }
    if (!pendingPdf) throw new Error("เลือกไฟล์ PDF ก่อนบันทึก");
    if (pendingPdf.type !== "application/pdf" || !pendingPdf.name.toLowerCase().endsWith(".pdf")) {
      throw new Error("เลือกไฟล์ PDF ที่ถูกต้อง");
    }
    if (!selectedPdfPartIds.includes(pdfPartId)) throw new Error("เลือก PDF Part ที่อยู่ใน Draft Version");
    const part = selectedPdfParts.find((item) => item.partId === pdfPartId)!;
    const fileName = pendingPdf.name;
    const versionLabel = selected.manifest.versionLabel;
    await uploadAdminExamArtifactApi(pendingPdf, selected.manifest.examVersionId, part.partId);
    setPendingPdf(null);
    try {
      setRows(await refreshExamVersions(set.id, product.id));
      toast.success(`API ยืนยันบันทึก ${fileName} ใน Draft ${versionLabel} · ${part.title} แล้ว`);
    } catch {
      toast.success(`API ยืนยันบันทึก ${fileName} ใน Draft ${versionLabel} แล้ว · โหลดรายการกลับไม่สำเร็จ ให้เปิด Version นี้ใหม่เพื่อตรวจรายการ PDF`);
    }
  }

  if (useInputsChanged(selected?.manifest.versionLabel)) setLabel(selected?.manifest.versionLabel || "");
  if (useInputsChanged(selectedVersionId, selected?.manifest.contentHash, selected?.manifest.manifestHash, authoredQuestions)) {
    const key = new Map(selected?.content?.answerKey.entries.map((entry) => [entry.questionId, entry.value]));
    const rules = new Map(selected?.content?.scoring.entries.map((entry) => [entry.questionId, entry]));
    const dynamicIds = new Set(authoredQuestions.filter((question) => question.content.schemaVersion === 2).map((question) => question.id));
    setDraftRows(selected?.manifest.questionMap.map((question) => ({
      questionId: question.questionId,
      value: key.has(question.questionId)
        ? dynamicIds.has(question.questionId) ? JSON.stringify(key.get(question.questionId)) : String(key.get(question.questionId))
        : "",
      responseType: rules.get(question.questionId)?.responseType || "single",
      maxScore: rules.get(question.questionId)?.maxScore || 1,
      partialScore: rules.get(question.questionId)?.partialScore || 0,
      algorithm: rules.get(question.questionId)?.algorithm || "exact-match",
      config: rules.get(question.questionId)?.config === undefined ? "" : JSON.stringify(rules.get(question.questionId)?.config),
      categoryId: rules.get(question.questionId)?.categoryId || "",
    })) || []);
  }

  if (useInputsChanged(selectedVersionId, selected?.manifest.status)) {
    if (!isLiveWebbAdmin() || selected?.manifest.status !== "draft") setAuthoredQuestions([]);
    else setQuestionError("");
  }
  useEffect(() => {
    if (!isLiveWebbAdmin() || selected?.manifest.status !== "draft") return;
    let active = true;
    void fetchAdminExamQuestionsApi(selected.manifest.examVersionId).then((questions) => {
      if (active) setAuthoredQuestions(questions);
    }).catch((error) => {
      if (!active) return;
      setAuthoredQuestions([]);
      setQuestionError(error instanceof Error ? error.message : "โหลด Questions ไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [selectedVersionId, selected?.manifest.status, selected?.manifest.examVersionId]);

  function select(id: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("version", id);
    else url.searchParams.delete("version");
    window.history.pushState(null, "", url);
    onSelectVersion(id);
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await task(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "จัดการ Exam Version ไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function create(sourceVersionId?: string) {
    if (!canAdd) throw new Error("บทบาทนี้ไม่มีสิทธิ์สร้าง Exam Version");
    const versionParts = isLiveWebbAdmin() && !sourceVersionId
      ? versionPartDefinitions.map((part) => ({
        partId: part.id, partCode: part.code, title: part.title, ordinal: part.position,
        contentMode: partModes[part.id] || selected?.manifest.parts?.find((snapshot) => snapshot.partId === part.id)?.contentMode,
      }))
      : undefined;
    if (isLiveWebbAdmin() && !sourceVersionId && (!versionParts?.length || versionParts.some((part) => !part.contentMode))) {
      throw new Error("เลือกวิธีเพิ่มข้อสอบให้ครบทุกพาร์ทของสินค้านี้ ก่อนสร้างฉบับร่าง");
    }
    const next = await createExamVersionDraft({ productId: product.id, examSetId: set.id,
      versionLabel: label.trim() || `${set.version || set.name} · Revision ${rows.length + 1}`,
      sourceVersionId,
      ...(versionParts ? { parts: versionParts as ExamVersionPartSnapshot[] } : {}),
    });
    select(next.manifest.examVersionId);
    setRows(listExamVersions(set.id).filter((row) => row.productId === product.id));
    toast.success("สร้าง Draft Version แล้ว");
  }

  async function saveLabel() {
    if (!canEdit || !selected) throw new Error("ไม่มีสิทธิ์แก้ Draft");
    const value = label.trim();
    if (!value) throw new Error("กรอกชื่อ Version");
    await updateExamVersionDraft(selected.manifest.examVersionId, (manifest) => ({ ...manifest, versionLabel: value }));
    setRows(listExamVersions(set.id).filter((row) => row.productId === product.id));
    toast.success("บันทึกชื่อ Draft แล้ว");
  }

  function draftContentEntries(questionMap: readonly { questionId: string }[]) {
    const authored = new Map(authoredQuestions.map((question) => [question.id, question]));
    const byId = new Map(draftRows.map((row) => [row.questionId, row]));
    const answerKey: { questionId: string; value: unknown }[] = [];
    const scoringRules: { questionId: string; maxScore: number; responseType?: DraftRow["responseType"]; partialScore?: number; algorithm?: string; algorithmVersion?: number; config?: unknown; categoryId?: string }[] = [];
    for (const reference of questionMap) {
      const row = byId.get(reference.questionId);
      if (!row) continue;
      const question = isLiveWebbAdmin() ? authored.get(reference.questionId) : undefined;
      if (isLiveWebbAdmin() && !question) throw new Error("รอโหลด Question ของ Draft ให้ครบก่อนบันทึกเฉลย");
      if (question?.content.schemaVersion === 2) {
        if (question.content.response.type === "manual") {
          if (row.value.trim()) throw new Error("Manual grading ยังไม่รองรับจนกว่าจะมีสถานะรอตรวจคะแนน");
          continue;
        }
        if (row.value.trim()) {
          let value: unknown;
          try { value = JSON.parse(row.value); }
          catch { throw new Error(`เฉลย ${reference.questionId} ต้องเป็น JSON ที่ถูกต้อง`); }
          answerKey.push({ questionId: reference.questionId, value });
        }
        if (Number.isFinite(row.maxScore) && row.maxScore > 0) {
          let config: unknown;
          if (row.config.trim()) {
            try { config = JSON.parse(row.config); }
            catch { throw new Error(`Scoring config ${reference.questionId} ต้องเป็น JSON ที่ถูกต้อง`); }
          }
          scoringRules.push({ questionId: reference.questionId, maxScore: row.maxScore,
            algorithm: row.algorithm, algorithmVersion: 1, ...(config !== undefined ? { config } : {}),
            ...(row.categoryId ? { categoryId: row.categoryId } : {}) });
        }
      } else {
        if (row.value.trim()) answerKey.push({ questionId: reference.questionId, value: row.value.trim() });
        if (Number.isFinite(row.maxScore) && row.maxScore > 0 && Number.isFinite(row.partialScore) && row.partialScore >= 0) {
          scoringRules.push({ questionId: reference.questionId, responseType: row.responseType,
            maxScore: row.maxScore, partialScore: row.partialScore,
            ...(row.categoryId ? { categoryId: row.categoryId } : {}) });
        }
      }
    }
    return { answerKey, scoring: scoringRules };
  }

  async function captureContent() {
    if (!canEdit || !selected || selected.manifest.status !== "draft") throw new Error("ไม่มีสิทธิ์แก้ Draft");
    if (selected.productId !== product.id || selected.manifest.examSetId !== set.id) {
      throw new Error("Draft Version ไม่ตรงกับ Product และ Exam Set ที่เลือก");
    }
    const id = selected.manifest.examVersionId;
    const questionMap = isLiveWebbAdmin()
      ? [...selected.manifest.questionMap]
      : [...requireAuthoredQuestionRefs(plan)];
    if (!questionMap.length) throw new Error("เพิ่ม Questions ที่ผู้ดูแลกำหนดก่อนบันทึก Answer Key และ Scoring");
    const legacySetA = set.id === `${product.id}:A` && set.name === "A";
    const selectedDocuments = plan.sections.map((section) => documents.find((document) =>
      document.productId === product.id &&
      (document.examSetId === set.id || (!document.examSetId && legacySetA && document.examSet === set.name)) &&
      document.examVersionId === id &&
      document.sectionId === section.id && document.artifactRef));
    const artifacts = selectedDocuments.flatMap((document) => document?.artifactRef ? [document.artifactRef] : []);
    const liveEntries = isLiveWebbAdmin() ? draftContentEntries(questionMap) : null;
    const saved = await saveExamVersionDraftContent(id, {
      requiredPartIds: isLiveWebbAdmin()
        ? [...new Set(questionMap.map((question) => question.partId))]
        : plan.sections.map((section) => section.id),
      questionMap, artifacts,
      answerKey: isLiveWebbAdmin()
        ? liveEntries!.answerKey
        : questionMap.flatMap((question, index) => answerKey[index]?.trim() ? [{ questionId: question.questionId, value: answerKey[index].trim() }] : []),
      scoring: isLiveWebbAdmin()
        ? liveEntries!.scoring
        : questionMap.flatMap((question, index) => scoring[index] ? [{ questionId: question.questionId, ...scoring[index] }] : []),
      ...(plan.sections.some((section) => section.id === "tgat3") ? { tgat3Rules } : {}),
    });
    setRows(listExamVersions(set.id).filter((row) => row.productId === product.id));
    toast.success(`บันทึกข้อมูล Draft ${saved.manifest.versionLabel} แล้ว · ยังต้องตรวจ Review ก่อนเผยแพร่`);
  }

  async function addAuthoredQuestion() {
    if (!canEdit || !selected || selected.manifest.status !== "draft") throw new Error("เลือก Draft ที่แก้ไขได้ก่อน");
    const part = selected.manifest.parts?.find((snapshot) => snapshot.partId === questionPartId && snapshot.contentMode === "structured");
    if (!part) throw new Error("เลือก Structured Part ที่ผูกกับ Draft นี้");
    const choices = questionChoices.split("\n").map((text) => text.trim()).filter(Boolean);
    const isChoice = questionSchemaVersion === 1 || dynamicResponseType === "single-choice" || dynamicResponseType === "multiple-choice";
    if (!questionPrompt.trim() || (isChoice && choices.length < 2)) throw new Error("กรอกคำถามและตัวเลือกอย่างน้อย 2 ข้อสำหรับชนิด Choice");
    if (questionSchemaVersion === 2 && dynamicResponseType === "manual" && !manualRubricId.trim()) throw new Error("กรอก Rubric ID สำหรับ Manual Grading");
    if (authoredQuestions.some((question) => question.partId === part.partId && question.ordinal === questionOrdinal)) throw new Error("ลำดับข้อนี้มีอยู่แล้วใน Part นี้");
    const content: AdminStructuredQuestion["content"] = questionSchemaVersion === 1
      ? { schemaVersion: 1, prompt: questionPrompt.trim(), responseType: questionResponseType,
        choices: choices.map((text, index) => ({ id: `choice-${index + 1}`, text })) }
      : {
        schemaVersion: 2,
        prompt: questionPrompt.trim(),
        blocks: [
          { type: "rich-text", text: questionPrompt.trim() },
          ...(isChoice ? [{ type: "choice-set", choices: choices.map((text, index) => ({ id: `choice-${index + 1}`, text })) }] : []),
        ],
        response: dynamicResponseType === "single-choice"
          ? { type: dynamicResponseType, config: { optionIds: choices.map((_, index) => `choice-${index + 1}`) } }
          : dynamicResponseType === "multiple-choice"
            ? { type: dynamicResponseType, config: { optionIds: choices.map((_, index) => `choice-${index + 1}`) } }
            : dynamicResponseType === "numeric"
              ? { type: dynamicResponseType, config: { precision: numericPrecision, tolerance: numericTolerance } }
              : dynamicResponseType === "short-text"
                ? { type: dynamicResponseType, config: { maxLength: 2_000, normalization: "trim" } }
                : dynamicResponseType === "linked"
                  ? { type: dynamicResponseType, config: { responseIds: linkedResponseIds.split("\n").map((value) => value.trim()).filter(Boolean) } }
                  : { type: dynamicResponseType, config: { rubricId: manualRubricId.trim() } },
      };
    setAuthoredQuestions((current) => [...current, {
      id: safeRandomUUID(), partId: part.partId, ordinal: questionOrdinal,
      content,
    }].sort((left, right) => left.partId.localeCompare(right.partId) || left.ordinal - right.ordinal));
    setQuestionPrompt("");
    setQuestionChoices("");
  }

  async function saveAuthoredQuestions() {
    if (!canEdit || !selected || selected.manifest.status !== "draft") throw new Error("เลือก Draft ที่แก้ไขได้ก่อน");
    await saveAdminExamQuestionsApi(selected.manifest.examVersionId, authoredQuestions);
    const next = await refreshExamVersions(set.id, product.id);
    setRows(next);
    toast.success("บันทึก Structured Questions แล้ว · ต้องบันทึก Answer Key/Scoring และ Review ใหม่");
  }

  function readImportPayload(): AdminStructuredQuestionImport {
    const parsed: unknown = JSON.parse(importJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Import ต้องเป็น JSON object");
    return parsed as AdminStructuredQuestionImport;
  }

  async function previewImport() {
    if (!selected || selected.manifest.status !== "draft") throw new Error("เลือก Draft ที่แก้ไขได้ก่อน");
    setImportError("");
    const result = await previewAdminQuestionImportApi(selected.manifest.examVersionId, readImportPayload());
    setImportPreview(result.data);
  }

  async function commitImport() {
    if (!selected || selected.manifest.status !== "draft" || !importPreview?.valid) throw new Error("Preview Import ที่ผ่านก่อน Commit");
    const payload = readImportPayload();
    const result = await commitAdminQuestionImportApi(selected.manifest.examVersionId, payload, importPreview.importHash);
    const questions = await fetchAdminExamQuestionsApi(selected.manifest.examVersionId);
    setAuthoredQuestions(questions);
    setImportPreview(null);
    setRows(await refreshExamVersions(set.id, product.id));
    toast.success(`Import แล้ว ${result.data.imported} Questions`);
  }

  async function review() {
    if ((!canReview && !(isLiveWebbAdmin() && canEdit)) || !selected || selected.manifest.status !== "draft") throw new Error("บทบาทนี้ไม่มีสิทธิ์ Review Version");
    if (selected.productId !== product.id || selected.manifest.examSetId !== set.id) throw new Error("Draft Version ไม่ตรงกับ Product และ Exam Set ที่เลือก");
    if (!isLiveWebbAdmin() && !eligibleReviewers.some((admin) => admin.id === reviewerId)) throw new Error("เลือก Reviewer ที่มีสิทธิ์ในบทบาทปัจจุบัน");
    const content = selected.content;
    if (!content) throw new Error("บันทึกข้อมูล Draft ก่อน Review");
    const questionIds = selected.manifest.questionMap.map((question) => question.questionId);
    if (!questionIds.length || content.answerKey.entries.length !== questionIds.length || content.scoring.entries.length !== questionIds.length ||
      content.requiredPartIds.some((partId) => selected.manifest.parts?.find((part) => part.partId === partId)?.contentMode === "pdf" && !selected.manifest.artifacts.some((artifact) => artifact.partId === partId))) {
      throw new Error("Questions, Answer Key, Scoring หรือ PDF ยังไม่ครบทุก Part");
    }
    if (isLiveWebbAdmin()) {
      const isAuthor = selected.contentAuthorIds?.includes(liveReviewerId) ?? false;
      if (isAuthor) await reviewAdminExamVersionApi(selected.manifest.examVersionId, "submit");
      else await reviewAdminExamVersionApi(selected.manifest.examVersionId, "approve", questionIds);
      setRows(await refreshExamVersions(set.id, product.id));
    } else {
      await saveExamVersionDraftContent(selected.manifest.examVersionId, {
        requiredPartIds: content.requiredPartIds,
        questionMap: selected.manifest.questionMap,
        artifacts: selected.manifest.artifacts,
        answerKey: content.answerKey.entries,
        scoring: content.scoring.entries,
        ...(content.tgat3Rules ? { tgat3Rules: content.tgat3Rules } : {}),
        review: { reviewerId, reviewedQuestionIds: questionIds, reviewedAt: new Date().toISOString() },
      });
      setRows(listExamVersions(set.id).filter((row) => row.productId === product.id));
    }
    toast.success(isLiveWebbAdmin() ? (selected.contentAuthorIds?.includes(liveReviewerId) ? "ส่ง Draft ให้ Reviewer แล้ว" : "อนุมัติ Review แล้ว") : "บันทึก Review Evidence แล้ว");
  }

  async function saveDraftRows() {
    if (!canEdit || !selected || selected.manifest.status !== "draft") throw new Error("เลือก Draft ที่มีข้อมูล Questions ก่อน");
    if (selected.productId !== product.id || selected.manifest.examSetId !== set.id) throw new Error("Draft Version ไม่ตรงกับ Product และ Exam Set ที่เลือก");
    if (!selected.manifest.questionMap.length) throw new Error("เพิ่ม Questions ที่ผู้ดูแลกำหนดก่อนบันทึก Answer Key และ Scoring");
    const requiredPartIds = selected.content?.requiredPartIds || [...new Set(selected.manifest.questionMap.map((question) => question.partId))];
    const entries = draftContentEntries(selected.manifest.questionMap);
    await saveExamVersionDraftContent(selected.manifest.examVersionId, {
      requiredPartIds,
      questionMap: selected.manifest.questionMap,
      artifacts: selected.manifest.artifacts,
      answerKey: entries.answerKey,
      scoring: entries.scoring,
      ...((selected.content?.tgat3Rules || (requiredPartIds.includes("tgat3") ? tgat3Rules : undefined)) ? { tgat3Rules: selected.content?.tgat3Rules || tgat3Rules } : {}),
    });
    setRows(listExamVersions(set.id).filter((row) => row.productId === product.id));
    toast.success("บันทึกเฉลยและ Scoring ของ Draft แล้ว · ต้อง Review ใหม่ก่อนเผยแพร่");
  }

  function editDraftRow(id: string, change: Partial<DraftRow>) {
    setDraftRows((current) => current.map((row) => row.questionId === id ? { ...row, ...change } : row));
  }

  return <Panel className="h-full min-h-0 overflow-hidden">
    <div className="grid h-full min-h-0 gap-4 lg:grid-cols-[minmax(350px,.9fr)_minmax(0,2.1fr)]">
    <div role="region" aria-label="ตั้งค่าโครงสร้างและไฟล์ข้อสอบ" className="min-h-0 overflow-y-auto space-y-3 pr-1">
    {isLiveWebbAdmin() && !hideSetPartSettings && <section id="exam-version-parts" className="scroll-mt-3 mb-4 space-y-3 rounded-lg border border-slate-200 bg-white p-3" aria-label="วิธีเพิ่มข้อสอบของสินค้า">
      <div><h3 className="font-semibold">ตั้งค่าวิธีเพิ่มข้อสอบ</h3><p className="text-sm text-slate-600">เลือกวิธีให้แต่ละพาร์ทที่รวมอยู่ใน “{product.name}” แล้วกด “สร้าง Draft” ตัวเลือกนี้จะบันทึกในฉบับร่างใหม่ และไม่แก้ Draft ที่มีอยู่แล้ว</p></div>
      {partsLoading && <p role="status">กำลังโหลด Parts…</p>}
      {partsError && <p role="alert" className="text-sm text-rose-700">{partsError}</p>}
      {!partsLoading && !partsError && !versionPartDefinitions.length && <p role="status">สินค้านี้ยังไม่มีพาร์ทที่บันทึกในฐานข้อมูล WebB</p>}
      {versionPartDefinitions.length > 0 && <ul className="space-y-2">{versionPartDefinitions.map((part) => {
        const latestVersion = [...rows].reverse().find((row) => row.manifest.parts?.some((snapshot) => snapshot.partId === part.id));
        const statusLabel = latestVersion
          ? `${latestVersion.manifest.status === "published" ? "เผยแพร่แล้ว" : latestVersion.manifest.status === "review" ? "รอตรวจ" : "Draft"} · Revision ${latestVersion.revision}`
          : "ยังไม่มี Version";
        return <li key={part.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-100 px-3 py-2 text-sm">
          <span className="font-medium">{part.code} — {part.title}</span>
          <div className="flex flex-wrap items-center gap-3">
            <AdminSelect ariaLabel={`วิธีเพิ่มข้อสอบสำหรับ ${part.code}`} value={partModes[part.id] || selected?.manifest.parts?.find((snapshot) => snapshot.partId === part.id)?.contentMode || ""} disabled={busy} onChange={(value) => setPartModes((current) => ({ ...current, [part.id]: value as "pdf" | "structured" | "" }))}
                options={[{ value: "", label: "เลือกวิธีเพิ่มข้อสอบ" }, { value: "pdf", label: "ใช้ไฟล์ PDF" }, { value: "structured", label: "กรอกข้อสอบในระบบ" }]} />
            <span className="text-xs text-slate-600">สถานะ {statusLabel}</span>
          </div>
        </li>;
      })}</ul>}
    </section>}
    <section id="exam-version-revisions" className="hidden">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-bold">Exam Versions · ชุด {set.name}</h3><p className="text-xs text-slate-500">Draft และประวัติ Published ใช้ Stable ID แยกจากข้อมูล Legacy</p></div>
      <Button disabled={!canAdd || busy} onClick={() => run(() => create())}><LuFilePlus2 className="mr-1 inline" />สร้าง Draft</Button>
    </div>
    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
      <WebBAdminInput aria-label="ชื่อ Exam Version" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="ชื่อ Version หรือ Revision" />
      <Button variant="outline" disabled={!canEdit || !selected || selected.manifest.status !== "draft" || busy} onClick={() => run(saveLabel)}><LuPencil className="mr-1 inline" />บันทึกชื่อ Draft</Button>
    </div>
    <div className="mt-3 flex flex-wrap gap-2" aria-label="ประวัติ Exam Versions">
      {rows.length ? rows.map((row) => <button type="button" key={row.manifest.examVersionId} onClick={() => select(row.manifest.examVersionId)}
        className={`rounded-lg border px-3 py-2 text-left text-xs ${selectedVersionId === row.manifest.examVersionId ? "border-indigo-500 bg-indigo-50" : "border-slate-200"}`}>
        <span className="font-semibold">{row.manifest.versionLabel}</span> · Revision {row.revision} · <Badge tone={row.manifest.status === "published" ? "green" : "amber"}>{row.manifest.status}</Badge>
      </button>) : <p className="text-xs text-slate-500">ยังไม่มี Exam Version ของชุดนี้</p>}
    </div>
    </section>
    {selected && <div className="mt-4 space-y-3 border-t border-slate-200 pt-3 text-xs">
      <p className="break-all text-slate-600">Version ID: {selected.manifest.examVersionId} · Manifest SHA-256: {selected.manifest.manifestHash}</p>
      <p>Questions {selected.manifest.questionMap.length} · PDF {selected.manifest.artifacts.length} · Answer Keys {selected.content?.answerKey.entries.length || 0} · Scoring {selected.content?.scoring.entries.length || 0} · Reviewer {selected.content?.review?.reviewerId || "ยังไม่มี"}</p>
      {isLiveWebbAdmin() && <section id="exam-version-pdf" className="scroll-mt-3 space-y-3 rounded border border-slate-200 bg-white p-3" aria-label="ไฟล์ PDF ที่บันทึกใน Draft Version">
        <div>
          <h4 className="font-semibold">ไฟล์ PDF ใน Draft Version นี้</h4>
          <p className="text-slate-600">ไฟล์และรายการนี้อ่านกลับจาก WebB API และฐานข้อมูล เมื่อออกจากหน้าแล้วกลับมา รายการจะยังอยู่ใน Version เดิม</p>
        </div>
        {selected.manifest.status === "draft" && <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
          <AdminSelect ariaLabel="เลือก PDF Part สำหรับบันทึก" value={pdfPartId} onChange={setPdfPartId} disabled={busy || selectedPdfParts.length === 0}
            options={[{ value: "", label: "เลือก PDF Part" }, ...selectedPdfParts.map((part) => ({ value: part.partId, label: `${part.partCode} · ${part.title}` }))]} />
          <WebBAdminInput aria-label="เลือกไฟล์ PDF สำหรับ Draft Version" type="file" accept="application/pdf,.pdf" disabled={busy || selectedPdfParts.length === 0}
            onChange={(event) => setPendingPdf(event.target.files?.[0] || null)} />
          <Button variant="outline" disabled={!canEdit || busy || !pendingPdf || !pdfPartId || selectedPdfParts.length === 0} onClick={() => run(uploadDraftPdf)}>
            <LuUpload className="mr-1 inline" aria-hidden="true" />บันทึก PDF ใน Draft
          </Button>
        </div>}
        {selected.manifest.artifacts.length === 0 ? <p role="status" className="text-slate-600">Draft นี้ยังไม่มีไฟล์ PDF ที่บันทึกสำเร็จ</p> :
          <ul className="space-y-2">{selected.manifest.artifacts.map((artifact) => {
            const part = selected.manifest.parts?.find((item) => item.partId === artifact.partId);
            return <li key={artifact.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 px-3 py-2">
              <span>{part ? `${part.partCode} · ${part.title}` : artifact.partCode || artifact.partId} · Artifact {artifact.id}</span>
              {selected.manifest.status === "draft" && <a className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-indigo-700 hover:bg-indigo-50"
                href={buildAdminArtifactPreviewUrl(selected.manifest.examVersionId, artifact.id)} target="_blank" rel="noopener noreferrer">
                <LuExternalLink aria-hidden="true" />เปิดดู PDF
              </a>}
            </li>;
          })}</ul>}
      </section>}
      {isLiveWebbAdmin() && selected.manifest.status === "draft" && <section id="exam-version-slots" className="scroll-mt-3 space-y-2 rounded border border-slate-200 bg-white p-3" aria-label="PDF Answer Slots">
        <div><h4 className="font-semibold">Answer Slots · PDF Part</h4><p>กำหนด Slot Key, ลำดับ และรูปแบบคำตอบจากสัญญา Version/Part โดยผู้ดูแลเอง ระบบไม่อนุมานจำนวนข้อจาก PDF</p></div>
        {selectedPdfParts.length === 0 ? <p role="status">Draft นี้ยังไม่มี PDF Part ที่กำหนดไว้</p> : <>
          <AdminSelect ariaLabel="PDF Part สำหรับ Answer Slots" value={answerSlotPartId} onChange={(value) => { setAnswerSlotPartId(value); setEditingAnswerSlotId(""); setAnswerSlotKey(""); }} disabled={busy}
            options={selectedPdfParts.map((part) => ({ value: part.partId, label: `${part.partCode} · ${part.title}` }))} />
          {answerSlotsLoading && <p role="status">กำลังโหลด Answer Slots…</p>}
          {answerSlotsError && <p role="alert" className="text-rose-700">{answerSlotsError}</p>}
          {!answerSlotsLoading && !answerSlotsError && <>
            {canEdit && answerSlots.length > 0 && (
              <div className="flex justify-end pb-1">
                <Button
                  variant="outline"
                  aria-label="ลบ Answer Slot ทั้งหมด"
                  title="ลบ Answer Slot ทั้งหมด"
                  disabled={!canEdit || busy}
                  onClick={() => run(removeAllAnswerSlots)}
                  className="inline-flex items-center gap-1.5 border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300"
                >
                  <LuTrash2 aria-hidden="true" className="size-4" />
                  <span>ลบทั้งหมด</span>
                </Button>
              </div>
            )}
            <WebBAdminTable rows={answerSlots} getSearchText={(slot) => `${slot.slotKey} ${slot.ordinal} ${slot.responseType}`}
            ariaLabel="ตาราง Answer Slots ของ PDF Part" emptyMessage="Part นี้ยังไม่มี Answer Slot" hideCsvExport>
            {(pageRows) => <table className="w-full"><thead><tr><th className={adminTableHeadClass}>ลำดับ</th><th className={adminTableHeadClass}>Slot Key</th><th className={adminTableHeadClass}>รูปแบบคำตอบ</th><th className={adminTableHeadClass}>จัดการ</th></tr></thead>
              <tbody>{pageRows.map((slot) => <tr key={slot.id}><td className={adminTableCellClass}>{slot.ordinal}</td><td className={adminTableCellClass}>{slot.slotKey}</td><td className={adminTableCellClass}>{slot.responseType}</td>
                <td className={`${adminTableCellClass} whitespace-nowrap`}><Button variant="outline" aria-label={`แก้ไข Answer Slot ${slot.slotKey}`} title="แก้ไข Answer Slot" disabled={!canEdit || busy} onClick={() => {
                  setEditingAnswerSlotId(slot.id); setAnswerSlotKey(slot.slotKey); setAnswerSlotOrdinal(slot.ordinal); setAnswerSlotResponseType(slot.responseType);
                }}><LuPencil aria-hidden="true" /><span className="sr-only">แก้ไข</span></Button>{" "}
                  <Button variant="outline" aria-label={`ลบ Answer Slot ${slot.slotKey}`} title="ลบ Answer Slot" disabled={!canEdit || busy} onClick={() => run(() => removeAnswerSlot(slot))}><LuTrash2 aria-hidden="true" /><span className="sr-only">ลบ</span></Button></td></tr>)}</tbody></table>}
          </WebBAdminTable></>}
          {canEdit && <div className="grid gap-2 sm:grid-cols-4">
            <WebBAdminInput aria-label="Answer Slot Key" value={answerSlotKey} disabled={busy} placeholder="Slot Key ที่กำหนดเอง" onChange={(event) => setAnswerSlotKey(event.target.value)} />
            <WebBAdminInput aria-label="ลำดับ Answer Slot" type="number" min="1" step="1" value={answerSlotOrdinal} disabled={busy} onChange={(event) => setAnswerSlotOrdinal(Number(event.target.value))} />
            <AdminSelect ariaLabel="รูปแบบคำตอบของ Answer Slot" value={answerSlotResponseType} disabled={busy} onChange={(value) => setAnswerSlotResponseType(value as AdminAnswerSlotInput["responseType"])}
              options={[{ value: "single", label: "Single choice" }, { value: "multiple", label: "Multiple choice" }, { value: "linked", label: "Linked response" }]} />
            <div className="flex gap-2"><Button variant="outline" disabled={!canEdit || busy || answerSlotsLoading} onClick={() => run(saveAnswerSlot)}>
              {editingAnswerSlotId ? <><LuPencil className="mr-1 inline" />บันทึก Slot</> : <><LuFilePlus2 className="mr-1 inline" />เพิ่ม Slot</>}
            </Button>{editingAnswerSlotId && <Button variant="outline" disabled={busy} onClick={() => { setEditingAnswerSlotId(""); setAnswerSlotKey(""); }}>ยกเลิก</Button>}</div>
          </div>}
        </>}
      </section>}
      {isLiveWebbAdmin() && selected.manifest.status === "draft" && <section id="exam-version-questions" className="scroll-mt-3 space-y-2 rounded border border-slate-200 bg-white p-3" aria-label="Structured Question Authoring">
        <div><h4 className="font-semibold">สร้าง Structured Questions · บันทึกเฉพาะข้อมูลที่ผู้ดูแลกรอก</h4><p>แต่ละข้อและลำดับต้องเพิ่มโดยผู้ดูแลเอง ระบบไม่อ่านจำนวนจาก PDF และไม่สร้าง Answer Slots</p></div>
        {questionError && <p role="alert" className="text-rose-700">{questionError}</p>}
        <div className="grid gap-2 md:grid-cols-4">
          <AdminSelect ariaLabel="Structured Part" value={questionPartId} onChange={setQuestionPartId} disabled={!canEdit || busy}
            options={[{ value: "", label: "เลือก Structured Part" }, ...(selected.manifest.parts || []).filter((part) => part.contentMode === "structured").map((part) => ({ value: part.partId, label: `${part.partCode} · ${part.title}` }))]} />
          <WebBAdminInput aria-label="ลำดับข้อที่ผู้ดูแลกำหนด" type="number" min="1" value={questionOrdinal} disabled={!canEdit || busy} onChange={(event) => setQuestionOrdinal(Number(event.target.value))} />
          <AdminSelect ariaLabel="Question Schema Version" value={String(questionSchemaVersion)} onChange={(value) => setQuestionSchemaVersion(Number(value) as 1 | 2)} disabled={!canEdit || busy}
            options={[{ value: "1", label: "Legacy Schema v1" }, { value: "2", label: "Dynamic Schema v2" }]} />
          {questionSchemaVersion === 1
            ? <AdminSelect ariaLabel="รูปแบบคำตอบ" value={questionResponseType} onChange={(value) => setQuestionResponseType(value as LegacyResponseType)} disabled={!canEdit || busy}
              options={[{ value: "single", label: "Single choice" }, { value: "multiple", label: "Multiple choice" }, { value: "linked", label: "Linked response" }]} />
            : <AdminSelect ariaLabel="Dynamic Response Type" value={dynamicResponseType} onChange={(value) => setDynamicResponseType(value as DynamicResponseType)} disabled={!canEdit || busy}
              options={[{ value: "single-choice", label: "Single choice" }, { value: "multiple-choice", label: "Multiple choice" }, { value: "numeric", label: "Numeric" }, { value: "short-text", label: "Short text" }, { value: "linked", label: "Linked response" }, { value: "manual", label: "Manual grading" }]} />}
          <Button variant="outline" disabled={!canEdit || busy} onClick={() => run(addAuthoredQuestion)}><LuFilePlus2 className="mr-1 inline" />เพิ่มข้อที่กรอก</Button>
        </div>
        <WebBAdminInput aria-label="ข้อความคำถาม" value={questionPrompt} placeholder="กรอกข้อความคำถาม" disabled={!canEdit || busy} onChange={(event) => setQuestionPrompt(event.target.value)} />
        {(questionSchemaVersion === 1 || dynamicResponseType === "single-choice" || dynamicResponseType === "multiple-choice") && <label className="block">ตัวเลือก · หนึ่งตัวเลือกต่อหนึ่งบรรทัด<textarea aria-label="ตัวเลือกคำถาม" value={questionChoices} disabled={!canEdit || busy} onChange={(event) => setQuestionChoices(event.target.value)} className="mt-1 min-h-24 w-full rounded border border-slate-300 p-2" /></label>}
        {questionSchemaVersion === 2 && dynamicResponseType === "numeric" && <div className="grid gap-2 sm:grid-cols-2"><WebBAdminInput aria-label="Numeric precision" type="number" min="0" max="12" value={numericPrecision} onChange={(event) => setNumericPrecision(Number(event.target.value))} /><WebBAdminInput aria-label="Numeric tolerance" type="number" min="0" step="any" value={numericTolerance} onChange={(event) => setNumericTolerance(Number(event.target.value))} /></div>}
        {questionSchemaVersion === 2 && dynamicResponseType === "linked" && <label className="block">Linked Response IDs · หนึ่ง ID ต่อบรรทัด<textarea aria-label="Linked Response IDs" value={linkedResponseIds} onChange={(event) => setLinkedResponseIds(event.target.value)} className="mt-1 min-h-20 w-full rounded border border-slate-300 p-2" /></label>}
        {questionSchemaVersion === 2 && dynamicResponseType === "manual" && <WebBAdminInput aria-label="Manual grading rubric ID" value={manualRubricId} placeholder="Rubric ID ที่ผู้ดูแลกำหนด" onChange={(event) => setManualRubricId(event.target.value)} />}
        <ul className="space-y-1">{authoredQuestions.map((question) => <li key={question.id} className="flex items-center justify-between gap-2 border-b py-1">
          <span>{question.partId} · ข้อ {question.ordinal} · {question.content.prompt}</span>
          <Button variant="outline" aria-label={`ลบ Question ${question.id}`} title="ลบ Question" disabled={!canEdit || busy} onClick={() => setAuthoredQuestions((current) => current.filter((row) => row.id !== question.id))}><LuTrash2 aria-hidden="true" /> ลบ</Button>
        </li>)}</ul>
        <Button variant="outline" disabled={!canEdit || busy} onClick={() => run(saveAuthoredQuestions)}>บันทึก Questions ใน Draft Version</Button>
        <div className="space-y-2 border-t pt-3">
          <h4 className="font-semibold">Structured Import · Schema Version 1</h4>
          <p>ใส่ stable IDs และ Part/Ordinal ที่ผู้ดูแลกำหนด แล้ว Preview ตรวจข้อผิดพลาดก่อน Commit</p>
          <textarea aria-label="Structured Question Import JSON" value={importJson} disabled={!canEdit || busy} onChange={(event) => { setImportJson(event.target.value); setImportPreview(null); setImportError(""); }} className="min-h-36 w-full rounded border border-slate-300 p-2 font-mono" placeholder={'{"schemaVersion":1,"questions":[]}'} />
          {importError && <p role="alert" className="text-rose-700">{importError}</p>}
          <div className="flex gap-2"><Button variant="outline" disabled={!canEdit || busy || !importJson.trim()} onClick={() => run(async () => { try { await previewImport(); } catch (error) { setImportError(error instanceof Error ? error.message : "Preview ไม่สำเร็จ"); throw error; } })}>Preview Import</Button>
            <Button disabled={!canEdit || busy || !importPreview?.valid} onClick={() => run(async () => { try { await commitImport(); } catch (error) { setImportError(error instanceof Error ? error.message : "Commit ไม่สำเร็จ"); throw error; } })}>Commit Import</Button></div>
          {importPreview && <div role="status"><p>{importPreview.valid ? `Preview ผ่าน · ${importPreview.rowCount} Questions · SHA-256 ${importPreview.importHash}` : `Preview พบ ${importPreview.issues.length} ปัญหา · ยัง Commit ไม่ได้`}</p>
            {importPreview.issues.map((issue, index) => <p key={`${issue.row}-${issue.code}-${index}`} className="text-rose-700">แถว {issue.row}: {issue.code}</p>)}</div>}
        </div>
      </section>}
      {selected.manifest.status === "draft" ? <div id="exam-version-review" className="scroll-mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={!canEdit || busy} onClick={() => run(captureContent)}>บันทึก Questions / Key / Scoring / PDF จากฟอร์มปัจจุบัน</Button>
        {!isLiveWebbAdmin() && <AdminSelect ariaLabel="เลือก Reviewer" value={reviewerId} onChange={setReviewerId}
          options={[{ value: "", label: "เลือก Reviewer" }, ...eligibleReviewers.map((admin) => ({ value: admin.id, label: `${admin.name} (${admin.id})` }))]} disabled={!canReview} />}
        <Button variant="outline" disabled={!(canReview || (isLiveWebbAdmin() && canEdit)) || busy} onClick={() => run(review)}><LuCheck className="mr-1 inline" />{isLiveWebbAdmin() ? (selected.contentAuthorIds?.includes(liveReviewerId) ? "ส่งให้ Reviewer" : "อนุมัติ Review") : "บันทึก Review"}</Button>
        <Button disabled={!canPublish || busy} onClick={() => run(onPublish)}>เผยแพร่ Version</Button>
      </div> : <Button variant="outline" disabled={!canAdd || busy} onClick={() => run(() => create(selected.manifest.examVersionId))}><LuRotateCcw className="mr-1 inline" />สร้าง Revision จาก Published</Button>}
    </div>}
    </div>
    {selected && <div role="region" aria-label="เฉลยรายข้อ" className="min-h-0 overflow-y-auto space-y-3 pr-1">
      {selected.manifest.status === "draft" && (selected.content || isLiveWebbAdmin()) && <div id="exam-version-scoring" className="scroll-mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        <p className="font-semibold">แก้ข้อมูล Draft ของ Version นี้โดยตรง (ไม่เปลี่ยนเฉลย Legacy)</p>
        {selected.manifest.questionMap.length === 0 && <p role="status" className="rounded-lg bg-slate-50 px-3 py-2 text-slate-600">ยังไม่มีข้อสอบที่บันทึกใน Draft นี้ จึงยังไม่มีช่องเฉลยและคะแนน · เลือก “กรอกข้อสอบในระบบ” และเพิ่ม Question ก่อน</p>}
        <WebBAdminTable rows={selected.manifest.questionMap.slice()} getSearchText={(question) => `${question.partId} ${question.ordinal} ${question.questionId}`}
          ariaLabel="เฉลยและ Scoring ของ Draft Version" pageSize={10} hideCsvExport>
          {(pageRows) => <table className="w-full"><thead><tr><th className={adminTableHeadClass}>ข้อ</th><th className={adminTableHeadClass}>หมวดคะแนน</th><th className={adminTableHeadClass}>เฉลย</th><th className={adminTableHeadClass}>รูปแบบ</th><th className={adminTableHeadClass}>คะแนนเต็ม</th><th className={adminTableHeadClass}>คะแนนบางส่วน</th></tr></thead>
            <tbody>{pageRows.map((question) => {
              const row = draftRows.find((item) => item.questionId === question.questionId);
              const authored = authoredQuestions.find((item) => item.id === question.questionId);
              const dynamic = authored?.content.schemaVersion === 2;
              const response = authored?.content.schemaVersion === 2 ? authored.content.response : undefined;
              const responseIds = (response?.config as { responseIds?: unknown } | undefined)?.responseIds;
              const manual = response?.type === "manual";
              const categories = selected.partCategories?.[question.partId] || [];
              return <tr key={question.questionId}><td className={adminTableCellClass}>{question.partId.toUpperCase()} · {question.ordinal}</td>
                <td className={adminTableCellClass}>{categories.length > 0
                  ? <AdminSelect ariaLabel={`หมวดคะแนน ข้อ ${question.ordinal}`} value={row?.categoryId || ""} disabled={!canEdit}
                    onChange={(value) => editDraftRow(question.questionId, { categoryId: value })}
                    options={[{ value: "", label: "เลือกหมวด" }, ...categories.map((category) => ({ value: category.id, label: category.name }))]} />
                  : <span className="text-slate-400">—</span>}</td>
                <td className={adminTableCellClass}><WebBAdminInput aria-label={`เฉลย ${question.questionId}`} title={dynamic ? "กรอกค่า JSON เช่น \"A\", 12 หรือ [\"A\",\"B\"]" : undefined} value={row?.value || ""} disabled={!canEdit || manual} onChange={(event) => editDraftRow(question.questionId, { value: event.target.value })} /></td>
                <td className={adminTableCellClass}>{dynamic
                  ? manual ? <span>Manual ยังไม่รองรับ</span>
                    : <AdminSelect ariaLabel={`วิธีคิดคะแนน ${question.questionId}`} value={row?.algorithm || "exact-match"} disabled={!canEdit} onChange={(value) => editDraftRow(question.questionId, { algorithm: value })} options={[
                      { value: "exact-match", label: "ตรงทั้งหมด" },
                      ...(response?.type === "linked" && Array.isArray(responseIds) && responseIds.length === 3 ? [{ value: "three-statement", label: "3 ข้อย่อย · ถูก 2 ได้ครึ่งคะแนน ถูก 3 ได้เต็ม" }] : []),
                      ...(response?.type === "numeric" ? [{ value: "numeric-tolerance", label: "ช่วงคลาดเคลื่อน" }] : []),
                      ...(response?.type === "multiple-choice" ? [{ value: "weighted-multiple", label: "ถ่วงน้ำหนัก" }] : []),
                    ]} />
                  : <AdminSelect ariaLabel={`รูปแบบคะแนน ${question.questionId}`} value={row?.responseType || "single"} disabled={!canEdit} onChange={(value) => editDraftRow(question.questionId, { responseType: value as DraftRow["responseType"] })} options={[{ value: "single", label: "Single" }, { value: "multiple", label: "Multiple" }, { value: "linked", label: "Linked" }]} />}</td>
                <td className={adminTableCellClass}><WebBAdminInput aria-label={`คะแนนเต็ม ${question.questionId}`} type="number" min="0" value={row?.maxScore ?? 1} disabled={!canEdit || manual} onChange={(event) => editDraftRow(question.questionId, { maxScore: Number(event.target.value) })} /></td>
                <td className={adminTableCellClass}>{dynamic
                  ? <WebBAdminInput aria-label={`Scoring config JSON ${question.questionId}`} title="JSON config สำหรับช่วงคลาดเคลื่อนหรือถ่วงน้ำหนัก" value={row?.config || ""} disabled={!canEdit || manual || row?.algorithm === "exact-match"} onChange={(event) => editDraftRow(question.questionId, { config: event.target.value })} />
                  : <WebBAdminInput aria-label={`คะแนนบางส่วน ${question.questionId}`} type="number" min="0" value={row?.partialScore ?? 0} disabled={!canEdit} onChange={(event) => editDraftRow(question.questionId, { partialScore: Number(event.target.value) })} />}</td>
              </tr>;
            })}</tbody></table>}
        </WebBAdminTable>
        <Button variant="outline" disabled={!canEdit || busy || selected.manifest.questionMap.length === 0} onClick={() => run(saveDraftRows)}>บันทึกการแก้ Draft</Button>
      </div>}
    </div>}
    </div>
  </Panel>;
}
