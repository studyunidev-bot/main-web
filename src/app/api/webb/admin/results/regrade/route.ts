import {
  webbResultRegradeRequestSchema, webbResultRegradeVersionSchema,
} from "@/components/webb/admin/result-regrade-contract";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import {
  applyWebbResultRegrade, getWebbRegradeSettings, listWebbRegradeVersions, previewWebbResultRegrade, WebbRegradeError,
} from "@/server/webb/result-regrade";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failure(error: unknown) {
  if (error instanceof WebbRegradeError) return reply({ ok: false, error: error.message }, error.status);
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  if (code === "P2034" || code === "P2002") {
    return reply({ ok: false, error: "ข้อมูลเปลี่ยนระหว่างดำเนินการ กรุณาลองยืนยันอีกครั้ง" }, 409);
  }
  console.error("WebB historical result regrade failed", error instanceof Error ? error.name : "Unknown error");
  return reply({ ok: false, error: "ระบบคำนวณคะแนนย้อนหลังไม่พร้อมใช้งาน" }, 503);
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("results.publish");
  if (!access.ok) return reply({ ok: false, error: access.error }, access.status);
  const examVersionId = new URL(request.url).searchParams.get("examVersionId");
  try {
    if (examVersionId === null) return reply({ ok: true, data: await listWebbRegradeVersions() });
    const parsed = webbResultRegradeVersionSchema.safeParse(examVersionId);
    if (!parsed.success) return reply({ ok: false, error: "Version ที่เลือกไม่ถูกต้อง" }, 400);
    return reply({ ok: true, data: await getWebbRegradeSettings(parsed.data) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  if (!hasWebbSameOrigin(request)) return reply({ ok: false, error: "คำขอไม่ถูกต้อง" }, 403);
  const access = await authorizeWebbAdmin("results.publish");
  if (!access.ok) return reply({ ok: false, error: access.error }, access.status);
  const parsed = webbResultRegradeRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ ok: false, error: "ตรวจสอบ Version เหตุผล และคะแนนเต็มหมวดก่อนดำเนินการ" }, 400);
  const data = parsed.data;
  try {
    if (data.action === "apply" || data.action === "undo") return reply({ ok: true, data: await applyWebbResultRegrade(data, access.userId) });
    const { examVersionId, reason } = data;
    const intent = data.action === "preview" ? { reason, categoryWeights: data.categoryWeights } : { reason, regradeId: data.regradeId };
    return reply({ ok: true, data: await previewWebbResultRegrade(examVersionId, intent, access.userId) });
  } catch (error) {
    return failure(error);
  }
}
