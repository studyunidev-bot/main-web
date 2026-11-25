import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { EXAM_SET_TIME_WARNING_SETTING_PREFIX, examSetTimeWarningSettingKey, isTgatExamSet, resolveExamSetDurationMinutes, resolveExamTimeWarningMinutes } from "./exam-duration-contract";

export const TGAT_DISPLAY_SETTING_KEY = "catalog.tgat.display";
export function examFamilyDisplaySettingKey(family: { id: string; code: string }) {
  return family.code.toUpperCase() === "TGAT" ? TGAT_DISPLAY_SETTING_KEY : `catalog.family.${family.id}.display`;
}

export const examFamilyRelations = {
  family: { select: { code: true } },
  subject: { select: { family: { select: { code: true } } } },
} satisfies Prisma.WebbExamSetSelect;

export function projectAdminExamSetTiming(
  set: Parameters<typeof isTgatExamSet>[0] & {
    durationMinutes: number | null;
    offers: { offer: { status: string; product: { isTrial: boolean } } }[];
  },
  tgatDurationMinutes: number | null,
) {
  const activeOffers = set.offers.filter(({ offer }) => offer.status !== "RETIRED");
  const usesTgatDuration = isTgatExamSet(set) && (!activeOffers.length || activeOffers.some(({ offer }) => !offer.product.isTrial));
  return {
    usesTgatDuration,
    hasTgatDuration: usesTgatDuration && tgatDurationMinutes !== null,
    durationMinutes: usesTgatDuration ? resolveExamSetDurationMinutes(set, tgatDurationMinutes) : set.durationMinutes,
  };
}

export const examDisplaySettingsSchema = z.object({
  durationMinutes: z.number().int().min(1).max(1440),
  questionCount: z.number().int().min(1).max(10000),
}).strict();

export function parseTgatDurationMinutes(value: unknown) {
  const parsed = examDisplaySettingsSchema.safeParse(value);
  return parsed.success ? parsed.data.durationMinutes : null;
}

export async function readTgatDurationMinutes(db: Pick<Prisma.TransactionClient, "webbSystemSetting">) {
  const row = await db.webbSystemSetting.findUnique({ where: { settingKey: TGAT_DISPLAY_SETTING_KEY }, select: { value: true } });
  return parseTgatDurationMinutes(row?.value);
}

export class ExamDurationSettingsError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function validateTgatDurationChange(tx: Prisma.TransactionClient, durationMinutes: number, canPublish: boolean) {
  if (await readTgatDurationMinutes(tx) === durationMinutes) return;
  if (!canPublish) throw new ExamDurationSettingsError(403, "ไม่มีสิทธิ์เปลี่ยนเวลาสอบจริงของ TGAT");
  const familyCode = { equals: "TGAT", mode: "insensitive" as const };
  const [sets, warnings] = await Promise.all([
    tx.webbExamSet.findMany({
      where: { AND: [
        { OR: [{ family: { code: familyCode } }, { familyId: null, subject: { family: { code: familyCode } } }] },
        { OR: [
          { offers: { none: { offer: { status: { not: "RETIRED" } } } } },
          { offers: { some: { offer: { status: { not: "RETIRED" }, product: { isTrial: false } } } } },
        ] },
      ] },
      select: { id: true, name: true },
    }),
    tx.webbSystemSetting.findMany({
      where: { settingKey: { startsWith: EXAM_SET_TIME_WARNING_SETTING_PREFIX } },
      select: { settingKey: true, value: true },
    }),
  ]);
  const byKey = new Map(warnings.map((warning) => [warning.settingKey, warning.value]));
  const conflicts = sets.filter((set) => resolveExamTimeWarningMinutes(byKey.get(examSetTimeWarningSettingKey(set.id))) > durationMinutes);
  if (conflicts.length) {
    throw new ExamDurationSettingsError(400, `เวลาสอบกลางต้องไม่น้อยกว่าเวลาแจ้งเตือนของชุด ${conflicts.map((set) => set.name).join(", ")}`);
  }
}
