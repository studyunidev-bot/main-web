import {
  parseExamVersionManifest,
  restoreLegacyExamVersionPartCodes,
  verifyExamVersionManifestHash,
} from "@/components/webb/student/exam-version-contract";
import {
  parseStructuredQuestion,
} from "@/server/webb/exam-authoring-contract";
import { ExamAuthoringError, replaceDraftQuestions } from "@/server/webb/exam-question-service";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;
  try {
    const version = await webbPrisma.webbExamVersion.findUnique({
      where: { id }, include: { questions: true, parts: true },
    });
    if (!version) return Response.json({ ok: false, error: "ไม่พบ Exam Version" }, { status: 404 });
    const manifest = parseExamVersionManifest(restoreLegacyExamVersionPartCodes(version.manifest, version.parts));
    if (!manifest || manifest.examVersionId !== id || manifest.manifestHash !== version.manifestHash || !await verifyExamVersionManifestHash(manifest)) {
      return Response.json({ ok: false, error: "Manifest identity หรือ SHA-256 ไม่ถูกต้อง" }, { status: 422 });
    }
    const questions = manifest.questionMap.map((reference) => {
      const row = version.questions.find((question) => question.id === reference.questionId);
      return row && row.examVersionId === id && row.partId === reference.partId && row.revision === version.revision
        ? { id: row.id, partId: row.partId, ordinal: reference.ordinal, content: row.content }
        : null;
    });
    if (questions.some((question) => question === null) || questions.length !== version.questions.length) {
      return Response.json({ ok: false, error: "Question snapshot ไม่ตรงกับ Version" }, { status: 422 });
    }
    return Response.json({ ok: true, data: questions }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถโหลด Questions จากฐานข้อมูล WebB ได้" }, { status: 503 });
  }
}

export async function PUT(request: Request, context: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;
  const body = await request.json().catch(() => null) as { questions?: unknown } | null;
  if (!body || !Array.isArray(body.questions) || body.questions.length > 2_000) {
    return Response.json({ ok: false, error: "Questions ต้องเป็นรายการไม่เกิน 2,000 ข้อ" }, { status: 400 });
  }
  try {
    const questions = body.questions.map((value) => parseStructuredQuestion(value));
    const saved = await replaceDraftQuestions(id, questions, access.userId);
    return Response.json({ ok: true, data: saved }, { status: 200 });
  } catch (error) {
    if (error instanceof TypeError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    if (error instanceof ExamAuthoringError && error.code === "NOT_FOUND") return Response.json({ ok: false, error: "ไม่พบ Exam Version" }, { status: 404 });
    if (error instanceof ExamAuthoringError && error.code === "INVALID_QUESTIONS") return Response.json({ ok: false, error: "Question IDs, Part/Ordinal หรือ Content Mode ไม่ถูกต้อง" }, { status: 400 });
    if (error instanceof ExamAuthoringError) {
      return Response.json({ ok: false, error: error.message }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "Question ID หรือ Part/Ordinal ซ้ำ กรุณาโหลด Version ใหม่" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "บันทึก Questions ไม่สำเร็จ" }, { status: 503 });
  }
}
