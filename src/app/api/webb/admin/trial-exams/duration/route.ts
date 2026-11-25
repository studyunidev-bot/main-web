import { z } from "zod";
import {
  readTrialExamDisplayTitle,
  TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH,
  TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY,
} from "@/components/webb/trial-display-title";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import {
  DEFAULT_TRIAL_EXAM_DURATION_MINUTES,
  resolveTrialExamWarning,
  resolveTrialExamDuration,
  TRIAL_EXAM_DURATION_SETTING_KEY,
  TRIAL_EXAM_WARNING_SETTING_KEY,
} from "@/server/webb/trial-duration-setting";

export const runtime = "nodejs";
const settingsSchema = z.object({
  durationMinutes: z.number().int().min(1).max(1440),
  warningMinutes: z.number().int().min(0).max(1440),
  displayTitle: z.string().trim().max(TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH).optional(),
}).strict().refine((value) => value.warningMinutes <= value.durationMinutes);

export async function GET() {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const settings = await webbPrisma.webbSystemSetting.findMany({
      where: { settingKey: { in: [
        TRIAL_EXAM_DURATION_SETTING_KEY,
        TRIAL_EXAM_WARNING_SETTING_KEY,
        TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY,
      ] } },
      select: { settingKey: true, value: true },
    });
    const values = new Map(settings.map((setting) => [setting.settingKey, setting.value]));
    return Response.json({
      ok: true,
      data: {
        durationMinutes: resolveTrialExamDuration(values.get(TRIAL_EXAM_DURATION_SETTING_KEY), DEFAULT_TRIAL_EXAM_DURATION_MINUTES),
        warningMinutes: resolveTrialExamWarning(values.get(TRIAL_EXAM_WARNING_SETTING_KEY)),
        displayTitle: readTrialExamDisplayTitle(values.get(TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY)),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "โหลดการตั้งค่าชุดทดลองไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const error = parsed.error.issues.some((issue) => issue.path[0] === "displayTitle")
      ? `ชื่อกลางสำหรับทดลองสอบต้องยาวไม่เกิน ${TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH} ตัวอักษร`
      : "เวลาสอบต้องเป็น 1–1440 นาที และเวลาเตือนต้องเป็น 0–เวลาสอบรวม";
    return Response.json({ ok: false, error }, { status: 400 });
  }
  const { durationMinutes, warningMinutes, displayTitle } = parsed.data;
  const settings: Array<[string, number | string]> = [
    [TRIAL_EXAM_DURATION_SETTING_KEY, durationMinutes],
    [TRIAL_EXAM_WARNING_SETTING_KEY, warningMinutes],
  ];
  if (displayTitle !== undefined) settings.push([TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY, displayTitle]);
  try {
    await webbPrisma.$transaction(async (tx) => {
      for (const [settingKey, value] of settings) {
        await tx.webbSystemSetting.upsert({
          where: { settingKey },
          create: { settingKey, value, updatedById: access.userId },
          update: { value, updatedById: access.userId },
        });
      }
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(),
        actor: access.userId,
        action: displayTitle === undefined
          ? "Updated global trial exam duration and warning"
          : "Updated global trial exam settings",
        target: settings.map(([settingKey]) => settingKey).join(","),
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: parsed.data });
  } catch {
    return Response.json({ ok: false, error: "บันทึกการตั้งค่าชุดทดลองไม่สำเร็จ" }, { status: 503 });
  }
}
