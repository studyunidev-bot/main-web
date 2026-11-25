import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { hashWebbSolutionContent, isValidWebbSolutionContent, isValidWebbSolutionVideoChoice } from "@/server/webb/solutions-contract";
import { readSolutionPdf } from "@/server/webb/solution-artifact-storage";
import { isStoredSolutionVideoAvailable, type SolutionVideoMimeType } from "@/server/webb/solution-video-storage";

export const runtime = "nodejs";

const actionSchema = z.object({ action: z.enum(["release", "retire"]) }).strict();
const updateSchema = z.object({ content: z.record(z.string().max(128), z.unknown()) }).strict();

function error(status: number, message: string) {
  return Response.json({ ok: false, error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return error(403, "Invalid request origin");
  const access = await authorizeWebbAdmin("exam.publish");
  if (!access.ok) return error(access.status, access.error);
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error(400, "Invalid Solution action");
  const { id } = await context.params;
  if (!id || id.trim() !== id || id.length > 128) return error(400, "Solution ID is invalid");

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const solution = await tx.webbExamSolution.findUnique({
        where: { id }, include: { examVersion: { select: { id: true, status: true, manifestHash: true, contentAuthorIds: true } } },
      });
      if (!solution) throw new Error("SOLUTION_NOT_FOUND");
      if (parsed.data.action === "release") {
        if (solution.status === "RELEASED" && solution.manifestHash === solution.examVersion.manifestHash) {
          return { row: solution, replayed: true };
        }
        if (solution.examVersion.contentAuthorIds.includes(access.userId)) {
          throw new Error("SOLUTION_AUTHOR_CANNOT_RELEASE");
        }
        if (solution.status !== "DRAFT" || solution.examVersion.status !== "PUBLISHED" ||
          solution.manifestHash !== solution.examVersion.manifestHash || !isValidWebbSolutionContent(solution.content) ||
          solution.contentHash !== hashWebbSolutionContent(solution.content)) throw new Error("SOLUTION_RELEASE_NOT_READY");
        const row = await tx.webbExamSolution.update({ where: { id }, data: {
          status: "RELEASED", releasedById: access.userId, releasedAt: new Date(), retiredAt: null,
        } });
        await tx.webbAuditLog.create({ data: {
          time: new Date().toISOString(), actor: access.userId, action: "เผยแพร่ Solution", target: id,
        } });
        return { row, replayed: false };
      }
      if (solution.status === "RETIRED") return { row: solution, replayed: true };
      if (solution.status !== "RELEASED") throw new Error("SOLUTION_RETIRE_NOT_READY");
      const row = await tx.webbExamSolution.update({ where: { id }, data: { status: "RETIRED", retiredAt: new Date() } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId, action: "ถอน Solution", target: id,
      } });
      return { row, replayed: false };
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result.row, replayed: result.replayed }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (cause) {
    const codes: Record<string, [number, string]> = {
      SOLUTION_NOT_FOUND: [404, "Solution was not found"],
      SOLUTION_AUTHOR_CANNOT_RELEASE: [403, "A content Author cannot release their own Solution"],
      SOLUTION_RELEASE_NOT_READY: [409, "Only a hash-bound Draft Solution for a Published Version can be released"],
      SOLUTION_RETIRE_NOT_READY: [409, "Only a released Solution can be retired"],
    };
    if (cause instanceof Error && codes[cause.message]) {
      const [status, message] = codes[cause.message];
      return error(status, message);
    }
    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "P2034") return error(409, "Solution changed concurrently; reload and retry");
    return error(503, "Unable to update WebB Solution");
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return error(403, "Invalid request origin");
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return error(access.status, access.error);
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isValidWebbSolutionContent(parsed.data?.content) || !isValidWebbSolutionVideoChoice(parsed.data?.content)) return error(400, "Solution content or video source is invalid");

  const { id } = await context.params;
  if (!id || id.trim() !== id || id.length > 128) return error(400, "Solution ID is invalid");
  const content = parsed.data.content;
  const pdfSha256 = content.pdfSha256;
  if (pdfSha256 !== undefined || content.pdfObjectId !== undefined) {
    if (typeof pdfSha256 !== "string" || !/^[a-f0-9]{64}$/.test(pdfSha256) || content.pdfObjectId !== pdfSha256) {
      return error(400, "Uploaded Solution PDF is unavailable or invalid");
    }
    try {
      if (!(await readSolutionPdf(pdfSha256))) return error(400, "Uploaded Solution PDF is unavailable or invalid");
    } catch {
      return error(503, "Solution PDF storage is unavailable");
    }
  }
  if (typeof content.videoSha256 === "string") {
    try {
      if (!(await isStoredSolutionVideoAvailable(content.videoSha256, content.videoMimeType as SolutionVideoMimeType))) return error(400, "Uploaded Solution video is unavailable");
    } catch { return error(503, "Solution video storage is unavailable"); }
  }
  const contentHash = hashWebbSolutionContent(content);

  try {
    const result = await webbPrisma.$transaction(async (tx) => {
      const solution = await tx.webbExamSolution.findUnique({
        where: { id }, include: { examVersion: { select: { id: true, status: true, manifestHash: true } } },
      });
      if (!solution) throw new Error("SOLUTION_NOT_FOUND");
      const publishImmediately = solution.examVersion.status === "PUBLISHED";
      const saved = await tx.webbExamSolution.update({ where: { id }, data: {
        content: content as Prisma.InputJsonValue,
        contentHash,
        manifestHash: solution.examVersion.manifestHash,
        status: publishImmediately ? "RELEASED" : "DRAFT",
        releasedById: publishImmediately ? access.userId : null,
        releasedAt: publishImmediately ? new Date() : null,
        retiredAt: null,
      } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: publishImmediately ? "แก้ไขและเผยแพร่ Solution ทันที" : "แก้ไข Solution Draft", target: id,
      } });
      return saved;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    const codes: Record<string, [number, string]> = {
      SOLUTION_NOT_FOUND: [404, "Solution was not found"],
    };
    if (cause instanceof Error && codes[cause.message]) {
      const [status, message] = codes[cause.message];
      return error(status, message);
    }
    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "P2034") return error(409, "Solution changed concurrently; reload and retry");
    return error(503, "Unable to update WebB Solution");
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return error(403, "Invalid request origin");
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return error(access.status, access.error);
  const { id } = await context.params;
  if (!id || id.trim() !== id || id.length > 128) return error(400, "Solution ID is invalid");

  try {
    await webbPrisma.$transaction(async (tx) => {
      const solution = await tx.webbExamSolution.findUnique({ where: { id }, select: { id: true } });
      if (!solution) throw new Error("SOLUTION_NOT_FOUND");
      await tx.webbExamSolution.delete({ where: { id } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId, action: "ลบ Solution", target: id,
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { id } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "SOLUTION_NOT_FOUND") return error(404, "Solution was not found");
    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "P2034") return error(409, "Solution changed concurrently; reload and retry");
    return error(503, "Unable to delete WebB Solution");
  }
}
