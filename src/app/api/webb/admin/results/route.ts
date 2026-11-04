import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(120).optional(),
  education: z.string().trim().min(1).max(64).optional(),
  province: z.string().trim().min(1).max(128).optional(),
  from: date.optional(),
  to: date.optional(),
  productId: z.string().trim().min(1).max(128).optional(),
  examSetId: z.string().trim().min(1).max(128).optional(),
  examVersionId: z.string().trim().min(1).max(128).optional(),
  versionBindingStatus: z.enum(["KNOWN", "LEGACY_UNKNOWN"]).optional(),
  isPublished: z.enum(["true", "false"]).optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

function safeParts(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const part = item as Record<string, unknown>;
    if (typeof part.partId !== "string" || typeof part.score !== "number" || !Number.isFinite(part.score)
      || typeof part.maxScore !== "number" || !Number.isFinite(part.maxScore)) return [];
    return [{ partId: part.partId, title: typeof part.title === "string" ? part.title : part.partId,
      score: part.score, maxScore: part.maxScore }];
  });
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("results.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    page: params.get("page") ?? undefined,
    limit: params.get("limit") ?? undefined,
    q: params.get("q") ?? undefined,
    education: params.get("education") ?? undefined,
    province: params.get("province") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    productId: params.get("productId") ?? undefined,
    examSetId: params.get("examSetId") ?? undefined,
    examVersionId: params.get("examVersionId") ?? undefined,
    versionBindingStatus: params.get("versionBindingStatus") ?? undefined,
    isPublished: params.get("isPublished") ?? undefined,
  });
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid results filters or pagination" }, { status: 400 });

  try {
    const { page, limit, q, education, province, from, to, productId, examSetId, examVersionId, versionBindingStatus, isPublished } = parsed.data;
    const where = {
      ...(q ? { OR: [
        { id: { contains: q, mode: "insensitive" as const } },
        { attempt: { is: { attemptRef: { contains: q, mode: "insensitive" as const } } } },
        { purchase: { is: { OR: [
          { subjectTitle: { contains: q, mode: "insensitive" as const } },
          { setName: { contains: q, mode: "insensitive" as const } },
          { student: { is: { OR: [
            { displayName: { contains: q, mode: "insensitive" as const } },
            { firstName: { contains: q, mode: "insensitive" as const } },
            { lastName: { contains: q, mode: "insensitive" as const } },
          ] } } },
        ] } } },
      ] } : {}),
      ...(from || to ? { createdAt: { ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}) } } : {}),
      ...(productId || examSetId || education || province ? { purchase: {
        ...(productId ? { productId } : {}),
        ...(examSetId ? { examSetId } : {}),
        ...(education || province ? { student: { ...(education ? { education } : {}), ...(province ? { province } : {}) } } : {}),
      } } : {}),
      ...(examVersionId ? { examVersionId } : {}),
      ...(versionBindingStatus ? { versionBindingStatus } : {}),
      ...(isPublished ? { isPublished: isPublished === "true" } : {}),
    };
    const [results, total, aggregate, versionBuckets] = await Promise.all([webbPrisma.webbExamResult.findMany({
      where,
      select: {
        id: true, totalScore: true, maxScore: true, partsJson: true,
        rankPosition: true, rankTotal: true, isPublished: true, createdAt: true,
        examVersionId: true, manifestHash: true, versionBindingStatus: true,
        attempt: { select: { attemptRef: true, startedAt: true, submittedAt: true } },
        purchase: { select: {
          productId: true, subjectTitle: true, setName: true,
          student: { select: { id: true, firstName: true, lastName: true, displayName: true,
            education: true, school: true, province: true } },
        } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit + 1,
    }), webbPrisma.webbExamResult.count({ where }), webbPrisma.webbExamResult.aggregate({
      where, _avg: { totalScore: true, maxScore: true }, _sum: { totalScore: true }, _max: { totalScore: true },
    }), webbPrisma.webbExamResult.groupBy({
      by: ["examVersionId", "versionBindingStatus", "isPublished"], where,
      _count: { _all: true }, _avg: { totalScore: true, maxScore: true }, _sum: { totalScore: true },
      orderBy: [{ examVersionId: "asc" }, { versionBindingStatus: "asc" }, { isPublished: "asc" }],
    })]);
    const hasMore = results.length > limit;
    return Response.json({
      ok: true,
      data: results.slice(0, limit).map((result) => ({
        id: result.id,
        attemptRef: result.attempt.attemptRef,
        student: {
          id: result.purchase.student.id,
          name: result.purchase.student.displayName
            || `${result.purchase.student.firstName} ${result.purchase.student.lastName}`.trim(),
          education: result.purchase.student.education,
          school: result.purchase.student.school,
          province: result.purchase.student.province,
        },
        productId: result.purchase.productId,
        productTitle: result.purchase.subjectTitle,
        setName: result.purchase.setName,
        examVersionId: result.examVersionId,
        manifestHash: result.manifestHash,
        versionBindingStatus: result.versionBindingStatus,
        totalScore: result.totalScore,
        maxScore: result.maxScore,
        parts: safeParts(result.partsJson),
        rankPosition: result.rankPosition,
        rankTotal: result.rankTotal,
        isPublished: result.isPublished,
        submittedAt: result.attempt.submittedAt?.toISOString() ?? result.createdAt.toISOString(),
        durationSeconds: result.attempt.submittedAt
          ? Math.max(0, Math.floor((result.attempt.submittedAt.getTime() - result.attempt.startedAt.getTime()) / 1000))
          : null,
      })),
      nextPage: hasMore ? page + 1 : null,
      pagination: { page, limit, total },
      report: {
        count: total, totalScore: aggregate._sum.totalScore ?? 0, highestScore: aggregate._max.totalScore,
        averageScore: aggregate._avg.totalScore, averageMaxScore: aggregate._avg.maxScore,
        byVersionAndPublication: versionBuckets.map((bucket) => ({
          examVersionId: bucket.examVersionId,
          versionBindingStatus: bucket.versionBindingStatus,
          isPublished: bucket.isPublished,
          count: bucket._count._all,
          totalScore: bucket._sum.totalScore ?? 0,
          averageScore: bucket._avg.totalScore,
          averageMaxScore: bucket._avg.maxScore,
        })),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB results store unavailable" }, { status: 503 });
  }
}

const publicationSchema = z.object({
  examVersionId: z.string().trim().min(1).max(128),
  isPublished: z.boolean(),
}).strict();

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("results.publish");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = publicationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Invalid result publication request" }, { status: 400 });
  try {
    const { examVersionId, isPublished } = parsed.data;
    const version = await webbPrisma.webbExamVersion.findFirst({
      where: { id: examVersionId, status: "PUBLISHED", publishedAt: { not: null } },
      select: { manifestHash: true },
    });
    if (!version?.manifestHash) return Response.json({ ok: false, error: "Published exam version not found" }, { status: 404 });
    const updated = await webbPrisma.$transaction(async (tx) => {
      const changed = await tx.webbExamResult.updateMany({
        where: {
          examVersionId, manifestHash: version.manifestHash, versionBindingStatus: "KNOWN",
          isPublished: !isPublished,
          attempt: { status: "submitted", examVersionId, manifestHash: version.manifestHash,
            versionBindingStatus: "KNOWN" },
          purchase: { examVersionId, manifestHash: version.manifestHash,
            versionBindingStatus: "KNOWN", order: { status: "PAID" } },
        },
        data: { isPublished },
      });
      if (changed.count > 0) await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: isPublished ? "เผยแพร่ผลสอบ WebB" : "ยกเลิกเผยแพร่ผลสอบ WebB",
        target: `${examVersionId}:${version.manifestHash}:${changed.count}`,
      } });
      return changed.count;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { examVersionId, isPublished, updated, replayed: updated === 0 } },
      { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB results store unavailable" }, { status: 503 });
  }
}
