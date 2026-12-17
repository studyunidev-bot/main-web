import { getWebbStudentIdentity } from "@/server/webb/student-auth";
import { readStudentSolutionForMedia } from "@/server/webb/student-solution-access";
import { readSolutionPdf } from "@/server/webb/solution-artifact-storage";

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
    const solution = await readStudentSolutionForMedia(id, identity.student.id);
    if (!solution) return error(404, "Solution is unavailable");
    const content = solution.content && typeof solution.content === "object" && !Array.isArray(solution.content)
      ? solution.content as Record<string, unknown>
      : null;
    const pdfSha256 = content?.pdfSha256;
    if (!content || typeof pdfSha256 !== "string" || !/^[a-f0-9]{64}$/.test(pdfSha256) || content.pdfObjectId !== pdfSha256) {
      return error(404, "Solution PDF is unavailable");
    }
    const file = await readSolutionPdf(pdfSha256);
    if (!file) return error(404, "Solution PDF is unavailable");
    const fileName = typeof content.pdfName === "string" ? content.pdfName.replace(/[\u0000-\u001f\u007f/\\"]/g, "_").slice(0, 180) : "solution.pdf";
    const disposition = new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline";
    return new Response(file, { status: 200, headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(file.size),
      "Content-Disposition": `${disposition}; filename="solution.pdf"; filename*=UTF-8''${encodeURIComponent(fileName || "solution.pdf")}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return error(503, "Unable to load Solution PDF");
  }
}
