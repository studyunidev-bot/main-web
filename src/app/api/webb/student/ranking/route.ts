import type { Prisma } from "@prisma/client";
import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { getWebbRankedResults } from "@/server/webb/ranking";
import { getWebbRankingPeriodStart } from "@/server/webb/student-ranking-contract";
import { educationOptions } from "@/components/webb/student/student-view-model";

export const runtime = "nodejs";

function error(status: number, message: string) {
  return Response.json({ ok: false, error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return error(401, "Authentication required");
  const params = new URL(request.url).searchParams;
  const examVersionId = params.get("examVersionId")?.trim();
  if (!examVersionId || examVersionId.length > 128) return error(400, "Exam Version ID is required");
  const resultId = params.get("resultId")?.trim();
  if (resultId !== undefined && (!resultId || resultId.length > 128)) return error(400, "Invalid result ID");
  const grade = params.get("grade")?.trim();
  const province = params.get("province")?.trim();
  const period = params.get("period");
  if ((grade && !educationOptions.includes(grade)) || (province && province.length > 80) ||
    (period !== null && period !== "week" && period !== "month")) {
    return error(400, "Invalid Ranking filter");
  }
  const from = getWebbRankingPeriodStart(period);

  try {
    const version = await webbPrisma.webbExamVersion.findFirst({
      where: { id: examVersionId, status: "PUBLISHED", publishedAt: { not: null } },
      select: { id: true, manifestHash: true, _count: { select: { parts: true } } },
    });
    if (!version) return error(404, "Ranking is unavailable");
    const purchaseWhere = {
      studentId: identity.student.id,
      examVersionId: version.id,
      manifestHash: version.manifestHash,
      versionBindingStatus: "KNOWN",
      order: { status: "PAID" },
      revocation: { is: null },
    } satisfies Prisma.WebbPurchaseWhereInput;
    const ownResult = await webbPrisma.webbExamResult.findFirst({
      where: {
        ...(resultId ? { id: resultId } : {}),
        examVersionId: version.id,
        manifestHash: version.manifestHash,
        versionBindingStatus: "KNOWN",
        isPublished: true,
        purchase: purchaseWhere,
        attempt: { status: "submitted", examVersionId: version.id, manifestHash: version.manifestHash, versionBindingStatus: "KNOWN" },
      },
      orderBy: [{ attempt: { startedAt: "desc" } }, { createdAt: "desc" }, { id: "desc" }],
      select: { purchase: { select: { requiredPartIds: true } } },
    });
    if (resultId && !ownResult) return error(404, "Ranking is unavailable");
    const ownPurchase = ownResult?.purchase ?? await webbPrisma.webbPurchase.findFirst({
      where: purchaseWhere,
      select: { requiredPartIds: true },
    });
    if (!ownPurchase) return error(404, "Ranking is unavailable");

    const partIds = ownPurchase.requiredPartIds;
    const partial = partIds.length > 0 && partIds.length < version._count.parts;
    const [rank] = await getWebbRankedResults({ examVersionIds: [version.id], studentId: identity.student.id,
      partScope: partial ? [...partIds].sort() : [], resultIds: resultId ? [resultId] : undefined, grade, province, from });
    return Response.json({ ok: true, data: {
      rankPosition: rank?.rankPosition ?? null,
      rankTotal: rank?.rankTotal ?? null,
      suppressed: !rank,
    } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return error(503, "Unable to calculate Ranking");
  }
}
