import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { hashWebbSolutionContent, isValidWebbSolutionContent } from "@/server/webb/solutions-contract";

export const runtime = "nodejs";

const actionSchema = z.object({ action: z.enum(["release", "retire"]) }).strict();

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
        if (solution.status !== "DRAFT" || solution.examVersion.status !== "PUBLISHED" ||
          solution.manifestHash !== solution.examVersion.manifestHash || !isValidWebbSolutionContent(solution.content) ||
          solution.contentHash !== hashWebbSolutionContent(solution.content)) throw new Error("SOLUTION_RELEASE_NOT_READY");
        if (solution.examVersion.contentAuthorIds.includes(access.userId)) throw new Error("SOLUTION_AUTHOR_CANNOT_RELEASE");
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
      SOLUTION_RELEASE_NOT_READY: [409, "Only a hash-bound Draft Solution for a Published Version can be released"],
      SOLUTION_AUTHOR_CANNOT_RELEASE: [403, "A content Author cannot release their own Solution"],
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
