export const TRIAL_EXAM_DURATION_SETTING_KEY = "webb:trial-exam-duration-minutes:v1";
export const TRIAL_EXAM_WARNING_SETTING_KEY = "webb:trial-exam-warning-minutes:v1";
export const DEFAULT_TRIAL_EXAM_DURATION_MINUTES = 15;
export const DEFAULT_TRIAL_EXAM_WARNING_MINUTES = 5;

export function parseTrialExamDuration(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 1440
    ? value
    : null;
}

export function resolveTrialExamDuration(value: unknown, fallback?: number | null): number {
  return parseTrialExamDuration(value) ?? parseTrialExamDuration(fallback) ?? DEFAULT_TRIAL_EXAM_DURATION_MINUTES;
}

export function resolveTrialExamWarning(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1440
    ? value
    : DEFAULT_TRIAL_EXAM_WARNING_MINUTES;
}
