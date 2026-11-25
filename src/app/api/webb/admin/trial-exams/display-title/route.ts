import { z } from "zod";
import {
  readTrialExamDisplayTitle,
  TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH,
  TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY,
} from "@/components/webb/trial-display-title";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";

export const runtime = "nodejs";
const schema = z.object({
  displayTitle: z.string().trim().max(TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH),
}).strict();
const where = { settingKey: TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY };

export async function GET() {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  try {
    const setting = await webbPrisma.webbSystemSetting.findUnique({ where, select: { value: true } });
    return Response.json({
      ok: true,
      data: { displayTitle: readTrialExamDisplayTitle(setting?.value) },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "โหลดชื่อกลางสำหรับทดลองสอบไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({
      ok: false,
      error: `ชื่อกลางสำหรับทดลองสอบต้องยาวไม่เกิน ${TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH} ตัวอักษร`,
    }, { status: 400 });
  }

  const { displayTitle } = parsed.data;
  try {
    await webbPrisma.$transaction(async (tx) => {
      const current = await tx.webbSystemSetting.findUnique({ where, select: { value: true } });
      if ((current?.value ?? "") === displayTitle) return;
      await tx.webbSystemSetting.upsert({
        where,
        create: { ...where, value: displayTitle, updatedById: access.userId },
        update: { value: displayTitle, updatedById: access.userId },
      });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(),
        actor: access.userId,
        action: "Updated global trial exam display title",
        target: TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY,
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { displayTitle } });
  } catch {
    return Response.json({ ok: false, error: "บันทึกชื่อกลางสำหรับทดลองสอบไม่สำเร็จ" }, { status: 503 });
  }
}
