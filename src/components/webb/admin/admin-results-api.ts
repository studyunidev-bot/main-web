export type AdminResultsQuery = {
  page: number;
  limit: number;
  scope?: "current" | "history";
  q?: string;
  from?: string;
  to?: string;
  productId?: string;
  examSetId?: string;
  examVersionId?: string;
  education?: string;
  province?: string;
};

export type AdminResultRecord = {
  id: string;
  attemptRef: string;
  student: { id: string; name: string; education: string | null; school: string | null; province: string | null };
  productId: string;
  productTitle: string;
  packageName?: string | null;
  examDurationSeconds?: number | null;
  setName: string;
  examVersionId: string | null;
  totalScore: number;
  maxScore: number;
  parts: (import("../student/result-types").WeightedResultPart & {
    partId: string;
    partCode?: string | null;
    title: string;
    score: number;
    maxScore: number;
    questions?: import("../student/result-types").PreviewQuestionScore[];
  })[];
  rankPosition: number | null;
  rankTotal: number | null;
  isPublished: boolean;
  historyReason?: import("@/server/webb/admin-results-reporting").AdminResultHistoryReason | null;
  submittedAt: string;
  durationSeconds: number | null;
};

export type AdminResultsResponse = {
  ok: true;
  data: AdminResultRecord[];
  nextPage: number | null;
  pagination: { page: number; limit: number; total: number };
  report: {
    count: number;
    submittedCount: number;
    totalScore: number;
    highestScore: number | null;
    averageScore: number | null;
    averageMaxScore: number | null;
    averageScorePercent: number | null;
    highestScorePercent: number | null;
    rankingExamVersionId?: string | null;
    latestPublishedExamVersionId?: string | null;
  };
};

export type AdminResultsPage = {
  rows: import("./admin-domain-types").ResultOverviewRow[];
  page: number;
  pageSize: number;
  totalItems: number;
  pageCount: number;
  nextPage: number | null;
  report: AdminResultsResponse["report"];
};

export function buildAdminResultsUrl(query: AdminResultsQuery) {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  for (const key of ["scope", "q", "from", "to", "productId", "examSetId", "examVersionId", "education", "province"] as const) {
    const value = query[key]?.trim();
    if (value) params.set(key, value);
  }
  return `/api/webb/admin/results?${params.toString()}`;
}

function displayDuration(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalMinutes === 0) return `${Math.floor(seconds)} วินาที`;
  return hours ? `${hours} ชั่วโมง ${minutes} นาที` : `${minutes} นาที`;
}

type TgatColumn = "tgat1" | "tgat2" | "tgat3";

const tgatPrefix = /^tgat[\s_-]*([123])(?=$|[\s·:_(–-])/i;

export function findTgatResultPart(parts: AdminResultRecord["parts"], column: TgatColumn) {
  return parts.find((part) => {
    const match = part.partCode?.trim().match(tgatPrefix)
      ?? part.partId.trim().match(tgatPrefix)
      ?? part.title.trim().match(tgatPrefix);
    return match && `tgat${match[1]}` === column;
  });
}

function mapResult(row: AdminResultRecord): import("./admin-domain-types").ResultOverviewRow {
  const partScore = (column: TgatColumn) => findTgatResultPart(row.parts, column)?.score ?? "—";
  return {
    id: row.id,
    student: row.student.name,
    citizenId: "—",
    grade: row.student.education || "—",
    school: row.student.school || "—",
    province: row.student.province || "—",
    submittedAt: new Date(row.submittedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }),
    duration: displayDuration(row.durationSeconds),
    examDuration: displayDuration(row.examDurationSeconds ?? null),
    rank: row.rankPosition ?? "—",
    rankTotal: row.rankTotal ?? "—",
    product: row.productTitle,
    packageName: row.packageName || "—",
    set: row.setName,
    total: row.totalScore,
    maxScore: row.maxScore,
    tgat1: partScore("tgat1"),
    tgat2: partScore("tgat2"),
    tgat3: partScore("tgat3"),
    status: row.isPublished ? "เผยแพร่" : "ยังไม่เผยแพร่",
    parts: row.parts,
    isPublished: row.isPublished,
    ...(row.historyReason ? { historyReason: row.historyReason } : {}),
    examVersionId: row.examVersionId,
  };
}

export function mapAdminResultsResponse(value: unknown): AdminResultsPage {
  if (!value || typeof value !== "object") throw new Error("รูปแบบผลสอบจาก API ไม่ถูกต้อง");
  const response = value as Partial<AdminResultsResponse>;
  if (response.ok !== true || !Array.isArray(response.data) || !response.pagination || !response.report) {
    throw new Error("รูปแบบผลสอบจาก API ไม่ถูกต้อง");
  }
  const { page, limit, total } = response.pagination;
  if (![page, limit, total].every((item) => Number.isInteger(item) && item >= 0) || limit < 1) {
    throw new Error("ข้อมูลแบ่งหน้าผลสอบจาก API ไม่ถูกต้อง");
  }
  return {
    rows: response.data.map((row) => mapResult(row)),
    page,
    pageSize: limit,
    totalItems: total,
    pageCount: Math.max(1, Math.ceil(total / limit)),
    nextPage: response.nextPage ?? null,
    report: {
      ...response.report,
      rankingExamVersionId: typeof response.report.rankingExamVersionId === "string"
        ? response.report.rankingExamVersionId
        : null,
    },
  };
}
