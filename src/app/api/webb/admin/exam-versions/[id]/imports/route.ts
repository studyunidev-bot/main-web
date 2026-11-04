import { previewStructuredQuestionImport } from "@/server/webb/exam-authoring-contract";
import { computeExamVersionManifestHash } from "@/components/webb/student/exam-version-contract";
import { ExamAuthoringError, getDraftQuestionTarget, replaceDraftQuestions } from "@/server/webb/exam-question-service";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;
  const body = await request.json().catch(() => null) as { action?: unknown; schemaVersion?: unknown; questions?: unknown; previewHash?: unknown } | null;
  if (!body || !["preview", "commit"].includes(String(body.action))) {
    return Response.json({ ok: false, error: "เลือก Import action: preview หรือ commit" }, { status: 400 });
  }
  try {
    const target = await getDraftQuestionTarget(id);
    const preview = previewStructuredQuestionImport(
      { schemaVersion: body.schemaVersion, questions: body.questions },
      new Set(target.structuredPartIds),
    );
    const importHash = await computeExamVersionManifestHash({ schemaVersion: 1, questions: preview.questions });
    if (body.action === "preview") {
      return Response.json({ ok: true, data: { valid: preview.valid, rowCount: Array.isArray(body.questions) ? body.questions.length : 0, issues: preview.issues, importHash } });
    }
    if (!preview.valid) return Response.json({ ok: false, error: "Import มีข้อมูลผิดพลาด กรุณาแก้รายการที่ระบุ", data: preview }, { status: 400 });
    if (body.previewHash !== importHash) return Response.json({ ok: false, error: "ข้อมูล Import เปลี่ยนหลัง Preview กรุณา Preview ใหม่" }, { status: 409 });
    const saved = await replaceDraftQuestions(id, preview.questions, access.userId);
    return Response.json({ ok: true, data: { imported: saved.length, questions: saved } });
  } catch (error) {
    if (error instanceof ExamAuthoringError && error.code === "NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบ Exam Version" }, { status: 404 });
    if (error instanceof ExamAuthoringError) return Response.json({ ok: false, error: error.message }, { status: 409 });
    return Response.json({ ok: false, error: "Import Questions ไม่สำเร็จ" }, { status: 503 });
  }
}
