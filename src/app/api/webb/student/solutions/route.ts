import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { canReadWebbPurchaseSolutions, canReadWebbSolution, currentPublishedSolutionVersion, currentSolutionAttemptQuery, projectWebbSolutionForStudent, resolveWebbSolutionVideo, solutionVersionParts } from "@/server/webb/solutions-contract";
import { hasStoredSolutionPdf } from "@/server/webb/solution-artifact-storage";
import { hasStoredSolutionVideo } from "@/server/webb/solution-video-storage";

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

async function projectAvailableSolution(value: unknown) {
  const solution = projectWebbSolutionForStudent(value);
  return { ...solution, media: await resolveSolutionMedia(solution) };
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
        examVersion: { include: { parts: solutionVersionParts } },
      },
    });
    const byId = new Map(purchases.map((purchase) => [purchase.id, purchase]));
    if (byId.size !== purchaseIds.length) return error(404, "Solution is unavailable");
    const eligible = new Set(purchases.filter((purchase) =>
      canReadWebbPurchaseSolutions(purchase, purchase.examVersion),
    ).map((purchase) => purchase.id));
    const examSetIds = [...new Set(purchases.flatMap((purchase) =>
      eligible.has(purchase.id) && purchase.examVersion ? [purchase.examVersion.examSetId] : [],
    ))];
    const displaySets = examSetIds.length ? await webbPrisma.webbExamSet.findMany({
      where: { id: { in: examSetIds } },
      select: {
        id: true,
        versions: {
          ...currentPublishedSolutionVersion,
          take: 1,
          include: {
            parts: solutionVersionParts,
            solutions: { where: { status: "RELEASED" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
          },
        },
      },
    }) : [];
    const latestVersionBySet = new Map(displaySets.map((set) => [set.id, set.versions[0]]));

    const groups: { purchaseId: string; solutionsEligible: boolean; solutions: Awaited<ReturnType<typeof projectAvailableSolution>>[] }[] = [];
    const projectedById = new Map<string, ReturnType<typeof projectAvailableSolution>>();
    for (const purchaseId of purchaseIds) {
      const purchase = byId.get(purchaseId);
      if (!purchase) return error(404, "Solution is unavailable");
      const version = purchase.examVersion;
      if (!version || !eligible.has(purchase.id)) {
        if (!batch) return error(404, "Solution is unavailable");
        groups.push({ purchaseId, solutionsEligible: false, solutions: [] });
        continue;
      }
      const sourceVersion = latestVersionBySet.get(version.examSetId);
      const solutions = await Promise.all((sourceVersion?.solutions ?? [])
        .filter((solution) => canReadWebbSolution({ solution, version, sourceVersion, purchase, studentId: identity.student.id }))
        .map((solution) => {
          const projected = projectedById.get(solution.id) ?? projectAvailableSolution(solution);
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
