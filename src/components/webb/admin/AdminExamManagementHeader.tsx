"use client";

import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";
import {
  LuActivity,
  LuChartNoAxesCombined,
  LuCirclePlay,
  LuFileText,
  LuKeyRound,
  LuLayoutDashboard,
  LuTag,
} from "react-icons/lu";
import AdminSelect from "@/components/ui/AdminSelect";
import { getExamPlan } from "../exam-documents";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import type { ExamTab } from "./AdminSection";
import type { DemoExamSet, DemoProduct } from "./admin-domain-types";
import { isWebbLiveMode } from "../webb-runtime-mode";

export const examTabIcons: Record<ExamTab, typeof LuLayoutDashboard> = {
  overview: LuLayoutDashboard,
  content: LuFileText,
  offers: LuTag,
  access: LuKeyRound,
  activity: LuActivity,
  results: LuChartNoAxesCombined,
  solutions: LuCirclePlay,
};

export default function AdminExamManagementHeader({
  activeScreen,
  initialFamilyId,
  embedded,
  hideProductSelector,
  offerTable,
  examTab,
  setExamTab,
  examTabs,
  publishedResults,
  selectedExamProductId,
  selectManagedExamProduct,
  examProducts,
  products,
  examSets,
  hasExamFileForSet,
  canManageExamContent,
  onStepChange,
  examView,
  setExamView,
  selectedExamProduct,
  setPendingExamFile,
}: {
  activeScreen: string;
  initialFamilyId?: string;
  embedded: boolean;
  hideProductSelector: boolean;
  offerTable: boolean;
  examTab: ExamTab;
  setExamTab: Dispatch<SetStateAction<ExamTab>>;
  examTabs: { id: ExamTab; label: string }[];
  publishedResults: boolean;
  selectedExamProductId: string;
  selectManagedExamProduct: (productId: string) => void;
  examProducts: DemoProduct[];
  products: DemoProduct[];
  examSets: DemoExamSet[];
  hasExamFileForSet: (productId: string, examSet?: string) => boolean;
  canManageExamContent: boolean;
  onStepChange?: (tab: "content", productId?: string) => void;
  examView: "table" | "detail";
  setExamView: Dispatch<SetStateAction<"table" | "detail">>;
  selectedExamProduct: DemoProduct | null;
  setPendingExamFile: Dispatch<SetStateAction<File | null>>;
}) {
  const live = isWebbLiveMode();
  const managedSet = examSets.find((set) => set.id === selectedExamProduct?.examSetId) ||
    examSets.find((set) => set.productId === selectedExamProduct?.id);
  const examTabIntro =
    examTab === "offers"
      ? {
          title: "หน้านี้ใช้ตั้งค่าสิ่งที่ผู้เรียนซื้อ",
          description:
            "เลือกสินค้าหรือพาร์ทที่ต้องการจากตัวเลือกด้านบน แล้วตรวจราคา ยอดเรียกเก็บ และสถานะขายในส่วนตั้งค่าด้านล่าง",
          steps: [
            "เลือกสินค้า เช่น Full TGAT",
            "ตรวจราคาและยอดเรียกเก็บ",
            "ตรวจสถานะขายและความพร้อมหน้าบ้าน",
          ],
        }
      : examTab === "access"
        ? {
            title: "หน้านี้ใช้ตรวจสิทธิ์และจัดการคำร้อง",
            description:
              "สิทธิ์เกิดจากคำสั่งซื้อที่สำเร็จ ส่วนคำร้องใช้เมื่อผู้เรียนขอสอบใหม่ ทั้งสองรายการแสดงแยกกันด้านล่าง",
            steps: [
              "ตรวจสิทธิ์จากรายการซื้อ",
              "อ่านเหตุผลที่ผู้เรียนส่งมา",
              "อนุมัติหรือปฏิเสธคำร้องที่รอตรวจ",
            ],
          }
        : null;

  return (
    <>
      {activeScreen === "real-exams" && initialFamilyId === "tpat" && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
          <Link
            href="/webb/admin/exam-catalog"
            className="font-semibold text-indigo-700"
          >
            ← คลังข้อสอบ
          </Link>
          <span className="mx-2 text-slate-300">/</span>
          <span className="font-semibold">TPAT</span>
        </div>
      )}
      {activeScreen === "exam-management" && !embedded && (
        <header className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-wide text-amber-700">
                <Link
                  href="/webb/admin/exam-catalog"
                  className="hover:underline"
                >
                  คลังข้อสอบ
                </Link>{" "}
                / {live ? selectedExamProduct?.name || "ชุดสอบ" : "TGAT"} / {live ? managedSet?.name || "ยังไม่พบชุด" : "ชุด A"}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
                {live ? selectedExamProduct ? `${selectedExamProduct.name} · ${managedSet?.name || "ยังไม่มีชุดที่โหลดได้"}` : "ยังไม่มีข้อมูลชุดสอบที่โหลดได้" : "TGAT · ชุด A"}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {live ? "ข้อมูลชุดสอบจากระบบหลังบ้าน" : "ดูข้อสอบทั้ง 3 พาร์ทและติดตามงานตั้งแต่เตรียมชุดจนถึงผลสอบในที่เดียว"}
              </p>
            </div>
            {!live && <div className="flex flex-wrap gap-2">
              <Badge
                tone={
                  getExamPlan("tgat-full", "A").hasSuppliedExam
                    ? "green"
                    : "amber"
                }
              >
                ไฟล์ต้นทาง {getExamPlan("tgat-full", "A").sourceSet} · 3 พาร์ท
              </Badge>
              <Badge tone={publishedResults ? "green" : "amber"}>
                {publishedResults ? "แสดงผลสอบทุกชุด" : "พักผลสอบทุกชุด"}
              </Badge>
            </div>}
          </div>
          <nav
            aria-label="ขั้นตอนจัดการ TGAT ชุด A"
            className="flex gap-2 overflow-x-auto border-t border-slate-100 pt-4"
          >
            {examTabs.map((tab) => {
              const TabIcon = examTabIcons[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={examTab === tab.id ? "step" : undefined}
                  onClick={() => setExamTab(tab.id)}
                  className={`shrink-0 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${examTab === tab.id ? "bg-[#211d4f] text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                >
                  <TabIcon aria-hidden="true" className="size-4 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
          {examTab !== "overview" && !hideProductSelector && !["solutions", "access", "activity", "results"].includes(examTab) && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3">
              <label className="min-w-[240px] flex-1 text-xs font-semibold text-slate-600">
                สินค้า / วิชาที่กำลังดู
                <AdminSelect
                  value={selectedExamProductId}
                  onChange={selectManagedExamProduct}
                  options={examProducts.map((product) => ({
                    value: product.id,
                    label: `${product.name}${product.id === "tgat-full" ? " · รวม TGAT1–3" : ""} · ชุด A`,
                  }))}
                  ariaLabel="เลือกสินค้าและชุดข้อสอบ TGAT"
                  className="mt-1 font-normal"
                />
              </label>
              <p className="text-xs leading-5 text-slate-500">
                {examTab === "offers"
                  ? "เลือกสินค้าเพื่อดูหรือปรับราคาและสถานะขาย"
                  : examTab === "access"
                    ? "สิทธิ์และคำร้องด้านล่างจะแสดงเฉพาะสินค้าที่เลือก"
                    : "ตารางและข้อมูลในขั้นตอนนี้กรองตามสินค้าที่เลือก"}
              </p>
            </div>
          )}
          {examTabIntro && (
            <section
              aria-label={examTabIntro.title}
              className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4"
            >
              <h2 className="font-bold text-indigo-950">
                {examTabIntro.title}
              </h2>
              <p className="mt-1 text-sm leading-6 text-indigo-900">
                {examTabIntro.description}
              </p>
              <ol className="mt-3 grid gap-2 sm:grid-cols-3">
                {examTabIntro.steps.map((step, index) => (
                  <li
                    key={step}
                    className="flex items-start gap-2 rounded-lg border border-indigo-100 bg-white p-3 text-sm text-slate-700"
                  >
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-extrabold text-indigo-800">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </header>
      )}
      {activeScreen === "exam-management" && examTab === "overview" && (
        live ? <div className="grid gap-4 lg:grid-cols-3">
          {examSets.length === 0 ? <Panel><p role="status" className="text-sm text-slate-600">ยังไม่มีชุดสอบที่โหลดได้ กรุณาตรวจสอบสถานะ API</p></Panel> : examSets.map((set) => {
            const product = products.find((item) => item.id === set.productId);
            return <Panel key={set.id}>
              <h2 className="text-lg font-bold">{product?.name || set.name}</h2>
              <p className="mt-1 text-sm text-slate-600">{set.name} · {set.parts?.length ?? 0} พาร์ท</p>
              <div className="mt-3 flex gap-2">
                <Badge tone={set.contentStatus === "เผยแพร่" ? "green" : "amber"}>เนื้อหา {set.contentStatus || "ยังไม่เผยแพร่"}</Badge>
                <Badge tone={set.productId && hasExamFileForSet(set.productId, set.name) ? "green" : "amber"}>{set.productId && hasExamFileForSet(set.productId, set.name) ? "มี PDF" : "ยังไม่มี PDF"}</Badge>
              </div>
            </Panel>;
          })}
        </div> :
        <div className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-3">
            {(["tgat1", "tgat2", "tgat3"] as const).map((id) => {
              const product = products.find((item) => item.id === id);
              const plan = getExamPlan(id, "A");
              const set = examSets.find(
                (item) => item.productId === id && item.name === "A",
              );
              return (
                <Panel key={id}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold">
                      {product?.name || id.toUpperCase()}
                    </h2>
                    <Badge tone={hasExamFileForSet(id) ? "green" : "amber"}>
                      {hasExamFileForSet(id)
                        ? "มีไฟล์ข้อสอบ"
                        : "รอไฟล์ข้อสอบ"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {plan.questionCount} ข้อ · {plan.durationMinutes} นาที ·{" "}
                    {plan.sections[0]?.choiceCount || 4} ตัวเลือก ·
                    เกณฑ์อ้างอิง 100 คะแนน
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Badge
                      tone={
                        set?.contentStatus === "เผยแพร่" ? "green" : "amber"
                      }
                    >
                      เนื้อหา {set?.contentStatus || "Draft"}
                    </Badge>
                    <Badge
                      tone={product?.status === "เปิดขาย" ? "green" : "gray"}
                    >
                      {product?.status || "ปิดขาย"}
                    </Badge>
                  </div>
                  {canManageExamContent && (
                    <button
                      type="button"
                      onClick={() => {
                        selectManagedExamProduct(id);
                        if (embedded) onStepChange?.("content", id);
                        else setExamTab("content");
                      }}
                      className="mt-5 rounded-xl bg-[#211d4f] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#332e71]"
                    >
                      จัดการข้อสอบ {product?.name || id.toUpperCase()} →
                    </button>
                  )}
                </Panel>
              );
            })}
          </div>
          {!embedded && (
            <Panel>
              <h2 className="font-bold">ลำดับงานของชุด A</h2>
              <div className="mt-4 grid gap-3 md:grid-cols-5">
                {examTabs
                  .filter((tab) => tab.id !== "overview")
                  .map((tab) => {
                    const TabIcon = examTabIcons[tab.id];
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setExamTab(tab.id)}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-sm font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
                      >
                        <TabIcon aria-hidden="true" className="mb-2 size-5" />
                        <span className="block">{tab.label} →</span>
                      </button>
                    );
                  })}
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">
                ชุดทดลองฟรี TGAT1 ใช้โจทย์บนหน้าจอ 60 ข้อ ส่วนชุดซื้อใช้ไฟล์
                PDF ที่ผูกไว้กับ Client · การแก้ข้อมูลใน Admin
                เก็บไว้ในเบราว์เซอร์นี้
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                จำนวนข้อและเวลาอ้างอิง{" "}
                <a
                  href="https://www.mytcas.com/blueprint/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-indigo-700 underline"
                >
                  TGAT Blueprint ของ ทปอ.
                </a>{" "}
                · TGAT3 มีรูปแบบคำตอบและการให้คะแนนหลายแบบ
                ส่วนเฉลยรายข้อเป็นข้อมูลจำลองเพื่อการนำเสนอ
              </p>
            </Panel>
          )}
        </div>
      )}
      {activeScreen === "real-exams" &&
        examView === "detail" &&
        selectedExamProduct && (
          <header
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setExamView("table");
                    setExamTab("overview");
                    setPendingExamFile(null);
                  }}
                >
                  ← กลับรายการ
                </Button>
                <div>
                  <span className="text-xs font-bold text-slate-500">
                    ชุดจริง ·{" "}
                    {selectedExamProduct.version}
                  </span>
                  <h1 className="mt-1 text-xl font-bold text-slate-900">{selectedExamProduct.name}</h1>
                  <p className="mt-1 text-sm text-slate-500">{selectedExamProduct.parts}</p>
                </div>
              </div>
              <Badge tone={selectedExamProduct.status === "เปิดขาย" ? "green" : "gray"}>
                {selectedExamProduct.status}
              </Badge>
            </div>
            <nav
              aria-label="รายการจัดการชุดข้อสอบ"
              className="flex gap-2 overflow-x-auto border-t border-slate-100 pt-3"
            >
              {examTabs.map((tab) => {
                const TabIcon = examTabIcons[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={examTab === tab.id ? "page" : undefined}
                    onClick={() => setExamTab(tab.id)}
                    className={`shrink-0 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${examTab === tab.id ? "bg-[#211d4f] text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
                  >
                    <TabIcon aria-hidden="true" className="size-4 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </header>
        )}
    </>
  );
}

