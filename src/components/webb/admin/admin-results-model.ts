import { formatThaiDateTimeValue, toDateInputValue } from "../data";
import { paysoFeeBreakdown } from "./order-model";
import type { TrendMetric, TrendPoint } from "../WebBTrendChart";
import type { DemoOrder } from "./admin-types";
import type { DemoProduct, ResultOverviewRow } from "./admin-domain-types";
import type { DemoRankingResult } from "../demo-store";

const thaiResultMonths: Record<string, number> = {
  "ม.ค.": 1,
  "ก.พ.": 2,
  "มี.ค.": 3,
  "เม.ย.": 4,
  "พ.ค.": 5,
  "มิ.ย.": 6,
  "ก.ค.": 7,
  "ส.ค.": 8,
  "ก.ย.": 9,
  "ต.ค.": 10,
  "พ.ย.": 11,
  "ธ.ค.": 12,
};

export function thaiResultDateKey(value: string) {
  const [dayText, monthText, yearText] = value.trim().split(/\s+/);
  const month = thaiResultMonths[monthText];
  const day = Number(dayText);
  const year = Number(yearText) - 543;
  if (!month || !Number.isInteger(day) || !Number.isInteger(year)) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const money = (n: number) =>
  `${n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท`;

export type RankingRow = {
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
};

export function buildRankingExampleRows(
  storedRankingRows: DemoRankingResult[],
  selectedExamProduct: DemoProduct | null,
): RankingRow[] {
  return (
    storedRankingRows.length
      ? storedRankingRows.map((row, index) => ({
          rank: index + 1,
          rankTotal: storedRankingRows.length,
          name: row.student,
          tgat1: "—" as const,
          tgat2: "—" as const,
          tgat3: "—" as const,
          total: row.score,
          version: row.version,
          submittedAt: formatThaiDateTimeValue(new Date(row.submittedAt)),
          grade: row.grade,
          province: row.province,
          score: row.score,
        }))
      : [
          {
            rank: 415,
            rankTotal: 2709,
            name: "สมชาย ศิริกุล",
            tgat1: 60.7,
            tgat2: 67.4,
            tgat3: 54.6,
            total: 60.7,
            version: selectedExamProduct?.version || "TGAT-2026.5",
            submittedAt: "15 ก.ค. 2569",
            grade: "ม.6",
            province: "ขอนแก่น",
            score: 60.7,
          },
          {
            rank: 150,
            rankTotal: 2709,
            name: "ณิชา วัฒนกุล",
            tgat1: 74,
            tgat2: 68.5,
            tgat3: 71.2,
            total: 71.2,
            version: selectedExamProduct?.version || "TGAT-2026.5",
            submittedAt: "4 ต.ค. 2569",
            grade: "ม.6",
            province: "เชียงใหม่",
            score: 71.2,
          },
          {
            rank: 207,
            rankTotal: 2709,
            name: "พิมพ์ชนก สุขใจ",
            tgat1: 69.2,
            tgat2: 64,
            tgat3: 66.5,
            total: 66.5,
            version: selectedExamProduct?.version || "TGAT-2026.5",
            submittedAt: "2 ต.ค. 2569",
            grade: "ม.6",
            province: "เชียงใหม่",
            score: 66.5,
          },
          {
            rank: 600,
            rankTotal: 2709,
            name: "ธนกร พิพัฒน์กุล",
            tgat1: 62.5,
            tgat2: 55,
            tgat3: 58.3,
            total: 58.3,
            version: selectedExamProduct?.version || "TGAT-2026.5",
            submittedAt: "3 ต.ค. 2569",
            grade: "ม.5",
            province: "ขอนแก่น",
            score: 58.3,
          },
        ]
  ).sort((left, right) => right.score - left.score);
}

export const resultOverviewRows: ResultOverviewRow[] = [
  {
    id: "RES-1001",
    student: "สมชาย ศิริกุล",
    citizenId: "1-67**-*****-34-1",
    grade: "ม.6",
    school: "โรงเรียนตัวอย่างวิทยา",
    province: "ขอนแก่น",
    submittedAt: "15 ก.ค. 2569",
    duration: "2 ชั่วโมง 41 นาที",
    rank: 415,
    rankTotal: 2709,
    product: "TGAT",
    packageName: "Full TGAT",
    set: "A",
    total: 60.7,
    tgat1: 60.7,
    tgat2: 67.4,
    tgat3: 54.6,
    status: "ส่งสำเร็จ",
  },
  {
    id: "RES-1002",
    student: "ณิชา วัฒนกุล",
    citizenId: "1-67**-*****-25-2",
    grade: "ม.6",
    school: "โรงเรียนตัวอย่างเชียงใหม่",
    province: "เชียงใหม่",
    submittedAt: "4 ต.ค. 2569",
    duration: "2 ชั่วโมง 18 นาที",
    rank: 150,
    rankTotal: 2709,
    product: "TGAT",
    packageName: "Full TGAT",
    set: "A",
    total: 71.2,
    tgat1: 74.0,
    tgat2: 68.5,
    tgat3: 71.2,
    status: "ส่งสำเร็จ",
  },
  {
    id: "RES-1003",
    student: "ธนกร พิพัฒน์กุล",
    citizenId: "1-67**-*****-19-3",
    grade: "ม.5",
    school: "โรงเรียนขอนแก่นวิทยา",
    province: "ขอนแก่น",
    submittedAt: "3 ต.ค. 2569",
    duration: "2 ชั่วโมง 35 นาที",
    rank: 600,
    rankTotal: 2709,
    product: "TGAT",
    packageName: "Full TGAT",
    set: "A",
    total: 58.3,
    tgat1: 62.5,
    tgat2: 55.0,
    tgat3: 58.3,
    status: "ส่งสำเร็จ",
  },
  {
    id: "RES-1004",
    student: "พิมพ์ชนก สุขใจ",
    citizenId: "1-67**-*****-53-4",
    grade: "ม.6",
    school: "โรงเรียนตัวอย่างเชียงใหม่",
    province: "เชียงใหม่",
    submittedAt: "2 ต.ค. 2569",
    duration: "2 ชั่วโมง 22 นาที",
    rank: 207,
    rankTotal: 2709,
    product: "TGAT",
    packageName: "Full TGAT",
    set: "A",
    total: 66.5,
    tgat1: 69.2,
    tgat2: 64.0,
    tgat3: 66.5,
    status: "ส่งสำเร็จ",
  },
];

export const resultFilterOptions = {
  products: Array.from(new Set(resultOverviewRows.map((row) => row.product))).sort(
    (left, right) => left.localeCompare(right, "th"),
  ),
  sets: Array.from(new Set(resultOverviewRows.map((row) => row.set))).sort(
    (left, right) => left.localeCompare(right, "th"),
  ),
  packages: Array.from(new Set(resultOverviewRows.map((row) => row.packageName))).sort(
    (left, right) => left.localeCompare(right, "th"),
  ),
  grades: Array.from(new Set(resultOverviewRows.map((row) => row.grade))).sort(
    (left, right) => left.localeCompare(right, "th"),
  ),
  provinces: Array.from(
    new Set(resultOverviewRows.map((row) => row.province)),
  ).sort((left, right) => left.localeCompare(right, "th")),
  statuses: Array.from(new Set(resultOverviewRows.map((row) => row.status))).sort(
    (left, right) => left.localeCompare(right, "th"),
  ),
};

export function buildFinanceTrends(
  dateFilteredOrders: DemoOrder[],
  fromDate: string,
  toDate: string,
) {
  const successful = dateFilteredOrders.filter(
    (order) => order.status === "สำเร็จ",
  );
  const gross = successful.reduce((sum, order) => sum + order.base, 0);
  const charged = successful.reduce((sum, order) => sum + order.charged, 0);
  const paysoFees = successful.map(paysoFeeBreakdown);
  const paysoFeeBeforeVat = paysoFees.reduce((sum, fee) => sum + fee.feeBeforeVat, 0);
  const paysoFeeVat = paysoFees.reduce((sum, fee) => sum + fee.vat, 0);
  const paysoDeduction = paysoFeeBeforeVat + paysoFeeVat;

  const startDate = fromDate
    ? new Date(`${fromDate}T00:00:00`)
    : new Date(
        `${dateFilteredOrders[0]?.day || toDateInputValue(new Date())}T00:00:00`,
      );
  const endDate = toDate ? new Date(`${toDate}T23:59:59`) : new Date();
  const span = Math.max(1, endDate.getTime() - startDate.getTime() + 1);
  const financeBars = Array.from({ length: 12 }, (_, index) => {
    const start = startDate.getTime() + (span * index) / 12;
    const end = startDate.getTime() + (span * (index + 1)) / 12;
    const rows = successful.filter((order) => {
      const time = new Date(`${order.day}T12:00:00`).getTime();
      return time >= start && time < end;
    });
    const grossAmount = rows.reduce((sum, row) => sum + row.base, 0);
    const amount = rows.reduce((sum, row) => sum + row.charged, 0);
    const feeBreakdown = rows.map(paysoFeeBreakdown);
    const feeAmount = feeBreakdown.reduce((sum, fee) => sum + fee.feeBeforeVat, 0);
    const feeVatAmount = feeBreakdown.reduce((sum, fee) => sum + fee.vat, 0);
    return {
      gross: grossAmount,
      amount,
      uplift: amount - grossAmount,
      fee: feeAmount,
      feeVat: feeVatAmount,
      net: amount - feeAmount - feeVatAmount,
      from: toDateInputValue(new Date(start)),
    };
  });

  const financeChartData: TrendPoint[] = financeBars.map((bucket) => ({
    day: bucket.from,
    gross: bucket.gross,
    charged: bucket.amount,
    uplift: bucket.uplift,
    fee: bucket.fee,
    feeVat: bucket.feeVat,
    net: bucket.net,
  }));

  const financeChartMetrics: TrendMetric[] = [
    { id: "gross", label: "ราคาสินค้ารวม", color: "#0d9488", axis: "money", value: money(gross) },
    { id: "charged", label: "ยอดเรียกเก็บรวม Payso", color: "#2563eb", axis: "money", value: money(charged), defaultSelected: true },
    { id: "uplift", label: "ส่วนเพิ่มในยอดชำระ", color: "#9333ea", axis: "smallMoney", value: money(charged - gross) },
    { id: "fee", label: "ค่าบริการ Payso ก่อน VAT", color: "#ea580c", axis: "smallMoney", value: money(paysoFeeBeforeVat) },
    { id: "feeVat", label: "VAT 7% ของค่าบริการ", color: "#db2777", axis: "smallMoney", value: money(paysoFeeVat) },
    { id: "net", label: "ยอดรับสุทธิ", color: "#4f46e5", axis: "money", value: money(charged - paysoDeduction), defaultSelected: true },
  ];

  return { financeChartData, financeChartMetrics };
}

