import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { webbPrisma } from "@/server/webb/prisma";
import { canReadWebbSolution, currentSolutionAttemptQuery, hashWebbSolutionContent } from "@/server/webb/solutions-contract";
import { openSolutionVideo } from "@/server/webb/solution-video-storage";
import { parseSolutionVideoRange } from "@/server/webb/solution-video-range";

export const runtime = "nodejs";

function error(status: number, message: string) {
  return Response.json({ ok: false, error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return error(401, "Authentication required");
  const { id } = await context.params;
  if (!id || id.trim() !== id || id.length > 128) return error(400, "Solution ID is invalid");
  try {
    const solution = await webbPrisma.webbExamSolution.findUnique({
      where: { id },
      include: { examVersion: { include: { purchases: {
        where: { studentId: identity.student.id, examStatus: "submitted", versionBindingStatus: "KNOWN", order: { status: "PAID" }, revocation: { is: null } },
        include: { order: { select: { status: true } }, attempts: currentSolutionAttemptQuery },
      } } } },
    });
    if (!solution) return error(404, "Solution is unavailable");
    const version = solution.examVersion;
    if (!version.purchases.some((purchase) => canReadWebbSolution({ solution, version, purchase, studentId: identity.student.id }))) {
      return error(404, "Solution is unavailable");
    }
    const content = solution.content && typeof solution.content === "object" && !Array.isArray(solution.content)
      ? solution.content as Record<string, unknown> : null;
    const sha256 = content?.videoSha256;
    const mimeType = content?.videoMimeType;
    if (!content || typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256) || content.videoObjectId !== sha256 ||
      (mimeType !== "video/mp4" && mimeType !== "video/webm") || content.videoUrl) {
      return error(404, "Solution video is unavailable");
    }
    if (solution.contentHash !== hashWebbSolutionContent(solution.content)) return error(422, "Solution integrity verification failed");
    const file = await openSolutionVideo(sha256, mimeType);
    if (!file) return error(404, "Solution video is unavailable");
    const range = parseSolutionVideoRange(request.headers.get("range"), file.size);
    if (range === false) {
      await file.close();
      return new Response(null, { status: 416, headers: {
        "Content-Range": `bytes */${file.size}`, "Cache-Control": "private, no-store", "Accept-Ranges": "bytes",
      } });
    }
    const headers = {
      "Content-Type": mimeType,
      "Content-Length": String(range ? range.end - range.start + 1 : file.size),
      ...(range ? { "Content-Range": `bytes ${range.start}-${range.end}/${file.size}` } : {}),
      "Accept-Ranges": "bytes",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
    const status = range ? 206 : 200;
    if (request.method === "HEAD") {
      await file.close();
      return new Response(null, { status, headers });
    }
    return new Response(file.stream(range), { status, headers });
  } catch {
    return error(503, "Unable to load Solution video");
  }
}
