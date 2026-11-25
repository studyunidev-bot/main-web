import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { webbPrisma } from "@/server/webb/prisma";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { GET as getStudentArtifact } from "@/app/api/webb/student/exam-artifacts/[artifactId]/route";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const examVersionId = url.searchParams.get("examVersionId")?.trim();
  const artifactId = url.searchParams.get("artifactId")?.trim();

  if (!artifactId) {
    return Response.json({ ok: false, error: "Artifact ID is required" }, { status: 400 });
  }

  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) {
    const student = await getWebbStudentIdentity(request);
    if (!student) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
    return getStudentArtifact(request, { params: Promise.resolve({ artifactId }) });
  }

  try {
    const stored = await webbPrisma.webbExamVersionArtifact.findFirst({
      where: {
        artifactId,
        ...(examVersionId ? { examVersionId } : {}),
      },
      orderBy: { createdAt: "desc" },
    });

    if (!stored) {
      return Response.json({ ok: false, error: "Artifact was not found in system" }, { status: 404 });
    }

    let file: Blob | null = null;
    try {
      const storage = createDevelopmentExamArtifactStorage();
      file = await storage.read({
        id: stored.artifactId,
        partId: stored.partId || "",
        sha256: stored.sha256,
        objectKey: stored.objectKey,
        objectVersion: stored.objectVersion,
      });
    } catch (storageErr) {
      console.warn("Storage read failure:", storageErr);
    }

    if (!file || BigInt(file.size) !== stored.byteLength) {
      return Response.json({ ok: false, error: "Artifact file is unavailable" }, { status: 404 });
    }

    return new Response(file, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(file.size),
        "Content-Disposition": 'inline; filename="exam.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return Response.json({ ok: false, error: "Unable to read exam artifact" }, { status: 503 });
  }
}

