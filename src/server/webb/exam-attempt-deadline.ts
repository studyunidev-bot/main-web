export function buildWebbAttemptDeadline(startedAt: Date, durationSeconds: number): Date {
  if (!(startedAt instanceof Date) || !Number.isFinite(startedAt.getTime()) ||
    !Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 86_400) {
    throw new Error("WebB attempt duration and server start time are required");
  }
  return new Date(startedAt.getTime() + durationSeconds * 1_000);
}

export function getWebbAttemptDeadlineState(status: string, deadlineAt: Date | null, now: Date): "active" | "expired" | "terminal" {
  if (status !== "in_progress") return "terminal";
  if (!deadlineAt || !Number.isFinite(deadlineAt.getTime()) || now.getTime() >= deadlineAt.getTime()) return "expired";
  return "active";
}
