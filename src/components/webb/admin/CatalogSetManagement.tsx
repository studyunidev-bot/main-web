"use client";

import { LuEye, LuPencil, LuPlus, LuTrash2 } from "react-icons/lu";
import type { DemoPurchase, DemoRankingResult } from "../demo-store";
import WebBAdminDemo from "../WebBAdminDemo";
import WebBExamApprovals, { type ExamRequest } from "../WebBExamApprovals";
import type { DemoMockAttempt } from "../webb-admin-mock-store";
import type {
  CatalogFamily,
  CatalogOffer,
  CatalogSet,
  CatalogStatus,
} from "../webb-exam-catalog-data";
import type { FutureDemoRecord } from "./catalog-fixtures";
import { primaryButton } from "./catalog-styles";
import CatalogSetSettingsForm, { type CatalogSetSettingsInput } from "./CatalogSetSettingsForm";
import {
  formatPrice,
  samplePayPrice,
  setManagementTabs,
  type PartModalState,
  type SetManagementTab,
} from "./catalog-view-model";

export default function CatalogSetManagement({
  selected,
  selectedSet,
  managementTab,
  isTgatA,
  canEdit,
  initialProductId,
  scopedPurchases,
  scopedRequests,
  scopedAttempts,
  scopedRankings,
  scopedSolutions,
  futureDemoRecord,
  adminProducts,
  clientTgatOpen,
  openPartModal,
  openExamPreview,
  removeItem,
  addOffer,
  editOffer,
  setOfferSalesStatus,
  openManagementTab,
  onSaveSetSettings,
}: {
  selected: CatalogFamily;
  selectedSet: CatalogSet;
  managementTab: SetManagementTab;
  isTgatA: boolean;
  canEdit: boolean;
  initialProductId: string;
  scopedPurchases: DemoPurchase[];
  scopedRequests: ExamRequest[];
  scopedAttempts: DemoMockAttempt[];
  scopedRankings: DemoRankingResult[];
  scopedSolutions: { id: string; product: string; active: boolean }[];
  futureDemoRecord: FutureDemoRecord | undefined;
  adminProducts: {
    id: string;
    status?: string;
    contentStatus?: string;
    price?: number;
    payPrice?: number;
  }[];
  clientTgatOpen: boolean;
  openPartModal: (mode: PartModalState["mode"], part?: string) => void;
  openExamPreview: (part: string) => void;
  removeItem: (kind: "part" | "offer", id: string) => Promise<void>;
  addOffer: () => void;
  editOffer: (offer: CatalogOffer) => void;
  setOfferSalesStatus: (offer: CatalogOffer, status: CatalogStatus) => void;
  openManagementTab: (tabId: SetManagementTab) => void;
  onSaveSetSettings: (input: CatalogSetSettingsInput) => Promise<void>;
}) {
  const isTgatFamily =
    selected.id === "tgat" || selected.code?.toLocaleLowerCase() === "tgat";

  return (
    <>
      {managementTab !== "content" &&
        managementTab !== "offers" &&
        (!isTgatA || managementTab === "overview") && (
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="mt-1 text-xl font-extrabold">
                  {managementTab === "overview"
                    ? `ภาพรวมชุด ${selectedSet.name}`
                    : setManagementTabs.find((tab) => tab.id === managementTab)
                        ?.label}
                </h2>
              </div>
            </div>
            {managementTab === "overview" && (
              <>
                <p className="text-sm leading-6 text-slate-600">
                  เลือกขั้นตอน 1–5 ด้านบนเพื่อจัดการชุดนี้
                  {selected.flow === "subject-first"
                    ? " · วิชาย่อยนี้มีชุดสอบแยกกัน"
                    : ""}
                </p>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  {[
                    [
                      "พาร์ท / วิชา",
                      String(selectedSet.parts.length),
                      selectedSet.parts.length
                        ? selectedSet.parts.join(" · ")
                        : "ยังไม่ตั้งค่า",
                    ],
                    [
                      "แพ็กเกต",
                      String(selectedSet.offers.length),
                      selectedSet.offers
                        .map((offer) => offer.name)
                        .join(" · ") || "ยังไม่สร้างแพ็กเกต",
                    ],
                    [
                      "สิทธิ์ / คำร้อง",
                      String(
                        scopedPurchases.filter(
                          (purchase) => purchase.paymentStatus !== "refunded",
                        ).length +
                          scopedRequests.length +
                          (futureDemoRecord ? 2 : 0),
                      ),
                      `${scopedPurchases.filter((purchase) => purchase.paymentStatus !== "refunded").length + (futureDemoRecord ? 1 : 0)} สิทธิ์ · ${scopedRequests.length + (futureDemoRecord ? 1 : 0)} คำร้อง`,
                    ],
                    [
                      "การเข้าสอบ",
                      String(
                        scopedAttempts.length + (futureDemoRecord ? 1 : 0),
                      ),
                      `${scopedAttempts.filter((attempt) => attempt.status === "ส่งแล้ว").length + (futureDemoRecord ? 1 : 0)} ส่งแล้ว · ${scopedAttempts.filter((attempt) => attempt.status === "กำลังสอบ").length} กำลังสอบ`,
                    ],
                    [
                      "ผลสอบ",
                      String(
                        scopedAttempts.filter(
                          (attempt) =>
                            attempt.status === "ส่งแล้ว" &&
                            attempt.score !== "—",
                        ).length + (futureDemoRecord ? 1 : 0),
                      ),
                      `${scopedRankings.length + (futureDemoRecord ? 1 : 0)} Ranking · ${scopedSolutions.length + (futureDemoRecord ? 1 : 0)} สื่อเฉลย`,
                    ],
                  ].map(([label, value, detail]) => (
                    <article
                      key={label}
                      className="rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <p className="text-xs font-semibold text-slate-500">
                        {label}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold text-slate-900">
                        {value}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">
                        {detail}
                      </p>
                    </article>
                  ))}
                </div>
                {!isTgatA && (
                  <section
                    id="offer-summary"
                    className="space-y-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <h3 className="font-bold">2 · รูปแบบการเปิดใช้</h3>
                      <p className="mt-1 text-sm text-slate-600">
                        สรุปแพ็กเกต ราคา และสถานะการเลือกของชุดนี้
                      </p>
                    </div>
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500">
                          <tr>
                            <th className="px-4 py-3">
                              แพ็กเกตที่ผู้เรียนเลือก
                            </th>
                            <th className="px-4 py-3">ข้อสอบที่รวม</th>
                            <th className="px-4 py-3">ราคา / ยอดชำระ</th>
                            <th className="px-4 py-3">สถานะหน้าบ้าน</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedSet.offers.map((offer) => {
                            const configuredProduct = adminProducts.find(
                              (product) => product.id === offer.productId,
                            );
                            const basePrice = offer.price;
                            const payPrice =
                              offer.payPrice ??
                              configuredProduct?.payPrice ??
                              samplePayPrice(basePrice);
                            return (
                              <tr key={offer.id}>
                                <td className="px-4 py-3 font-semibold">
                                  {offer.name}
                                </td>
                                <td className="px-4 py-3">
                                  {offer.parts.join(" · ") || "ยังไม่ผูกพาร์ท"}
                                </td>
                                <td className="px-4 py-3">
                                  <b>{formatPrice(payPrice)}</b>
                                  <small className="mt-1 block text-xs text-slate-500">
                                    ราคาสินค้า {formatPrice(basePrice)}
                                  </small>
                                </td>
                                <td className="px-4 py-3">
                                  {isTgatFamily &&
                                  offer.id === "tgat-a-full"
                                    ? clientTgatOpen
                                      ? "เปิดซื้อ · ไฟล์พร้อม · ข้อมูลตัวอย่าง"
                                      : "ปิดชั่วคราว · ข้อมูลตัวอย่าง หลังบ้าน"
                                    : "ร่าง · ปิดการเลือก"}
                                </td>
                              </tr>
                            );
                          })}
                          {selectedSet.offers.length === 0 && (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-4 py-6 text-center text-slate-500"
                              >
                                ยังไม่มีแพ็กเกตในชุดนี้
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </>
            )}
            {managementTab === "access" &&
              (!isTgatFamily ? (
                futureDemoRecord ? (
                  <div className="space-y-3">
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                      ข้อมูลตัวอย่างสำหรับนำเสนอ · บริการ {selected.name}{" "}
                      ยังปิดอยู่และไม่มีการซื้อหรือสิทธิ์จริงจาก Client
                    </p>
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[850px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500">
                          <tr>
                            <th className="px-4 py-3">ผู้เรียนตัวอย่าง</th>
                            <th className="px-4 py-3">แพ็กเกต / ชุด</th>
                            <th className="px-4 py-3">สิทธิ์ตัวอย่าง</th>
                            <th className="px-4 py-3">คำร้องตัวอย่าง</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="px-4 py-3">
                              <b>{futureDemoRecord.student}</b>
                              <small className="mt-1 block text-xs text-slate-500">
                                {futureDemoRecord.studentCode} ·{" "}
                                {futureDemoRecord.grade} ·{" "}
                                {futureDemoRecord.province}
                              </small>
                            </td>
                            <td className="px-4 py-3">
                              {futureDemoRecord.packageName} · ชุด{" "}
                              {selectedSet.name}
                              <small className="mt-1 block text-xs text-slate-500">
                                {futureDemoRecord.purchaseRef}
                              </small>
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                                สิทธิ์จำลอง · ยังไม่มีสิทธิ์จริง
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <b>{futureDemoRecord.requestId}</b>
                              <small className="mt-1 block text-xs leading-5 text-slate-500">
                                {futureDemoRecord.requestReason}
                              </small>
                              <span className="mt-1 inline-block rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                รอตรวจ · ตัวอย่าง
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                    <h3 className="font-bold">
                      ยังไม่มีรายการสิทธิ์หรือคำร้องจากผู้เรียน
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {selected.name} ยังปิดบริการในหน้าบ้าน ·
                      โครงสร้างชุดและแพ็กเกตเป็นแผนในอนาคต
                      จึงยังไม่มีการซื้อหรือคำร้อง
                    </p>
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[650px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="px-4 py-3">ผู้ซื้อ</th>
                          <th className="px-4 py-3">แพ็กเกต / ชุด</th>
                          <th className="px-4 py-3">สิทธิ์สอบ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {scopedPurchases.map((purchase) => (
                          <tr key={purchase.ref}>
                            <td className="px-4 py-3">
                              {purchase.profileSnapshot.firstName}{" "}
                              {purchase.profileSnapshot.lastName}{" "}
                              <span className="text-xs text-slate-400">
                                {purchase.ref}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              Full TGAT · ชุด {purchase.examSet || "A"}
                            </td>
                            <td className="px-4 py-3">
                              {purchase.paymentStatus === "refunded"
                                ? "คืนเงินแล้ว · ไม่มีสิทธิ์"
                                : "มีสิทธิ์สอบ"}
                            </td>
                          </tr>
                        ))}
                        {scopedPurchases.length === 0 && (
                          <tr>
                            <td
                              colSpan={3}
                              className="px-4 py-6 text-center text-slate-500"
                            >
                              ยังไม่มีรายการซื้อชุดนี้
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <WebBExamApprovals
                    compact
                    productId="tgat-full"
                    examSet={selectedSet?.name}
                  />
                </div>
              ))}
            {managementTab === "results" &&
              (!isTgatFamily ? (
                futureDemoRecord ? (
                  <div className="space-y-4">
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                      ผลสอบและ Ranking เป็นข้อมูลตัวอย่างสำหรับนำเสนอ ·
                      ไม่มีผลสอบจริงของ {selected.name} ใน Client
                    </p>
                    <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
                      <article className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold">
                              ผลสอบฉบับสมบูรณ์ · ชุด {selectedSet.name}
                            </h3>
                            <p className="mt-1 text-sm text-slate-600">
                              {futureDemoRecord.student} ·{" "}
                              {futureDemoRecord.studentCode} · ส่งเมื่อ{" "}
                              {futureDemoRecord.submittedAt}
                            </p>
                          </div>
                          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                            คะแนนรวม {futureDemoRecord.total}/100
                          </span>
                        </div>
                        <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-100">
                          {futureDemoRecord.partScores.map((part) => (
                            <div
                              key={part.name}
                              className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
                            >
                              <span>{part.name}</span>
                              <b>
                                {part.score}/{part.maximum}
                              </b>
                            </div>
                          ))}
                        </div>
                        <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
                          <b>เวลาที่ใช้</b>
                          <span className="ml-2 text-slate-600">
                            {futureDemoRecord.duration} · สอบครั้งที่ 1
                          </span>
                        </div>
                      </article>
                      <article className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <h3 className="font-bold">Ranking ตัวอย่าง</h3>
                        <p className="mt-2 text-2xl font-extrabold text-slate-900">
                          อันดับ {futureDemoRecord.rank}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-slate-600">
                          เทียบผู้ส่งข้อสอบสำเร็จในชุดและเวอร์ชันเดียวกัน
                        </p>
                      </article>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm leading-6 text-slate-600">
                    ยังไม่มีผลสอบหรือ Ranking ของ {selected.name} จาก Client
                    เพราะบริการปิดอยู่
                  </div>
                )
              ) : (
                <article className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-bold">ผลคะแนนจากการส่งข้อสอบ</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {
                      scopedAttempts.filter(
                        (attempt) =>
                          attempt.status === "ส่งแล้ว" && attempt.score !== "—",
                      ).length
                    }{" "}
                    Attempt มีคะแนน · {scopedRankings.length} รายการใน Ranking
                  </p>
                  <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    Client เปิดดูผลหลังส่งข้อสอบ และ Ranking
                    อ่านจากผลสอบที่บันทึกในตัวอย่างนี้
                  </p>
                </article>
              ))}
            {managementTab === "solutions" &&
              isTgatFamily && (
                <WebBAdminDemo
                  key={`tgat-solution-media-${selectedSet.id}`}
                  activeScreen="exam-management"
                  initialExamTab="solutions"
                  initialProductId="tgat-full"
                  embedded
                />
              )}
            {managementTab === "solutions" &&
              !isTgatFamily &&
              (futureDemoRecord ? (
                <section className="space-y-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <h3 className="font-bold">
                      สื่อเฉลยสำหรับผู้เรียน · {selected.name} ชุด{" "}
                      {selectedSet.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      ตัวอย่างสำหรับโครงสร้างอนาคต · ยังไม่แสดงใน Client
                      เพราะบริการปิดอยู่
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="font-semibold">
                      {futureDemoRecord.solutionTitle} ·{" "}
                      {futureDemoRecord.solutionDuration}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {futureDemoRecord.tutor}
                    </p>
                    <p className="mt-3 text-sm">
                      ไฟล์ PDF: {futureDemoRecord.solutionFile}
                    </p>
                    <span className="mt-3 inline-flex rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      ยังไม่เผยแพร่
                    </span>
                  </div>
                </section>
              ) : (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                  ยังไม่มีสื่อเฉลยตัวอย่างสำหรับ {selected.name}
                </p>
              ))}
            <p className="text-xs text-slate-500">
              ข้อมูลผู้เรียนและเหตุการณ์ในหน้านี้จำลองขึ้นเพื่อการนำเสนอ ·
              ยังไม่เชื่อมฐานข้อมูลจริง
            </p>
          </section>
        )}

      {(managementTab === "content" || managementTab === "offers") && (
        <section
          aria-label={`จัดการ ${selected.name}`}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="space-y-4">
            {managementTab === "content" && isTgatA && (
              <CatalogSetSettingsForm
                set={selectedSet}
                canEdit={canEdit}
                onSave={onSaveSetSettings}
                onPreview={() => openExamPreview(selectedSet.parts[0] || "TGAT1")}
              />
            )}
            {managementTab === "content" && (
              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="font-bold">เนื้อหาในชุด {selectedSet.name}</h3>
                <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">พาร์ท / วิชา</th>
                        <th className="px-4 py-3">สถานะ</th>
                        <th className="px-4 py-3">จำนวนข้อ</th>
                        <th className="px-4 py-3">PDF</th>
                        <th className="px-4 py-3 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedSet.parts.map((part) => {
                        const settings = selectedSet.partSettings?.[part];
                        const contentStatus = selectedSet.partSummaries?.[part]?.status || settings?.contentStatus || "ไม่ทราบ";
                        const completionPercent =
                          contentStatus === "เผยแพร่"
                            ? 100
                            : contentStatus === "รอตรวจ"
                              ? 60
                              : 0;
                        const completionTextTone =
                          completionPercent === 100
                            ? "text-emerald-700"
                            : completionPercent >= 60
                              ? "text-amber-700"
                              : "text-rose-700";
                        return (
                          <tr key={part}>
                            <td className="px-4 py-3 font-semibold">{part}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`text-xs font-semibold ${completionTextTone}`}
                              >
                                {contentStatus}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {selectedSet.partSummaries?.[part]?.questionCount ?? "ไม่ทราบ"}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">{selectedSet.partSummaries?.[part]?.pdf ?? "ไม่ทราบ"}</td>
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => openPartModal("manage", part)}
                                  aria-label={`จัดการข้อสอบ เฉลย และหมวดของ ${part}`}
                                  title={`จัดการข้อสอบ เฉลย และหมวดของ ${part}`}
                                  className={primaryButton}
                                >
                                  จัดการเฉลยและหมวด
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
                                    <button
                                      type="button"
                                      aria-label={`ลบ ${part}`}
                                      title={`ลบ ${part}`}
                                      onClick={() =>
                                        void removeItem("part", part)
                                      }
                                      className="inline-flex size-10 items-center justify-center rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50"
                                    >
                                      <LuTrash2
                                        aria-hidden="true"
                                        className="size-4"
                                      />
                                    </button>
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
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openPartModal("add")}
                    className={`${primaryButton} mt-4`}
                  >
                    <LuPlus
                      aria-hidden="true"
                      className="mr-1 inline size-4"
                    />
                    สร้างพาร์ท / วิชา
                  </button>
                )}
              </div>
            )}

            {managementTab === "offers" && (
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold">
                      แพ็กเกตของชุด {selectedSet.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      จัดการชื่อ เนื้อหาที่รวม ราคา
                      และสถานะในหน้าต่างเดียว · สถานะ Draft
                      จะยังไม่แสดงให้ผู้เรียนเลือก
                    </p>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={addOffer}
                      className={`${primaryButton} inline-flex items-center`}
                    >
                      <LuPlus
                        aria-hidden="true"
                        className="mr-1.5 size-4"
                      />
                      เพิ่มแพ็กเกต
                    </button>
                  )}
                </div>
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">ชื่อแพ็กเกต</th>
                        <th className="px-4 py-3">เนื้อหาที่รวม</th>
                        <th className="px-4 py-3">
                          ราคาสินค้าจริง / ยอดรวม Payso
                        </th>
                        <th className="px-4 py-3">สถานะ</th>
                        <th className="px-4 py-3 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedSet.offers.map((offer) => (
                        <tr key={offer.id}>
                          <td className="px-4 py-3 font-semibold">
                            {offer.name}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              {offer.parts.map((part) => (
                                <span
                                  key={part}
                                  className="rounded-full bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-800"
                                >
                                  {part}
                                </span>
                              ))}
                              {offer.parts.length === 0 && (
                                <span className="text-xs text-slate-400">
                                  ยังไม่เลือกเนื้อหา
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <b>
                              {formatPrice(
                                offer.payPrice ?? samplePayPrice(offer.price),
                              )}
                            </b>
                            <small className="mt-1 block text-xs text-slate-500">
                              ราคาสินค้า {formatPrice(offer.price)}
                            </small>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${offer.status === "open" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                            >
                              {offer.status === "open"
                                ? "เปิดขาย"
                                : "ยังไม่เปิดขาย"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-2">
                              {canEdit && (
                                <>
                                  <button
                                    type="button"
                                    aria-label={`แก้ไข ${offer.name}`}
                                    title={`แก้ไข ${offer.name}`}
                                    onClick={() => editOffer(offer)}
                                    className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                  >
                                    <LuPencil
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`ลบแพ็กเกต ${offer.name}`}
                                    title={`ลบแพ็กเกต ${offer.name}`}
                                    onClick={() =>
                                      void removeItem("offer", offer.id)
                                    }
                                    className="inline-flex size-10 items-center justify-center rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50"
                                  >
                                    <LuTrash2
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {selectedSet.offers.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-6 text-center text-slate-500"
                          >
                            ยังไม่มีแพ็กเกตในชุดนี้
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {isTgatA &&
        managementTab === "content" &&
        selectedSet.parts.length > 0 && (
          <p className="text-xs text-slate-500">
            เปิดแถวพาร์ทด้วยปุ่ม “จัดการ” เพื่อกำหนดจำนวนข้อ เวลา รูปแบบคำตอบ
            เฉลย และไฟล์ข้อสอบ · ทุกค่าบันทึกเป็น ข้อมูลตัวอย่าง
            ในเบราว์เซอร์นี้
          </p>
        )}
      {isTgatA &&
        ["access", "results", "solutions"].includes(
          managementTab,
        ) && (
          <WebBAdminDemo
            activeScreen="exam-management"
            initialExamTab={managementTab}
            initialProductId={initialProductId}
            embedded
            onStepChange={(tab, productId) => {
              if (productId) {
                const part = selectedSet?.parts.find((item) =>
                  item.toLowerCase().startsWith(productId),
                );
                if (part) {
                  openPartModal("manage", part);
                  return;
                }
              }
              openManagementTab(tab);
            }}
          />
        )}
    </>
  );
}

