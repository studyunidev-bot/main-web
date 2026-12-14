import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { openPreviewRound, updatePreviewRound } from "@/server/webb/preview-rounds";

export const runtime = "nodejs";

const identifier = z.string().trim().min(1).max(128);
const answer = z.string().regex(/^(0|[1-9]\d?)$/);
const openSchema = z.object({
  examSetId: identifier,
  versionId: identifier.optional(),
  kind: z.enum(["paid", "trial"]),
  restartFrom: z.string().uuid().optional(),
  entryId: z.string().uuid().optional(),
}).strict();
const roundId = z.string().uuid();
const revision = z.number().int().nonnegative();
const answers = z.record(z.string().regex(/^(0|[1-9]\d{0,3})$/), z.union([z.string().max(20_000), z.array(answer).min(1).max(20)]));
const updateSchema = z.union([
  z.object({ action: z.literal("check"), roundId }).strict(),
  z.object({ action: z.enum(["save", "submit"]), roundId, revision, answers }).strict(),
  z.object({ action: z.enum(["test-expiry", "test-warning"]), roundId, revision }).strict(),
]);

const headers = { "Cache-Control": "private, no-store" };

async function handle<T>(request: Request, schema: z.ZodType<T>, operation: (adminId: string, data: T) => Promise<unknown>) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403, headers });
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status, headers });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "ข้อมูล Preview ไม่ถูกต้อง" }, { status: 400, headers });
  try {
    return Response.json({ ok: true, data: await operation(access.userId, parsed.data) }, { headers });
  } catch (error) {
    const errors: Record<string, [number, string]> = {
      PREVIEW_NOT_FOUND: [404, "ไม่พบรอบหรือ Version สำหรับ Preview"],
      PREVIEW_VERSION_INVALID: [409, "Version ของข้อสอบยังไม่พร้อมสำหรับ Preview"],
      PREVIEW_CONTENT_INVALID: [409, "ข้อสอบยังมีข้อมูลพาร์ทหรือเวลาสอบไม่ครบ"],
      PREVIEW_CONFLICT: [409, "รอบ Preview เปลี่ยนจากอีกหน้าต่าง กรุณาโหลดข้อมูลล่าสุด"],
      PREVIEW_SUPERSEDED: [409, "รอบ Preview นี้สิ้นสุดแล้ว เนื่องจากเปิดรอบใหม่"],
      PREVIEW_ANSWERS_INVALID: [400, "คำตอบไม่ตรงกับ Version ของรอบ Preview"],
    };
    const known = error instanceof Error ? errors[error.message] : undefined;
    if (known) return Response.json({ ok: false, error: known[1] }, { status: known[0], headers });
    console.error("[WebB Preview] Persistence operation failed", error);
    return Response.json({ ok: false, error: "ไม่สามารถบันทึกหรือเปิดรอบ Preview ได้ กรุณาลองใหม่" }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  return handle(request, openSchema, openPreviewRound);
}

export async function PATCH(request: Request) {
  return handle(request, updateSchema, updatePreviewRound);
}
