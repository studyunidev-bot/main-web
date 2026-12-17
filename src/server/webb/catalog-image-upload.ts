import "server-only";
import { z } from "zod";
import { authorizeWebbAdmin } from "./permissions";
import { hasWebbSameOrigin } from "./request-security";
import { discardStagedUpload, readStagedBytes, stageUploadChunk, UploadChunkError, uploadMetadata } from "./staged-admin-upload";

// Includes the existing base64 image limit and the surrounding JSON fields.
export const tutorImageBody = uploadMetadata(2_800_000 + 32_768);
export const familyImageBody = uploadMetadata(11_200_000 + 32_768);

function scope(request: Request, userId: string, metadata: z.infer<typeof tutorImageBody>) {
  return { ...metadata, userId, kind: "catalog-image" as const, scope: [new URL(request.url).pathname] };
}

export async function receiveCatalogImageChunk(request: Request, schema: typeof tutorImageBody) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const query = schema.extend({ index: z.string().regex(/^\d+$/).transform(Number) }).safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success || !request.body) return Response.json({ ok: false, error: "ข้อมูลหรือขนาดรูปภาพไม่ถูกต้อง" }, { status: 400 });
  try {
    await stageUploadChunk(scope(request, access.userId, query.data), query.data.index, request.body);
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof UploadChunkError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    throw error;
  }
}

export async function readCatalogImagePatch(request: Request, userId: string, schema: typeof tutorImageBody) {
  const body = await request.json().catch(() => null);
  const receipt = schema.strict().safeParse(body);
  if (!receipt.success) return body;
  const upload = scope(request, userId, receipt.data);
  const bytes = await readStagedBytes(upload);
  await discardStagedUpload(upload).catch(() => { /* The expiry sweep also removes abandoned requests. */ });
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new UploadChunkError("ข้อมูลรูปภาพที่อัปโหลดไม่ถูกต้อง", 400); }
}
