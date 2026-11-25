import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { webbPrisma } from "@/server/webb/prisma";
import { examDisplaySettingsSchema as schema, ExamDurationSettingsError, TGAT_DISPLAY_SETTING_KEY as key, validateTgatDurationChange } from "@/server/webb/tgat-exam-settings";


export async function GET() {
  try {
    const row = await webbPrisma.webbSystemSetting.findUnique({ where: { settingKey: key }, select: { value: true } });
    const parsed = schema.safeParse(row?.value);
    if (row && !parsed.success) return Response.json({ ok: false, error: "ค่ากลาง TGAT ไม่ถูกต้อง" }, { status: 503 });
    return Response.json({ ok: true, data: parsed.success ? parsed.data : null }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, error: "โหลดค่ากลาง TGAT ไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "กรุณากรอกเวลาและจำนวนข้อเป็นจำนวนเต็มที่ถูกต้อง" }, { status: 400 });
  const publishAccess = await authorizeWebbAdmin("exam.publish");
  try {
    await webbPrisma.$transaction(async (tx) => {
      await validateTgatDurationChange(tx, parsed.data.durationMinutes, publishAccess.ok);
      await tx.webbSystemSetting.upsert({ where: { settingKey: key }, create: { settingKey: key, value: parsed.data, updatedById: access.userId }, update: { value: parsed.data, updatedById: access.userId } });
      await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor: access.userId, action: "Updated TGAT purchase display", target: key } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: parsed.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ExamDurationSettingsError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    return Response.json({ ok: false, error: "บันทึกค่ากลาง TGAT ไม่สำเร็จ" }, { status: 503 });
  }
}
