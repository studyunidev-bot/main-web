type VersionPart = { metadataSnapshot?: unknown };
type ExamDurationFamily = {
  family?: { code: string } | null;
  subject?: { family: { code: string } } | null;
};

export function isTgatExamSet(set: ExamDurationFamily | null | undefined) {
  return (set?.family?.code ?? set?.subject?.family.code)?.toUpperCase() === "TGAT";
}

export function resolveExamSetDurationMinutes(
  set: (ExamDurationFamily & { durationMinutes: number | null }) | null | undefined,
  tgatMinutes: number | null,
) {
  return (isTgatExamSet(set) ? tgatMinutes : null) ?? set?.durationMinutes ?? null;
}

export const DEFAULT_EXAM_TIME_WARNING_MINUTES = 5;
export const EXAM_SET_TIME_WARNING_SETTING_PREFIX = "exam-set-time-warning:";

export function examSetTimeWarningSettingKey(examSetId: string) {
  return `${EXAM_SET_TIME_WARNING_SETTING_PREFIX}${examSetId}`;
}

export function resolveExamTimeWarningMinutes(
  value: unknown,
  fallback = DEFAULT_EXAM_TIME_WARNING_MINUTES,
): number {
  const fromObject = value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>).warningMinutes
    : undefined;
  const candidate = typeof value === "number" ? value : fromObject;
  if (typeof candidate === "number" && Number.isInteger(candidate) && candidate >= 0 && candidate <= 1_440) {
    return candidate;
  }
  return Number.isInteger(fallback) && fallback >= 0 && fallback <= 1_440
    ? fallback
    : DEFAULT_EXAM_TIME_WARNING_MINUTES;
}

export function isExamTimeWarningThresholdValid(warningMinutes: unknown, durationMinutes: unknown) {
  return typeof warningMinutes === "number" && Number.isInteger(warningMinutes) && warningMinutes >= 0 && warningMinutes <= 1_440 &&
    typeof durationMinutes === "number" && Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 1_440 &&
    warningMinutes <= durationMinutes;
}

export function shouldShowExamTimeWarning(remainingSeconds: number, warningMinutes: number, alreadyShown: boolean) {
  return !alreadyShown && Number.isInteger(warningMinutes) && warningMinutes > 0 && warningMinutes <= 1_440 &&
    Number.isFinite(remainingSeconds) && remainingSeconds > 0 && remainingSeconds <= warningMinutes * 60;
}

export function getPublishedVersionDurationSeconds(parts: readonly VersionPart[], durationMinutesSnapshot?: number | null): number | null {
  if (durationMinutesSnapshot !== null && durationMinutesSnapshot !== undefined) {
    return Number.isInteger(durationMinutesSnapshot) && durationMinutesSnapshot >= 1 && durationMinutesSnapshot <= 1_440
      ? durationMinutesSnapshot * 60 : null;
  }
  if (parts.length === 0) return null;
  let totalMinutes = 0;
  for (const part of parts) {
    const metadata = part.metadataSnapshot;
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
    const duration = (metadata as Record<string, unknown>).durationMinutes;
    if (typeof duration !== "number" || !Number.isInteger(duration) || duration < 1 || duration > 1_440) return null;
    totalMinutes += duration;
    if (totalMinutes > 1_440) return null;
  }
  return totalMinutes * 60;
}
