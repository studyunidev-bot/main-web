"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import AdminSelect from "@/components/ui/AdminSelect";
import { useEffect, useState } from "react";
import { LuEye, LuX } from "react-icons/lu";
import WebBAdminInput from "./WebBAdminInput";
import { Badge, Button, Panel } from "./WebBAdminPrimitives";
import WebBAdminTable, {
  adminTableCellClass,
  adminTableHeadClass,
} from "./WebBAdminTable";
import WebBModalPortal from "./WebBModalPortal";
import WebBThaiDatePicker from "./WebBThaiDatePicker";
import { Section } from "./admin/AdminSection";
import type {
  DemoAttempt,
  DemoProduct,
  ResultOverviewRow,
} from "./admin/admin-domain-types";
import { formatThaiDateTimeValue } from "./data";
import { areDemoResultsPublished, readDemoRankings, setDemoResultsPublished } from "./demo-store";
import { writePublication } from "./mock-publication";
import { ExamPartDetails } from "./student/ExamPartDetails";
import { findTgatResultPart, type AdminResultsPage } from "./admin/admin-results-api";
import WebBResultRegradeDialog from "./admin/WebBResultRegradeDialog";
import { fetchAdminResultsApi, fetchAdminResultsRankingApi, type AdminResultsRankingRow } from "./admin/webb-admin-api";

const td = adminTableCellClass;
const th = adminTableHeadClass;
const adminSecondaryButtonClass =
  "rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50";
const historyReasonLabels: Record<NonNullable<ResultOverviewRow["historyReason"]>, string> = {
  CANCELLED: "บิลถูกยกเลิก",
  REFUNDED: "บิลสถานะคืนเงินแล้ว",
  REVOKED: "สิทธิ์สอบถูกถอน",
  SUPERSEDED: "มีผลสอบรอบใหม่แล้ว",
  INELIGIBLE: "ผลสอบไม่อยู่ในสิทธิ์ปัจจุบัน",
};

type WebBAdminResultsScreenModel = {
  isLiveResultsScreen: boolean;
  liveResultsLoading: boolean;
  liveResultsError: string;
  liveResultsPagination?: {
    totalItems: number; pageSize: number; page: number; pageCount: number;
    onPageChange: (page: number) => void; onPageSizeChange: (pageSize: number) => void;
  };
  liveResultsTotal: number;
  liveResultsPageData: AdminResultsPage | null;
  isScopedSetResults: boolean;
  activeScreen: string;
  updateFixtureAttempts: (update: (row: DemoAttempt) => DemoAttempt) => Promise<boolean>;
  selectedExamProduct: DemoProduct | null;
  matchesSelectedExam: (value: string) => boolean;
  answerKeySetName: string;
  logAction: (
    action: string,
    target: string,
    notice?: "success" | "info" | "none",
  ) => void;
  publishedResults: boolean;
  setPublishedResults: (
    next: boolean | ((current: boolean) => boolean),
  ) => void;
  resultsView: "overview" | "ranking";
  setResultsView: import("react").Dispatch<
    import("react").SetStateAction<"overview" | "ranking">
  >;
  resultSearch: string;
  setResultSearch: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  selectedExamProductId: string;
  selectManagedExamProduct: (productId: string) => void;
  examProducts: DemoProduct[];
  resultProductFilter: string;
  setResultProductFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  resultFilterOptions: {
    products: string[];
    sets: string[];
    packages: string[];
    grades: string[];
    provinces: string[];
    statuses: string[];
  };
  resultSetFilter: string;
  setResultSetFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  resultPackageFilter: string;
  setResultPackageFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  resultGradeFilter: string;
  setResultGradeFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  resultProvinceFilter: string;
  setResultProvinceFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  resultStatusFilter: string;
  setResultStatusFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  resultDateFrom: string;
  resultDateTo: string;
  setResultDateFrom: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  setResultDateTo: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  filteredResultRows: ResultOverviewRow[];
  averageResultScore: number | null;
  selectedResultScoreMaximum: number;
  highestResultScore: number | null;
  successfulResultCount: number | string;
  setSelectedResultReport: import("react").Dispatch<
    import("react").SetStateAction<ResultOverviewRow | null>
  >;
  filteredRankingRows: {
    rank: number;
    rankTotal: number;
    name: string;
    tgat1: number | string;
    tgat2: number | string;
    tgat3: number | string;
    total: number | string;
    version: string;
    submittedAt: string;
    grade: string;
    province: string;
    score: number;
  }[];
  rankingGradeFilter: string;
  setRankingGradeFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  rankingProvinceFilter: string;
  setRankingProvinceFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  rankingExampleRows: {
    rank: number;
    rankTotal: number;
    name: string;
    tgat1: number | string;
    tgat2: number | string;
    tgat3: number | string;
    total: number | string;
    version: string;
    submittedAt: string;
    grade: string;
    province: string;
    score: number;
  }[];
  rankingTimeFilter: string;
  setRankingTimeFilter: import("react").Dispatch<
    import("react").SetStateAction<string>
  >;
  rankingColumns: string[];
  isFullTgatRanking: boolean;
  rankingScoreForSelected: (row: {
    rank: number;
    rankTotal: number;
    name: string;
    tgat1: number | string;
    tgat2: number | string;
    tgat3: number | string;
    total: number | string;
    version: string;
    submittedAt: string;
    grade: string;
    province: string;
    score: number;
  }) => string | number;
  selectedResultReport: ResultOverviewRow | null;
  setSelectedResultPart: import("react").Dispatch<
    import("react").SetStateAction<string | null>
  >;
  selectedResultPart: string | null;
};

export default function WebBAdminResultsScreen({
  model,
}: {
  model: WebBAdminResultsScreenModel;
}) {
  const [, refreshPublication] = useState(0);
  const {
    isScopedSetResults,
    isLiveResultsScreen,
    liveResultsLoading,
    liveResultsError,
    liveResultsPagination,
    liveResultsTotal,
    liveResultsPageData,
    activeScreen,
    updateFixtureAttempts,
    selectedExamProduct,
    matchesSelectedExam,
    answerKeySetName,
    logAction,
    publishedResults,
    setPublishedResults,
    resultsView,
    setResultsView,
    resultSearch,
    setResultSearch,
    selectedExamProductId,
    selectManagedExamProduct,
    examProducts,
    resultProductFilter,
    setResultProductFilter,
    resultFilterOptions,
    resultSetFilter,
    setResultSetFilter,
    resultPackageFilter,
    setResultPackageFilter,
    resultGradeFilter,
    setResultGradeFilter,
    resultProvinceFilter,
    setResultProvinceFilter,
    resultStatusFilter,
    setResultStatusFilter,
    resultDateFrom,
    resultDateTo,
    setResultDateFrom,
    setResultDateTo,
    filteredResultRows,
    averageResultScore,
    selectedResultScoreMaximum,
    highestResultScore,
    successfulResultCount,
    setSelectedResultReport,
    filteredRankingRows,
    rankingGradeFilter,
    setRankingGradeFilter,
    rankingProvinceFilter,
    setRankingProvinceFilter,
    rankingExampleRows,
    rankingTimeFilter,
    setRankingTimeFilter,
    rankingColumns,
    isFullTgatRanking,
    rankingScoreForSelected,
    selectedResultReport,
    setSelectedResultPart,
    selectedResultPart,
  } = model;
  const [resultScope, setResultScope] = useState<"current" | "history">("current");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit, setHistoryLimit] = useState(10);
  const [historyData, setHistoryData] = useState<AdminResultsPage | null>(null);
  const [historyError, setHistoryError] = useState("");
  const canBrowseHistory = isLiveResultsScreen && activeScreen === "results";
  const showHistory = canBrowseHistory && resultScope === "history" && resultsView === "overview";
  if (useInputsChanged(historyLimit, historyPage, resultDateFrom, resultDateTo, resultSearch, showHistory) && (showHistory)) {
    setHistoryData(null);
    setHistoryError("");
  }
  useEffect(() => {
    if (!showHistory) return;
    let active = true;

    const timer = window.setTimeout(() => {
      void fetchAdminResultsApi({
        scope: "history", page: historyPage, limit: historyLimit,
        q: resultSearch, from: resultDateFrom, to: resultDateTo,
      }).then((result) => {
        if (active) setHistoryData(result);
      }).catch((error) => {
        if (active) setHistoryError(error instanceof Error ? error.message : "โหลดประวัติผลสอบไม่สำเร็จ");
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [historyLimit, historyPage, resultDateFrom, resultDateTo, resultSearch, showHistory]);

  const reportParts = selectedResultReport?.parts;
  const selectedReportPart = reportParts?.find((part) => part.partId === selectedResultPart);
  const reportMaximum = isLiveResultsScreen || (reportParts?.length === 1 && reportParts[0].categoryScoring)
    ? selectedResultReport?.maxScore ?? 100 : 100;
  const liveResultsPending = isLiveResultsScreen && (liveResultsLoading || (!liveResultsPageData && !liveResultsError));
  const liveReport = isLiveResultsScreen && !liveResultsPending && !liveResultsError ? liveResultsPageData?.report : undefined;
  const shownResultCount = isLiveResultsScreen ? liveReport ? liveResultsTotal : "—" : filteredResultRows.length;
  const displayedCount = showHistory ? historyData?.totalItems ?? "—" : shownResultCount;
  const tablePending = showHistory ? !historyData && !historyError : liveResultsPending;
  const tableError = showHistory ? historyError : liveResultsError;
  const tablePagination = showHistory ? historyData ? {
    totalItems: historyData.totalItems, pageSize: historyData.pageSize,
    page: historyData.page - 1, pageCount: historyData.pageCount,
    onPageChange: (page: number) => setHistoryPage(page + 1),
    onPageSizeChange: (size: number) => { setHistoryLimit(size); setHistoryPage(1); },
  } : undefined : liveResultsPagination;
  const shownAverage = isLiveResultsScreen ? liveReport?.averageScorePercent ?? null : averageResultScore;
  const shownHighest = isLiveResultsScreen ? liveReport?.highestScorePercent ?? null : highestResultScore;
  const rankingVersionId = liveReport?.rankingExamVersionId ?? null;
  const [liveRankingRows, setLiveRankingRows] = useState<AdminResultsRankingRow[]>([]);
  const [liveRankingSuppressed, setLiveRankingSuppressed] = useState(false);
  const [loadingRankingRows, setLiveRankingLoading] = useState(false);
  const [rankingRowsError, setLiveRankingError] = useState("");
  const liveRankingLoading = liveResultsPending || loadingRankingRows;
  const liveRankingError = liveResultsError || rankingRowsError;
  if (useInputsChanged(isLiveResultsScreen, rankingVersionId, resultsView)) {
    setLiveRankingRows([]);
    setLiveRankingSuppressed(false);
    setLiveRankingError("");
    setLiveRankingLoading(Boolean(isLiveResultsScreen && resultsView === "ranking" && rankingVersionId));
  }
  useEffect(() => {
    if (!isLiveResultsScreen || resultsView !== "ranking" || !rankingVersionId) return;
    let active = true;
    void fetchAdminResultsRankingApi(rankingVersionId).then((result) => {
      if (!active) return;
      setLiveRankingRows(result.data);
      setLiveRankingSuppressed(result.suppressed);
    }).catch((error) => {
      if (!active) return;
      setLiveRankingRows([]);
      setLiveRankingSuppressed(false);
      setLiveRankingError(error instanceof Error ? error.message : "โหลด Ranking จากระบบไม่สำเร็จ");
    }).finally(() => { if (active) setLiveRankingLoading(false); });
    return () => { active = false; };
  }, [isLiveResultsScreen, rankingVersionId, resultsView]);
  return (
    <Section id="results" title="">
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <b>
              {isScopedSetResults
                ? "ผลสอบ TGAT ชุด A"
                : "ผลสอบรวมทุกประเภทและทุกชุด"}
            </b>
            <p className="mt-1 text-xs text-slate-500">
              {isLiveResultsScreen
                ? "ข้อมูลผลสอบจากระบบ · เลือกดูรายงานเพื่อเปิดรายละเอียดผู้เข้าสอบ"
                : "ข้อมูลผลสอบเป็น Mockup · เลือกดูรายงานเพื่อเปิดรายละเอียดผู้เข้าสอบ"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isLiveResultsScreen && !showHistory && <WebBResultRegradeDialog preferredVersionId={liveReport?.latestPublishedExamVersionId ?? null} />}
            {activeScreen !== "results" && !isScopedSetResults && (
              <Button
                variant="outline"
                onClick={async () => {
                  const recalculatedAt = formatThaiDateTimeValue(new Date());
                  const saved = await updateFixtureAttempts((a) =>
                      a.status === "ส่งแล้ว" &&
                      (!selectedExamProduct ||
                        matchesSelectedExam(a.product)) &&
                      a.product.includes("ชุด " + answerKeySetName)
                        ? {
                            ...a,
                            events: [
                              ...(a.events || []),
                              {
                                time: recalculatedAt,
                                action: "คำนวณคะแนนใหม่",
                                detail:
                                  "ชุด " +
                                  answerKeySetName +
                                  " · คะแนน " +
                                  a.score,
                              },
                            ],
                          }
                        : a,
                  );
                  if (saved) logAction(
                    "บันทึกเหตุการณ์ตรวจคะแนนจำลอง",
                    (selectedExamProduct?.name || "TGAT") +
                      " · ชุด " +
                      answerKeySetName,
                  );
                }}
              >
                บันทึกเหตุการณ์ตรวจคะแนน
              </Button>
            )}
            {!isLiveResultsScreen && isScopedSetResults && selectedExamProduct && (() => {
              const resource = { kind: "result" as const, productId: selectedExamProduct.id, examSet: answerKeySetName, version: selectedExamProduct.version };
              const published = areDemoResultsPublished(resource);
              return <Button onClick={() => { writePublication(resource, !published); refreshPublication((value) => value + 1); logAction(!published ? "เผยแพร่ผลสอบ" : "พักผลสอบ", `${selectedExamProduct.id} · ${answerKeySetName} · ${selectedExamProduct.version}`); }}>{published ? "พักผลสอบชุดนี้" : "เผยแพร่ผลสอบชุดนี้"}</Button>;
            })()}
            {activeScreen !== "results" && !isScopedSetResults && (
              <Button
                onClick={() => {
                  const next = !publishedResults;
                  setPublishedResults(next);
                  setDemoResultsPublished(next);
                  for (const row of readDemoRankings()) {
                    if (row.attemptId) writePublication({ kind: "result", productId: row.productId, examSet: row.examSet || "A", version: row.version }, next);
                  }
                  logAction(
                    next ? "เผยแพร่ผลสอบทุกชุด" : "พักการเผยแพร่ผลสอบทุกชุด",
                    "ทุกสินค้าและทุกชุด · ข้อมูลหลังบ้าน",
                  );
                }}
              >
                {publishedResults ? "พักผลสอบทุกชุด" : "เผยแพร่ผลสอบทุกชุด"}
              </Button>
            )}
          </div>
        </div>
        <div
          className="mb-4 flex gap-2 border-b border-slate-200 pb-2"
          role="tablist"
          aria-label="ภาพรวมผลสอบและ Ranking"
        >
          <button
            type="button"
            role="tab"
            aria-selected={resultsView === "overview"}
            onClick={() => setResultsView("overview")}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${resultsView === "overview" ? "bg-[#211d4f] text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            ภาพรวมผลสอบ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={resultsView === "ranking"}
            onClick={() => setResultsView("ranking")}
            className={`rounded-lg px-3 py-2 text-sm font-semibold ${resultsView === "ranking" ? "bg-[#211d4f] text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            Ranking
          </button>
        </div>
        {/* <p className="mb-4 text-xs leading-5 text-slate-500">
              {resultsView === "overview"
                ? "รายงานตัวอย่าง TGAT ชุด A · สมชายใช้คะแนนและวันสอบเดียวกับหน้าผลสอบผู้เรียน ส่วนรายชื่ออื่นใช้สาธิตการกรองข้อมูล"
                : storedRankingRows.length
                  ? "รายการอันดับที่บันทึกในเบราว์เซอร์นี้ · กรองเทียบสินค้า ชุด และเวอร์ชันเดียวกัน"
                  : "อันดับตัวอย่าง TGAT ชุด A · แสดงเพื่อสาธิตตารางและตัวกรอง โดยจัดอันดับแยกตามสินค้า ชุด และเวอร์ชัน"}
            </p> */}
        {resultsView === "overview" && (
          <div className="mb-5 space-y-4">
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="text-xs font-semibold">
                ค้นหาผู้เข้าสอบ / รหัสผลสอบ
                <div className="mt-1">
                  <WebBAdminInput
                    value={resultSearch}
                    onChange={(event) => { setHistoryPage(1); setResultSearch(event.target.value); }}
                    placeholder={isLiveResultsScreen ? "ชื่อผู้สอบหรือรหัสผลสอบ" : "ชื่อผู้สอบหรือ RES-1001"}
                    aria-label="ค้นหาผู้เข้าสอบหรือรหัสผลสอบ"
                  />
                </div>
              </label>
              {canBrowseHistory && <label className="text-xs font-semibold">
                ขอบเขตผลสอบ
                <div className="mt-1">
                  <AdminSelect
                    value={resultScope}
                    onChange={(scope) => { setHistoryPage(1); setResultScope(scope === "history" ? "history" : "current"); }}
                    options={[{ value: "current", label: "สิทธิ์ปัจจุบัน" }, { value: "history", label: "ประวัติผลสอบ" }]}
                    ariaLabel="ขอบเขตผลสอบ"
                  />
                </div>
              </label>}
              {!isScopedSetResults && !isLiveResultsScreen && (
                <>
                  <label className="text-xs font-semibold">
                    ประเภทสอบ
                    <div className="mt-1">
                      <AdminSelect
                        value={resultProductFilter}
                        onChange={setResultProductFilter}
                        options={[
                          { value: "ทุกประเภทสอบ", label: "ทุกประเภทสอบ" },
                          ...resultFilterOptions.products.map((value) => ({
                            value,
                            label: value,
                          })),
                        ]}
                        ariaLabel="กรองประเภทสอบ"
                      />
                    </div>
                  </label>
                  <label className="text-xs font-semibold">
                    ชุดข้อสอบ
                    <div className="mt-1">
                      <AdminSelect
                        value={resultSetFilter}
                        onChange={setResultSetFilter}
                        options={[
                          { value: "ทุกชุด", label: "ทุกชุด" },
                          ...resultFilterOptions.sets.map((value) => ({
                            value,
                            label: `ชุด ${value}`,
                          })),
                        ]}
                        ariaLabel="กรองชุดข้อสอบ"
                      />
                    </div>
                  </label>
                  <label className="text-xs font-semibold">
                    แพ็กเกจ
                    <div className="mt-1">
                      <AdminSelect
                        value={resultPackageFilter}
                        onChange={setResultPackageFilter}
                        options={[
                          { value: "ทุกแพ็กเกจ", label: "ทุกแพ็กเกจ" },
                          ...resultFilterOptions.packages.map((value) => ({
                            value,
                            label: value,
                          })),
                        ]}
                        ariaLabel="กรองแพ็กเกจผลสอบ"
                      />
                    </div>
                  </label>
                </>
              )}
              {!isLiveResultsScreen && <label className="text-xs font-semibold">
                ระดับชั้น
                <div className="mt-1">
                  <AdminSelect
                    value={resultGradeFilter}
                    onChange={setResultGradeFilter}
                    options={[
                      { value: "ทุกระดับชั้น", label: "ทุกระดับชั้น" },
                      ...resultFilterOptions.grades.map((value) => ({
                        value,
                        label: value,
                      })),
                    ]}
                    ariaLabel="กรองระดับชั้น"
                  />
                </div>
              </label>}
              {!isLiveResultsScreen && <label className="text-xs font-semibold">
                จังหวัด
                <div className="mt-1">
                  <AdminSelect
                    value={resultProvinceFilter}
                    onChange={setResultProvinceFilter}
                    options={[
                      { value: "ทุกจังหวัด", label: "ทุกจังหวัด" },
                      ...resultFilterOptions.provinces.map((value) => ({
                        value,
                        label: value,
                      })),
                    ]}
                    ariaLabel="กรองจังหวัด"
                  />
                </div>
              </label>}
              {!isLiveResultsScreen && <label className="text-xs font-semibold">
                สถานะผลสอบ
                <div className="mt-1">
                  <AdminSelect
                    value={resultStatusFilter}
                    onChange={setResultStatusFilter}
                    options={[
                      { value: "ทุกสถานะ", label: "ทุกสถานะ" },
                      ...resultFilterOptions.statuses.map((value) => ({
                        value,
                        label: value,
                      })),
                    ]}
                    ariaLabel="กรองสถานะผลสอบ"
                  />
                </div>
              </label>}
              <WebBThaiDatePicker
                label="ส่งผลตั้งแต่วันที่"
                value={resultDateFrom}
                max={resultDateTo || undefined}
                onChange={(value) => { setHistoryPage(1); setResultDateFrom(value); }}
                className="!min-w-0"
              />
              <WebBThaiDatePicker
                label="ส่งผลถึงวันที่"
                value={resultDateTo}
                min={resultDateFrom || undefined}
                onChange={(value) => { setHistoryPage(1); setResultDateTo(value); }}
                className="!min-w-0"
              />
              <div className="flex items-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setHistoryPage(1);
                    setResultScope("current");
                    setResultSearch("");
                    setResultProductFilter("ทุกประเภทสอบ");
                    setResultSetFilter("ทุกชุด");
                    setResultPackageFilter("ทุกแพ็กเกจ");
                    setResultGradeFilter("ทุกระดับชั้น");
                    setResultProvinceFilter("ทุกจังหวัด");
                    setResultStatusFilter("ทุกสถานะ");
                    setResultDateFrom("");
                    setResultDateTo("");
                    if (isLiveResultsScreen) {
                      liveResultsPagination?.onPageChange(0);
                    } else if (isScopedSetResults) {
                      selectManagedExamProduct("tgat-full");
                    }
                  }}
                >
                  ล้างตัวกรอง
                </Button>
              </div>
            </div>
            {!showHistory && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <article className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">ผลสอบหลังกรอง</p>
                <b className="mt-1 block text-2xl">
                  {shownResultCount}
                </b>
                <span className="text-xs text-slate-500">รายการตามตัวกรอง</span>
              </article>
              <article className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">
                  {isScopedSetResults && selectedExamProductId !== "tgat-full"
                    ? `คะแนนเฉลี่ย · ${selectedExamProduct?.name || "พาร์ทที่เลือก"}`
                    : "คะแนนรวมเฉลี่ย"}
                </p>
                <b className="mt-1 block text-2xl">
                  {shownAverage === null ? "—" : shownAverage.toFixed(1)}
                  {(shownAverage !== null || !isLiveResultsScreen) && <small className="text-sm">/100</small>}
                </b>
                <span className="text-xs text-slate-500">จากรายการที่กรอง</span>
              </article>
              <article className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">คะแนนสูงสุด</p>
                <b className="mt-1 block text-2xl">
                  {shownHighest === null
                    ? "—"
                    : `${shownHighest.toFixed(1)}/100`}
                </b>
                <span className="text-xs text-slate-500">จากผลสอบหลังกรอง</span>
              </article>
              <article className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">ส่งผลสำเร็จ</p>
                <b className="mt-1 block text-2xl">
                  {isLiveResultsScreen ? liveReport?.submittedCount ?? "—" : successfulResultCount}
                </b>
                <span className="text-xs text-slate-500">รายการหลังกรอง</span>
              </article>
            </div>}
            <Panel className="p-0">
              <div className="p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold">{showHistory ? "ประวัติผลสอบ" : "ผลสอบรายบุคคลตามตัวกรอง"}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {showHistory ? "ผลจากสิทธิ์ที่สิ้นสุดและผลสอบรอบก่อน" : isLiveResultsScreen
                        ? "ผลล่าสุดที่ส่งสำเร็จต่อสิทธิ์สอบ ตามคำค้นหาและช่วงวันที่" : "แสดงรายการที่ตรงกับประเภทสอบ ชุด และแพ็กเกจที่เลือกทันที"}
                    </p>
                  </div>
                  <Badge tone="blue">
                    {displayedCount} {showHistory ? "รายการ" : "ผู้เข้าสอบ"}
                  </Badge>
                </div>
                {tablePending && <p role="status" className="mb-3 text-sm text-slate-500">กำลังโหลดผลสอบจากระบบ…</p>}
                {tableError && isLiveResultsScreen && <p role="alert" className="mb-3 text-sm text-red-700">{tableError}</p>}
                {(showHistory ? historyData !== null : !isLiveResultsScreen || liveReport) && <WebBAdminTable
                  rows={showHistory ? historyData?.rows ?? [] : filteredResultRows}
                  getSearchText={(row) =>
                    `${row.student} ${row.id} ${row.product} ${row.set} ${row.packageName}`
                  }
                  hideSearch
                  hideCsvExport
                  ariaLabel="รายชื่อผลสอบรายบุคคลตามตัวกรอง"
                  emptyMessage="ไม่พบผู้เข้าสอบตามตัวกรอง"
                  serverPagination={tablePagination}
                  resetKey={JSON.stringify([
                    resultSearch,
                    resultProductFilter,
                    resultSetFilter,
                    resultPackageFilter,
                    resultGradeFilter,
                    resultProvinceFilter,
                    resultStatusFilter,
                    resultDateFrom,
                    resultDateTo,
                    resultScope,
                  ])}
                >
                  {(pageResultRows) => (
                    <table className={`w-full ${isScopedSetResults ? "min-w-[700px]" : "min-w-[1080px]"} text-left`}>
                      <thead className="bg-slate-50">
                        <tr>
                          {(isScopedSetResults ? [
                            "ส่งเมื่อ",
                            "ผู้เข้าสอบ",
                            "ระดับชั้น / จังหวัด",
                            "แพ็กเกจ",
                            "คะแนนรวม",
                            isLiveResultsScreen ? "สถานะเผยแพร่" : "สถานะ",
                            "รายงาน",
                          ] : [
                            "ส่งเมื่อ",
                            "ผู้เข้าสอบ",
                            "ระดับชั้น / จังหวัด",
                            "ประเภท / ชุด",
                            "แพ็กเกจ",
                            "รวม",
                            "TGAT1",
                            "TGAT2",
                            "TGAT3",
                            showHistory ? "เหตุผลในประวัติ" : isLiveResultsScreen ? "สถานะเผยแพร่" : "สถานะ",
                            "รายงาน",
                          ]).map((heading) => (
                            <th className={th} key={heading}>
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pageResultRows.map((row) => (
                          <tr key={row.id}>
                            <td className={td}>{row.submittedAt}</td>
                            <td className={td}>
                              <b>{row.student}</b>
                              <small className="mt-1 block text-xs text-slate-400">
                                {row.id}
                              </small>
                            </td>
                            <td className={td}>
                              {row.grade}
                              <small className="mt-1 block text-xs text-slate-500">
                                {row.province}
                              </small>
                            </td>
                            {!isScopedSetResults && (
                              <td className={td}>
                                {row.product} · ชุด {row.set}
                              </td>
                            )}
                            <td className={td}>{row.packageName}</td>
                            <td className={td}>
                              <b>{row.total.toFixed(1)}/{isLiveResultsScreen ? row.maxScore ?? 100 : 100}</b>
                            </td>
                            {!isScopedSetResults && (["tgat1", "tgat2", "tgat3"] as const).map((column) => {
                              const part = isLiveResultsScreen && row.parts ? findTgatResultPart(row.parts, column) : undefined;
                              return <td className={td} key={column}>{part ? `${part.score.toFixed(1)}/${part.maxScore}` : row[column]}</td>;
                            })}
                            <td className={td}>
                              {row.historyReason
                                ? <Badge tone="gray">{historyReasonLabels[row.historyReason]}</Badge>
                                : <Badge tone="green">{row.status}</Badge>}
                            </td>
                            <td className={td}>
                              <Button
                                variant="outline"
                                ariaLabel={`ดูรายงาน ${row.student}`}
                                title="ดูรายงาน"
                                onClick={() => setSelectedResultReport(row)}
                              >
                                <LuEye aria-hidden="true" className="size-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </WebBAdminTable>}
              </div>
            </Panel>
          </div>
        )}
        <div className="mb-4 flex flex-wrap items-end gap-4 rounded-xl bg-slate-50 p-4">
          <div className="grid gap-1 text-xs font-semibold text-slate-500">
            {resultsView === "ranking"
              ? "รายการ Ranking หลังกรอง"
              : "ผลสอบหลังกรอง"}
            <strong className="text-base text-slate-800">
              {resultsView === "ranking"
                ? isLiveResultsScreen ? (liveRankingLoading || liveRankingError || liveRankingSuppressed || !rankingVersionId ? "—" : liveRankingRows.length) : filteredRankingRows.length
                : shownResultCount}{" "}
              รายการ
            </strong>
          </div>
          <Badge tone={isLiveResultsScreen ? "blue" : publishedResults ? "green" : "amber"}>
            {isLiveResultsScreen ? "สถานะเผยแพร่ดูจากแต่ละรายการ" : publishedResults ? "เผยแพร่ผลสอบ" : "พักผลสอบ"}
          </Badge>
          <span className="text-xs text-slate-500">
            {isLiveResultsScreen ? "API นี้อ่านผลสอบเท่านั้น ไม่เปลี่ยนสถานะเผยแพร่" : "สถานะตัวอย่างของหลังบ้าน · ไม่เปลี่ยนหน้าผู้เรียน"}
          </span>
        </div>
        {resultsView === "ranking" && isLiveResultsScreen && (
          <>
            {liveRankingLoading && <p role="status" className="mb-3 text-sm text-slate-500">กำลังโหลด Ranking จากระบบ…</p>}
            {liveRankingError && <p role="alert" className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{liveRankingError}</p>}
            {!liveRankingLoading && !liveRankingError && !rankingVersionId && (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">ยังไม่มีผลสอบที่เผยแพร่และผูกกับ Version สำหรับคำนวณ Ranking</p>
            )}
            {!liveRankingLoading && !liveRankingError && rankingVersionId && liveRankingSuppressed && (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Ranking จะแสดงเมื่อมีผู้เข้าสอบในกลุ่มเดียวกันอย่างน้อย 10 คน</p>
            )}
            {!liveRankingLoading && !liveRankingError && rankingVersionId && !liveRankingSuppressed && liveRankingRows.length > 0 && (
              <WebBAdminTable
                rows={liveRankingRows}
                getSearchText={(row) => `${row.rankPosition} ${row.name} ${row.score} ${row.education || ""} ${row.province || ""}`}
                ariaLabel="ตาราง Ranking ผู้เข้าสอบ"
                emptyMessage="ไม่พบผู้เข้าสอบตามคำค้นหา"
              >
                {(rankingRows) => (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr>
                          {["อันดับ", "ผู้เข้าสอบ", "คะแนนรวม", "ระดับชั้น", "จังหวัด"].map((heading) => (
                            <th className={th} key={heading}>{heading}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rankingRows.map((row) => (
                          <tr key={row.resultId}>
                            <td className={td}>{row.rankPosition} / {row.rankTotal}</td>
                            <td className={td}>{row.name}</td>
                            <td className={td}>{(row.score * 100).toFixed(1)}%</td>
                            <td className={td}>{row.education || "—"}</td>
                            <td className={td}>{row.province || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </WebBAdminTable>
            )}
            {!liveRankingLoading && !liveRankingError && rankingVersionId && !liveRankingSuppressed && liveRankingRows.length === 0 && (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">ยังไม่มีผลสอบที่เข้าเงื่อนไข Ranking ของ Version นี้</p>
            )}
          </>
        )}
        {resultsView === "ranking" && !isLiveResultsScreen && (
          <div className="mb-3 grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-3">
            <label className="text-xs font-semibold">
              ระดับชั้น
              <div className="mt-1">
                <AdminSelect
                  value={rankingGradeFilter}
                  onChange={setRankingGradeFilter}
                  options={["ทุกระดับชั้น", "ม.5", "ม.6"].map((value) => ({
                    value,
                    label: value,
                  }))}
                  ariaLabel="กรองระดับชั้น Ranking"
                />
              </div>
            </label>
            <label className="text-xs font-semibold">
              จังหวัด
              <div className="mt-1">
                <AdminSelect
                  value={rankingProvinceFilter}
                  onChange={setRankingProvinceFilter}
                  options={[
                    "ทุกจังหวัด",
                    ...Array.from(
                      new Set(rankingExampleRows.map((row) => row.province)),
                    ),
                  ].map((value) => ({ value, label: value }))}
                  ariaLabel="กรองจังหวัด Ranking"
                />
              </div>
            </label>
            <label className="text-xs font-semibold">
              ช่วงเวลา
              <div className="mt-1">
                <AdminSelect
                  value={rankingTimeFilter}
                  onChange={setRankingTimeFilter}
                  options={[
                    "ทุกช่วงเวลา",
                    ...Array.from(
                      new Set(rankingExampleRows.map((row) => row.submittedAt)),
                    ),
                  ].map((value) => ({ value, label: value }))}
                  ariaLabel="กรองช่วงเวลา Ranking"
                />
              </div>
            </label>
          </div>
        )}
        {resultsView === "ranking" && !isLiveResultsScreen && (
          <WebBAdminTable
            rows={filteredRankingRows}
            getSearchText={(row) =>
              [
                row.rank,
                row.name,
                row.total,
                row.tgat1,
                row.tgat2,
                row.tgat3,
              ].join(" ")
            }
            ariaLabel="ตาราง Ranking ผู้เข้าสอบ"
            emptyMessage="ไม่พบผลสอบตามตัวกรองนี้"
          >
            {(rankingRows) => (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr>
                      {[
                        "อันดับ",
                        "ผู้เข้าสอบ",
                        "เวอร์ชัน",
                        "ส่งเมื่อ",
                        "ระดับ",
                        "จังหวัด",
                        ...rankingColumns,
                        "สถานะ",
                      ].map((x) => (
                        <th className={th} key={x}>
                          {x}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rankingRows.map((row) => (
                      <tr key={row.rank}>
                        <td className={td}>
                          {row.rank} / {row.rankTotal}
                        </td>
                        <td className={td}>{row.name}</td>
                        <td className={td}>{row.version}</td>
                        <td className={td}>{row.submittedAt}</td>
                        <td className={td}>{row.grade}</td>
                        <td className={td}>{row.province}</td>
                        {(isFullTgatRanking
                          ? [row.tgat1, row.tgat2, row.tgat3, row.total]
                          : [rankingScoreForSelected(row)]
                        ).map((score, index) => (
                          <td className={td} key={index}>
                            {score}
                          </td>
                        ))}
                        <td className={td}>
                          <Badge tone="blue">ในกลุ่มเดียวกัน</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </WebBAdminTable>
        )}
        {selectedResultReport && (
          <WebBModalPortal>
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-6"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget)
                  setSelectedResultReport(null);
              }}
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="result-report-title"
                className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-700">
                    ผลสอบรายบุคคล · {selectedResultReport.id}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedResultReport(null)}
                    className={adminSecondaryButtonClass}
                    aria-label="ปิดรายงานผลสอบ"
                  >
                    <LuX aria-hidden="true" className="size-4" />
                  </button>
                </div>
                <div className="wb-dashboard-view wb-detail-view">
                  <section className="wb-detail-exam-head">
                    <div
                      className="wb-brand"
                      aria-label="เรียนต่อมหาลัย TCAS Mock Exam"
                    >
                      <span className="wb-brand-symbol" aria-hidden="true">
                        <span className="wb-brand-person wb-brand-yellow">
                          <i />
                          <b />
                        </span>
                        <span className="wb-brand-person wb-brand-orange">
                          <i />
                          <b />
                        </span>
                        <span className="wb-brand-person wb-brand-blue">
                          <i />
                          <b />
                        </span>
                      </span>
                      <span className="wb-brand-copy">
                        <strong>เรียนต่อมหาลัย</strong>
                        <small>TCAS MOCK EXAM</small>
                      </span>
                    </div>
                    <h2 id="result-report-title">
                      {selectedResultReport.product} ความถนัดทั่วไป
                    </h2>
                    <p>
                      {selectedResultReport.isPublished === undefined ? "THAI GENERAL APTITUDE TEST · รายการผลการสอบฉบับสมบูรณ์ ·" : "ผลสอบจากระบบ ·"}{" "}
                      {selectedResultReport.student} · {selectedResultReport.id}
                    </p>
                    <div>
                      {[
                        ["ชุดข้อสอบ", selectedResultReport.set],
                        ["เวอร์ชัน", selectedResultReport.examVersionId || "—"],
                        ["ระยะเวลาสอบ", selectedResultReport.examDuration ?? selectedResultReport.duration],
                        ["ประเภทข้อสอบ", selectedResultReport.isPublished === undefined ? "ปรนัย 4-5 ตัวเลือก" : "—"],
                        ["คะแนนเต็ม", `${selectedResultReport.maxScore ?? 100} คะแนน`],
                      ].map(([label, value]) => (
                        <article key={label}>
                          <small>{label}</small>
                          <b>{value}</b>
                        </article>
                      ))}
                    </div>
                  </section>
                  <div className="wb-detail-columns">
                    <section className="wb-dashboard-card">
                      <h2>ข้อมูลผู้เข้าสอบ</h2>
                      <dl>
                        <dt>ชื่อ-นามสกุล</dt>
                        <dd>{selectedResultReport.student}</dd>
                        <dt>เลขบัตรประชาชน</dt>
                        <dd>{selectedResultReport.citizenId}</dd>
                        <dt>ระดับชั้น</dt>
                        <dd>{selectedResultReport.grade}</dd>
                        <dt>โรงเรียน / จังหวัด</dt>
                        <dd>
                          {selectedResultReport.school} ·{" "}
                          {selectedResultReport.province}
                        </dd>
                        <dt>วันที่สอบ</dt>
                        <dd>{selectedResultReport.submittedAt}</dd>
                        <dt>เวลาที่ใช้ทำข้อสอบ</dt>
                        <dd>{selectedResultReport.duration}</dd>
                      </dl>
                    </section>
                    <section className="wb-detail-rank">
                      <h2>🏆 อันดับของผู้เข้าสอบ</h2>
                      <div className="wb-detail-score">
                        <span>คะแนน</span>
                        <b>{selectedResultReport.total.toFixed(1)}/{selectedResultReport.maxScore ?? 100}</b>
                      </div>
                      <div className="wb-detail-place">
                        <p>
                          ลำดับที่ <strong>{selectedResultReport.rank}</strong>/
                          {selectedResultReport.rankTotal}
                        </p>
                        <small>
                          {selectedResultReport.isPublished === undefined
                            ? "ชุดและเวอร์ชันเดียวกัน · คิดจากการสอบครั้งที่ 1 เท่านั้น"
                            : `สถานะเผยแพร่: ${selectedResultReport.status}`}
                        </small>
                      </div>
                    </section>
                  </div>
                  <section className="wb-dashboard-card wb-total-score">
                    <h2>
                      {selectedResultReport.product} ความถนัดทั่วไป{" "}
                      <b>{selectedResultReport.total.toFixed(1)} / {reportMaximum}</b>
                    </h2>
                    <i>
                      <em
                        style={{
                          width: `${reportMaximum > 0 ? Math.min(100, Math.max(0, selectedResultReport.total / reportMaximum * 100)) : 0}%`,
                        }}
                      />
                    </i>
                    <div>
                      <span>0</span>
                      <span>{selectedResultReport.total.toFixed(1)}</span>
                      <span>{reportMaximum}</span>
                    </div>
                  </section>
                  <div className="wb-score-detail-grid">
                    {(selectedResultReport.parts
                      ? selectedResultReport.parts.map((part) => ({
                          id: part.partId,
                          name: part.title,
                          score: part.score,
                          maxScore: isLiveResultsScreen || part.categoryScoring ? part.maxScore : 100,
                          color: "#4168ff",
                        }))
                      : [
                      {
                        id: "TGAT1",
                        name: "การสื่อสารภาษาอังกฤษ",
                        score: selectedResultReport.tgat1,
                        color: "#0066a7",
                      },
                      {
                        id: "TGAT2",
                        name: "การคิดอย่างมีเหตุผล",
                        score: selectedResultReport.tgat2,
                        color: "#ff673f",
                      },
                      {
                        id: "TGAT3",
                        name: "สมรรถนะการทำงาน",
                        score: selectedResultReport.tgat3,
                        color: "#4168ff",
                      },
                    ].map((part) => ({ ...part, maxScore: 100 }))).map((part) => (
                      <article className="wb-dashboard-card" key={part.id}>
                        <h3>
                          <i style={{ background: part.color }} />
                          {isLiveResultsScreen ? part.name : `${part.id} ${part.name}`}
                          <b>{isLiveResultsScreen && typeof part.score === "number" ? part.score.toFixed(1) : part.score}/{part.maxScore}</b>
                        </h3>
                        <i className="wb-score-line">
                          <em
                            style={{
                              width: `${part.maxScore > 0 ? Math.min(100, Math.max(0, Number(part.score) / part.maxScore * 100)) : 0}%`,
                              background: part.color,
                            }}
                          />
                        </i>
                        <button
                          style={{ background: part.color }}
                          onClick={() => setSelectedResultPart(part.id)}
                        >
                          ดูรายละเอียดรายข้อ
                        </button>
                      </article>
                    ))}
                  </div>
                  <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                    {selectedResultReport.isPublished === undefined
                      ? "รายงานนี้เป็น Mockup · คะแนน อันดับ และคำตอบรายข้อเป็นข้อมูลตัวอย่าง · การแก้ไขหรือเผยแพร่ในหลังบ้านนี้ไม่เปลี่ยนข้อมูล Client"
                      : "รายงานนี้แสดงผลสอบจาก API โดยไม่เปิดเผยเลขบัตรประชาชน"}
                  </p>
                </div>
              </section>
            </div>
          </WebBModalPortal>
        )}
        {selectedResultPart && (
          <WebBModalPortal>
            <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6">
              <section
                role="dialog"
                aria-modal="true"
                aria-label={`${selectedReportPart?.title ?? selectedResultPart} รายละเอียดคะแนนรายข้อ`}
                className="max-h-[94vh] w-full max-w-[96vw] overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
              >
                {selectedReportPart?.questions?.length ? (
                  <ExamPartDetails
                    partId={selectedResultPart.toLowerCase()}
                    productName={selectedReportPart.title}
                    score={selectedReportPart.maxScore > 0 ? Math.round(selectedReportPart.score / selectedReportPart.maxScore * 1000) / 10 : null}
                    partResult={selectedReportPart.categoryScoring ? selectedReportPart : undefined}
                    previewQuestionScores={selectedReportPart.questions}

                    onBack={() => setSelectedResultPart(null)}
                  />
                ) : (
                  <div className="rounded-xl bg-amber-50 p-5 text-sm leading-6 text-amber-900">
                    ผลสอบรายการนี้ยังไม่มีข้อมูลคะแนนรายข้อที่บันทึกไว้ จึงแสดงได้เฉพาะภาพรวมและคะแนนรายพาร์ท
                    <button type="button" className={`${adminSecondaryButtonClass} mt-4 block`} onClick={() => setSelectedResultPart(null)}>กลับภาพรวมผลสอบ</button>
                  </div>
                )}
              </section>
            </div>
          </WebBModalPortal>
        )}
        {!isLiveResultsScreen && <p className="mt-4 text-xs text-slate-500">
          ระบบใช้ผลสอบครั้งแรกที่ส่งสำเร็จ
          หากรอบเดิมถูกยกเลิกจากปัญหาระบบจึงใช้รอบสอบใหม่ที่อนุมัติ
        </p>}
      </Panel>
    </Section>
  );
}
