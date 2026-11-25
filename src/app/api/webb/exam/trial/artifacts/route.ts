import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { webbPrisma } from "@/server/webb/prisma";
import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { resolveTrialAttemptOwner } from "@/server/webb/trial-guest-session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const examVersionId = params.get("examVersionId")?.trim();
  const artifactId = params.get("artifactId")?.trim();
  const attemptId = params.get("attempt")?.trim();
  if (!examVersionId || !artifactId || examVersionId.length > 128 || artifactId.length > 512) {
    return Response.json({ ok: false, error: "Artifact identifier is invalid" }, { status: 400 });
  }
  const identity = await getWebbStudentIdentity(request);
  const owner = resolveTrialAttemptOwner(request, identity?.student.id).owner;
  if (!owner) return Response.json({ ok: false, error: "Trial session required" }, { status: 401 });

  try {
    const attempt = await webbPrisma.webbTrialAttempt.findFirst({
      where: {
        ...owner,
        ...(attemptId ? { id: attemptId } : {}),
        examVersionId,
        status: "in_progress",
        deadlineAt: { gt: new Date() },
      },
      include: { examVersion: { include: { parts: true, artifacts: { where: { artifactId, retirements: { none: {} } } } } } },
    });
    const version = attempt?.examVersion;
    if (!attempt || !version || attempt.manifestHash !== version.manifestHash || !["DRAFT", "PUBLISHED"].includes(version.status)) {
      return Response.json({ ok: false, error: "Artifact is unavailable" }, { status: 404 });
    }
    const manifest = parseExamVersionManifest(version.manifest);
    const ref = manifest?.artifacts.find((item) => item.id === artifactId);
    const stored = version.artifacts.find((item) => item.artifactId === artifactId);
    const part = version.parts.find((item) => item.id === stored?.versionPartId && item.partId === ref?.partId && item.contentMode === "PDF");
    if (!manifest || manifest.examVersionId !== version.id || manifest.manifestHash !== version.manifestHash ||
      manifest.status !== (version.status === "PUBLISHED" ? "published" : "draft") || !await verifyExamVersionManifestHash(version.manifest) ||
      !ref || !stored || !part || stored.partId !== ref.partId || stored.sha256 !== ref.sha256 ||
      stored.objectKey !== ref.objectKey || stored.objectVersion !== ref.objectVersion || stored.mediaType !== "application/pdf" || stored.byteLength <= 0n) {
      return Response.json({ ok: false, error: "Artifact is unavailable" }, { status: 404 });
    }
    const file = await createDevelopmentExamArtifactStorage().read(ref);
    if (!file || BigInt(file.size) !== stored.byteLength) return Response.json({ ok: false, error: "Artifact is unavailable" }, { status: 404 });
    return new Response(file, { headers: { "Content-Type": "application/pdf", "Content-Length": String(file.size), "Content-Disposition": 'inline; filename="trial-exam.pdf"', "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return Response.json({ ok: false, error: "Artifact storage is unavailable" }, { status: 503 });
  }
}
