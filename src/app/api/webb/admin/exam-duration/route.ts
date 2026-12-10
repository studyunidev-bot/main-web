import { z } from "zod";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { ExamDurationSettingsError, displayQuestionCountInput, paidDurationInput, readPaidDurationSettings, readPaidDurationTargets, resolvePaidDurationMinutes, savePaidDuration, subjectDisplayQuestionCountKey } from "@/server/webb/tgat-exam-settings";

const id = z.string().trim().min(1).max(128);
const input = z.object({ familyId: id, subjectId: id.nullable(), durationMinutes: paidDurationInput }).strict();
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const familyId = id.safeParse(new URL(request.url).searchParams.get("familyId"));
  if (!familyId.success) return Response.json({ ok: false, error: "ข้อมูลประเภทสอบไม่ถูกต้อง" }, { status: 400 });
  try {
    const targets = await readPaidDurationTargets(webbPrisma, familyId.data);
    if (!targets) return Response.json({ ok: false, error: "ไม่พบประเภทสอบ" }, { status: 404 });
    const countKeys = targets.flatMap(({ subjectId }) => subjectId ? [subjectDisplayQuestionCountKey(subjectId)] : []);
    const [values, countRows] = await Promise.all([
      readPaidDurationSettings(webbPrisma, targets.map(({ scope }) => scope)),
      countKeys.length ? webbPrisma.webbSystemSetting.findMany({
        where: { settingKey: { in: countKeys } }, select: { settingKey: true, value: true },
      }) : [],
    ]);
    const counts = new Map(countRows.map(({ settingKey, value }) => [settingKey, value] as const));
    return Response.json({ ok: true, data: targets.map(({ subjectId, name, scope }) => ({
      subjectId, name, durationMinutes: resolvePaidDurationMinutes(scope, values),
      ...(subjectId ? { questionCount: displayQuestionCountInput.safeParse(counts.get(subjectDisplayQuestionCountKey(subjectId))).data ?? null } : {}),
    })) }, { headers });
  } catch {
    return Response.json({ ok: false, error: "โหลดเวลาสอบไม่สำเร็จ" }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const publish = await authorizeWebbAdmin("exam.publish");
  if (!publish.ok) return Response.json({ ok: false, error: publish.error }, { status: publish.status });
  return save(request, access.userId);
}

async function save(request: Request, actor: string) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "เวลาสอบต้องเป็นจำนวนเต็ม 1–1440 นาที" }, { status: 400 });
  const { familyId, subjectId, durationMinutes } = parsed.data;
  try {
    const outcome = await webbPrisma.$transaction(async (tx) => {
      const targets = await readPaidDurationTargets(tx, familyId);
      const target = targets?.find((row) => row.subjectId === subjectId);
      if (!target) return { status: 404, error: "ไม่พบวิชาสำหรับตั้งเวลาสอบ" };
      await savePaidDuration(tx, { key: target.key, familyId, durationMinutes, actor, canPublish: true });
      return null;
    }, { isolationLevel: "Serializable" });
    if (outcome) return Response.json({ ok: false, error: outcome.error }, { status: outcome.status });
    return Response.json({ ok: true, data: { subjectId, durationMinutes } }, { headers });
  } catch (error) {
    if (error instanceof ExamDurationSettingsError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return Response.json({ ok: false, error: "มีการแก้ไขพร้อมกัน กรุณาลองอีกครั้ง" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "บันทึกเวลาสอบไม่สำเร็จ" }, { status: 503 });
  }
}
