import { webbPrisma } from "@/server/webb/prisma";
import { canReadWebbSolution, currentPublishedSolutionVersion, currentSolutionAttemptQuery, solutionVersionParts } from "@/server/webb/solutions-contract";

export async function readStudentSolutionForMedia(id: string, studentId: string) {
  const solution = await webbPrisma.webbExamSolution.findUnique({
    where: { id },
    include: { examVersion: { include: {
      parts: solutionVersionParts,
      examSet: { select: { versions: { ...currentPublishedSolutionVersion, take: 1, select: { id: true } } } },
    } } },
  });
  if (!solution) return null;

  const sourceVersion = solution.examVersion;
  const isCurrent = sourceVersion.examSet.versions[0]?.id === sourceVersion.id;
  const purchases = await webbPrisma.webbPurchase.findMany({
    where: {
      studentId, examStatus: "submitted", versionBindingStatus: "KNOWN",
      order: { status: "PAID" }, revocation: { is: null },
      ...(isCurrent ? { examVersion: { examSetId: sourceVersion.examSetId } } : { examVersionId: sourceVersion.id }),
    },
    include: {
      examVersion: { include: { parts: solutionVersionParts } },
      order: { select: { status: true } },
      attempts: currentSolutionAttemptQuery,
    },
  });
  return purchases.some((purchase) =>
    canReadWebbSolution({ solution, version: purchase.examVersion, sourceVersion, purchase, studentId }),
  ) ? solution : null;
}
