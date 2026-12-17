import { tutorImageBody, readCatalogImagePatch, receiveCatalogImageChunk } from "@/server/webb/catalog-image-upload";
import { UploadChunkError } from "@/server/webb/staged-admin-upload";
import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";
const keyFor = (partId: string) => `exam-part-tutor:v1:${partId}`;
const profileSchema = z.object({
  id: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(200),
  tutor: z.string().trim().max(120),
  image: z.string().max(2_800_000).refine((value) => !value || value.startsWith("/images/") || /^data:image\/(png|jpeg|webp);base64,/.test(value), "รูปติวเตอร์ต้องเป็น PNG, JPEG หรือ WebP"),
  bullets: z.array(z.string().trim().max(240)).length(3),
  education: z.string().trim().max(240),
  experience: z.string().trim().max(240),
}).strict();
const readQuery = z.object({ examSetId: z.string().trim().min(1).max(128), partId: z.string().trim().min(1).max(128) }).strict();
const writeBody = z.object({
  examSetId: z.string().trim().min(1).max(128),
  partId: z.string().trim().min(1).max(128),
  profile: profileSchema,
}).strict();

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = readQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ ok: false, error: "Exam Set ID and Part ID are required" }, { status: 400 });
  try {
    const part = await webbPrisma.webbExamPart.findFirst({ where: { id: parsed.data.partId, examSetId: parsed.data.examSetId }, select: { id: true, title: true } });
    if (!part) return Response.json({ ok: false, error: "Part is not part of the selected Exam Set" }, { status: 404 });
    const saved = await webbPrisma.webbSystemSetting.findUnique({ where: { settingKey: keyFor(part.id) }, select: { value: true } });
    const profile = profileSchema.safeParse(saved?.value);
    return Response.json({ ok: true, data: profile.success ? { ...profile.data, id: part.id, title: part.title } : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "Unable to load tutor profile from WebB database" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const parsed = writeBody.safeParse(await readCatalogImagePatch(request, access.userId, tutorImageBody));
    if (!parsed.success) return Response.json({ ok: false, error: "Invalid tutor profile", details: parsed.error.flatten() }, { status: 400 });
    const { examSetId, partId, profile } = parsed.data;
    const saved = await webbPrisma.$transaction(async (tx) => {
      const part = await tx.webbExamPart.findFirst({ where: { id: partId, examSetId }, select: { id: true, title: true } });
      if (!part) throw new Error("WEBB_PART_NOT_FOUND");
      await tx.webbExamPart.update({ where: { id: part.id }, data: { title: profile.title } });
      const value = { ...profile, id: part.id, title: profile.title };
      const row = await tx.webbSystemSetting.upsert({
        where: { settingKey: keyFor(part.id) },
        create: { settingKey: keyFor(part.id), value, updatedById: access.userId },
        update: { value, updatedById: access.userId },
        select: { value: true },
      });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Updated WebB exam-part tutor profile", target: part.id,
      } });
      return row.value;
    }, { isolationLevel: "Serializable" });
    const result = profileSchema.safeParse(saved);
    if (!result.success) return Response.json({ ok: false, error: "Saved tutor profile failed validation" }, { status: 500 });
    return Response.json({ ok: true, data: result.data });
  } catch (error) {
    if (error instanceof UploadChunkError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    if (error instanceof Error && error.message === "WEBB_PART_NOT_FOUND") return Response.json({ ok: false, error: "Part is not part of the selected Exam Set" }, { status: 404 });
    return Response.json({ ok: false, error: "Unable to save tutor profile to WebB database" }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  return receiveCatalogImageChunk(request, tutorImageBody);
}
