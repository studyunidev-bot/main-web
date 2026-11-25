import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { examDisplaySettingsSchema as schema, ExamDurationSettingsError, examFamilyDisplaySettingKey, TGAT_DISPLAY_SETTING_KEY, validateTgatDurationChange } from "@/server/webb/tgat-exam-settings";

type Context = { params: Promise<{ id: string }> };

async function settingKey(id: string) {
  const family = await webbPrisma.webbExamFamily.findUnique({ where: { id }, select: { id: true, code: true } });
  if (!family) return null;
  return examFamilyDisplaySettingKey(family);
}

export async function GET(_request: Request, { params }: Context) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const key = await settingKey((await params).id);
    if (!key) return Response.json({ ok: false, error: "ไม่พบหมวดข้อสอบ" }, { status: 404 });
    const row = await webbPrisma.webbSystemSetting.findUnique({ where: { settingKey: key }, select: { value: true } });
    const parsed = schema.safeParse(row?.value);
    if (row && !parsed.success) return Response.json({ ok: false, error: "ค่ากลางไม่ถูกต้อง" }, { status: 503 });
    return Response.json({ ok: true, data: parsed.success ? parsed.data : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "โหลดค่ากลางไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณากรอกเวลาและจำนวนข้อเป็นจำนวนเต็มที่ถูกต้อง" }, { status: 400 });
  try {
    const key = await settingKey((await params).id);
    if (!key) return Response.json({ ok: false, error: "ไม่พบหมวดข้อสอบ" }, { status: 404 });
    const canPublish = key === TGAT_DISPLAY_SETTING_KEY && (await authorizeWebbAdmin("exam.publish")).ok;
    await webbPrisma.$transaction(async (tx) => {
      if (key === TGAT_DISPLAY_SETTING_KEY) await validateTgatDurationChange(tx, parsed.data.durationMinutes, canPublish);
      await tx.webbSystemSetting.upsert({ where: { settingKey: key }, create: { settingKey: key, value: parsed.data, updatedById: access.userId }, update: { value: parsed.data, updatedById: access.userId } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId, action: "Updated family purchase display", target: key } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: parsed.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ExamDurationSettingsError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    return Response.json({ ok: false, error: "บันทึกค่ากลางไม่สำเร็จ" }, { status: 503 });
  }
}
