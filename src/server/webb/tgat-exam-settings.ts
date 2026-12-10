import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { EXAM_SET_TIME_WARNING_SETTING_PREFIX, examSetTimeWarningSettingKey, isTgatExamSet, resolveExamTimeWarningMinutes } from "./exam-duration-contract";

export const TGAT_DISPLAY_SETTING_KEY = "catalog.tgat.display";
export const ALEVEL_DURATION_SETTING_KEY = "catalog.alevel.duration";
export const DEFAULT_ALEVEL_DURATION_MINUTES = 90;
export const SUBJECT_DURATION_SETTING_PREFIX = "exam-duration-";
export function examFamilyDisplaySettingKey(family: { id: string; code: string }) {
  return family.code.toUpperCase() === "TGAT" ? TGAT_DISPLAY_SETTING_KEY : `catalog.family.${family.id}.display`;
}

export function subjectDisplayQuestionCountKey(subjectId: string) {
  return `catalog.subject.${subjectId}.display-question-count`;
}

export const examFamilyRelations = {
  family: { select: { code: true } },
  subject: { select: { id: true, subjectGroupId: true, family: { select: { code: true } } } },
} satisfies Prisma.WebbExamSetSelect;

type PaidDurationScope = {
  family?: { code: string } | null;
  subject?: { id?: string; subjectGroupId?: string | null; family: { code: string } } | null;
} | null | undefined;

function paidDurationFamilyCode(set: PaidDurationScope) {
  return (set?.family?.code ?? set?.subject?.family.code)?.toUpperCase().replaceAll("-", "");
}

export function paidDurationSettingKey(set: PaidDurationScope) {
  if (isTgatExamSet(set)) return TGAT_DISPLAY_SETTING_KEY;
  const code = paidDurationFamilyCode(set);
  if (code === "ALEVEL") return ALEVEL_DURATION_SETTING_KEY;
  if ((code === "TPAT" || code === "NETSAT") && set?.subject?.id) return `${SUBJECT_DURATION_SETTING_PREFIX}subject:${set.subject.id}`;
  return null;
}

function legacyTpatDurationKey(set: PaidDurationScope) {
  const groupId = set?.subject?.subjectGroupId;
  return groupId && paidDurationFamilyCode(set) === "TPAT" ? `${SUBJECT_DURATION_SETTING_PREFIX}group:${groupId}` : null;
}

const familyCodes = { in: ["ALEVEL", "A-LEVEL", "TPAT", "NETSAT"], mode: "insensitive" } as const;

export async function readPaidDurationTargets(db: Prisma.TransactionClient, familyId: string) {
  const family = await db.webbExamFamily.findFirst({
    where: { id: familyId, code: { ...familyCodes, in: [...familyCodes.in] } },
    select: {
      id: true, code: true, name: true,
      subjects: { orderBy: [{ position: "asc" }, { name: "asc" }],
        select: { id: true, name: true, visibility: true, subjectGroupId: true } },
    },
  });
  if (!family) return null;
  if (paidDurationSettingKey({ family }) === ALEVEL_DURATION_SETTING_KEY) {
    return [{ subjectId: null, name: family.name, key: ALEVEL_DURATION_SETTING_KEY, scope: { family, durationMinutes: null } }];
  }
  return family.subjects.flatMap((subject) => {
    if (subject.visibility === "HIDDEN" || subject.visibility === "RETIRED") return [];
    const scope = { subject: { ...subject, family }, durationMinutes: null };
    const key = paidDurationSettingKey(scope);
    return key ? [{ subjectId: subject.id, name: subject.name, key, scope }] : [];
  });
}

export const paidDurationInput = z.number().int().min(1).max(1440);

export function parseManagedDuration(key: string, value: unknown) {
  if (key === TGAT_DISPLAY_SETTING_KEY) return parseTgatDurationMinutes(value);
  const parsed = paidDurationInput.safeParse(value);
  return parsed.success ? parsed.data : key === ALEVEL_DURATION_SETTING_KEY ? DEFAULT_ALEVEL_DURATION_MINUTES : null;
}

export function paidDurationSettingKeys(sets: readonly PaidDurationScope[]) {
  return [...new Set(sets.flatMap((set) => [paidDurationSettingKey(set), legacyTpatDurationKey(set)]).filter((key) => key !== null))];
}

export async function readPaidDurationSettings(db: Pick<Prisma.TransactionClient, "webbSystemSetting">, sets: readonly PaidDurationScope[]) {
  const keys = paidDurationSettingKeys(sets);
  const rows = keys.length ? await db.webbSystemSetting.findMany({
    where: { settingKey: { in: keys } }, select: { settingKey: true, value: true },
  }) : [];
  return new Map<string, unknown>(rows.map((row) => [row.settingKey, row.value]));
}

function configuredPaidDuration(set: PaidDurationScope, settings: ReadonlyMap<string, unknown>) {
  const key = paidDurationSettingKey(set);
  const configured = key ? parseManagedDuration(key, settings.get(key)) : null;
  const legacyKey = legacyTpatDurationKey(set);
  return configured ?? (legacyKey ? parseManagedDuration(legacyKey, settings.get(legacyKey)) : null);
}

export function resolvePaidDurationMinutes(set: (NonNullable<PaidDurationScope> & { durationMinutes: number | null }) | null | undefined, settings: ReadonlyMap<string, unknown>) {
  return configuredPaidDuration(set, settings) ?? set?.durationMinutes ?? null;
}

export function projectAdminExamSetTiming(
  set: NonNullable<PaidDurationScope> & {
    durationMinutes: number | null;
    offers: { offer: { status: string; product: { isTrial: boolean } } }[];
  },
  settings: ReadonlyMap<string, unknown>,
) {
  const activeOffers = set.offers.filter(({ offer }) => offer.status !== "RETIRED");
  const key = !activeOffers.length || activeOffers.some(({ offer }) => !offer.product.isTrial) ? paidDurationSettingKey(set) : null;
  const configured = key ? configuredPaidDuration(set, settings) : null;
  const usesTgatDuration = key === TGAT_DISPLAY_SETTING_KEY;
  return {
    usesTgatDuration,
    hasTgatDuration: usesTgatDuration && configured !== null,
    durationSource: key === ALEVEL_DURATION_SETTING_KEY ? "ALEVEL" as const : key && !usesTgatDuration ? "SUBJECT" as const : undefined,
    durationMinutes: configured ?? set.durationMinutes,
  };
}

export const displayQuestionCountInput = z.number().int().min(1).max(10000);

export const examDisplaySettingsSchema = z.object({
  durationMinutes: z.number().int().min(1).max(1440),
  questionCount: displayQuestionCountInput,
}).strict();

export const purchaseDisplaySettingsSchema = examDisplaySettingsSchema.extend({ durationMinutes: paidDurationInput.optional() });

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

export async function savePaidDuration(
  tx: Prisma.TransactionClient,
  { key, familyId, durationMinutes, actor, canPublish }: { key: string; familyId: string; durationMinutes: number; actor: string; canPublish: boolean },
) {
  if (!canPublish) throw new ExamDurationSettingsError(403, "ไม่มีสิทธิ์เปลี่ยนเวลาสอบจริง");
  const existing = await tx.webbSystemSetting.findUnique({ where: { settingKey: key }, select: { value: true } });
  if (existing?.value === durationMinutes) return;

  const families = key === ALEVEL_DURATION_SETTING_KEY
    ? { code: { in: ["ALEVEL", "A-LEVEL"], mode: "insensitive" as const } }
    : { id: familyId };
  const sets = await tx.webbExamSet.findMany({ where: { AND: [
    { OR: [{ family: families }, { familyId: null, subject: { family: families } }] },
    { OR: [
      { offers: { none: { offer: { status: { not: "RETIRED" } } } } },
      { offers: { some: { offer: { status: { not: "RETIRED" }, product: { isTrial: false } } } } },
    ] },
  ] }, select: { id: true, name: true, ...examFamilyRelations } });
  const affected = sets.filter((set) => paidDurationSettingKey(set) === key);
  const warningKeys = affected.map(({ id }) => examSetTimeWarningSettingKey(id));
  const warnings = warningKeys.length ? await tx.webbSystemSetting.findMany({ where: { settingKey: { in: warningKeys } }, select: { settingKey: true, value: true } }) : [];
  const values = new Map(warnings.map(({ settingKey, value }) => [settingKey, value]));
  const conflict = affected.find(({ id }) => resolveExamTimeWarningMinutes(values.get(examSetTimeWarningSettingKey(id))) > durationMinutes);
  if (conflict) throw new ExamDurationSettingsError(400, `เวลาสอบต้องไม่น้อยกว่าเวลาแจ้งเตือนของชุด ${conflict.name}`);

  await tx.webbSystemSetting.upsert({ where: { settingKey: key },
    create: { settingKey: key, value: durationMinutes, updatedById: actor },
    update: { value: durationMinutes, updatedById: actor } });
  await tx.webbAuditLog.create({ data: { time: new Date().toISOString(), actor, action: "Updated WebB paid exam duration", target: key } });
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
