"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";

import { getClientReadiness } from "./admin/client-readiness-model";

import AdminSelect from "@/components/ui/AdminSelect";
import { LuEye, LuPencil, LuTrash2 } from "react-icons/lu";
import WebBAdminClientReference from "./WebBAdminClientReference";
import WebBAdminInput from "./WebBAdminInput";
import { AdminSwitch, Badge, Button, Panel } from "./WebBAdminPrimitives";
import WebBAdminTable, {
  adminTableCellClass,
  adminTableHeadClass,
} from "./WebBAdminTable";
import { Section, type ExamTab } from "./admin/AdminSection";
import type { DemoExamSet, DemoProduct } from "./admin/admin-domain-types";
import { WEBB_PRODUCTS, formatBaht } from "./data";
import { getExamPlan } from "./exam-documents";
import { confirmWebBAction } from "./confirm";
import { fetchAdminTrialSettingsApi, updateAdminTrialSettingsApi } from "./admin/webb-admin-api";
import WebBExam from "./WebBExam";
import { fetchWebbTrialCatalogApi } from "./webb-client-api";
import { getTrialDisplayTitle, TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH } from "./trial-display-title";

const td = adminTableCellClass;
const th = adminTableHeadClass;
const firstProductTemplate = WEBB_PRODUCTS[0];

type WebBAdminProductsScreenModel = {
  offerTable: boolean;
  activeScreen: string;
  initialFamilyId: string | undefined;
  selectedExamProduct: DemoProduct | null;
  examView: "table" | "detail";
  selectedExamSet: DemoExamSet | null;
  openSales: boolean;
  updateProduct: (product: DemoProduct) => void;
  createProduct: (product: Omit<DemoProduct, "id"> & {
    id: string; familyId?: string | null; subjectId?: string | null; position?: number; offerPosition?: number;
  }) => Promise<DemoProduct | null>;
  createTrialOffering: (input: { productId: string; sourceSetId: string; name: string }) => Promise<{ productId: string; offerId: string; examSetId: string; name: string }>;
  setTrialOfferingStatus: (product: DemoProduct, status: "ACTIVE" | "INACTIVE") => Promise<void>;
  liveCatalog: boolean;
  catalogReady: boolean;
  allExamProducts: DemoProduct[];
  examSets: DemoExamSet[];
  visibleExamProducts: DemoProduct[];
  examSummary: (product: DemoProduct) => {
    entitledCount: number;
    requestCount: number;
    attemptCount: number;
    resultCount: number;
  };
  setSelectedExamProductId: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  setExamView: import("react").Dispatch<
    import("react").SetStateAction<"table" | "detail">
  >;
  setExamTab: import("react").Dispatch<import("react").SetStateAction<ExamTab>>;
  setPendingExamFile: import("react").Dispatch<
    import("react").SetStateAction<File | null>
  >;
  logAction: (
    action: string,
    target: string,
    notice?: "success" | "info" | "none",
  ) => void;
  selectManagedExamProduct: (productId: string) => void;
  selectTrialExamSet: (productId: string, examSetId: string) => void;
  deleteProduct: (product: DemoProduct) => Promise<void>;
  openProductPricing: (productId: string) => void;
};

export default function WebBAdminProductsScreen({
  model,
}: {
  model: WebBAdminProductsScreenModel;
}) {
  const {
    offerTable,
    activeScreen,
    initialFamilyId,
    selectedExamProduct,
    examView,
    selectedExamSet,
    openSales,
    updateProduct,
    createProduct,
    createTrialOffering,
    setTrialOfferingStatus,
    liveCatalog,
    catalogReady,
    allExamProducts,
    examSets,
    visibleExamProducts,
    examSummary,
    setSelectedExamProductId,
    setExamView,
    setExamTab,
    setPendingExamFile,
    logAction,
    selectManagedExamProduct,
    selectTrialExamSet,
    deleteProduct,
    openProductPricing,
  } = model;
  const [createOpen, setCreateOpen] = useState(false);
  const [newTemplateId, setNewTemplateId] = useState("");
  const [newPrice, setNewPrice] = useState(String(firstProductTemplate?.price ?? 100));
  const [newPayPrice, setNewPayPrice] = useState(String((firstProductTemplate?.price ?? 100) + Math.ceil((firstProductTemplate?.price ?? 100) * 0.1)));
  const [newTrial, setNewTrial] = useState(false);
  const [newTrialProductId, setNewTrialProductId] = useState("");
  const [newTrialSetId, setNewTrialSetId] = useState("");
  const [newTrialName, setNewTrialName] = useState("");
  const [newSaleOpen, setNewSaleOpen] = useState(false);
  const [trialStatusSaving, setTrialStatusSaving] = useState<string | null>(null);
  const [trialDurationDraft, setTrialDurationDraft] = useState("15");
  const [trialWarningDraft, setTrialWarningDraft] = useState("5");
  const [trialTitleDraft, setTrialTitleDraft] = useState<string | null>(null);
  const [trialSettingsSaving, setTrialSettingsSaving] = useState(false);
  const trialSettingsDisabled = trialTitleDraft === null || trialSettingsSaving;
  const [trialPreview, setTrialPreview] = useState<DemoProduct | null>(null);
  const [trialActualCounts, setTrialActualCounts] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    if (activeScreen !== "trial-exams" || !liveCatalog || !catalogReady || examView !== "detail") return;
    const params = new URLSearchParams(window.location.search);
    const productId = params.get("product");
    const setId = params.get("set");
    if (!productId || !setId || (selectedExamProduct?.id === productId && selectedExamProduct.examSetId === setId)) return;
    if (allExamProducts.some((product) => product.trial && product.id === productId && product.examSetId === setId)) {
      selectTrialExamSet(productId, setId);
    }
  }, [activeScreen, allExamProducts, catalogReady, examView, liveCatalog, selectTrialExamSet, selectedExamProduct]);

  useEffect(() => {
    if (activeScreen !== "trial-exams" || !liveCatalog) return;
    let active = true;
    const reload = () => { void fetchWebbTrialCatalogApi().then((rows) => {
      if (active) setTrialActualCounts(new Map(rows.map((row) => [row.setId, row.questionCount])));
    }).catch(() => { if (active) setTrialActualCounts(null); }); };
    reload();
    window.addEventListener("webb-content-saved", reload);
    return () => { active = false; window.removeEventListener("webb-content-saved", reload); };
  }, [activeScreen, liveCatalog]);
  const availableProductTemplates = WEBB_PRODUCTS.filter((template) => !allExamProducts.some((product) => product.id === template.id));
  const selectedTemplate = availableProductTemplates.find((template) => template.id === newTemplateId) || availableProductTemplates[0];
  const trialProducts = [...new Map(allExamProducts.filter((product) => product.trial).map((product) => [product.id, product])).values()];
  const orderedVisibleExamProducts = useMemo(() => {
    if (activeScreen !== "trial-exams") return visibleExamProducts;
    const setById = new Map(examSets.map((set) => [set.id, set]));
    return [...visibleExamProducts].sort((left, right) => {
      const leftSet = setById.get(left.examSetId || "");
      const rightSet = setById.get(right.examSetId || "");
      return (leftSet?.position ?? 0) - (rightSet?.position ?? 0) ||
        (leftSet?.name ?? left.examSetName ?? "").localeCompare(rightSet?.name ?? right.examSetName ?? "", "th") ||
        (left.offerPosition ?? 0) - (right.offerPosition ?? 0) ||
        left.name.localeCompare(right.name, "th") ||
        (left.offerId ?? left.id).localeCompare(right.offerId ?? right.id);
    });
  }, [activeScreen, examSets, visibleExamProducts]);
  const selectedTrialProduct = trialProducts.find((product) => product.id === newTrialProductId) || trialProducts[0];
  const selectedTrialFamilyId = examSets.find((set) => set.id === selectedTrialProduct?.examSetId)?.familyId;
  const availableTrialSets = examSets.filter((set) =>
    (set.parts?.length || 0) > 0 &&
    (selectedTrialFamilyId ? set.familyId === selectedTrialFamilyId : true),
  );
  const selectedTrialSet =
    availableTrialSets.find((set) => set.id === newTrialSetId) ||
    availableTrialSets.find((set) => set.id === selectedTrialProduct?.examSetId) ||
    availableTrialSets[0];

  useEffect(() => {
    if (activeScreen !== "trial-exams" || !liveCatalog) return;
    let active = true;
    void fetchAdminTrialSettingsApi().then(({ data }) => {
      if (active) {
        setTrialDurationDraft(String(data.durationMinutes));
        setTrialWarningDraft(String(data.warningMinutes));
        setTrialTitleDraft(data.displayTitle);
      }
    }).catch((error) => {
      if (active) toast.error(error instanceof Error ? error.message : "โหลดการตั้งค่าชุดทดลองไม่สำเร็จ");
    });
    return () => { active = false; };
  }, [activeScreen, liveCatalog]);

  async function saveTrialSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (trialTitleDraft === null || trialSettingsSaving) return;
    const durationMinutes = Number(trialDurationDraft);
    const warningMinutes = Number(trialWarningDraft);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
      toast.error("เวลาสอบรวมต้องเป็นจำนวนเต็ม 1–1440 นาที");
      return;
    }
    if (!Number.isInteger(warningMinutes) || warningMinutes < 0 || warningMinutes > durationMinutes) {
      toast.error("เวลาเตือนต้องเป็นจำนวนเต็ม 0–เวลาสอบรวม (0 เพื่อปิด)");
      return;
    }
    setTrialSettingsSaving(true);
    try {
      const { data } = await updateAdminTrialSettingsApi({
        displayTitle: trialTitleDraft,
        durationMinutes,
        warningMinutes,
      });
      setTrialTitleDraft(data.displayTitle);
      setTrialDurationDraft(String(data.durationMinutes));
      setTrialWarningDraft(String(data.warningMinutes));
      toast.success("บันทึกชื่อกลาง เวลาสอบ และเวลาเตือนแล้ว");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "บันทึกการตั้งค่าชุดทดลองไม่สำเร็จ");
    } finally {
      setTrialSettingsSaving(false);
    }
  }
  function previewTrialExam(product: DemoProduct) {
    if (!product.examSetId || !liveCatalog) {
      toast.warn("Preview ต้องเชื่อมต่อกับชุดข้อสอบจริงใน WebB");
      return;
    }
    setTrialPreview(product);
  }
  async function addTrialSet() {
    if (!catalogReady || !selectedTrialProduct || !selectedTrialSet) return;
    const name = `ชุดทดลอง ${allExamProducts.filter((product) => product.trial).length + 1}`;
    try {
      const saved = await createTrialOffering({ productId: selectedTrialProduct.id, sourceSetId: selectedTrialSet.id, name });
      selectTrialExamSet(saved.productId, saved.examSetId);
      setExamView("detail");
      setExamTab("content");
      setPendingExamFile(null);
      logAction("เพิ่มชุดทดลอง", `${selectedTrialProduct.name} · ${saved.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "เพิ่มชุดทดลองไม่สำเร็จ");
    }
  }
  async function submitNewProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeScreen === "trial-exams") {
      if (!selectedTrialProduct || !selectedTrialSet || !selectedTrialSet.parts?.length) {
        toast.error("เลือกชุดสอบจาก DB ที่มี Part ก่อนเพิ่มชุดทดลอง");
        return;
      }
      const setName = newTrialName.trim();
      if (!setName) { toast.error("กรอกชื่อชุดทดลองก่อนบันทึก"); return; }
      try {
        const saved = await createTrialOffering({
          productId: selectedTrialProduct.id,
          sourceSetId: selectedTrialSet.id,
          name: setName,
        });
        selectTrialExamSet(saved.productId, saved.examSetId);
        setExamView("detail");
        setExamTab("content");
        setCreateOpen(false);
        setNewTrialName("");
        logAction("เพิ่มชุดทดลอง", `${selectedTrialProduct.name} · ชุด ${setName}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "เพิ่มชุดทดลองไม่สำเร็จ");
      }
      return;
    }
    if (!selectedTemplate) {
      toast.error("ไม่มีชนิด Offer ที่ยังเพิ่มได้");
      return;
    }
    const price = Number(newPrice);
    const payPrice = Number(newPayPrice);
    if (!newTrial && (!Number.isFinite(price) || price <= 0 || !Number.isFinite(payPrice) || payPrice <= 0)) {
      toast.error("ราคาสินค้าและยอดเรียกเก็บต้องมากกว่า 0");
      return;
    }
    try {
      const saved = await createProduct({
        id: selectedTemplate.id,
        name: selectedTemplate.name,
        parts: selectedTemplate.parts,
        price: newTrial ? 0 : price,
        payPrice: newTrial ? 0 : payPrice,
        status: !newTrial && newSaleOpen ? "เปิดขาย" : "ปิดขาย",
        version: "Draft",
        trial: newTrial,
        contentStatus: "Draft",
        sectionIds: getExamPlan(selectedTemplate.id, "A").sections.map((section) => section.id),
        examSetName: "A",
      });
      if (!saved) throw new Error("Catalog persistence is available only in Live mode");
      if (activeScreen === "trial-exams" && saved.examSetId) selectTrialExamSet(saved.id, saved.examSetId);
      else setSelectedExamProductId(saved.id);
      setExamView("detail");
      setExamTab("overview");
      setCreateOpen(false);
      setNewTemplateId("");
      setNewTrial(false);
      setNewSaleOpen(false);
      logAction("สร้างสินค้าและ Offer", saved.name);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "สร้างสินค้าไม่สำเร็จ");
    }
  }
  return (
    <Section
      id="products"
      title={
        offerTable
          ? "สินค้าและแพ็กเกตของชุด A"
          : activeScreen === "exam-management"
            ? "ตั้งค่าราคาและสถานะขาย"
            : activeScreen === "trial-exams"
              ? "ชุดทดลอง"
              : activeScreen === "real-exams" && initialFamilyId === "tpat"
                ? "ชุดสอบ TPAT"
                : activeScreen === "real-exams"
                  ? "ชุดจริง"
                  : "วิชาและชุดข้อสอบ"
      }
      detail={
        offerTable
          ? undefined
          : activeScreen === "exam-management"
            ? `สินค้าที่เลือก: ${selectedExamProduct?.name || "TGAT"} · ชุด A · ใช้ตั้งค่าว่าผู้เรียนซื้ออะไร ราคาเท่าไร และเปิดขายอยู่หรือไม่`
            : activeScreen === "trial-exams"
              ? "จัดการชุดตัวอย่างที่ผู้เรียนทดลองทำได้"
              : activeScreen === "real-exams"
                ? "จัดการชุดขายจริงและเนื้อหาตั้งแต่สินค้าไปจนถึงเฉลย"
                : "จัดการสินค้า เวอร์ชัน ราคา และชุดทดลอง"
      }
      action={liveCatalog && examView === "table" && !createOpen && (activeScreen === "trial-exams" ? trialProducts.length > 0 && availableTrialSets.length > 0 : availableProductTemplates.length > 0) ? (
        <Button type="button" disabled={!catalogReady || (activeScreen === "trial-exams" && !selectedTrialSet)} onClick={() => {
          if (activeScreen === "trial-exams") { void addTrialSet(); return; }
          setNewTrial(false);
          setNewTrialProductId(trialProducts[0]?.id || "");
          setNewTrialSetId(availableTrialSets[0]?.id || "");
          setNewTrialName("");
          setCreateOpen(true);
        }}>
          {activeScreen === "trial-exams" ? "เพิ่มชุดทดลอง" : "เพิ่มสินค้า / Offer"}
        </Button>
      ) : undefined}
    >
      {createOpen && (
        <Panel>
          <form onSubmit={submitNewProduct} aria-labelledby="webb-new-product-title" className="mx-auto max-w-3xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id="webb-new-product-title" className="text-lg font-bold">{activeScreen === "trial-exams" ? "เพิ่มชุดทดลอง" : "เพิ่มสินค้า / Offer / ชุดสอบ"}</h3>
                <p className="mt-1 text-sm text-slate-500">กรอกข้อมูลแล้วบันทึกเพื่อเปิดหน้าแก้ไขชุดข้อสอบ</p>
              </div>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>กลับรายการ</Button>
            </div>
            {activeScreen === "trial-exams" ? (
              <>
                <label className="grid gap-1 text-sm font-semibold">สินค้า Trial ใน DB
                  <AdminSelect ariaLabel="เลือกสินค้า Trial" value={selectedTrialProduct?.id || ""} onChange={(value) => { setNewTrialProductId(value); setNewTrialSetId(""); }} options={trialProducts.map((product) => ({ value: product.id, label: product.name }))} placeholder="เลือกสินค้า Trial..." />
                </label>
                <label className="grid gap-1 text-sm font-semibold">ชุดสอบใน DB (จำนวน Part ตามข้อมูลจริง)
                  <AdminSelect ariaLabel="เลือกชุดสอบจากฐานข้อมูล" value={selectedTrialSet?.id || ""} onChange={(value) => { setNewTrialSetId(value); const set = availableTrialSets.find((item) => item.id === value); if (set && selectedTrialProduct) setNewTrialName(`${selectedTrialProduct.name} · ชุด ${set.name}`); }} options={availableTrialSets.map((set) => ({ value: set.id, label: `ชุด ${set.name} · ${set.parts?.length || 0} Part · ${set.parts?.map((part) => part.title).join(" / ")}` }))} placeholder="เลือกชุดสอบ..." />
                </label>
                <label className="grid gap-1 text-sm font-semibold">ชื่อชุดทดลอง
                  <WebBAdminInput required value={newTrialName} maxLength={120} onChange={(event) => setNewTrialName(event.target.value)} placeholder="กรอกชื่อชุดใหม่" />
                </label>
                <p className="rounded-lg bg-slate-50 p-3 text-sm">ระบบจะสร้าง Exam Set ใหม่และคัดลอก Parts ทั้ง 3 รายการจากชุดต้นแบบใน DB ผ่าน WebB API</p>
              </>
            ) : <label className="grid gap-1 text-sm font-semibold">ชนิด Offer
              <AdminSelect
                ariaLabel="ชนิด Offer"
                value={selectedTemplate?.id || ""}
                onChange={(val) => {
                  setNewTemplateId(val);
                  const template = WEBB_PRODUCTS.find((item) => item.id === val);
                  if (template) {
                    setNewPrice(String(template.price));
                    setNewPayPrice(String(template.price + Math.ceil(template.price * 0.1)));
                  }
                }}
                options={availableProductTemplates.map((template) => ({
                  value: template.id,
                  label: `${template.name} · ${template.parts}`,
                }))}
                placeholder="เลือกชนิด Offer..."
              />
            </label>}
            {activeScreen !== "trial-exams" && <p className="rounded-lg bg-slate-50 p-3 text-sm">พาร์ทและรหัสอ้างอิงมาจากชนิดข้อสอบ WebB ที่ระบบรองรับ เพื่อให้ Authoring และ Exam Plan ใช้ IDs เดียวกัน</p>}
            {activeScreen !== "trial-exams" && <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-semibold">ราคาสินค้า (บาท)<WebBAdminInput type="number" min="1" value={newPrice} onChange={(event) => setNewPrice(event.target.value)} /></label>
              <label className="grid gap-1 text-sm font-semibold">ยอดเรียกเก็บ (บาท)<WebBAdminInput type="number" min="1" value={newPayPrice} onChange={(event) => setNewPayPrice(event.target.value)} /></label>
            </div>}
            {activeScreen !== "trial-exams" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={newSaleOpen} onChange={(event) => setNewSaleOpen(event.target.checked)} />เปิดขาย (การซื้อยังต้องผ่าน Version Readiness)</label>}
            {activeScreen !== "trial-exams" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={newTrial} onChange={(event) => setNewTrial(event.target.checked)} />เป็นชุดทดลอง</label>}
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">ชุดใหม่จะเริ่มเป็น Draft และไม่ถูกเผยแพร่หรือผูก Version อัตโนมัติ</p>
            <div className="flex justify-end gap-2"><Button type="button" onClick={() => setCreateOpen(false)}>ยกเลิก</Button><Button type="submit">บันทึก</Button></div>
          </form>
        </Panel>
      )}
      {!createOpen && <Panel>
        {activeScreen === "trial-exams" && examView === "table" && (
          <form onSubmit={saveTrialSettings} noValidate className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4" aria-labelledby="trial-settings-heading">
            <h3 id="trial-settings-heading" className="font-bold">ตั้งเวลาสอบรวมชุดทดลอง</h3>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="grid w-full gap-1 text-xs font-semibold sm:w-auto sm:min-w-52 sm:flex-1">
                ชื่อกลางสำหรับทดลองสอบ
                <WebBAdminInput
                  value={trialTitleDraft ?? ""}
                  onChange={(event) => setTrialTitleDraft(event.target.value)}
                  maxLength={TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH}
                  disabled={trialSettingsDisabled}
                  aria-describedby="trial-display-title-help"
                  className="rounded-xl px-3 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                เวลาสอบรวม (นาที)
                <WebBAdminInput
                  type="number"
                  min="1"
                  max="1440"
                  value={trialDurationDraft}
                  onChange={(event) => setTrialDurationDraft(event.target.value)}
                  disabled={trialSettingsDisabled}
                  className="w-40 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                แจ้งเตือนเวลา (นาที)
                <WebBAdminInput
                  type="number"
                  min="0"
                  max={trialDurationDraft || "1440"}
                  value={trialWarningDraft}
                  onChange={(event) => setTrialWarningDraft(event.target.value)}
                  disabled={trialSettingsDisabled}
                  className="w-40 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal"
                />
              </label>
              <Button type="submit" disabled={trialSettingsDisabled}>
                {trialSettingsSaving ? "กำลังบันทึก…" : "บันทึก"}
              </Button>
            </div>
          </form>
        )}
        {(activeScreen === "products" ||
          activeScreen === "trial-exams" ||
          activeScreen === "real-exams" ||
          activeScreen === "exam-management") &&
          examView === "detail" &&
          selectedExamProduct ? (
          <div className="space-y-5">
            {!offerTable && (
              <WebBAdminClientReference
                productId={selectedExamProduct.id}
                examSet={selectedExamSet?.name || "A"}
                trial={activeScreen === "trial-exams"}
                section="overview"
                liveProduct={selectedExamProduct}
                liveSet={selectedExamSet}
              />
            )}
            <div>
              <h3 className="font-bold">ตั้งค่าชุดข้อสอบ</h3>
              <p className="mt-1 text-sm text-slate-500">
                {activeScreen === "trial-exams"
                  ? "จัดการเอกสารและเฉลยของชุดนี้จากข้อมูล WebB API"
                  : "การเปลี่ยนแปลงจะบันทึกใน Browser นี้ทันที"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-sm">สถานะที่ผู้เรียนเห็น</b>
                <Badge
                  tone={getClientReadiness(selectedExamProduct, openSales).tone}
                >
                  {getClientReadiness(selectedExamProduct, openSales).label}
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                {activeScreen === "trial-exams"
                  ? "ผู้เรียนจะใช้ข้อสอบจาก Published Version และไฟล์ที่ผูกกับชุดนี้ใน WebB"
                  : selectedExamProduct.trial &&
                    selectedExamProduct.id === "tgat1"
                    ? "TGAT1 เป็นทั้งสินค้าซื้อและทางทดลองฟรี · การทดลองใช้โจทย์คงที่ใน Client"
                    : WEBB_PRODUCTS.some(
                      (item) => item.id === selectedExamProduct.id,
                    )
                      ? "Client รองรับเฉพาะสินค้าที่กำหนดไว้ในหน้าบ้าน · ไฟล์ที่เลือกใน Admin เก็บเป็นข้อมูลอ้างอิงเท่านั้น"
                      : "สินค้าที่สร้างใน Admin ใช้แสดงการจัดการหลังบ้าน · ยังไม่ปรากฏในรายการซื้อหรือห้องสอบของ Client"}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1 text-sm font-semibold text-slate-700">
                เวอร์ชัน
                <WebBAdminInput
                  value={selectedExamProduct.version}
                  onChange={(event) =>
                    updateProduct({ ...selectedExamProduct, version: event.target.value })
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                />
              </label>
              {activeScreen === "trial-exams" ? (
                <div className="grid gap-1 text-sm font-semibold text-slate-700">
                  การเข้าถึง
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-normal">
                    ทดลองฟรี · ไม่ต้องซื้อ
                  </div>
                </div>
              ) : (
                <label className="grid gap-1 text-sm font-semibold text-slate-700">
                  ราคาสินค้า (บาท)
                  <WebBAdminInput
                    type="number"
                    min="0"
                    value={selectedExamProduct.price}
                    onChange={(event) => {
                      const price = Math.max(
                        0,
                        Number(event.target.value) || 0,
                      );
                      updateProduct({ ...selectedExamProduct, price });
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                  />
                </label>
              )}
              {activeScreen !== "trial-exams" && (
                <label className="grid gap-1 text-sm font-semibold text-slate-700">
                  ยอดเรียกเก็บรวม Payso (บาท)
                  <WebBAdminInput
                    type="number"
                    min="0"
                    value={selectedExamProduct.payPrice}
                    onChange={(event) => {
                      const payPrice = Math.max(
                        0,
                        Number(event.target.value) || 0,
                      );
                      updateProduct({ ...selectedExamProduct, payPrice });
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-2.5 font-normal"
                  />
                </label>
              )}
              {activeScreen !== "trial-exams" && (
                <label className="grid gap-1 text-sm font-semibold text-slate-700">
                  สถานะขาย
                  <AdminSelect
                    value={selectedExamProduct.status}
                    options={[
                      { value: "เปิดขาย", label: "เปิดขาย" },
                      { value: "ปิดขาย", label: "ปิดขาย" },
                    ]}
                    onChange={(value) => updateProduct({ ...selectedExamProduct, status: value as DemoProduct["status"] })}
                    className="font-normal"
                    ariaLabel="สถานะขาย"
                  />
                </label>
              )}
              {activeScreen !== "trial-exams" &&
                activeScreen !== "real-exams" &&
                activeScreen !== "exam-management" && (
                  <label className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                    ประเภทชุด
                    <AdminSelect
                      value={selectedExamProduct.trial ? "trial" : "real"}
                      options={[
                        { value: "trial", label: "ชุดทดลอง" },
                        { value: "real", label: "ชุดจริง" },
                      ]}
                      onChange={(value) => updateProduct({ ...selectedExamProduct, trial: value === "trial" })}
                      className="font-normal"
                      ariaLabel="ประเภทชุดข้อสอบ"
                    />
                  </label>
                )}
              <div className="grid gap-1 text-sm font-semibold text-slate-700 sm:col-span-2">
                สถานะเนื้อหา
                <div className="flex items-center rounded-xl border border-slate-200 px-3 py-2.5">
                  <Badge
                    tone={
                      selectedExamProduct.contentStatus === "เผยแพร่"
                        ? "green"
                        : selectedExamProduct.contentStatus === "รอตรวจ"
                          ? "amber"
                          : "blue"
                    }
                  >
                    {selectedExamProduct.contentStatus || "Draft"}
                  </Badge>
                </div>
              </div>
            </div>
            {activeScreen !== "trial-exams" && (
              <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                ราคาสินค้าและยอดเรียกเก็บเป็นข้อมูลตัวอย่างแยกกัน · ค่าบริการ
                Payso และ VAT ขึ้นกับช่องทางชำระ
              </p>
            )}
          </div>
        ) : (
          <WebBAdminTable
            rows={orderedVisibleExamProducts}
            getSearchText={(product) =>
              [
                product.name,
                product.parts,
                product.version,
                product.status,
              ].join(" ")
            }
            searchPlaceholder="ค้นหาชุดข้อสอบหรือสินค้า"
            ariaLabel="รายการชุดข้อสอบและสินค้า"
            emptyMessage={liveCatalog && !catalogReady ? "กำลังโหลดรายการจาก WebB API…" : "ไม่พบชุดข้อสอบตามคำค้น"}
          >
            {(pageProducts) => (
              <table className="w-full min-w-[900px] text-left">
                <thead>
                  <tr>
                    {(activeScreen === "trial-exams"
                      ? [
                        "ชุดทดลอง / พาร์ท",
                        "การเข้าถึง",
                        "จำนวนข้อ",
                        "เปิดใช้งานหน้าบ้าน",
                        "",
                      ]
                      : activeScreen === "real-exams"
                        ? [
                          "ชุดข้อสอบ / พาร์ท",
                          "สิทธิ์สอบ",
                          "คำร้อง",
                          "ประวัติสอบ",
                          "ผลสอบ",
                          "",
                        ]
                        : [
                          "สินค้า / พาร์ท",
                          "เวอร์ชัน",
                          "ราคาสินค้า",
                          "ยอดชำระรวม",
                          "ชุดทดลอง",
                          "มีสินค้า",
                          "สถานะหน้าบ้าน",
                          "การทำงาน",
                        ]
                    ).map((heading) => (
                      <th className={th} key={heading}>
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageProducts.map((product) => {
                    const summary = examSummary(product);
                    const displayName = activeScreen === "trial-exams"
                      ? getTrialDisplayTitle(product.name, product.examSetName)
                      : product.name;
                    const trialSet = activeScreen === "trial-exams" ? examSets.find((set) => set.id === product.examSetId) : null;
                    const trialParts = trialSet?.parts || [];
                    const trialQuestionCount = trialParts.reduce((sum, part) => sum + (typeof part.settings?.questionCount === "number" ? part.settings.questionCount : 0), 0) || trialSet?.questionCount || 0;
                    const clientReadiness = getClientReadiness(
                      product,
                      openSales,
                    );
                    return (
                      <tr key={`${product.id}:${product.examSetId || ""}`}>
                        <td className={td}>
                          <b>{displayName}</b>
                          <small className="mt-1 block text-xs text-slate-400">
                            {product.parts}
                          </small>
                        </td>
                        {activeScreen === "trial-exams" ? (
                          <>
                            <td className={td}>ฟรี · ไม่ต้องซื้อ</td>
                            <td className={td}>{trialActualCounts?.has(product.examSetId || "")
                              ? `${trialActualCounts.get(product.examSetId || "")} ข้อ${trialQuestionCount !== trialActualCounts.get(product.examSetId || "") ? ` (ตั้งค่า ${trialQuestionCount})` : ""}`
                              : `ตั้งค่า ${trialQuestionCount} ข้อ`}</td>
                            <td className={td}>
                              <AdminSwitch
                                checked={product.offerStatus === "ACTIVE"}
                                disabled={trialStatusSaving === product.offerId}
                                ariaLabel={`เปิดใช้งานหน้าบ้าน ${displayName}`}
                                title={product.offerStatus === "ACTIVE" ? "คลิกเพื่อปิดใช้งาน" : "คลิกเพื่อเปิดใช้งาน"}
                                label={
                                  trialStatusSaving === product.offerId
                                    ? "กำลังบันทึก…"
                                    : product.offerStatus === "ACTIVE"
                                      ? "เปิดใช้งาน"
                                      : "ปิดใช้งาน"
                                }
                                onChange={async () => {
                                  if (!product.offerId) return;
                                  setTrialStatusSaving(product.offerId);
                                  try {
                                    await setTrialOfferingStatus(
                                      product,
                                      product.offerStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                                    );
                                    toast.success(
                                      product.offerStatus === "ACTIVE"
                                        ? "ปิดชุดทดลองหน้าบ้านแล้ว"
                                        : "เปิดชุดทดลองหน้าบ้านแล้ว",
                                    );
                                  } catch (error) {
                                    toast.error(
                                      error instanceof Error
                                        ? error.message
                                        : "เปลี่ยนสถานะชุดทดลองไม่สำเร็จ",
                                    );
                                  } finally {
                                    setTrialStatusSaving(null);
                                  }
                                }}
                              />
                            </td>
                            <td className={td}>
                              <div className="flex items-center gap-2">
                                <Button type="button" variant="outline" ariaLabel={`Preview ${displayName}`} title="Preview ข้อสอบทั้งชุด" onClick={() => void previewTrialExam(product)}>
                                  <LuEye aria-hidden="true" className="size-4" />
                                  Preview
                                </Button>
                                <Button type="button" variant="outline" ariaLabel={`แก้ไข ${displayName}`} title="แก้ไขชุดทดลอง" onClick={() => {
                                  if (product.examSetId) selectTrialExamSet(product.id, product.examSetId);
                                  setExamView("detail");
                                  setExamTab("content");
                                  setPendingExamFile(null);
                                }}><LuPencil aria-hidden="true" className="size-4" /></Button>
                                <Button type="button" variant="outline" ariaLabel={`ลบ ${displayName}`} title="ลบชุดทดลอง" onClick={async () => {
                                  const confirmed = await confirmWebBAction({ title: "ลบชุดทดลองนี้?", text: displayName, confirmText: "ลบชุดทดลอง" });
                                  if (!confirmed) return;
                                  try { await deleteProduct(product); toast.success("ลบชุดทดลองแล้ว"); }
                                  catch (error) { toast.error(error instanceof Error ? error.message : "ลบชุดทดลองไม่สำเร็จ"); }
                                }}><LuTrash2 aria-hidden="true" className="size-4" /></Button>
                              </div>
                            </td>
                          </>
                        ) : activeScreen === "real-exams" ? (
                          <>
                            {[
                              summary.entitledCount,
                              summary.requestCount,
                              summary.attemptCount,
                              summary.resultCount,
                            ].map((count, index) => (
                              <td className={`${td} font-semibold`} key={index}>
                                {count}
                              </td>
                            ))}
                            <td className={td}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedExamProductId(product.id);
                                  setExamView("detail");
                                  setExamTab("overview");
                                  setPendingExamFile(null);
                                }}
                                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#211d4f] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#332e71]"
                              >
                                เปิดรายการ
                              </button>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className={td}>{product.version}</td>
                            <td className={td}>{formatBaht(product.price)}</td>
                            <td className={td}>
                              {product.payPrice === undefined ? "ยังไม่ระบุ" : formatBaht(product.payPrice)}
                            </td>
                            <td className={td}>
                              <Badge tone={product.trial ? "blue" : "gray"}>
                                {product.trial ? "เปิด" : "ปิด"}
                              </Badge>
                            </td>
                            <td className={td}>
                              {offerTable ? (
                                <Badge
                                  tone={
                                    (product.saleReadiness?.purchasable ?? (product.status === "เปิดขาย"))
                                      ? "green"
                                      : "gray"
                                  }
                                >
                                  {product.saleReadiness?.purchasable === false && product.status === "เปิดขาย"
                                    ? "ยังสั่งซื้อไม่ได้"
                                    : product.status}
                                </Badge>
                              ) : (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={product.status === "เปิดขาย"}
                                  aria-label={`สถานะสินค้า ${product.name}`}
                                  onClick={() => {
                                    updateProduct({ ...product, status: (product.status === "เปิดขาย" ? "ปิดขาย" : "เปิดขาย") as DemoProduct["status"] });
                                    logAction(
                                      "เปลี่ยนสถานะสินค้า",
                                      `${product.name} · ${product.status === "เปิดขาย" ? "ไม่มีสินค้า" : "มีสินค้า"}`,
                                    );
                                  }}
                                  className={`rounded-full border px-2.5 py-1 text-xs font-bold ${product.status === "เปิดขาย" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-100 text-slate-600"}`}
                                >
                                  {product.status === "เปิดขาย"
                                    ? "มีสินค้า"
                                    : "ไม่มีสินค้า"}
                                </button>
                              )}
                            </td>
                            <td className={td}>
                              <Badge tone={clientReadiness.tone}>
                                {clientReadiness.label}
                              </Badge>
                            </td>
                            <td className={td}>
                              {offerTable ? (
                                <Button
                                  variant="outline"
                                  ariaLabel={`จัดการ ${product.name}`}
                                  title={`จัดการ ${product.name}`}
                                  onClick={() => {
                                    selectManagedExamProduct(product.id);
                                    setExamView("detail");
                                  }}
                                >
                                  <LuPencil
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  ariaLabel={`จัดการราคา ${product.name}`}
                                  title={`จัดการราคาสินค้าและยอดเรียกเก็บ ${product.name}`}
                                  onClick={() => openProductPricing(product.id)}
                                >
                                  <LuPencil
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                </Button>
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </WebBAdminTable>
        )}
      </Panel>}
      {trialPreview && typeof document !== "undefined" && createPortal(
        <div className="wb-exam-preview-shell fixed inset-0 z-[10000] h-[100dvh] w-screen overflow-y-auto bg-white" role="dialog" aria-modal="true" aria-label={`Preview ข้อสอบ ${trialPreview.name}`}>
          <div className="sticky top-0 z-[10002] flex shrink-0 items-center justify-between border-b border-indigo-950 bg-[#211d4f] px-4 py-2.5 text-white shadow-md">
            <span className="text-sm font-semibold">Preview Mode · {trialPreview.name} · ชุด {trialPreview.examSetName || ""}</span>
            <button type="button" onClick={() => setTrialPreview(null)} className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition-colors cursor-pointer">กลับหน้ารายการ</button>
          </div>
          <WebBExam
            key={`trial-table-preview-${trialPreview.examSetId}`}
            product={{ id: trialPreview.id, name: trialPreview.name, description: trialPreview.parts, parts: trialPreview.parts, price: 0, color: "#211d4f" }}
            examSet={trialPreview.examSetName || ""}
            previewMode
            previewKind="trial"
            previewExamSetId={trialPreview.examSetId}
            trialPreviewAnswerTitle={getTrialDisplayTitle(trialPreview.name, trialPreview.examSetName)}
            onPreviewExit={() => setTrialPreview(null)}
          />
        </div>,
        document.body,
      )}
    </Section>
  );
}
