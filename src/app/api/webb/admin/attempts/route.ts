import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["ทั้งหมด", "รอเริ่มสอบ", "กำลังสอบ", "ส่งแล้ว", "ผิดปกติ", "ยกเลิก"]).optional(),
  productId: z.string().trim().min(1).max(120).optional(),
  examSetId: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
}).strict();

const attemptStatusByLabel: Record<string, string> = {
  "รอเริ่มสอบ": "not_started",
  "กำลังสอบ": "in_progress",
  "ส่งแล้ว": "submitted",
  "ผิดปกติ": "interrupted",
  "ยกเลิก": "cancelled",
};

const attemptProjectionInclude = {
  purchase: {
    include: {
      student: { include: { account: { select: { username: true } } } },
      examSet: { select: { id: true, name: true } },
    },
  },
  result: { select: { id: true, totalScore: true, maxScore: true, isPublished: true } },
} satisfies Prisma.WebbAttemptInclude;

type AttemptProjection = Prisma.WebbAttemptGetPayload<{ include: typeof attemptProjectionInclude }>;

function projectAttempt(attempt: AttemptProjection) {
  return {
    id: attempt.attemptRef,
    canonicalId: attempt.id,
    student: attempt.purchase.student.displayName || `${attempt.purchase.student.firstName} ${attempt.purchase.student.lastName}`,
    username: attempt.purchase.student.account?.username || "",
    product: attempt.purchase.examSet?.name || attempt.purchase.subjectTitle,
    productId: attempt.purchase.productId,
    examSet: attempt.purchase.examSet?.name || attempt.purchase.setName,
    examSetId: attempt.purchase.examSetId || undefined,
    started: attempt.startedAt.toISOString(),
    status: attempt.status === "submitted" ? "ส่งแล้ว" as const : attempt.status === "interrupted" ? "ผิดปกติ" as const : attempt.status === "cancelled" ? "ยกเลิก" as const : "กำลังสอบ" as const,
    score: attempt.result ? `${attempt.result.totalScore}/${attempt.result.maxScore}` : "—",
    resultPublished: attempt.result?.isPublished ?? false,
  };
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("attempts.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const url = new URL(request.url);
  const hasListQuery = ["q", "status", "productId", "examSetId", "page", "limit"].some((key) => url.searchParams.has(key));
  const parsedQuery = listQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsedQuery.success) return Response.json({ ok: false, error: "Invalid attempts query" }, { status: 400 });
  try {
    const { q, status, productId, examSetId, page, limit } = parsedQuery.data;
    const where: Prisma.WebbAttemptWhereInput = productId || examSetId
      ? { purchase: { ...(productId ? { productId } : {}), ...(examSetId ? { examSetId } : {}) } }
      : {};
    if (status && status !== "ทั้งหมด") where.status = attemptStatusByLabel[status];
    const normalizedQuery = q?.trim();
    if (normalizedQuery) {
      const numericScore = /^\d+$/.test(normalizedQuery) ? Number(normalizedQuery) : undefined;
      const statusMatch = attemptStatusByLabel[normalizedQuery];
      where.OR = [
        { attemptRef: { contains: normalizedQuery, mode: "insensitive" } },
        { purchase: { is: { OR: [
          { student: { is: { OR: [
            { displayName: { contains: normalizedQuery, mode: "insensitive" } },
            { firstName: { contains: normalizedQuery, mode: "insensitive" } },
            { lastName: { contains: normalizedQuery, mode: "insensitive" } },
            { account: { is: { username: { contains: normalizedQuery, mode: "insensitive" } } } },
          ] } } },
          { examSet: { is: { name: { contains: normalizedQuery, mode: "insensitive" } } } },
          { subjectTitle: { contains: normalizedQuery, mode: "insensitive" } },
          { setName: { contains: normalizedQuery, mode: "insensitive" } },
          { productId: { contains: normalizedQuery, mode: "insensitive" } },
        ] } } },
        ...(statusMatch ? [{ status: statusMatch }] : []),
        ...(numericScore !== undefined ? [
          { result: { is: { totalScore: numericScore } } },
          { result: { is: { maxScore: numericScore } } },
        ] : []),
      ];
    }
    const pagination: Pick<Prisma.WebbAttemptFindManyArgs, "skip" | "take"> = hasListQuery
      ? { skip: (page - 1) * limit, take: limit }
      : {};
    const list = webbPrisma.webbAttempt.findMany({
      where,
      ...pagination,
      include: attemptProjectionInclude,
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    });
    if (!hasListQuery) return Response.json({ ok: true, data: (await list).map(projectAttempt) });
    const grouped = webbPrisma.webbAttempt.groupBy({ by: ["status"], where, _count: { _all: true } });
    const [attempts, counts] = await webbPrisma.$transaction([list, grouped], { isolationLevel: "RepeatableRead" });
    const totalItems = counts.reduce((total, row) => total + row._count._all, 0);
    return Response.json({ ok: true, data: attempts.map(projectAttempt),
      statusCounts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
      pagination: { page, pageSize: limit, totalItems, pageCount: Math.max(1, Math.ceil(totalItems / limit)) } });
  } catch {
    return Response.json({ ok: false, error: "WebB attempts store unavailable" }, { status: 503 });
  }
}

const mutationSchema = z.object({ attemptId: z.string().trim().min(1).max(120), action: z.literal("hide_result") }).strict();

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("attempts.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = mutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid attempt action" }, { status: 400 });
  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const attempt = await tx.webbAttempt.findUnique({ where: { id: parsed.data.attemptId }, include: { result: true } });
      if (!attempt) throw new Error("ATTEMPT_NOT_FOUND");
      if (!attempt.result) throw new Error("ATTEMPT_RESULT_NOT_FOUND");
      if (!attempt.result.isPublished) return { replayed: true, resultId: attempt.result.id };
      await tx.webbExamResult.update({ where: { id: attempt.result.id }, data: { isPublished: false } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId, action: "พักการแสดงผลสอบ", target: attempt.attemptRef } });
      return { replayed: false, resultId: attempt.result.id };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result });
  } catch (error) {
    if (error instanceof Error && error.message === "ATTEMPT_NOT_FOUND") return Response.json({ ok: false, error: "Attempt not found" }, { status: 404 });
    if (error instanceof Error && error.message === "ATTEMPT_RESULT_NOT_FOUND") return Response.json({ ok: false, error: "Attempt has no persisted result" }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return Response.json({ ok: false, error: "Attempt result changed concurrently; reload and retry" }, { status: 409 });
    return Response.json({ ok: false, error: "Unable to persist WebB attempt action" }, { status: 503 });
  }
}
