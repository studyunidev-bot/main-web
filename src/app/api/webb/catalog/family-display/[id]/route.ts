import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { ALEVEL_DURATION_SETTING_KEY, examDisplaySettingsSchema as schema, purchaseDisplaySettingsSchema, ExamDurationSettingsError, examFamilyDisplaySettingKey, paidDurationSettingKey, parseManagedDuration, TGAT_DISPLAY_SETTING_KEY, validateTgatDurationChange } from "@/server/webb/tgat-exam-settings";

type Context = { params: Promise<{ id: string }> };

function readFamily(id: string) {
  return webbPrisma.webbExamFamily.findUnique({ where: { id }, select: { id: true, code: true } });
}

export async function GET(_request: Request, { params }: Context) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const family = await readFamily((await params).id);
    if (!family) return Response.json({ ok: false, error: "ไม่พบหมวดข้อสอบ" }, { status: 404 });
    const key = examFamilyDisplaySettingKey(family);
    const isAlevel = paidDurationSettingKey({ family }) === ALEVEL_DURATION_SETTING_KEY;
    const rows = await webbPrisma.webbSystemSetting.findMany({
      where: { settingKey: { in: isAlevel ? [key, ALEVEL_DURATION_SETTING_KEY] : [key] } },
      select: { settingKey: true, value: true },
    });
    const row = rows.find((setting) => setting.settingKey === key);
    const parsed = (key === TGAT_DISPLAY_SETTING_KEY ? schema : purchaseDisplaySettingsSchema).safeParse(row?.value);
    if (row && !parsed.success) return Response.json({ ok: false, error: "ค่ากลางไม่ถูกต้อง" }, { status: 503 });
    return Response.json({ ok: true, data: parsed.success ? parsed.data : null,
      ...(isAlevel ? { alevelDurationMinutes: parseManagedDuration(ALEVEL_DURATION_SETTING_KEY, rows.find((setting) => setting.settingKey === ALEVEL_DURATION_SETTING_KEY)?.value) } : {}),
    }, { headers: { "Cache-Control": "private, no-store" } });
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
    const family = await readFamily((await params).id);
    if (!family) return Response.json({ ok: false, error: "ไม่พบหมวดข้อสอบ" }, { status: 404 });
    const key = examFamilyDisplaySettingKey(family);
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
