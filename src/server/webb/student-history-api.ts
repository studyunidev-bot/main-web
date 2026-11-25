import type { Prisma } from "@prisma/client";

type StudentIdentity = { student: { id: string } } | null;

type AttemptHistoryRow = {
  id: string;
  purchaseId: string;
  attemptRef: string;
  status: string;
  startedAt: Date | string;
  submittedAt: Date | string | null;
  updatedAt: Date | string;
  purchase: { subjectTitle: string; setName: string };
  result: {
    id: string;
    totalScore: number;
    maxScore: number;
    createdAt: Date | string;
    isPublished: boolean;
  } | null;
};

function isoDate(value: Date | string | null) {
  if (value === null) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("STUDENT_HISTORY_INVALID");
  return date.toISOString();
}

export function projectStudentHistoryRow(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("STUDENT_HISTORY_INVALID");
  const row = value as AttemptHistoryRow;
  if (typeof row.id !== "string" || typeof row.attemptRef !== "string" || typeof row.status !== "string" ||
    !row.status || !row.purchase || typeof row.purchase.subjectTitle !== "string" || typeof row.purchase.setName !== "string") {
    throw new Error("STUDENT_HISTORY_INVALID");
  }
  let result: { id: string; totalScore: number; maxScore: number; createdAt: string } | null = null;
  if (row.result?.isPublished === true) {
    if (typeof row.result.id !== "string" || !Number.isFinite(row.result.totalScore) ||
      !Number.isFinite(row.result.maxScore) || row.result.maxScore <= 0) throw new Error("STUDENT_HISTORY_INVALID");
    result = {
      id: row.result.id,
      totalScore: row.result.totalScore,
      maxScore: row.result.maxScore,
      createdAt: isoDate(row.result.createdAt)!,
    };
  }
  return {
    id: row.id,
    attemptRef: row.attemptRef,
    status: row.status,
    startedAt: isoDate(row.startedAt)!,
    submittedAt: isoDate(row.submittedAt),
    updatedAt: isoDate(row.updatedAt)!,
    subjectTitle: row.purchase.subjectTitle,
    setName: row.purchase.setName,
    title: `${row.purchase.subjectTitle} · ${row.purchase.setName}`,
    result,
  };
}

export function createStudentHistoryHandler(dependencies: {
  getIdentity: (request: Request) => Promise<StudentIdentity>;
  prisma: { webbAttempt: { findMany: (args: Prisma.WebbAttemptFindManyArgs) => Promise<unknown[]> } };
}) {
  const json = (body: unknown, status = 200) => Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
  return async (request: Request) => {
    let identity: StudentIdentity;
    try {
      identity = await dependencies.getIdentity(request);
    } catch {
      return json({ ok: false, error: "ไม่สามารถตรวจสอบบัญชีผู้เรียนได้" }, 503);
    }
    if (!identity) return json({ ok: false, error: "Authentication required" }, 401);
    try {
      const rows = await dependencies.prisma.webbAttempt.findMany({
        where: {
          purchase: { studentId: identity.student.id, order: { status: "PAID" }, revocation: { is: null } },
          status: "submitted",
        },
        select: {
          id: true,
          purchaseId: true,
          attemptRef: true,
          status: true,
          startedAt: true,
          submittedAt: true,
          updatedAt: true,
          purchase: { select: { subjectTitle: true, setName: true } },
          result: { select: { id: true, totalScore: true, maxScore: true, createdAt: true, isPublished: true } },
        },
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      });
      const latestByPurchase = new Map<string, unknown>();
      for (const row of rows) {
        if (!row || typeof row !== "object" || typeof (row as { purchaseId?: unknown }).purchaseId !== "string") {
          throw new Error("STUDENT_HISTORY_INVALID");
        }
        const purchaseId = (row as { purchaseId: string }).purchaseId;
        if (!latestByPurchase.has(purchaseId)) latestByPurchase.set(purchaseId, row);
      }
      return json({ ok: true, data: [...latestByPurchase.values()].map(projectStudentHistoryRow) });
    } catch {
      return json({ ok: false, error: "ไม่สามารถโหลดประวัติการสอบได้" }, 503);
    }
  };
}
