import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { appendDraftContentAuthor } from "@/server/webb/draft-content-authorship";
import { currentPublishedSolutionVersion, hashWebbSolutionContent, isValidWebbSolutionContent, isValidWebbSolutionVideoChoice } from "@/server/webb/solutions-contract";
import { isStoredSolutionVideoAvailable, type SolutionVideoMimeType } from "@/server/webb/solution-video-storage";
import { isValidSolutionPdfReference } from "@/server/webb/solution-artifact-storage";

export const runtime = "nodejs";

const createSchema = z.object({
  examVersionId: z.string().trim().min(1).max(128),
  partId: z.string().trim().min(1).max(128).nullable().optional(),
  scopeKey: z.string().max(64).regex(/^solution:[0-9a-f-]{36}$/i).optional(),
  deferPublication: z.boolean().optional(),
  content: z.record(z.string().max(128), z.unknown()),
}).strict();

function error(status: number, message: string) {
  return Response.json({ ok: false, error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return error(access.status, access.error);
  const query = new URL(request.url).searchParams;
  const requestedVersion = query.get("examVersionId")?.trim();
  const examSetId = query.get("examSetId")?.trim();
  if ((!requestedVersion && !examSetId) || (requestedVersion && requestedVersion.length > 128) ||
    (examSetId && examSetId.length > 128)) return error(400, "Exam Version or Exam Set ID is required");
  try {
    let examVersionId = requestedVersion;
    if (!examVersionId && examSetId) {
      const published = await webbPrisma.webbExamVersion.findFirst({
        ...currentPublishedSolutionVersion,
        where: { ...currentPublishedSolutionVersion.where, examSetId },
        select: { id: true },
      });
      const draft = published ? null : await webbPrisma.webbExamVersion.findFirst({
        where: { examSetId, status: "DRAFT" },
        orderBy: { revision: "desc" },
        select: { id: true },
      });
      examVersionId = published?.id ?? draft?.id;
    }
    if (!examVersionId) return Response.json({ ok: true, examVersionId: null, data: [] }, { headers: { "Cache-Control": "private, no-store" } });
    const rows = await webbPrisma.webbExamSolution.findMany({
      where: { examVersionId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, examVersionId: true, manifestHash: true, scopeKey: true, partId: true, content: true,
        contentHash: true, status: true, createdById: true, releasedById: true, releasedAt: true, retiredAt: true },
    });
    return Response.json({ ok: true, examVersionId, data: rows }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return error(503, "Unable to load WebB Solutions");
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return error(403, "Invalid request origin");
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return error(access.status, access.error);
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isValidWebbSolutionContent(parsed.data?.content) || !isValidWebbSolutionVideoChoice(parsed.data?.content)) return error(400, "Solution content or video source is invalid");
  const { examVersionId, partId, content } = parsed.data;
  try {
    if (!(await isValidSolutionPdfReference(content))) return error(400, "Uploaded Solution PDF is unavailable or invalid");
  } catch {
    return error(503, "Solution PDF storage is unavailable");
  }
  if (typeof content.videoSha256 === "string") {
    try {
      if (!(await isStoredSolutionVideoAvailable(content.videoSha256, content.videoMimeType as SolutionVideoMimeType))) return error(400, "Uploaded Solution video is unavailable");
    } catch { return error(503, "Solution video storage is unavailable"); }
  }
  const scopeKey = partId ?? parsed.data.scopeKey ?? "__VERSION__";
  const contentHash = hashWebbSolutionContent(content);

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const version = await tx.webbExamVersion.findUnique({
        where: { id: examVersionId }, select: { id: true, status: true, publishedAt: true, manifestHash: true, parts: { select: { partId: true } } },
      });
      if (!version) throw new Error("SOLUTION_VERSION_NOT_FOUND");
      if (version.status !== "DRAFT" && !(version.status === "PUBLISHED" && version.publishedAt && version.manifestHash)) {
        throw new Error("SOLUTION_VERSION_NOT_EDITABLE");
      }
      if (partId && !version.parts.some((part) => part.partId === partId)) throw new Error("SOLUTION_PART_NOT_FOUND");
      const existing = await tx.webbExamSolution.findUnique({ where: { examVersionId_scopeKey: { examVersionId, scopeKey } } });
      if (existing && (existing.status !== "DRAFT" || existing.createdById !== access.userId)) throw new Error("SOLUTION_DRAFT_NOT_EDITABLE");
      const publishImmediately = version.status === "PUBLISHED" && parsed.data.deferPublication !== true;
      const publication = publishImmediately
        ? { status: "RELEASED" as const, releasedById: access.userId, releasedAt: new Date(), retiredAt: null }
        : {};
      const saved = existing
        ? await tx.webbExamSolution.update({ where: { id: existing.id }, data: {
          content: content as Prisma.InputJsonValue, contentHash, manifestHash: version.manifestHash, ...publication,
        } })
        : await tx.webbExamSolution.create({ data: {
          examVersionId, manifestHash: version.manifestHash, scopeKey, partId: partId ?? null,
          content: content as Prisma.InputJsonValue, contentHash, createdById: access.userId, ...publication,
        } });
      if (version.status === "DRAFT") await appendDraftContentAuthor(tx, examVersionId, access.userId);
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: publishImmediately
          ? (existing ? "แก้ไขและเผยแพร่ Solution ทันที" : "สร้างและเผยแพร่ Solution ทันที")
          : (existing ? "แก้ไข Solution Draft" : "สร้าง Solution Draft"),
        target: saved.id,
      } });
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    const codes: Record<string, [number, string]> = {
      SOLUTION_VERSION_NOT_FOUND: [404, "Exam Version was not found"],
      SOLUTION_VERSION_NOT_EDITABLE: [409, "Solutions can only be authored against a Draft or Published Version"],
      SOLUTION_PART_NOT_FOUND: [409, "Part is not owned by this Version"],
      SOLUTION_DRAFT_NOT_EDITABLE: [409, "Only the original author may update an unreleased Draft Solution"],
    };
    if (cause instanceof Error && codes[cause.message]) {
      const [status, message] = codes[cause.message];
      return error(status, message);
    }
    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "P2034") return error(409, "Solution changed concurrently; reload and retry");
    return error(503, "Unable to persist WebB Solution");
  }
}
