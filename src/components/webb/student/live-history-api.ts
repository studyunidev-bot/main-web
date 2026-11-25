export type StudentHistoryEntry = {
  id: string;
  attemptRef: string;
  status: string;
  startedAt: string;
  submittedAt: string | null;
  updatedAt: string;
  subjectTitle: string;
  setName: string;
  result: { id: string; totalScore: number; maxScore: number; createdAt: string } | null;
};

type JsonResponse = { ok: boolean; status: number; json(): Promise<unknown> };
type Fetcher = (url: string, init: RequestInit) => Promise<JsonResponse>;

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function parseStudentHistory(value: unknown): StudentHistoryEntry[] {
  if (!Array.isArray(value)) throw new Error("ประวัติการสอบจาก Server มีรูปแบบไม่ถูกต้อง");
  return value.map((item) => {
    if (!item || typeof item !== "object") throw new Error("ประวัติการสอบจาก Server มีรูปแบบไม่ถูกต้อง");
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.attemptRef !== "string" ||
      typeof row.status !== "string" || !row.status || !isTimestamp(row.startedAt) ||
      !(row.submittedAt === null || isTimestamp(row.submittedAt)) || !isTimestamp(row.updatedAt) ||
      typeof row.subjectTitle !== "string" || typeof row.setName !== "string") {
      throw new Error("ประวัติการสอบจาก Server มีรูปแบบไม่ถูกต้อง");
    }
    let result: StudentHistoryEntry["result"] = null;
    if (row.result !== null) {
      if (!row.result || typeof row.result !== "object") throw new Error("ผลสอบจาก Server มีรูปแบบไม่ถูกต้อง");
      const rawResult = row.result as Record<string, unknown>;
      if (typeof rawResult.id !== "string" || typeof rawResult.totalScore !== "number" ||
        !Number.isFinite(rawResult.totalScore) || typeof rawResult.maxScore !== "number" ||
        !Number.isFinite(rawResult.maxScore) || rawResult.maxScore <= 0 || !isTimestamp(rawResult.createdAt)) {
        throw new Error("ผลสอบจาก Server มีรูปแบบไม่ถูกต้อง");
      }
      result = {
        id: rawResult.id,
        totalScore: rawResult.totalScore,
        maxScore: rawResult.maxScore,
        createdAt: rawResult.createdAt,
      };
    }
    return {
      id: row.id,
      attemptRef: row.attemptRef,
      status: row.status,
      startedAt: row.startedAt,
      submittedAt: row.submittedAt,
      updatedAt: row.updatedAt,
      subjectTitle: row.subjectTitle,
      setName: row.setName,
      result,
    };
  });
}

export function createStudentHistoryApi(fetcher: Fetcher = fetch) {
  return {
    async list(): Promise<StudentHistoryEntry[]> {
      const response = await fetcher("/api/webb/student/history", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || typeof payload !== "object" ||
        !("ok" in payload) || !payload.ok || !("data" in payload)) {
        const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error
          : `WebB request failed (${response.status})`;
        throw new Error(message);
      }
      return parseStudentHistory(payload.data);
    },
  };
}

export const studentHistoryApi = createStudentHistoryApi();
