import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { adminExamPartSettingsKey, validateAdminExamPartSettings } from "@/components/webb/admin/admin-exam-part-settings-contract";

export const runtime = "nodejs";

function parseIdentity(examSetId: unknown, partId: unknown) {
  return typeof examSetId === "string" && examSetId.trim() &&
    typeof partId === "string" && partId.trim()
    ? { examSetId: examSetId.trim(), partId: partId.trim() }
    : null;
}

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const url = new URL(request.url);
  const identity = parseIdentity(url.searchParams.get("examSetId"), url.searchParams.get("partId"));
  if (!identity) return Response.json({ ok: false, error: "ระบุ Exam Set และ Part ให้ครบ" }, { status: 400 });

  try {
    const part = await webbPrisma.webbExamPart.findFirst({
      where: { id: identity.partId, examSetId: identity.examSetId },
      select: { id: true },
    });
    if (!part) return Response.json({ ok: false, error: "ไม่พบ Part ในชุดสอบนี้" }, { status: 404 });
    const record = await webbPrisma.webbSystemSetting.findUnique({
      where: { settingKey: adminExamPartSettingsKey(identity.examSetId, identity.partId) },
      select: { value: true },
    });
    if (!record) return Response.json({ ok: true, data: null }, { headers: { "Cache-Control": "private, no-store" } });
    const settings = validateAdminExamPartSettings(record.value);
    if (!settings) return Response.json({ ok: false, error: "ข้อมูลตั้งค่าพาร์ทในฐานข้อมูลไม่ถูกต้อง" }, { status: 500 });
    return Response.json({ ok: true, data: settings }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "อ่านการตั้งค่าพาร์ทจากฐานข้อมูล WebB ไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const identity = body && parseIdentity(body.examSetId, body.partId);
  const settings = body && validateAdminExamPartSettings(body.settings);
  if (!identity || !settings) {
    return Response.json({ ok: false, error: "กรอกจำนวนข้อ เวลา ตัวเลือก คะแนน และรูปแบบคำตอบให้ถูกต้อง" }, { status: 400 });
  }

  try {
    const saved = await webbPrisma.$transaction(async (tx) => {
      const part = await tx.webbExamPart.findFirst({
        where: { id: identity.partId, examSetId: identity.examSetId },
        select: { id: true },
      });
      if (!part) throw new Error("WEBB_EXAM_PART_NOT_FOUND");
      const record = await tx.webbSystemSetting.upsert({
        where: { settingKey: adminExamPartSettingsKey(identity.examSetId, identity.partId) },
        create: {
          settingKey: adminExamPartSettingsKey(identity.examSetId, identity.partId),
          value: settings,
          updatedById: access.userId,
        },
        update: { value: settings, updatedById: access.userId },
        select: { value: true, id: true },
      });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(),
        actor: access.userId,
        action: "Updated WebB exam-part settings",
        target: record.id,
      } });
      return record;
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: validateAdminExamPartSettings(saved.value) });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_PART_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบ Part ในชุดสอบนี้" }, { status: 404 });
    }
    return Response.json({ ok: false, error: "บันทึกการตั้งค่าพาร์ทไม่สำเร็จ" }, { status: 503 });
  }
}
