import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { readStudentArtifact } from "@/server/webb/student-artifact-delivery";
import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { createHash } from "node:crypto";
import { parseExamVersionManifest, verifyExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ artifactId: string }> }) {
  if (process.env.NODE_ENV === "production" && !process.env.WEBB_UAT_ARTIFACTS_DIR) {
    return Response.json({ ok: false, error: "Student artifact delivery is unavailable" }, { status: 503 });
  }
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  const { artifactId } = await context.params;
  if (!artifactId || artifactId.trim() !== artifactId || artifactId.length > 512) {
    return Response.json({ ok: false, error: "Artifact ID is invalid" }, { status: 400 });
  }

  try {
    const attemptId = new URL(request.url).searchParams.get("attemptId");
    if (attemptId) {
      const attempts = await webbPrisma.webbTrialAttempt.findMany({
        where: { id: attemptId, studentId: identity.student.id, status: "in_progress", versionBindingStatus: "KNOWN" },
        include: { examVersion: { include: { artifacts: { where: { artifactId, retirements: { none: {} } } }, parts: true } } },
      });
      for (const attempt of attempts) {
        const version = attempt.examVersion;
        if (attempt.examVersionId !== version.id || attempt.manifestHash !== version.manifestHash || !["DRAFT", "PUBLISHED"].includes(version.status)) continue;
        const manifest = parseExamVersionManifest(version.manifest);
        const expectedManifestStatus = version.status === "PUBLISHED" ? "published" : "draft";
        if (!manifest || manifest.status !== expectedManifestStatus || manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(version.manifest)) continue;
        const ref = manifest.artifacts.find((item) => item.id === artifactId);
        const stored = version.artifacts.find((item) => item.artifactId === artifactId);
        if (!ref || !stored || !stored.partId || !stored.versionPartId || stored.partId !== ref.partId || stored.sha256 !== ref.sha256 ||
          stored.objectKey !== ref.objectKey || stored.objectVersion !== ref.objectVersion || stored.mediaType !== "application/pdf" || stored.byteLength <= 0n) continue;
        const versionPart = version.parts.find((part) => part.id === stored.versionPartId && part.examVersionId === version.id && part.partId === ref.partId);
        if (!versionPart || versionPart.contentMode !== "PDF") continue;
        const file = await createDevelopmentExamArtifactStorage().read(ref);
        if (!file || file.size !== Number(stored.byteLength) || file.type !== "application/pdf") continue;
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (createHash("sha256").update(bytes).digest("hex") !== stored.sha256 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") continue;
        return new Response(file, { status: 200, headers: {
          "Content-Type": "application/pdf", "Content-Length": String(file.size), "Content-Disposition": 'inline; filename="trial-exam.pdf"',
          "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        } });
      }
      return Response.json({ ok: false, error: "Artifact is unavailable" }, { status: 404 });
    }
    const purchases = await webbPrisma.webbPurchase.findMany({
      where: {
        studentId: identity.student.id,
        revocation: { is: null },
        versionBindingStatus: "KNOWN",
        order: { status: "PAID" },
        examVersion: { is: { status: "PUBLISHED", artifacts: { some: { artifactId, retirements: { none: {} } } } } },
      },
      include: {
        order: { select: { status: true } },
        examVersion: {
          include: {
            artifacts: { where: { artifactId, retirements: { none: {} } } },
            parts: true,
          },
        },
      },
    });
    if (purchases.length === 0) return Response.json({ ok: false, error: "Artifact is unavailable" }, { status: 404 });

    const delivery = await readStudentArtifact({
      studentId: identity.student.id,
      artifactId,
      purchases,
      storage: createDevelopmentExamArtifactStorage(),
    });
    if (delivery.kind === "not_found") return Response.json({ ok: false, error: "Artifact is unavailable" }, { status: 404 });
    if (delivery.kind === "integrity_error") return Response.json({ ok: false, error: "Artifact integrity verification failed" }, { status: 422 });
    if (delivery.kind === "unavailable") return Response.json({ ok: false, error: "Artifact storage is unavailable" }, { status: 503 });

    return new Response(delivery.file, { status: 200, headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(delivery.file.size),
      "Content-Disposition": 'inline; filename="exam.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return Response.json({ ok: false, error: "Artifact storage is unavailable" }, { status: 503 });
  }
}
