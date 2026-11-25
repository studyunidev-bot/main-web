import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import {
  completeSolutionVideoUpload, MAX_LEGACY_SOLUTION_VIDEO_BYTES,
  SolutionVideoUploadError, storeSolutionVideo, writeSolutionVideoPart,
} from "@/server/webb/solution-video-storage";
import { SOLUTION_VIDEO_TYPES, solutionVideoPartLength } from "@/components/webb/solution-video-upload-contract";
import { webbPrisma } from "@/server/webb/prisma";

export const runtime = "nodejs";

function reply(data?: unknown) {
  return Response.json({ ok: true, ...(data ? { data } : {}) }, { headers: { "Cache-Control": "private, no-store" } });
}

async function readLegacyUpload(request: Request) {
  const limit = MAX_LEGACY_SOLUTION_VIDEO_BYTES + 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit) throw new SolutionVideoUploadError("Video request exceeds the legacy upload limit", 413);
  let size = 0;
  const body = request.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > limit) throw new SolutionVideoUploadError("Video request exceeds the legacy upload limit", 413);
      controller.enqueue(chunk);
    },
  }));
  let form: FormData;
  try { form = await new Response(body, { headers: request.headers }).formData(); }
  catch (cause) {
    if (cause instanceof SolutionVideoUploadError) throw cause;
    throw new SolutionVideoUploadError("Expected multipart video upload", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0 || file.size > MAX_LEGACY_SOLUTION_VIDEO_BYTES || !SOLUTION_VIDEO_TYPES.some((type) => type === file.type)) {
    throw new SolutionVideoUploadError("Choose an MP4 or WebM video up to 100 MiB", 400);
  }
  return storeSolutionVideo(file);
}

async function handleUpload(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id } = await context.params;
  if (!id || id.trim() !== id || id.length > 128) return Response.json({ ok: false, error: "Solution ID is invalid" }, { status: 400 });
  try {
    const solution = await webbPrisma.webbExamSolution.findUnique({
      where: { id }, select: { id: true, status: true, examVersion: { select: { status: true } } },
    });
    if (!solution) return Response.json({ ok: false, error: "Solution was not found" }, { status: 404 });
    if (!["DRAFT", "RELEASED", "RETIRED"].includes(solution.status) || !["DRAFT", "PUBLISHED"].includes(solution.examVersion.status)) {
      return Response.json({ ok: false, error: "Solution is not editable" }, { status: 409 });
    }
    const params = new URL(request.url).searchParams;
    const uploadId = params.get("uploadId");
    if (request.method === "POST" && uploadId === null) return reply(await readLegacyUpload(request));

    const mimeType = SOLUTION_VIDEO_TYPES.find((type) => type === params.get("type"));
    const byteLength = Number(params.get("size"));
    if (!uploadId || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uploadId) || !mimeType || !solutionVideoPartLength(byteLength, 0)) {
      throw new SolutionVideoUploadError("เลือกวิดีโอ MP4 หรือ WebM ขนาดไม่เกิน 2 GB", 400);
    }
    const upload = { uploadId, solutionId: id, userId: access.userId, byteLength, mimeType };
    if (request.method === "PUT") {
      const partParam = params.get("part") || "";
      const part = /^\d+$/.test(partParam) ? Number(partParam) : -1;
      const expected = solutionVideoPartLength(byteLength, part);
      if (!expected || !request.body || request.headers.get("content-type") !== "application/octet-stream") {
        throw new SolutionVideoUploadError("ชิ้นส่วนวิดีโอไม่ถูกต้อง", 400);
      }
      const length = request.headers.get("content-length");
      if (length !== null && Number(length) !== expected) {
        throw new SolutionVideoUploadError("ขนาดชิ้นส่วนวิดีโอไม่ตรงกับไฟล์ที่เลือก", Number(length) > expected ? 413 : 400);
      }
      await writeSolutionVideoPart(upload, part, request.body);
      return reply();
    }

    const encodedName = request.headers.get("x-webb-video-name") || "";
    let fileName: string;
    try {
      if (encodedName.length > 2160) throw new Error();
      fileName = decodeURIComponent(encodedName);
    } catch { throw new SolutionVideoUploadError("ชื่อไฟล์วิดีโอไม่ถูกต้อง", 400); }
    return reply(await completeSolutionVideoUpload(upload, fileName));
  } catch (cause) {
    if (cause instanceof SolutionVideoUploadError) return Response.json({ ok: false, error: cause.message }, { status: cause.status });
    return Response.json({ ok: false, error: "บันทึกไฟล์วิดีโอไม่สำเร็จ กรุณาลองอีกครั้ง" }, { status: 503 });
  }
}

export const POST = handleUpload;
export const PUT = handleUpload;
