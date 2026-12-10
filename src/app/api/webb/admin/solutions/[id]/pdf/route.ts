import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { storeSolutionPdf, MAX_SOLUTION_PDF_BYTES } from "@/server/webb/solution-artifact-storage";
import { InvalidWebbPdfError } from "@/server/webb/pdf-validation";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });

  const { id } = await context.params;
  if (!id || id.trim() !== id || id.length > 128) return Response.json({ ok: false, error: "Solution ID is invalid" }, { status: 400 });
  let form: FormData;
  try { form = await request.formData(); }
  catch { return Response.json({ ok: false, error: "Expected multipart PDF upload" }, { status: 400 }); }
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0 || file.size > MAX_SOLUTION_PDF_BYTES || file.type !== "application/pdf") {
    return Response.json({ ok: false, error: "Choose a valid PDF up to 50 MiB" }, { status: 400 });
  }

  try {
    const solution = await webbPrisma.webbExamSolution.findUnique({
      where: { id }, select: { id: true, status: true, examVersion: { select: { status: true } } },
    });
    if (!solution) return Response.json({ ok: false, error: "Solution was not found" }, { status: 404 });
    if (!["DRAFT", "RELEASED", "RETIRED"].includes(solution.status) || !["DRAFT", "PUBLISHED"].includes(solution.examVersion.status)) {
      return Response.json({ ok: false, error: "Solution is not editable" }, { status: 409 });
    }
    const artifact = await storeSolutionPdf(file);
    return Response.json({ ok: true, data: artifact }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof InvalidWebbPdfError) return Response.json({ ok: false, error: cause.message }, { status: 422 });
    const message = cause instanceof Error ? cause.message : "Unable to store solution PDF";
    return Response.json({ ok: false, error: message }, { status: 503 });
  }
}
