export type StoredTrialDeadline = { versionId: string; deadlineAt: number };

export function resolveTrialDeadline(versionId: string, serverDeadlineAt: string, stored: unknown, now: number): StoredTrialDeadline | null {
  const server = Date.parse(serverDeadlineAt);
  if (!versionId || !Number.isFinite(server) || server <= now) return null;
  if (stored && typeof stored === "object" && !Array.isArray(stored)) {
    const previous = stored as Record<string, unknown>;
    if (previous.versionId === versionId && typeof previous.deadlineAt === "number" &&
      Number.isFinite(previous.deadlineAt) && previous.deadlineAt > now && previous.deadlineAt <= server) {
      return { versionId, deadlineAt: previous.deadlineAt };
    }
  }
  return { versionId, deadlineAt: server };
}
