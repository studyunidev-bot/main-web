type JsonResponse = { ok: boolean; status: number; json(): Promise<unknown> };
type Fetcher = (url: string, init: RequestInit) => Promise<JsonResponse>;

export type StudentResult = {
  id: string;
  totalScore: number;
  maxScore: number;
  rankPosition: number | null;
  rankTotal: number | null;
  createdAt: string;
  examVersionId: string;
  manifestHash: string;
  versionBindingStatus: string;
  parts: Array<{ partId: string; title: string; score: number; maxScore: number }>;
  title: string;
};

export function parseStudentResults(value: unknown): StudentResult[] {
  if (!Array.isArray(value)) throw new Error("ผลสอบจาก Server มีรูปแบบไม่ถูกต้อง");
  return value.map((item) => {
    if (!item || typeof item !== "object") throw new Error("ผลสอบจาก Server มีรูปแบบไม่ถูกต้อง");
    const row = item as Record<string, unknown>;
    const rankPosition = row.rankPosition === undefined ? null : row.rankPosition;
    const rankTotal = row.rankTotal === undefined ? null : row.rankTotal;
    if (typeof row.id !== "string" || typeof row.totalScore !== "number" || !Number.isFinite(row.totalScore) ||
      typeof row.maxScore !== "number" || !Number.isFinite(row.maxScore) || typeof row.createdAt !== "string" ||
      typeof row.examVersionId !== "string" || typeof row.manifestHash !== "string" || typeof row.versionBindingStatus !== "string" ||
      !(rankPosition === null || (typeof rankPosition === "number" && Number.isInteger(rankPosition) && rankPosition > 0)) ||
      !(rankTotal === null || (typeof rankTotal === "number" && Number.isInteger(rankTotal) && rankTotal > 0)) ||
      (typeof rankPosition === "number" && typeof rankTotal === "number" && rankPosition > rankTotal)) {
      throw new Error("ผลสอบจาก Server มีรูปแบบไม่ถูกต้อง");
    }
    const purchase = row.purchase && typeof row.purchase === "object" ? row.purchase as Record<string, unknown> : {};
    const exam = row.exam && typeof row.exam === "object" ? row.exam as Record<string, unknown> : {};
    const subject = typeof exam.productTitle === "string" ? exam.productTitle : typeof purchase.subjectTitle === "string" ? purchase.subjectTitle : "ผลสอบ";
    const set = typeof exam.setName === "string" ? exam.setName : typeof purchase.setName === "string" ? purchase.setName : "";
    const rawParts = Array.isArray(row.partsJson) ? row.partsJson : [];
    const parts = rawParts.map((raw) => {
      if (!raw || typeof raw !== "object") throw new Error("รายละเอียดคะแนนจาก Server มีรูปแบบไม่ถูกต้อง");
      const part = raw as Record<string, unknown>;
      if (typeof part.partId !== "string" || typeof part.score !== "number" || !Number.isFinite(part.score) ||
        typeof part.maxScore !== "number" || !Number.isFinite(part.maxScore)) {
        throw new Error("รายละเอียดคะแนนจาก Server มีรูปแบบไม่ถูกต้อง");
      }
      return {
        partId: part.partId,
        title: typeof part.title === "string" ? part.title : part.partId,
        score: part.score,
        maxScore: part.maxScore,
      };
    });
    return {
      id: row.id,
      totalScore: row.totalScore,
      maxScore: row.maxScore,
      rankPosition: rankPosition as number | null,
      rankTotal: rankTotal as number | null,
      createdAt: row.createdAt,
      examVersionId: row.examVersionId,
      manifestHash: row.manifestHash,
      versionBindingStatus: row.versionBindingStatus,
      parts,
      title: set ? `${subject} · ${set}` : subject,
    };
  });
}

export function createStudentResultsApi(fetcher: Fetcher = fetch) {
  return {
    async list(): Promise<StudentResult[]> {
      const response = await fetcher("/api/webb/student/results", { credentials: "same-origin", cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || typeof payload !== "object" || !("ok" in payload) || !payload.ok || !("data" in payload)) {
        const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
          ? payload.error : `WebB request failed (${response.status})`;
        throw new Error(message);
      }
      return parseStudentResults(payload.data);
    },
  };
}

export const studentResultsApi = createStudentResultsApi();
