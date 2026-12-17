import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { canReadWebbPurchaseSolutions, canReadWebbSolution, currentSolutionAttemptQuery, projectWebbSolutionForStudent, resolveWebbSolutionVideo } from "@/server/webb/solutions-contract";
import { hasStoredSolutionPdf } from "@/server/webb/solution-artifact-storage";
import { hasStoredSolutionVideo } from "@/server/webb/solution-video-storage";
import { resolveNewerSolutionDisplayDetails, solutionDisplayScopeKey } from "@/server/webb/solution-display-details";

export const runtime = "nodejs";

function error(status: number, message: string) {
  return Response.json({ ok: false, error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function resolveSolutionMedia(solution: ReturnType<typeof projectWebbSolutionForStudent>) {
  const content = solution.content as Record<string, unknown>;
  const { pdfSha256, pdfObjectId } = content;
  const video = resolveWebbSolutionVideo(content);
  const [hasPdf, hasVideo] = await Promise.all([
    typeof pdfSha256 === "string" && pdfObjectId === pdfSha256 && hasStoredSolutionPdf(pdfSha256),
    video?.kind === "stored" && hasStoredSolutionVideo(video.sha256, video.mimeType),
  ]);
  const route = `/api/webb/student/solutions/${encodeURIComponent(solution.id)}`;
  return {
    pdfUrl: hasPdf ? `${route}/pdf?download=1` : null,
    videoUrl: hasVideo ? `${route}/video` : video?.kind === "external" ? video.src : null,
  };
}

async function projectAvailableSolution(value: unknown, display?: ReturnType<typeof resolveNewerSolutionDisplayDetails>) {
  const solution = projectWebbSolutionForStudent(value);
  return { ...solution, ...display, media: await resolveSolutionMedia(solution) };
}

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return error(401, "Authentication required");
  const params = new URL(request.url).searchParams;
  const batch = params.get("batch") === "1";
  const purchaseIds = [...new Set((batch ? params.getAll("purchaseId") : [params.get("purchaseId") ?? ""]).map((id) => id.trim()))];
  if (!purchaseIds.length || purchaseIds.length > 50 || purchaseIds.some((id) => !id || id.length > 128)) {
    return error(400, "Purchase ID is required");
  }

  try {
    const purchases = await webbPrisma.webbPurchase.findMany({
      where: {
        id: { in: purchaseIds },
        studentId: identity.student.id,
      },
      include: {
        order: { select: { status: true } },
        revocation: { select: { id: true } },
        attempts: currentSolutionAttemptQuery,
        examVersion: {
          include: { solutions: { where: { status: "RELEASED" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
        },
      },
    });
    const byId = new Map(purchases.map((purchase) => [purchase.id, purchase]));
    // Load display edits in one query for the versions this student can read.
    const eligibleVersions = new Map(purchases.flatMap((purchase) =>
      purchase.examVersion && canReadWebbPurchaseSolutions(purchase, purchase.examVersion)
        ? [[purchase.examVersion.id, purchase.examVersion] as const]
        : [],
    ));
    const scopesByExamSet = new Map<string, { oldestRevision: number; scopeKeys: Set<string> }>();
    for (const version of eligibleVersions.values()) {
      if (!version.solutions.length) continue;
      const scope = scopesByExamSet.get(version.examSetId) ?? { oldestRevision: version.revision, scopeKeys: new Set<string>() };
      scope.oldestRevision = Math.min(scope.oldestRevision, version.revision);
      for (const solution of version.solutions) scope.scopeKeys.add(solution.scopeKey);
      scopesByExamSet.set(version.examSetId, scope);
    }
    const newerCopies = scopesByExamSet.size ? await webbPrisma.webbExamSolution.findMany({
      where: {
        OR: Array.from(scopesByExamSet, ([examSetId, { oldestRevision, scopeKeys }]) => ({
          scopeKey: { in: [...scopeKeys] },
          examVersion: { examSetId, revision: { gt: oldestRevision }, status: "PUBLISHED", publishedAt: { not: null } },
        })),
      },
      select: {
        scopeKey: true, partId: true, status: true, content: true, contentHash: true, manifestHash: true, updatedAt: true,
        examVersion: { select: { examSetId: true, revision: true, status: true, manifestHash: true, publishedAt: true } },
      },
      orderBy: { examVersion: { revision: "desc" } },
    }) : [];
    const latestCopyByScope = new Map<string, (typeof newerCopies)[number]>();
    for (const copy of newerCopies) {
      const key = solutionDisplayScopeKey(copy.examVersion.examSetId, copy.scopeKey);
      if (!latestCopyByScope.has(key)) latestCopyByScope.set(key, copy);
    }

    const groups: { purchaseId: string; solutionsEligible: boolean; solutions: Awaited<ReturnType<typeof projectAvailableSolution>>[] }[] = [];
    const projectedById = new Map<string, ReturnType<typeof projectAvailableSolution>>();
    for (const purchaseId of purchaseIds) {
      const purchase = byId.get(purchaseId);
      if (!purchase) return error(404, "Solution is unavailable");
      const version = purchase.examVersion;
      if (!version || !canReadWebbPurchaseSolutions(purchase, version)) {
        if (!batch) return error(404, "Solution is unavailable");
        groups.push({ purchaseId, solutionsEligible: false, solutions: [] });
        continue;
      }
      const solutions = await Promise.all(version.solutions
        .filter((solution) => canReadWebbSolution({ solution, version, purchase, studentId: identity.student.id }))
        .map((solution) => {
          const latest = latestCopyByScope.get(solutionDisplayScopeKey(version.examSetId, solution.scopeKey));
          const projected = projectedById.get(solution.id) ?? projectAvailableSolution(solution, resolveNewerSolutionDisplayDetails(solution, version, latest));
          projectedById.set(solution.id, projected);
          return projected;
        }));
      groups.push({ purchaseId, solutionsEligible: true, solutions });
    }
    return Response.json({ ok: true, data: batch ? groups : groups[0].solutions }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return error(503, "Unable to load Solutions");
  }
}
