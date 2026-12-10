import {
  computeExamVersionManifestHash,
  parseExamVersionManifest,
  restoreLegacyExamVersionPartCodes,
  verifyExamVersionManifestHash,
} from "@/components/webb/student/exam-version-contract";
import { MAX_EXAM_ARTIFACT_BYTES } from "@/components/webb/exam-artifact-core.mjs";
import { createDevelopmentExamArtifactStorage } from "@/server/webb/artifact-storage";
import { InvalidWebbPdfError } from "@/server/webb/pdf-validation";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { appendDraftContentAuthor } from "@/server/webb/draft-content-authorship";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const params = new URL(request.url).searchParams;
  const examVersionId = params.get("examVersionId")?.trim();
  const artifactId = params.get("artifactId")?.trim();
  if (!examVersionId || !artifactId) return Response.json({ ok: false, error: "Exam Version ID and Artifact ID are required" }, { status: 400 });

  try {
    const version = await webbPrisma.webbExamVersion.findUnique({
      where: { id: examVersionId }, include: { artifacts: true, parts: true },
    });
    if (!version) return Response.json({ ok: false, error: "Exam Version was not found" }, { status: 404 });
    if (version.status !== "DRAFT" || version.publishedAt !== null) {
      return Response.json({ ok: false, error: "Admin artifact preview is available only for a Draft Version" }, { status: 409 });
    }
    const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
    if (!manifest || manifest.examVersionId !== version.id || manifest.manifestHash !== version.manifestHash ||
      !await verifyExamVersionManifestHash(manifest)) {
      return Response.json({ ok: false, error: "Exam Version Manifest failed integrity verification" }, { status: 422 });
    }
    const ref = manifest.artifacts.find((artifact) => artifact.id === artifactId);
    const stored = version.artifacts.find((artifact) => artifact.artifactId === artifactId);
    if (!ref || !stored || stored.partId !== ref.partId || stored.sha256 !== ref.sha256 ||
      stored.objectKey !== ref.objectKey || stored.objectVersion !== ref.objectVersion) {
      return Response.json({ ok: false, error: "Artifact is not bound to this Draft Version" }, { status: 404 });
    }
    if (stored.byteLength <= 0n || stored.byteLength > BigInt(MAX_EXAM_ARTIFACT_BYTES)) {
      return Response.json({ ok: false, error: "Artifact size is outside the supported PDF limit" }, { status: 422 });
    }
    if (stored.partId) {
      const part = version.parts.find((item) => item.partId === stored.partId && item.id === stored.versionPartId);
      if (!part || part.contentMode !== "PDF") return Response.json({ ok: false, error: "Artifact is not bound to a PDF Part in this Version" }, { status: 409 });
    }
    const file = await createDevelopmentExamArtifactStorage().read(ref);
    if (!file || BigInt(file.size) !== stored.byteLength) {
      return Response.json({ ok: false, error: "Artifact bytes are unavailable or failed integrity verification" }, { status: 503 });
    }
    return new Response(file, { status: 200, headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(file.size),
      "Content-Disposition": "inline; filename=\"exam.pdf\"",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return Response.json({ ok: false, error: "Unable to read WebB Draft artifact" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("exam.artifacts.write");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  let form: FormData;
  try { form = await request.formData(); }
  catch { return Response.json({ ok: false, error: "Expected multipart PDF upload" }, { status: 400 }); }

  const file = form.get("file");
  const examVersionId = form.get("examVersionId");
  const partId = form.get("partId");
  if (!(file instanceof File) || typeof examVersionId !== "string" || !examVersionId.trim() ||
    typeof partId !== "string" || !partId.trim() || file.size === 0 ||
    file.size > MAX_EXAM_ARTIFACT_BYTES || file.type !== "application/pdf") {
    return Response.json({ ok: false, error: "PDF file, Version ID, and Part ID are required; PDF limit is 50 MiB" }, { status: 400 });
  }

  try {
    const target = await webbPrisma.webbExamVersion.findUnique({ where: { id: examVersionId }, include: { parts: true } });
    if (!target) return Response.json({ ok: false, error: "Exam Version was not found" }, { status: 404 });
    if (target.status !== "DRAFT") return Response.json({ ok: false, error: "Artifacts can only be attached to a Draft Version" }, { status: 409 });
    const normalizedRequestedPartId = partId.trim().toLowerCase();
    const targetPart = target.parts.find((part) =>
      part.partId === partId ||
      part.partCodeSnapshot === partId ||
      part.id === partId ||
      part.partId.toLowerCase() === normalizedRequestedPartId ||
      part.partCodeSnapshot.toLowerCase() === normalizedRequestedPartId,
    );
    if (!targetPart) return Response.json({ ok: false, error: "Part is not owned by this Version as a PDF Part" }, { status: 409 });
    const canonicalPartId = targetPart.partId;
    if (targetPart.contentMode !== "PDF") {
      const existingStructuredQuestions = await webbPrisma.webbExamQuestion.count({
        where: { examVersionId, partId: canonicalPartId },
      });
      if (existingStructuredQuestions > 0) {
        return Response.json({ ok: false, error: "Part is not owned by this Version as a PDF Part" }, { status: 409 });
      }
    }

    // The object write is immutable/content-addressed. The DB binding below is atomic and retryable.
    const artifact = await createDevelopmentExamArtifactStorage().store(file, canonicalPartId, file.name);
    const saved = await webbPrisma.$transaction(async (tx) => {
      const current = await tx.webbExamVersion.findUnique({ where: { id: examVersionId }, include: { parts: true } });
      if (!current) throw Object.assign(new Error("Exam Version was not found"), { status: 404 });
      if (current.status !== "DRAFT") throw Object.assign(new Error("Exam Version is no longer Draft"), { status: 409 });
      const part = current.parts.find((row) => row.id === targetPart.id || row.partId === canonicalPartId);
      if (!part || part.id !== targetPart.id) {
        throw Object.assign(new Error("Part ownership changed during upload"), { status: 409 });
      }
      const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(current.manifest, current.parts));
      if (!manifest || manifest.examVersionId !== current.id || manifest.manifestHash !== current.manifestHash ||
        !await verifyExamVersionManifestHash(manifest)) throw Object.assign(new Error("Manifest identity or hash changed; reload the Version"), { status: 409 });

      const upgradingToPdf = part.contentMode !== "PDF";
      if (upgradingToPdf) {
        const questionCount = await tx.webbExamQuestion.count({
          where: { examVersionId, partId: canonicalPartId },
        });
        if (questionCount > 0) {
          throw Object.assign(new Error("Part is not owned by this Version as a PDF Part"), { status: 409 });
        }
        await tx.webbExamVersionPart.update({
          where: { id: part.id },
          data: { contentMode: "PDF" },
        });
      }

      const existingRef = manifest.artifacts.find((row) => row.id === artifact.id);
      if (existingRef && (existingRef.partId !== canonicalPartId || existingRef.sha256 !== artifact.sha256 ||
        existingRef.objectKey !== artifact.objectKey || existingRef.objectVersion !== artifact.objectVersion)) {
        throw Object.assign(new Error("Artifact identity is already bound to different content"), { status: 409 });
      }
      const existingRow = await tx.webbExamVersionArtifact.findUnique({
        where: { examVersionId_artifactId: { examVersionId, artifactId: artifact.id } },
      });
      if (existingRow && (existingRow.partId !== canonicalPartId || existingRow.sha256 !== artifact.sha256 ||
        existingRow.objectKey !== artifact.objectKey || existingRow.objectVersion !== artifact.objectVersion)) {
        throw Object.assign(new Error("Artifact metadata conflicts with the requested binding"), { status: 409 });
      }

      // Enforce 1 PDF per Part by removing previous artifacts bound to this part in this draft version
      await tx.webbExamVersionArtifact.deleteMany({
        where: {
          examVersionId,
          partId: canonicalPartId,
          NOT: { artifactId: artifact.id },
        },
      });

      const updatedManifestParts = upgradingToPdf && manifest.parts
        ? manifest.parts.map((snapshot) =>
            snapshot.partId === canonicalPartId ? { ...snapshot, contentMode: "pdf" as const } : snapshot,
          )
        : manifest.parts;

      const otherArtifacts = manifest.artifacts.filter(
        (row) => row.partId !== canonicalPartId && row.id !== artifact.id,
      );
      const isExactlySameRef = Boolean(
        existingRef &&
        manifest.artifacts.length === 1 &&
        manifest.artifacts[0].id === artifact.id
      );
      const manifestChanged = !isExactlySameRef || upgradingToPdf || (manifest.artifacts.length !== otherArtifacts.length + 1);
      const nextManifest = manifestChanged
        ? {
            ...manifest,
            ...(updatedManifestParts ? { parts: updatedManifestParts } : {}),
            artifacts: [...otherArtifacts, artifact],
          }
        : manifest;
      const manifestHash = manifestChanged ? await computeExamVersionManifestHash(nextManifest) : manifest.manifestHash;
      const verifiedManifest = manifestChanged ? parseExamVersionManifest({ ...nextManifest, manifestHash }) : manifest;
      if (!verifiedManifest) throw Object.assign(new Error("Artifact binding failed Manifest validation"), { status: 422 });

      if (!existingRow) await tx.webbExamVersionArtifact.create({ data: {
        examVersionId,
        artifactId: artifact.id,
        partId: canonicalPartId,
        versionPartId: part.id,
        objectKey: artifact.objectKey,
        objectVersion: artifact.objectVersion,
        sha256: artifact.sha256,
        byteLength: BigInt(file.size),
        mediaType: "application/pdf",
      } });
      if (manifestChanged) {
        const changed = await tx.webbExamVersion.updateMany({
          where: { id: examVersionId, status: "DRAFT", manifestHash: current.manifestHash },
          data: { manifest: verifiedManifest as object, manifestHash },
        });
        if (changed.count !== 1) throw Object.assign(new Error("Exam Version changed during artifact binding"), { status: 409 });
        await appendDraftContentAuthor(tx, examVersionId, access.userId);
      }
      return { artifact, examVersionId, partId: canonicalPartId, idempotent: Boolean(existingRef && existingRow && !upgradingToPdf) };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: saved }, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidWebbPdfError) return Response.json({ ok: false, error: error.message }, { status: 422 });
    const status = typeof error === "object" && error !== null && "status" in error && typeof error.status === "number" ? error.status : 503;
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "Artifact binding changed concurrently; retry the upload" }, { status: 409 });
    }
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "Artifact storage unavailable" }, { status });
  }
}
